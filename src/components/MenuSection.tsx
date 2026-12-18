import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Plus, Search } from 'lucide-react';
import { LOCAL_FALLBACK_IMAGES, PIZZA_MODE_IMAGES } from '@/src/data/seedData';
import { formatBRL } from '@/src/lib/format';
import type { Product, StoreSettings } from '@/src/types/store';
import { ResilientImage } from './ResilientImage';

interface MenuSectionProps {
  settings: StoreSettings;
  flavors: Product[];
  beverages: Product[];
  loading: boolean;
  onOpenPizzaModal: (mode: 'inteira' | 'meio_a_meio', preselectedFlavor?: Product) => void;
  onAddBeverage: (beverage: Product) => void;
}

export const MenuSection: React.FC<MenuSectionProps> = ({
  settings,
  flavors,
  beverages,
  loading,
  onOpenPizzaModal,
  onAddBeverage,
}) => {
  const [activeTab, setActiveTab] = useState<'all' | 'pizzas' | 'beverages'>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [flavorSubfilter, setFlavorSubfilter] = useState<string>('Todos');

  const activeFlavors = useMemo(
    () => flavors.filter((f) => f.active),
    [flavors]
  );

  const activeBeverages = useMemo(
    () => beverages.filter((b) => b.active),
    [beverages]
  );

  const minPizzaPrice = useMemo(() => {
    if (activeFlavors.length === 0) return 56;
    return Math.min(...activeFlavors.map((f) => f.price));
  }, [activeFlavors]);

  const subcategories = useMemo(() => {
    const set = new Set<string>();
    activeFlavors.forEach((f) => {
      if (f.subcategory) set.add(f.subcategory);
    });
    return ['Todos', ...Array.from(set)];
  }, [activeFlavors]);

  const filteredFlavors = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return activeFlavors.filter((item) => {
      const matchesSub =
        flavorSubfilter === 'Todos' || item.subcategory === flavorSubfilter;
      const matchesQuery =
        !q ||
        item.name.toLowerCase().includes(q) ||
        (item.description || '').toLowerCase().includes(q);
      return matchesSub && matchesQuery;
    });
  }, [activeFlavors, flavorSubfilter, searchTerm]);

  const filteredBeverages = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return activeBeverages.filter(
      (item) =>
        !q ||
        item.name.toLowerCase().includes(q) ||
        (item.description || '').toLowerCase().includes(q)
    );
  }, [activeBeverages, searchTerm]);

  return (
    <section id="cardapio" className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      {/* Category & Search Toolbar */}
      <div className="flex flex-col gap-4 border-b border-[#2A2420] pb-6 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-1.5 self-start rounded-lg bg-[#1A1715] p-1 border border-[#2E2824]">
          <button
            type="button"
            onClick={() => setActiveTab('all')}
            className={`rounded-md px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 sm:text-sm ${
              activeTab === 'all'
                ? 'bg-[#FF6B00] text-white'
                : 'text-[#C8BEB6] hover:text-white'
            }`}
          >
            Cardápio Completo
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('pizzas')}
            className={`rounded-md px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 sm:text-sm ${
              activeTab === 'pizzas'
                ? 'bg-[#FF6B00] text-white'
                : 'text-[#C8BEB6] hover:text-white'
            }`}
          >
            Pizzas ({activeFlavors.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('beverages')}
            className={`rounded-md px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 sm:text-sm ${
              activeTab === 'beverages'
                ? 'bg-[#FF6B00] text-white'
                : 'text-[#C8BEB6] hover:text-white'
            }`}
          >
            Bebidas ({activeBeverages.length})
          </button>
        </div>

        <div className="relative w-full md:w-80">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9B9188]" />
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar sabor ou ingrediente..."
            className="w-full rounded-lg border border-[#2E2824] bg-[#1A1715] py-2.5 pl-9 pr-3 text-sm text-[#F5F2EE] placeholder-[#8A8077] focus:border-[#FF6B00] focus:outline-none"
          />
        </div>
      </div>

      {/* PIZZAS SECTION */}
      {(activeTab === 'all' || activeTab === 'pizzas') && (
        <div id="pizzas" className="mt-8">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="font-display text-2xl font-bold text-white sm:text-3xl">
                Pizzas Artesanais
              </h2>
              <p className="mt-1 text-sm text-[#A89F97]">
                Escolha entre pizza inteira ou meio a meio com borda recheada opcional.
              </p>
            </div>
          </div>

          {/* Primary Format Cards: PIZZAS INTEIRAS & PIZZAS MEIO A MEIO */}
          <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
            <motion.div
              whileHover={{ y: -2 }}
              transition={{ duration: 0.16 }}
              onClick={() => onOpenPizzaModal('inteira')}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') onOpenPizzaModal('inteira');
              }}
              className="group cursor-pointer overflow-hidden rounded-xl border border-[#2E2824] bg-[#1A1715] transition-colors hover:border-[#FF6B00]/60"
            >
              <div className="aspect-[16/10] w-full overflow-hidden bg-[#241F1B]">
                <ResilientImage
                  src={PIZZA_MODE_IMAGES.inteira}
                  fallbackSrc={LOCAL_FALLBACK_IMAGES.pizzaInteira}
                  alt="PIZZAS INTEIRAS"
                  loading="eager"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
              </div>
              <div className="flex items-center justify-between gap-4 p-5">
                <div>
                  <p className="text-xs font-medium text-[#A89F97]">
                    8 fatias · 1 sabor completo
                  </p>
                  <h3 className="mt-1 font-display text-xl font-bold text-white">
                    PIZZAS INTEIRAS
                  </h3>
                  <p className="mt-1 font-mono text-sm font-semibold text-[#FF6B00] tabular-nums">
                    A partir de {formatBRL(minPizzaPrice)}
                  </p>
                </div>
                <span
                  className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2.5 text-xs font-bold text-white whitespace-nowrap shrink-0"
                  style={{ backgroundColor: settings.primaryColor || '#FF6B00' }}
                >
                  <Plus className="h-4 w-4" />
                  Montar Inteira
                </span>
              </div>
            </motion.div>

            <motion.div
              whileHover={{ y: -2 }}
              transition={{ duration: 0.16 }}
              onClick={() => onOpenPizzaModal('meio_a_meio')}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') onOpenPizzaModal('meio_a_meio');
              }}
              className="group cursor-pointer overflow-hidden rounded-xl border border-[#2E2824] bg-[#1A1715] transition-colors hover:border-[#FF6B00]/60"
            >
              <div className="aspect-[16/10] w-full overflow-hidden bg-[#241F1B]">
                <ResilientImage
                  src={PIZZA_MODE_IMAGES.meio_a_meio}
                  fallbackSrc={LOCAL_FALLBACK_IMAGES.pizzaMeioAMeio}
                  alt="PIZZAS MEIO A MEIO"
                  loading="eager"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
              </div>
              <div className="flex items-center justify-between gap-4 p-5">
                <div>
                  <p className="text-xs font-medium text-[#A89F97]">
                    8 fatias · Combine 2 sabores
                  </p>
                  <h3 className="mt-1 font-display text-xl font-bold text-white">
                    PIZZAS MEIO A MEIO
                  </h3>
                  <p className="mt-1 font-mono text-sm font-semibold text-[#FF6B00] tabular-nums">
                    A partir de {formatBRL(minPizzaPrice)}
                  </p>
                </div>
                <span
                  className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2.5 text-xs font-bold text-white whitespace-nowrap shrink-0"
                  style={{ backgroundColor: settings.primaryColor || '#FF6B00' }}
                >
                  <Plus className="h-4 w-4" />
                  Montar 2 Sabores
                </span>
              </div>
            </motion.div>
          </div>

          {/* Subcategory filter bar for the 40 flavors */}
          <div className="mt-10 flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-display text-lg font-bold text-white sm:text-xl">
              Todos os Sabores ({filteredFlavors.length})
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {subcategories.map((sub) => (
                <button
                  key={sub}
                  type="button"
                  onClick={() => setFlavorSubfilter(sub)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    flavorSubfilter === sub
                      ? 'bg-[#352D28] text-white border border-[#FF6B00]/60'
                      : 'bg-[#1A1715] text-[#A89F97] border border-[#2A2420] hover:text-white'
                  }`}
                >
                  {sub}
                </button>
              ))}
            </div>
          </div>

          {/* Complete Flavor List (No pagination — all loaded at once with lazy images) */}
          {loading ? (
            <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="h-36 animate-pulse rounded-xl border border-[#2A2420] bg-[#1A1715]"
                />
              ))}
            </div>
          ) : filteredFlavors.length === 0 ? (
            <div className="mt-6 rounded-xl border border-[#2A2420] bg-[#1A1715] p-8 text-center">
              <p className="text-sm text-[#A89F97]">
                Nenhum sabor encontrado para &ldquo;{searchTerm}&rdquo;.
              </p>
            </div>
          ) : (
            <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredFlavors.map((flavor) => (
                <article
                  key={flavor.id}
                  className="flex flex-col justify-between rounded-xl border border-[#2A2420] bg-[#1A1715] p-4 transition-colors hover:border-[#4B3F37]"
                >
                  <div className="flex gap-3.5">
                    <div className="h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-[#241F1B]">
                      <ResilientImage
                        src={flavor.imageUrl}
                        fallbackSrc={LOCAL_FALLBACK_IMAGES.pizzaInteira}
                        alt={flavor.name}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      {flavor.subcategory && (
                        <p className="text-[11px] font-medium text-[#A89F97]">
                          {flavor.subcategory}
                        </p>
                      )}
                      <h4 className="mt-0.5 font-display text-base font-bold leading-snug text-white">
                        {flavor.name}
                      </h4>
                      {flavor.description && (
                        <p className="mt-1 line-clamp-3 text-xs leading-relaxed text-[#A89F97]">
                          {flavor.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#26201C] pt-3">
                    <span className="font-mono text-base font-bold text-[#FF6B00] tabular-nums">
                      {formatBRL(flavor.price)}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenPizzaModal('meio_a_meio', flavor)}
                        className="rounded-lg border border-[#362E29] bg-[#221D1A] px-2.5 py-1.5 text-xs font-semibold text-[#E5DDD5] transition-colors hover:border-[#FF6B00]/60 hover:text-white whitespace-nowrap shrink-0"
                      >
                        1/2 Sabor
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenPizzaModal('inteira', flavor)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#FF6B00] px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#e86100] whitespace-nowrap shrink-0"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Pedir
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* BEBIDAS SECTION */}
      {(activeTab === 'all' || activeTab === 'beverages') && (
        <div id="bebidas" className="mt-14">
          <div className="flex flex-col gap-1">
            <h2 className="font-display text-2xl font-bold text-white sm:text-3xl">
              Bebidas Geladas
            </h2>
            <p className="mt-1 text-sm text-[#A89F97]">
              Acompanhamentos perfeitos entregues bem gelados com seu pedido.
            </p>
          </div>

          {filteredBeverages.length === 0 ? (
            <div className="mt-6 rounded-xl border border-[#2A2420] bg-[#1A1715] p-8 text-center">
              <p className="text-sm text-[#A89F97]">
                Nenhuma bebida encontrada para &ldquo;{searchTerm}&rdquo;.
              </p>
            </div>
          ) : (
            <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {filteredBeverages.map((bev) => {
                const outOfStock = bev.stockEnabled && (bev.stockQty ?? 0) <= 0;
                return (
                  <article
                    key={bev.id}
                    className="flex flex-col overflow-hidden rounded-xl border border-[#2A2420] bg-[#1A1715] transition-colors hover:border-[#4B3F37]"
                  >
                    <div className="aspect-[4/3] w-full overflow-hidden bg-[#241F1B]">
                      <ResilientImage
                        src={bev.imageUrl}
                        fallbackSrc={LOCAL_FALLBACK_IMAGES.beverage}
                        alt={bev.name}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="flex flex-1 flex-col justify-between p-4">
                      <div>
                        <p className="text-[11px] font-medium text-[#A89F97]">
                          {bev.subcategory || 'Bebida'}
                        </p>
                        <h3 className="mt-0.5 font-display text-base font-bold text-white">
                          {bev.name}
                        </h3>
                        {bev.description && (
                          <p className="mt-1 text-xs text-[#A89F97]">
                            {bev.description}
                          </p>
                        )}
                      </div>
                      <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#26201C] pt-3">
                        <span className="font-mono text-base font-bold text-[#FF6B00] tabular-nums">
                          {formatBRL(bev.price)}
                        </span>
                        <button
                          type="button"
                          disabled={outOfStock}
                          onClick={() => onAddBeverage(bev)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#FF6B00] px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#e86100] disabled:cursor-not-allowed disabled:bg-[#3A322D] disabled:text-[#8E847B] whitespace-nowrap shrink-0"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          {outOfStock ? 'Esgotado' : 'Adicionar'}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
