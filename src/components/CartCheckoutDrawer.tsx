import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CheckCircle2,
  MapPin,
  MessageCircle,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { buildWhatsAppOrderLink, formatBRL } from '@/src/lib/format';
import { createOrderInFirestore } from '@/src/lib/firestoreService';
import { prependLocalAdminOrder } from '@/src/lib/localStoreFallback';
import type {
  CartItem,
  Neighborhood,
  Order,
  PaymentMethod,
  StoreSettings,
} from '@/src/types/store';

interface CartCheckoutDrawerProps {
  isOpen: boolean;
  items: CartItem[];
  neighborhoods: Neighborhood[];
  settings: StoreSettings;
  onClose: () => void;
  onUpdateQty: (id: string, delta: number) => void;
  onRemoveItem: (id: string) => void;
  onClearCart: () => void;
  onNotify: (title: string, description?: string, variant?: 'success' | 'error' | 'info') => void;
}

export const CartCheckoutDrawer: React.FC<CartCheckoutDrawerProps> = ({
  isOpen,
  items,
  neighborhoods,
  settings,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onNotify,
}) => {
  const [step, setStep] = useState<'cart' | 'checkout' | 'success'>('cart');
  const [deliveryType, setDeliveryType] = useState<'delivery' | 'pickup'>('delivery');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [selectedNeighborhoodId, setSelectedNeighborhoodId] = useState('');
  const [addressStreet, setAddressStreet] = useState('');
  const [addressNumber, setAddressNumber] = useState('');
  const [addressComplement, setAddressComplement] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    settings.acceptedPaymentMethods[0] || 'PIX'
  );
  const [changeFor, setChangeFor] = useState('');
  const [orderNotes, setOrderNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [completedOrder, setCompletedOrder] = useState<Order | null>(null);

  const activeNeighborhoods = useMemo(
    () => neighborhoods.filter((n) => n.active),
    [neighborhoods]
  );

  const selectedNeighborhood = useMemo(
    () => activeNeighborhoods.find((n) => n.id === selectedNeighborhoodId),
    [activeNeighborhoods, selectedNeighborhoodId]
  );

  const subtotal = useMemo(
    () => items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
    [items]
  );

  const deliveryFee =
    deliveryType === 'delivery' ? selectedNeighborhood?.fee ?? 0 : 0;
  const total = subtotal + deliveryFee;

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) return;

    if (customerName.trim().length < 2) {
      onNotify('Informe seu nome', 'Digite seu nome para identificação do pedido.', 'error');
      return;
    }
    if (customerPhone.replace(/\D/g, '').length < 8) {
      onNotify('Telefone inválido', 'Informe um número de WhatsApp ou telefone válido.', 'error');
      return;
    }
    if (deliveryType === 'delivery') {
      if (!selectedNeighborhood) {
        onNotify('Selecione o bairro', 'Escolha seu bairro ou condomínio para calcular a entrega.', 'error');
        return;
      }
      if (!addressStreet.trim() || !addressNumber.trim()) {
        onNotify('Endereço incompleto', 'Informe quadra/rua e número/lote.', 'error');
        return;
      }
    }

    setSubmitting(true);
    try {
      const orderNumber = `CROC-${Math.floor(1000 + Math.random() * 9000)}`;
      const parsedChange =
        paymentMethod === 'Dinheiro' && changeFor.trim()
          ? Number(changeFor.replace(',', '.'))
          : null;

      const created = await createOrderInFirestore({
        orderNumber,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        deliveryType,
        neighborhoodId: deliveryType === 'delivery' ? selectedNeighborhood?.id || '' : '',
        neighborhoodName: deliveryType === 'delivery' ? selectedNeighborhood?.name || '' : 'Retirada no Balcão',
        addressStreet: deliveryType === 'delivery' ? addressStreet.trim() : settings.address,
        addressNumber: deliveryType === 'delivery' ? addressNumber.trim() : '34',
        addressComplement: deliveryType === 'delivery' ? addressComplement.trim() : '',
        paymentMethod,
        changeFor: parsedChange && !Number.isNaN(parsedChange) ? parsedChange : null,
        items: items.map((item) => ({
          type: item.type,
          title: item.title,
          subtitle: item.subtitle,
          unitPrice: item.unitPrice,
          quantity: item.quantity,
          totalPrice: item.unitPrice * item.quantity,
          notes: item.notes || '',
        })),
        subtotal,
        deliveryFee,
        total,
        notes: orderNotes.trim(),
        status: 'pending',
      });

      prependLocalAdminOrder(created);

      fetch('/api/orders/mirror', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order: created }),
      }).catch(() => {});

      setCompletedOrder(created);
      onClearCart();
      setStep('success');
      onNotify('Pedido enviado com sucesso!', `Número ${created.orderNumber}`, 'success');
    } catch (error) {
      console.error(error);
      onNotify(
        'Não foi possível registrar no servidor',
        'Verifique sua conexão ou tente novamente.',
        'error'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const resetAndClose = () => {
    setStep('cart');
    setCompletedOrder(null);
    onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-sm">
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="flex h-full w-full max-w-md flex-col border-l border-[#2E2824] bg-[#161311] text-[#F5F2EE] shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[#2A2420] bg-[#1D1916] px-5 py-4">
              <div className="flex items-center gap-2.5">
                <ShoppingBag className="h-5 w-5 text-[#FF6B00]" />
                <h2 className="font-display text-lg font-bold text-white">
                  {step === 'cart'
                    ? 'Sua Sacola'
                    : step === 'checkout'
                    ? 'Finalizar Pedido'
                    : 'Pedido Confirmado'}
                </h2>
              </div>
              <button
                type="button"
                onClick={resetAndClose}
                className="rounded-lg p-2 text-[#A89F97] transition-colors hover:bg-[#2A2420] hover:text-white"
                aria-label="Fechar sacola"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5">
              {step === 'cart' && (
                <>
                  {items.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-16 text-center">
                      <ShoppingBag className="h-12 w-12 text-[#4D433C]" />
                      <p className="mt-4 font-display text-base font-bold text-white">
                        Sua sacola está vazia
                      </p>
                      <p className="mt-1 text-sm text-[#A89F97]">
                        Escolha uma pizza inteira, meio a meio ou bebida no cardápio.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {items.map((item) => (
                        <div
                          key={item.id}
                          className="rounded-xl border border-[#2A2420] bg-[#1C1816] p-3.5"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <h3 className="font-display text-sm font-bold text-white">
                                {item.title}
                              </h3>
                              {item.subtitle && (
                                <p className="mt-1 text-xs text-[#A89F97]">
                                  {item.subtitle}
                                </p>
                              )}
                              {item.notes && (
                                <p className="mt-1 text-xs italic text-[#D97706]">
                                  Obs: {item.notes}
                                </p>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => onRemoveItem(item.id)}
                              className="rounded-md p-1 text-[#8E847B] transition-colors hover:text-[#DC2626]"
                              aria-label="Remover item"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>

                          <div className="mt-3 flex items-center justify-between border-t border-[#28221E] pt-2.5">
                            <div className="flex items-center rounded-lg border border-[#342D28] bg-[#14110F]">
                              <button
                                type="button"
                                onClick={() => onUpdateQty(item.id, -1)}
                                className="p-1.5 text-[#C8BEB6] hover:text-white"
                                aria-label="Diminuir"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <span className="w-7 text-center font-mono text-xs font-bold tabular-nums">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => onUpdateQty(item.id, 1)}
                                className="p-1.5 text-[#C8BEB6] hover:text-white"
                                aria-label="Aumentar"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            <span className="font-mono text-sm font-bold text-[#FF6B00] tabular-nums">
                              {formatBRL(item.unitPrice * item.quantity)}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}

              {step === 'checkout' && (
                <form id="checkout-form" onSubmit={handleSubmitOrder} className="space-y-4">
                  {/* Delivery vs Pickup */}
                  <div className="grid grid-cols-2 gap-2 rounded-lg bg-[#1A1715] p-1 border border-[#2E2824]">
                    <button
                      type="button"
                      onClick={() => setDeliveryType('delivery')}
                      className={`rounded-md py-2 text-xs font-semibold transition-colors ${
                        deliveryType === 'delivery'
                          ? 'bg-[#FF6B00] text-white'
                          : 'text-[#A89F97] hover:text-white'
                      }`}
                    >
                      Entrega (Delivery)
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeliveryType('pickup')}
                      className={`rounded-md py-2 text-xs font-semibold transition-colors ${
                        deliveryType === 'pickup'
                          ? 'bg-[#FF6B00] text-white'
                          : 'text-[#A89F97] hover:text-white'
                      }`}
                    >
                      Retirar na Loja
                    </button>
                  </div>

                  {/* Customer Info */}
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#D4CBC4]">
                        Seu Nome *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={100}
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="Nome completo"
                        className="mt-1 w-full rounded-lg border border-[#2E2824] bg-[#1C1816] px-3 py-2 text-sm text-white placeholder-[#7A7068] focus:border-[#FF6B00] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#D4CBC4]">
                        WhatsApp / Telefone *
                      </label>
                      <input
                        type="tel"
                        required
                        maxLength={30}
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        placeholder="(61) 99999-9999"
                        className="mt-1 w-full rounded-lg border border-[#2E2824] bg-[#1C1816] px-3 py-2 text-sm text-white placeholder-[#7A7068] focus:border-[#FF6B00] focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Delivery Address */}
                  {deliveryType === 'delivery' ? (
                    <div className="space-y-3 border-t border-[#2A2420] pt-3">
                      <div>
                        <label className="block text-xs font-semibold text-[#D4CBC4]">
                          Bairro / Condomínio (Taxa Dinâmica) *
                        </label>
                        <select
                          required
                          value={selectedNeighborhoodId}
                          onChange={(e) => setSelectedNeighborhoodId(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-[#2E2824] bg-[#1C1816] px-3 py-2.5 text-sm text-white focus:border-[#FF6B00] focus:outline-none"
                        >
                          <option value="">Selecione seu bairro...</option>
                          {activeNeighborhoods.map((nb) => (
                            <option key={nb.id} value={nb.id}>
                              {nb.name} — {formatBRL(nb.fee)}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <div className="col-span-2">
                          <label className="block text-xs font-semibold text-[#D4CBC4]">
                            Quadra / Rua *
                          </label>
                          <input
                            type="text"
                            required
                            maxLength={200}
                            value={addressStreet}
                            onChange={(e) => setAddressStreet(e.target.value)}
                            placeholder="Quadra 10 Conj. D"
                            className="mt-1 w-full rounded-lg border border-[#2E2824] bg-[#1C1816] px-3 py-2 text-sm text-white placeholder-[#7A7068] focus:border-[#FF6B00] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#D4CBC4]">
                            Número *
                          </label>
                          <input
                            type="text"
                            required
                            maxLength={30}
                            value={addressNumber}
                            onChange={(e) => setAddressNumber(e.target.value)}
                            placeholder="34"
                            className="mt-1 w-full rounded-lg border border-[#2E2824] bg-[#1C1816] px-3 py-2 text-sm text-white placeholder-[#7A7068] focus:border-[#FF6B00] focus:outline-none"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[#D4CBC4]">
                          Complemento / Ponto de referência
                        </label>
                        <input
                          type="text"
                          maxLength={120}
                          value={addressComplement}
                          onChange={(e) => setAddressComplement(e.target.value)}
                          placeholder="Casa, bloco, apto ou portão"
                          className="mt-1 w-full rounded-lg border border-[#2E2824] bg-[#1C1816] px-3 py-2 text-sm text-white placeholder-[#7A7068] focus:border-[#FF6B00] focus:outline-none"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-lg border border-[#2E2824] bg-[#1C1816] p-3 text-xs text-[#C8BEB6]">
                      <p className="flex items-center gap-1.5 font-semibold text-white">
                        <MapPin className="h-4 w-4 text-[#FF6B00]" />
                        Retirada no Balcão (Taxa zero)
                      </p>
                      <p className="mt-1">{settings.address}</p>
                      <p className="mt-1 text-[#A89F97]">
                        Tempo médio: {settings.avgPickupMinutes} min
                      </p>
                    </div>
                  )}

                  {/* Payment Method */}
                  <div className="space-y-2 border-t border-[#2A2420] pt-3">
                    <label className="block text-xs font-semibold text-[#D4CBC4]">
                      Forma de Pagamento
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {settings.acceptedPaymentMethods.map((method) => (
                        <button
                          key={method}
                          type="button"
                          onClick={() => setPaymentMethod(method)}
                          className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                            paymentMethod === method
                              ? 'border-[#FF6B00] bg-[#FF6B00]/15 text-white'
                              : 'border-[#2E2824] bg-[#1C1816] text-[#A89F97] hover:text-white'
                          }`}
                        >
                          {method}
                        </button>
                      ))}
                    </div>

                    {paymentMethod === 'Dinheiro' && (
                      <div className="mt-2">
                        <label className="block text-xs font-semibold text-[#D4CBC4]">
                          Troco para quanto? (opcional)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={changeFor}
                          onChange={(e) => setChangeFor(e.target.value)}
                          placeholder="Ex.: 100.00"
                          className="mt-1 w-full rounded-lg border border-[#2E2824] bg-[#1C1816] px-3 py-2 text-sm text-white placeholder-[#7A7068] focus:border-[#FF6B00] focus:outline-none"
                        />
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#D4CBC4]">
                      Observações Gerais
                    </label>
                    <textarea
                      rows={2}
                      maxLength={350}
                      value={orderNotes}
                      onChange={(e) => setOrderNotes(e.target.value)}
                      placeholder="Instruções de entrega ou observações..."
                      className="mt-1 w-full rounded-lg border border-[#2E2824] bg-[#1C1816] p-2.5 text-sm text-white placeholder-[#7A7068] focus:border-[#FF6B00] focus:outline-none"
                    />
                  </div>
                </form>
              )}

              {step === 'success' && completedOrder && (
                <div className="space-y-5 py-4 text-center">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
                    <CheckCircle2 className="h-8 w-8" />
                  </div>
                  <div>
                    <p className="font-mono text-sm font-bold text-[#FF6B00]">
                      Pedido {completedOrder.orderNumber}
                    </p>
                    <h3 className="mt-1 font-display text-xl font-bold text-white">
                      Pedido recebido!
                    </h3>
                    <p className="mt-2 text-sm text-[#C8BEB6]">
                      {settings.autoConfirmationMessage}
                    </p>
                  </div>

                  <div className="rounded-xl border border-[#2E2824] bg-[#1C1816] p-4 text-left text-xs space-y-2">
                    <div className="flex justify-between">
                      <span className="text-[#A89F97]">Cliente</span>
                      <span className="font-semibold text-white">{completedOrder.customerName}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#A89F97]">Pagamento</span>
                      <span className="font-semibold text-white">{completedOrder.paymentMethod}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#A89F97]">Total</span>
                      <span className="font-mono font-bold text-[#FF6B00] tabular-nums">
                        {formatBRL(completedOrder.total)}
                      </span>
                    </div>
                  </div>

                  {settings.whatsappActive && settings.whatsappNumber && (
                    <a
                      href={buildWhatsAppOrderLink(completedOrder, settings.whatsappNumber)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-emerald-700"
                    >
                      <MessageCircle className="h-4 w-4" />
                      Enviar Resumo no WhatsApp
                    </a>
                  )}
                </div>
              )}
            </div>

            {/* Footer */}
            {step !== 'success' && items.length > 0 && (
              <div className="border-t border-[#2A2420] bg-[#1D1916] px-5 py-4 space-y-3">
                <div className="space-y-1 text-xs">
                  <div className="flex justify-between text-[#A89F97]">
                    <span>Subtotal</span>
                    <span className="font-mono tabular-nums">{formatBRL(subtotal)}</span>
                  </div>
                  {step === 'checkout' && (
                    <div className="flex justify-between text-[#A89F97]">
                      <span>Taxa de entrega</span>
                      <span className="font-mono tabular-nums">
                        {deliveryType === 'pickup'
                          ? 'Grátis'
                          : selectedNeighborhood
                          ? formatBRL(deliveryFee)
                          : 'Selecione o bairro'}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between pt-1 text-base font-bold text-white">
                    <span>Total</span>
                    <span className="font-mono text-[#FF6B00] tabular-nums">
                      {formatBRL(step === 'checkout' ? total : subtotal)}
                    </span>
                  </div>
                </div>

                {step === 'cart' ? (
                  <button
                    type="button"
                    onClick={() => setStep('checkout')}
                    className="w-full rounded-lg bg-[#FF6B00] py-3 text-sm font-bold text-white transition-colors hover:bg-[#e86100]"
                  >
                    Continuar para Entrega e Pagamento
                  </button>
                ) : (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setStep('cart')}
                      className="rounded-lg border border-[#342D28] bg-[#241F1C] px-4 py-3 text-sm font-semibold text-white hover:bg-[#2F2824]"
                    >
                      Voltar
                    </button>
                    <button
                      type="submit"
                      form="checkout-form"
                      disabled={submitting}
                      className="flex-1 rounded-lg bg-[#FF6B00] py-3 text-sm font-bold text-white transition-colors hover:bg-[#e86100] disabled:opacity-60"
                    >
                      {submitting ? 'Enviando...' : 'Finalizar Pedido'}
                    </button>
                  </div>
                )}
              </div>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
};
