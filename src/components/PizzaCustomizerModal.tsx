import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronLeft, ChevronRight, Minus, Plus, Search, X } from 'lucide-react';
import { formatBRL } from '@/src/lib/format';
import type { CartItem, Product } from '@/src/types/store';

interface PizzaCustomizerModalProps {
  isOpen: boolean;
  initialMode: 'inteira' | 'meio_a_meio';
  preselectedFlavor?: Product | null;
  crusts: Product[];
  flavors: Product[];
  toppings: Product[];
  onClose: () => void;
  onAddToCart: (item: CartItem) => void;
}

export const PizzaCustomizerModal: React.FC<PizzaCustomizerModalProps> = ({
  isOpen,
  initialMode,
  preselectedFlavor,
  crusts,
  flavors,
  toppings,
  onClose,
  onAddToCart,
}) => {
  const [mode, setMode] = useState<'inteira' | 'meio_a_meio'>(initialMode);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedCrustId, setSelectedCrustId] = useState<string>('');
  const [selectedFlavorIds, setSelectedFlavorIds] = useState<string[]>([]);
  const [selectedToppingIds, setSelectedToppingIds] = useState<string[]>([]);
  const [flavorSearch, setFlavorSearch] = useState('');
  const [notes, setNotes] = useState('');
  const [quantity, setQuantity] = useState(1);

  const activeCrusts = useMemo(() => crusts.filter((c) => c.active), [crusts]);
  const activeFlavors = useMemo(() => flavors.filter((f) => f.active), [flavors]);
  const activeToppings = useMemo(() => toppings.filter((t) => t.active), [toppings]);

  useEffect(() => {
    if (!isOpen) return;
    setMode(initialMode);
    setStep(1);
    setSelectedCrustId('');
    setSelectedFlavorIds(preselectedFlavor ? [preselectedFlavor.id] : []);
    setSelectedToppingIds([]);
    setFlavorSearch('');
    setNotes('');
    setQuantity(1);
  }, [isOpen, initialMode, preselectedFlavor]);

  const selectedCrust = useMemo(
    () => activeCrusts.find((c) => c.id === selectedCrustId),
    [activeCrusts, selectedCrustId]
  );

  const selectedFlavors = useMemo(
    () =>
      selectedFlavorIds
        .map((id) => activeFlavors.find((f) => f.id === id))
        .filter((f): f is Product => Boolean(f)),
    [activeFlavors, selectedFlavorIds]
  );

  const selectedToppings = useMemo(
    () =>
      selectedToppingIds
        .map((id) => activeToppings.find((t) => t.id === id))
        .filter((t): t is Product => Boolean(t)),
    [activeToppings, selectedToppingIds]
  );

  const filteredFlavors = useMemo(() => {
    const q = flavorSearch.trim().toLowerCase();
    if (!q) return activeFlavors;
    return activeFlavors.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        (f.description || '').toLowerCase().includes(q)
    );
  }, [activeFlavors, flavorSearch]);

  const basePizzaPrice = useMemo(() => {
    if (selectedFlavors.length === 0) return 0;
    return Math.max(...selectedFlavors.map((f) => f.price));
  }, [selectedFlavors]);

  const toppingsTotal = useMemo(
    () => selectedToppings.reduce((sum, t) => sum + t.price, 0),
    [selectedToppings]
  );

  const unitPrice = basePizzaPrice + (selectedCrust?.price ?? 0) + toppingsTotal;
  const totalPrice = unitPrice * quantity;

  const requiredFlavorCount = mode === 'inteira' ? 1 : 2;
  const canProceedFromStep1 = Boolean(selectedCrust);
  const canProceedFromStep2 = selectedFlavors.length === requiredFlavorCount;

  const handleToggleFlavor = (flavorId: string) => {
    if (mode === 'inteira') {
      setSelectedFlavorIds([flavorId]);
      return;
    }
    setSelectedFlavorIds((prev) => {
      if (prev.includes(flavorId)) {
        return prev.filter((id) => id !== flavorId);
      }
      if (prev.length >= 2) {
        return [prev[1], flavorId];
      }
      return [...prev, flavorId];
    });
  };

  const handleToggleTopping = (toppingId: string) => {
    setSelectedToppingIds((prev) =>
      prev.includes(toppingId)
        ? prev.filter((id) => id !== toppingId)
        : [...prev, toppingId]
    );
  };

  const handleConfirm = () => {
    if (!selectedCrust || selectedFlavors.length !== requiredFlavorCount) return;

    const title =
      mode === 'inteira'
        ? `Pizza ${selectedFlavors[0].name}`
        : `Meio a Meio: ${selectedFlavors[0].name} / ${selectedFlavors[1].name}`;

    const subtitleParts = [selectedCrust.name];
    if (selectedToppings.length > 0) {
      subtitleParts.push(
        `Adicionais: ${selectedToppings.map((t) => t.name).join(', ')}`
      );
    }

    onAddToCart({
      id: `pizza_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      type: 'pizza',
      title,
      subtitle: subtitleParts.join(' · '),
      unitPrice,
      quantity,
      notes: notes.trim() || undefined,
      imageUrl: selectedFlavors[0].imageUrl,
      pizzaDetails: {
        mode,
        crustId: selectedCrust.id,
        crustName: selectedCrust.name,
        crustPrice: selectedCrust.price,
        flavors: selectedFlavors.map((f) => ({
          id: f.id,
          name: f.name,
          price: f.price,
        })),
        toppings: selectedToppings.map((t) => ({
          id: t.id,
          name: t.name,
          price: t.price,
        })),
      },
    });
    onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 backdrop-blur-sm sm:items-center sm:p-4">
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            transition={{ duration: 0.2 }}
            className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-[#322B26] bg-[#161311] text-[#F5F2EE] shadow-2xl sm:rounded-2xl"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-[#2A2420] bg-[#1D1916] px-5 py-4">
              <div>
                <h2 className="font-display text-lg font-bold text-white sm:text-xl">
                  {mode === 'inteira' ? 'Montar Pizza Inteira' : 'Montar Pizza Meio a Meio'}
                </h2>
                <p className="text-xs text-[#A89F97]">
                  Etapa {step} de 3 ·{' '}
                  {step === 1
                    ? 'Escolha da Borda (obrigatório)'
                    : step === 2
                    ? mode === 'inteira'
                      ? 'Escolha 1 Sabor (obrigatório)'
                      : 'Escolha 2 Sabores (obrigatório)'
                    : 'Complementos e Observações (opcional)'}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-2 text-[#A89F97] transition-colors hover:bg-[#2A2420] hover:text-white"
                aria-label="Fechar modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Mode Switcher + Stepper Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2A2420] bg-[#1A1715] px-5 py-3">
              <div className="flex items-center gap-1 rounded-lg bg-[#12100E] p-1 border border-[#2A2420]">
                <button
                  type="button"
                  onClick={() => {
                    setMode('inteira');
                    setSelectedFlavorIds((prev) => prev.slice(0, 1));
                  }}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    mode === 'inteira'
                      ? 'bg-[#FF6B00] text-white'
                      : 'text-[#A89F97] hover:text-white'
                  }`}
                >
                  Inteira (1 sabor)
                </button>
                <button
                  type="button"
                  onClick={() => setMode('meio_a_meio')}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    mode === 'meio_a_meio'
                      ? 'bg-[#FF6B00] text-white'
                      : 'text-[#A89F97] hover:text-white'
                  }`}
                >
                  Meio a Meio (2 sabores)
                </button>
              </div>

              <div className="flex items-center gap-1.5 text-xs font-medium">
                {([1, 2, 3] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      if (s === 1) setStep(1);
                      if (s === 2 && canProceedFromStep1) setStep(2);
                      if (s === 3 && canProceedFromStep1 && canProceedFromStep2) setStep(3);
                    }}
                    className={`rounded-md px-2.5 py-1 transition-colors ${
                      step === s
                        ? 'bg-[#352D28] text-[#FF6B00] font-bold'
                        : 'text-[#8F857D] hover:text-white'
                    }`}
                  >
                    {s}. {s === 1 ? 'Borda' : s === 2 ? 'Sabores' : 'Adicionais'}
                  </button>
                ))}
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5">
              {step === 1 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-base font-bold text-white">
                      1. Escolha a Borda
                    </h3>
                    <span className="text-xs font-medium text-[#FF6B00]">
                      Obrigatório
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-3">
                    {activeCrusts.map((crust) => {
                      const active = selectedCrustId === crust.id;
                      return (
                        <button
                          key={crust.id}
                          type="button"
                          onClick={() => setSelectedCrustId(crust.id)}
                          className={`flex items-center justify-between rounded-xl border p-4 text-left transition-colors ${
                            active
                              ? 'border-[#FF6B00] bg-[#FF6B00]/10'
                              : 'border-[#2E2824] bg-[#1C1816] hover:border-[#4A4039]'
                          }`}
                        >
                          <div>
                            <p className="font-display text-sm font-bold text-white sm:text-base">
                              {crust.name}
                            </p>
                            {crust.description && (
                              <p className="mt-0.5 text-xs text-[#A89F97]">
                                {crust.description}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <span className="font-mono text-sm font-bold text-[#FF6B00] tabular-nums">
                              {crust.price === 0 ? 'Grátis' : `+ ${formatBRL(crust.price)}`}
                            </span>
                            <div
                              className={`flex h-5 w-5 items-center justify-center rounded-full border ${
                                active
                                  ? 'border-[#FF6B00] bg-[#FF6B00] text-white'
                                  : 'border-[#4D443D]'
                              }`}
                            >
                              {active && <Check className="h-3.5 w-3.5" />}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display text-base font-bold text-white">
                        2. {mode === 'inteira' ? 'Escolha 1 Sabor' : 'Escolha 2 Sabores'}
                      </h3>
                      <p className="text-xs text-[#A89F97]">
                        {mode === 'meio_a_meio'
                          ? `Selecionados: ${selectedFlavors.length}/2 (prevalece o valor do sabor de maior preço)`
                          : `Selecionado: ${selectedFlavors.length}/1`}
                      </p>
                    </div>
                    <span className="text-xs font-medium text-[#FF6B00]">
                      Obrigatório
                    </span>
                  </div>

                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9B9188]" />
                    <input
                      type="search"
                      value={flavorSearch}
                      onChange={(e) => setFlavorSearch(e.target.value)}
                      placeholder="Filtrar sabores ou ingredientes..."
                      className="w-full rounded-lg border border-[#2E2824] bg-[#1C1816] py-2.5 pl-9 pr-3 text-sm text-white placeholder-[#8A8077] focus:border-[#FF6B00] focus:outline-none"
                    />
                  </div>

                  <div className="space-y-2.5">
                    {filteredFlavors.map((flavor) => {
                      const index = selectedFlavorIds.indexOf(flavor.id);
                      const isSelected = index !== -1;
                      return (
                        <button
                          key={flavor.id}
                          type="button"
                          onClick={() => handleToggleFlavor(flavor.id)}
                          className={`flex w-full items-start justify-between gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                            isSelected
                              ? 'border-[#FF6B00] bg-[#FF6B00]/10'
                              : 'border-[#2E2824] bg-[#1C1816] hover:border-[#4A4039]'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="font-display text-sm font-bold text-white">
                                {flavor.name}
                              </span>
                              {isSelected && mode === 'meio_a_meio' && (
                                <span className="text-xs font-semibold text-[#FF6B00]">
                                  1/2 ({index + 1}º sabor)
                                </span>
                              )}
                            </div>
                            {flavor.description && (
                              <p className="mt-1 text-xs leading-relaxed text-[#A89F97]">
                                {flavor.description}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <span className="font-mono text-sm font-bold text-[#FF6B00] tabular-nums">
                              {formatBRL(flavor.price)}
                            </span>
                            <div
                              className={`flex h-5 w-5 items-center justify-center rounded-md border ${
                                isSelected
                                  ? 'border-[#FF6B00] bg-[#FF6B00] text-white'
                                  : 'border-[#4D443D]'
                              }`}
                            >
                              {isSelected && <Check className="h-3.5 w-3.5" />}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {step === 3 && (
                <div className="space-y-6">
                  <div>
                    <div className="flex items-center justify-between">
                      <h3 className="font-display text-base font-bold text-white">
                        3. Complementos / Adicionais
                      </h3>
                      <span className="text-xs text-[#A89F97]">Opcional</span>
                    </div>
                    <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {activeToppings.map((topping) => {
                        const checked = selectedToppingIds.includes(topping.id);
                        return (
                          <button
                            key={topping.id}
                            type="button"
                            onClick={() => handleToggleTopping(topping.id)}
                            className={`flex items-center justify-between rounded-lg border px-3 py-2.5 text-left transition-colors ${
                              checked
                                ? 'border-[#FF6B00] bg-[#FF6B00]/10'
                                : 'border-[#2E2824] bg-[#1C1816] hover:border-[#4A4039]'
                            }`}
                          >
                            <span className="text-xs font-medium text-white">
                              {topping.name}
                            </span>
                            <span className="font-mono text-xs font-semibold text-[#FF6B00] tabular-nums">
                              + {formatBRL(topping.price)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="pizza-notes"
                      className="block text-sm font-semibold text-white"
                    >
                      Observações para a cozinha
                    </label>
                    <textarea
                      id="pizza-notes"
                      rows={2}
                      maxLength={250}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Ex.: tirar cebola, cortar em 8 fatias, bem assada..."
                      className="mt-2 w-full rounded-lg border border-[#2E2824] bg-[#1C1816] p-3 text-sm text-white placeholder-[#8A8077] focus:border-[#FF6B00] focus:outline-none"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="flex flex-col gap-3 border-t border-[#2A2420] bg-[#1D1916] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center justify-between gap-4 sm:justify-start">
                <div className="flex items-center rounded-lg border border-[#342D28] bg-[#14110F]">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="p-2 text-[#C8BEB6] hover:text-white"
                    aria-label="Diminuir quantidade"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="w-8 text-center font-mono text-sm font-bold tabular-nums">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                    className="p-2 text-[#C8BEB6] hover:text-white"
                    aria-label="Aumentar quantidade"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>

                <div>
                  <p className="text-[11px] text-[#A89F97]">Total do item</p>
                  <p className="font-mono text-lg font-bold text-[#FF6B00] tabular-nums">
                    {formatBRL(totalPrice)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {step > 1 && (
                  <button
                    type="button"
                    onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#342D28] bg-[#241F1C] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#2F2824]"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Voltar
                  </button>
                )}

                {step === 1 && (
                  <button
                    type="button"
                    disabled={!canProceedFromStep1}
                    onClick={() => setStep(2)}
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-[#FF6B00] px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#e86100] disabled:cursor-not-allowed disabled:bg-[#3A322D] disabled:text-[#8E847B] sm:flex-initial"
                  >
                    Escolher Sabor
                    <ChevronRight className="h-4 w-4" />
                  </button>
                )}

                {step === 2 && (
                  <button
                    type="button"
                    disabled={!canProceedFromStep2}
                    onClick={() => setStep(3)}
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-[#FF6B00] px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#e86100] disabled:cursor-not-allowed disabled:bg-[#3A322D] disabled:text-[#8E847B] sm:flex-initial"
                  >
                    Complementos
                    <ChevronRight className="h-4 w-4" />
                  </button>
                )}

                {step === 3 && (
                  <button
                    type="button"
                    disabled={!canProceedFromStep1 || !canProceedFromStep2}
                    onClick={handleConfirm}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#FF6B00] px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#e86100] disabled:cursor-not-allowed disabled:bg-[#3A322D] sm:flex-initial"
                  >
                    Adicionar à Sacola
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
