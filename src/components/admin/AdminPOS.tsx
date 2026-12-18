import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Minus,
  Pizza,
  Plus,
  Printer,
  Receipt,
  Search,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { createOrderInFirestore } from '@/src/lib/firestoreService';
import { formatBRL } from '@/src/lib/format';
import { prependLocalAdminOrder } from '@/src/lib/localStoreFallback';
import type {
  CartItem,
  Neighborhood,
  Order,
  OrderStatus,
  PaymentMethod,
  Product,
  StoreSettings,
} from '@/src/types/store';
import { PizzaCustomizerModal } from '../PizzaCustomizerModal';

interface AdminPOSProps {
  products: Product[];
  neighborhoods: Neighborhood[];
  settings: StoreSettings;
  hasFirebaseAdmin: boolean;
  onOrderCreated: (order: Order) => void;
  onNotify: (title: string, description?: string, variant?: 'success' | 'error' | 'info') => void;
}

export const AdminPOS: React.FC<AdminPOSProps> = ({
  products,
  neighborhoods,
  settings,
  hasFirebaseAdmin,
  onOrderCreated,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [filterCat, setFilterCat] = useState<'all' | 'pizzas' | 'beverages'>('all');
  const [posCart, setPosCart] = useState<CartItem[]>([]);

  // Counter order state
  const [channel, setChannel] = useState<'balcao' | 'mesa' | 'delivery'>('balcao');
  const [tableNumber, setTableNumber] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [selectedNeighborhoodId, setSelectedNeighborhoodId] = useState('');
  const [addressStreet, setAddressStreet] = useState('');
  const [addressNumber, setAddressNumber] = useState('');
  const [discount, setDiscount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Dinheiro');
  const [cashReceived, setCashReceived] = useState('');
  const [initialStatus, setInitialStatus] = useState<OrderStatus>('completed');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Pizza modal inside PDV
  const [pizzaModalOpen, setPizzaModalOpen] = useState(false);
  const [pizzaModalMode, setPizzaModalMode] = useState<'inteira' | 'meio_a_meio'>('inteira');
  const [preselectedFlavor, setPreselectedFlavor] = useState<Product | null>(null);

  // Printable receipt modal
  const [lastReceipt, setLastReceipt] = useState<Order | null>(null);

  const crusts = useMemo(
    () => products.filter((p) => p.category === 'pizza_crust' && p.active),
    [products]
  );
  const flavors = useMemo(
    () => products.filter((p) => p.category === 'pizza_flavor' && p.active),
    [products]
  );
  const toppings = useMemo(
    () => products.filter((p) => p.category === 'pizza_topping' && p.active),
    [products]
  );
  const beverages = useMemo(
    () => products.filter((p) => p.category === 'beverage' && p.active),
    [products]
  );
  const activeNeighborhoods = useMemo(
    () => neighborhoods.filter((n) => n.active),
    [neighborhoods]
  );

  const filteredFlavors = useMemo(() => {
    const q = search.trim().toLowerCase();
    return flavors.filter(
      (f) =>
        !q ||
        f.name.toLowerCase().includes(q) ||
        (f.description || '').toLowerCase().includes(q)
    );
  }, [flavors, search]);

  const filteredBeverages = useMemo(() => {
    const q = search.trim().toLowerCase();
    return beverages.filter((b) => !q || b.name.toLowerCase().includes(q));
  }, [beverages, search]);

  const selectedNeighborhood = useMemo(
    () => activeNeighborhoods.find((n) => n.id === selectedNeighborhoodId),
    [activeNeighborhoods, selectedNeighborhoodId]
  );

  const subtotal = useMemo(
    () => posCart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
    [posCart]
  );

  const discountVal = Math.max(0, Number(discount.replace(',', '.')) || 0);
  const deliveryFee = channel === 'delivery' ? selectedNeighborhood?.fee ?? 0 : 0;
  const total = Math.max(0, subtotal - discountVal + deliveryFee);

  const cashVal = Number(cashReceived.replace(',', '.')) || 0;
  const changeDue = paymentMethod === 'Dinheiro' && cashVal > total ? cashVal - total : 0;

  const handleQuickAddFlavorNoBorder = (flavor: Product) => {
    const noCrust = crusts.find((c) => c.price === 0) || crusts[0];
    setPosCart((prev) => [
      ...prev,
      {
        id: `pdv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        type: 'pizza',
        title: `Pizza ${flavor.name}`,
        subtitle: noCrust ? noCrust.name : 'Sem Borda',
        unitPrice: flavor.price + (noCrust?.price ?? 0),
        quantity: 1,
      },
    ]);
  };

  const handleAddBeverage = (bev: Product) => {
    setPosCart((prev) => {
      const existing = prev.find((i) => i.type === 'beverage' && i.productId === bev.id);
      if (existing) {
        return prev.map((i) =>
          i.id === existing.id ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [
        ...prev,
        {
          id: `pdv_bev_${bev.id}_${Date.now().toString(36)}`,
          type: 'beverage',
          productId: bev.id,
          title: bev.name,
          subtitle: bev.subcategory || 'Bebida',
          unitPrice: bev.price,
          quantity: 1,
        },
      ];
    });
  };

  const handleUpdateQty = (id: string, delta: number) => {
    setPosCart((prev) =>
      prev
        .map((item) =>
          item.id === id ? { ...item, quantity: item.quantity + delta } : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const handleFinalizeSale = async () => {
    if (posCart.length === 0) {
      onNotify('Comanda vazia', 'Adicione itens antes de finalizar a venda.', 'error');
      return;
    }

    if (channel === 'delivery' && !selectedNeighborhood) {
      onNotify('Bairro obrigatório', 'Selecione o bairro para calcular a entrega.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const orderNumber = `PDV-${Math.floor(1000 + Math.random() * 9000)}`;
      const channelLabel =
        channel === 'balcao'
          ? 'Balcão (Retirada)'
          : channel === 'mesa'
          ? `Mesa ${tableNumber || 'S/N'}`
          : selectedNeighborhood?.name || 'Delivery Telefone';

      const combinedNotes = [
        channel === 'mesa' ? `Mesa: ${tableNumber || 'Balcão'}` : 'Venda PDV Balcão',
        discountVal > 0 ? `Desconto aplicado: ${formatBRL(discountVal)}` : '',
        notes.trim(),
      ]
        .filter(Boolean)
        .join(' | ');

      const baseOrderPayload = {
        orderNumber,
        customerName: customerName.trim() || (channel === 'mesa' ? `Mesa ${tableNumber || 'Balcão'}` : 'Cliente Balcão'),
        customerPhone: customerPhone.trim() || '6100000000',
        deliveryType: (channel === 'delivery' ? 'delivery' : 'pickup') as 'delivery' | 'pickup',
        neighborhoodId: channel === 'delivery' ? selectedNeighborhood?.id || '' : '',
        neighborhoodName: channelLabel,
        addressStreet: channel === 'delivery' ? addressStreet.trim() || 'Informado no balcão' : settings.address,
        addressNumber: channel === 'delivery' ? addressNumber.trim() || 'S/N' : '34',
        addressComplement: '',
        paymentMethod,
        changeFor: paymentMethod === 'Dinheiro' && cashVal > 0 ? cashVal : null,
        items: posCart.map((item) => ({
          type: item.type,
          title: item.title,
          subtitle: item.subtitle,
          unitPrice: item.unitPrice,
          quantity: item.quantity,
          totalPrice: item.unitPrice * item.quantity,
          notes: item.notes || '',
        })),
        subtotal: Math.max(0, subtotal - discountVal),
        deliveryFee,
        total,
        notes: combinedNotes,
        status: initialStatus,
      };

      let created: Order;
      if (hasFirebaseAdmin) {
        created = await createOrderInFirestore(baseOrderPayload);
      } else {
        created = {
          ...baseOrderPayload,
          id: `pdv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          customerUid: null,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        prependLocalAdminOrder(created);
      }

      fetch('/api/orders/mirror', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order: created }),
      }).catch(() => {});

      onOrderCreated(created);
      setLastReceipt(created);
      setPosCart([]);
      setCustomerName('');
      setCustomerPhone('');
      setTableNumber('');
      setAddressStreet('');
      setAddressNumber('');
      setDiscount('');
      setCashReceived('');
      setNotes('');
      onNotify('Venda registrada no PDV!', `Comanda ${created.orderNumber}`, 'success');
    } catch (error) {
      console.error(error);
      onNotify('Erro ao registrar venda', 'Verifique sua conexão e tente novamente.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left: Fast Catalog Grid */}
      <div className="space-y-4 lg:col-span-7 xl:col-span-8">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#2E2824] bg-[#1A1715] p-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setFilterCat('all')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                filterCat === 'all' ? 'bg-[#FF6B00] text-white' : 'bg-[#241F1C] text-[#C8BEB6] hover:text-white'
              }`}
            >
              Tudo
            </button>
            <button
              type="button"
              onClick={() => setFilterCat('pizzas')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                filterCat === 'pizzas' ? 'bg-[#FF6B00] text-white' : 'bg-[#241F1C] text-[#C8BEB6] hover:text-white'
              }`}
            >
              Pizzas ({flavors.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterCat('beverages')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                filterCat === 'beverages' ? 'bg-[#FF6B00] text-white' : 'bg-[#241F1C] text-[#C8BEB6] hover:text-white'
              }`}
            >
              Bebidas ({beverages.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setPizzaModalMode('meio_a_meio');
                setPreselectedFlavor(null);
                setPizzaModalOpen(true);
              }}
              className="inline-flex items-center gap-1 rounded-md border border-[#FF6B00]/50 bg-[#FF6B00]/10 px-3 py-1.5 text-xs font-bold text-[#FF6B00] hover:bg-[#FF6B00]/20"
            >
              <Pizza className="h-3.5 w-3.5" />
              Montar Meio a Meio
            </button>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9B9188]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar item no PDV..."
              className="w-full rounded-lg border border-[#2E2824] bg-[#12100E] py-2 pl-9 pr-3 text-xs text-white placeholder-[#7A7068] focus:border-[#FF6B00] focus:outline-none"
            />
          </div>
        </div>

        {/* Beverages Quick Row */}
        {(filterCat === 'all' || filterCat === 'beverages') && filteredBeverages.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#A89F97]">
              Bebidas (1 clique para adicionar)
            </h3>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {filteredBeverages.map((bev) => (
                <button
                  key={bev.id}
                  type="button"
                  onClick={() => handleAddBeverage(bev)}
                  className="flex flex-col justify-between rounded-xl border border-[#2E2824] bg-[#1A1715] p-3 text-left transition-colors hover:border-[#FF6B00]"
                >
                  <span className="text-xs font-bold text-white line-clamp-2">
                    {bev.name}
                  </span>
                  <span className="mt-2 font-mono text-sm font-bold text-[#FF6B00] tabular-nums">
                    {formatBRL(bev.price)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Pizzas Quick Grid */}
        {(filterCat === 'all' || filterCat === 'pizzas') && (
          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#A89F97]">
              Sabores de Pizza
            </h3>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
              {filteredFlavors.map((flavor) => (
                <div
                  key={flavor.id}
                  className="flex flex-col justify-between rounded-xl border border-[#2E2824] bg-[#1A1715] p-3"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-display text-sm font-bold text-white">
                        {flavor.name}
                      </span>
                      <span className="font-mono text-xs font-bold text-[#FF6B00] tabular-nums shrink-0">
                        {formatBRL(flavor.price)}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[11px] text-[#8E847B]">
                      {flavor.description}
                    </p>
                  </div>
                  <div className="mt-3 flex items-center gap-1.5 border-t border-[#26201C] pt-2.5">
                    <button
                      type="button"
                      onClick={() => handleQuickAddFlavorNoBorder(flavor)}
                      className="flex-1 rounded-md bg-[#26201C] py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#FF6B00]"
                    >
                      + Rápida (S/ Borda)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPizzaModalMode('inteira');
                        setPreselectedFlavor(flavor);
                        setPizzaModalOpen(true);
                      }}
                      className="rounded-md border border-[#342D28] px-2.5 py-1.5 text-[11px] font-semibold text-[#C8BEB6] hover:border-[#FF6B00] hover:text-white"
                    >
                      Borda / 1/2
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Right: Cashier Comanda Panel */}
      <div className="lg:col-span-5 xl:col-span-4">
        <div className="sticky top-20 rounded-xl border border-[#2E2824] bg-[#1A1715] p-4 space-y-4">
          <div className="flex items-center justify-between border-b border-[#2A2420] pb-3">
            <div className="flex items-center gap-2">
              <Receipt className="h-5 w-5 text-[#FF6B00]" />
              <h2 className="font-display text-base font-bold text-white">
                Comanda PDV Balcão
              </h2>
            </div>
            {posCart.length > 0 && (
              <button
                type="button"
                onClick={() => setPosCart([])}
                className="text-xs font-medium text-[#A89F97] hover:text-[#DC2626]"
              >
                Limpar
              </button>
            )}
          </div>

          {/* Channel Selector */}
          <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-[#12100E] p-1 border border-[#2A2420]">
            {([
              { id: 'balcao', label: 'Balcão' },
              { id: 'mesa', label: 'Mesa' },
              { id: 'delivery', label: 'Delivery' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setChannel(tab.id)}
                className={`rounded-md py-1.5 text-xs font-semibold transition-colors ${
                  channel === tab.id ? 'bg-[#FF6B00] text-white' : 'text-[#A89F97] hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Optional Customer / Table Fields */}
          <div className="grid grid-cols-2 gap-2">
            {channel === 'mesa' ? (
              <input
                type="text"
                value={tableNumber}
                onChange={(e) => setTableNumber(e.target.value)}
                placeholder="Nº da Mesa"
                className="rounded-lg border border-[#2E2824] bg-[#12100E] px-2.5 py-2 text-xs text-white placeholder-[#7A7068] focus:border-[#FF6B00] focus:outline-none"
              />
            ) : (
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Nome (opc. balcão)"
                className="rounded-lg border border-[#2E2824] bg-[#12100E] px-2.5 py-2 text-xs text-white placeholder-[#7A7068] focus:border-[#FF6B00] focus:outline-none"
              />
            )}
            <input
              type="tel"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="Telefone (opc.)"
              className="rounded-lg border border-[#2E2824] bg-[#12100E] px-2.5 py-2 text-xs text-white placeholder-[#7A7068] focus:border-[#FF6B00] focus:outline-none"
            />
          </div>

          {channel === 'delivery' && (
            <div className="space-y-2 rounded-lg border border-[#2A2420] bg-[#14110F] p-2.5">
              <select
                value={selectedNeighborhoodId}
                onChange={(e) => setSelectedNeighborhoodId(e.target.value)}
                className="w-full rounded-md border border-[#2E2824] bg-[#1A1715] px-2.5 py-1.5 text-xs text-white focus:border-[#FF6B00] focus:outline-none"
              >
                <option value="">Selecione o bairro...</option>
                {activeNeighborhoods.map((nb) => (
                  <option key={nb.id} value={nb.id}>
                    {nb.name} — {formatBRL(nb.fee)}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  value={addressStreet}
                  onChange={(e) => setAddressStreet(e.target.value)}
                  placeholder="Rua / Quadra"
                  className="col-span-2 rounded-md border border-[#2E2824] bg-[#1A1715] px-2.5 py-1.5 text-xs text-white"
                />
                <input
                  type="text"
                  value={addressNumber}
                  onChange={(e) => setAddressNumber(e.target.value)}
                  placeholder="Nº"
                  className="rounded-md border border-[#2E2824] bg-[#1A1715] px-2.5 py-1.5 text-xs text-white"
                />
              </div>
            </div>
          )}

          {/* Comanda Items */}
          <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
            {posCart.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#2E2824] py-8 text-center text-xs text-[#7A7068]">
                <ShoppingBag className="mx-auto mb-1.5 h-6 w-6 opacity-50" />
                Clique nos produtos ao lado para lançar na comanda
              </div>
            ) : (
              posCart.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[#26201C] bg-[#14110F] p-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-white">{item.title}</p>
                    <p className="truncate text-[11px] text-[#8E847B]">{item.subtitle}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="flex items-center rounded border border-[#2E2824] bg-[#1A1715]">
                      <button
                        type="button"
                        onClick={() => handleUpdateQty(item.id, -1)}
                        className="p-1 text-[#C8BEB6] hover:text-white"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="w-5 text-center font-mono text-[11px] font-bold tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleUpdateQty(item.id, 1)}
                        className="p-1 text-[#C8BEB6] hover:text-white"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                    <span className="w-16 text-right font-mono text-xs font-bold text-[#FF6B00] tabular-nums">
                      {formatBRL(item.unitPrice * item.quantity)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleUpdateQty(item.id, -item.quantity)}
                      className="text-[#7A7068] hover:text-[#DC2626]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Payment & Change */}
          <div className="space-y-2.5 border-t border-[#2A2420] pt-3">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] text-[#A89F97]">Desconto (R$)</label>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                  placeholder="0,00"
                  className="mt-1 w-full rounded-lg border border-[#2E2824] bg-[#12100E] px-2.5 py-1.5 font-mono text-xs text-white focus:border-[#FF6B00] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#A89F97]">Status ao Lançar</label>
                <select
                  value={initialStatus}
                  onChange={(e) => setInitialStatus(e.target.value as OrderStatus)}
                  className="mt-1 w-full rounded-lg border border-[#2E2824] bg-[#12100E] px-2 py-1.5 text-xs text-white focus:border-[#FF6B00] focus:outline-none"
                >
                  <option value="completed">Concluído (Caixa)</option>
                  <option value="preparing">Enviar p/ Cozinha</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-[#A89F97]">Pagamento</label>
              <div className="mt-1 grid grid-cols-2 gap-1.5">
                {(['Dinheiro', 'PIX', 'Cartão de Débito', 'Cartão de Crédito'] as PaymentMethod[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPaymentMethod(m)}
                    className={`rounded-md border px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                      paymentMethod === m
                        ? 'border-[#FF6B00] bg-[#FF6B00]/15 text-white'
                        : 'border-[#2E2824] bg-[#12100E] text-[#A89F97]'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            {paymentMethod === 'Dinheiro' && (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-[#2A2420] bg-[#12100E] p-2.5">
                <div className="flex-1">
                  <label className="block text-[11px] text-[#A89F97]">Valor Recebido (R$)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    value={cashReceived}
                    onChange={(e) => setCashReceived(e.target.value)}
                    placeholder="Ex.: 100.00"
                    className="mt-0.5 w-full bg-transparent font-mono text-sm font-bold text-white focus:outline-none"
                  />
                </div>
                <div className="text-right">
                  <span className="block text-[11px] text-[#A89F97]">Troco</span>
                  <span className="font-mono text-sm font-bold text-emerald-400 tabular-nums">
                    {formatBRL(changeDue)}
                  </span>
                </div>
              </div>
            )}

            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Observação rápida do caixa..."
              className="w-full rounded-lg border border-[#2E2824] bg-[#12100E] px-2.5 py-1.5 text-xs text-white placeholder-[#7A7068]"
            />
          </div>

          {/* Totals & Finalize */}
          <div className="space-y-1.5 border-t border-[#2A2420] pt-3 text-xs">
            <div className="flex justify-between text-[#A89F97]">
              <span>Subtotal</span>
              <span className="font-mono tabular-nums">{formatBRL(subtotal)}</span>
            </div>
            {discountVal > 0 && (
              <div className="flex justify-between text-emerald-400">
                <span>Desconto</span>
                <span className="font-mono tabular-nums">- {formatBRL(discountVal)}</span>
              </div>
            )}
            {channel === 'delivery' && (
              <div className="flex justify-between text-[#A89F97]">
                <span>Entrega</span>
                <span className="font-mono tabular-nums">{formatBRL(deliveryFee)}</span>
              </div>
            )}
            <div className="flex justify-between pt-1 text-base font-bold text-white">
              <span>Total a Pagar</span>
              <span className="font-mono text-lg text-[#FF6B00] tabular-nums">
                {formatBRL(total)}
              </span>
            </div>
          </div>

          <button
            type="button"
            disabled={submitting || posCart.length === 0}
            onClick={handleFinalizeSale}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#FF6B00] py-3 text-sm font-bold text-white transition-colors hover:bg-[#e86100] disabled:cursor-not-allowed disabled:bg-[#3A322D] disabled:text-[#8E847B]"
          >
            <CheckCircle2 className="h-4 w-4" />
            {submitting ? 'Registrando Venda...' : 'Finalizar Venda no PDV'}
          </button>
        </div>
      </div>

      {/* Pizza Modal inside PDV */}
      <PizzaCustomizerModal
        isOpen={pizzaModalOpen}
        initialMode={pizzaModalMode}
        preselectedFlavor={preselectedFlavor}
        crusts={crusts}
        flavors={flavors}
        toppings={toppings}
        onClose={() => setPizzaModalOpen(false)}
        onAddToCart={(item) => setPosCart((prev) => [...prev, item])}
      />

      {/* Printable Thermal Receipt Modal */}
      {lastReceipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm print:bg-white print:p-0">
          <div className="w-full max-w-sm rounded-xl border border-[#342D28] bg-white p-6 text-black shadow-2xl print:border-0 print:shadow-none">
            <div className="flex items-center justify-between border-b border-dashed border-neutral-300 pb-3 print:hidden">
              <span className="text-xs font-bold uppercase text-neutral-600">
                Cupom Não Fiscal
              </span>
              <button
                type="button"
                onClick={() => setLastReceipt(null)}
                className="rounded p-1 text-neutral-500 hover:text-black"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 space-y-2 font-mono text-xs">
              <div className="text-center">
                <p className="text-sm font-bold">{settings.name}</p>
                <p className="text-[11px] text-neutral-600">{settings.address}</p>
                <p className="mt-1 font-bold">COMANDA {lastReceipt.orderNumber}</p>
              </div>
              <div className="border-t border-b border-dashed border-neutral-300 py-2 space-y-0.5">
                <p>Cliente: {lastReceipt.customerName}</p>
                <p>Local: {lastReceipt.neighborhoodName}</p>
                <p>Pagamento: {lastReceipt.paymentMethod}</p>
              </div>
              <div className="space-y-1.5 py-1">
                {lastReceipt.items.map((it, idx) => (
                  <div key={idx}>
                    <div className="flex justify-between font-bold">
                      <span>
                        {it.quantity}x {it.title}
                      </span>
                      <span>{formatBRL(it.totalPrice)}</span>
                    </div>
                    {it.subtitle && (
                      <p className="text-[10px] text-neutral-600">{it.subtitle}</p>
                    )}
                  </div>
                ))}
              </div>
              <div className="border-t border-dashed border-neutral-300 pt-2 space-y-1">
                <div className="flex justify-between">
                  <span>Subtotal:</span>
                  <span>{formatBRL(lastReceipt.subtotal)}</span>
                </div>
                {lastReceipt.deliveryFee > 0 && (
                  <div className="flex justify-between">
                    <span>Taxa Entrega:</span>
                    <span>{formatBRL(lastReceipt.deliveryFee)}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm font-bold">
                  <span>TOTAL:</span>
                  <span>{formatBRL(lastReceipt.total)}</span>
                </div>
                {lastReceipt.changeFor && lastReceipt.changeFor > lastReceipt.total && (
                  <div className="flex justify-between text-[11px]">
                    <span>Troco:</span>
                    <span>{formatBRL(lastReceipt.changeFor - lastReceipt.total)}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-5 flex gap-2 print:hidden">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#FF6B00] py-2.5 text-xs font-bold text-white hover:bg-[#e86100]"
              >
                <Printer className="h-4 w-4" />
                Imprimir Cupom
              </button>
              <button
                type="button"
                onClick={() => setLastReceipt(null)}
                className="rounded-lg border border-neutral-300 px-4 py-2.5 text-xs font-semibold text-neutral-800 hover:bg-neutral-100"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
