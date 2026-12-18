import React from 'react';
import { Clock, MapPin, Pizza } from 'lucide-react';
import { LOCAL_FALLBACK_IMAGES } from '@/src/data/seedData';
import { isStoreCurrentlyOpen } from '@/src/lib/format';
import type { StoreSettings } from '@/src/types/store';
import { ResilientImage } from './ResilientImage';

interface HeroSectionProps {
  settings: StoreSettings;
  onStartPizza: () => void;
}

export const HeroSection: React.FC<HeroSectionProps> = ({
  settings,
  onStartPizza,
}) => {
  const isOpen = isStoreCurrentlyOpen(settings);

  return (
    <section id="topo" className="relative overflow-hidden border-b border-[#2A2420] bg-[#12100E]">
      <div className="relative h-[360px] w-full sm:h-[430px] lg:h-[480px]">
        <ResilientImage
          src={settings.bannerUrl}
          fallbackSrc={LOCAL_FALLBACK_IMAGES.banner}
          alt={`Banner ${settings.name}`}
          loading="eager"
          className="h-full w-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#12100E] via-[#12100E]/75 to-[#12100E]/35" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#12100E]/95 via-[#12100E]/60 to-transparent" />

        <div className="absolute inset-0 mx-auto flex max-w-6xl flex-col justify-end px-4 pb-8 sm:px-6 sm:pb-12">
          <div className="max-w-2xl">
            <p className="text-xs font-medium tracking-wide text-[#E6DDD6] sm:text-sm">
              {isOpen ? settings.statusOpenText : settings.statusClosedText} · Atendimento das {settings.openTime} às {settings.closeTime} · Sobradinho-DF
            </p>
            <h1
              className="mt-2 font-display text-3xl font-extrabold tracking-tight text-white sm:text-5xl"
              style={{ textWrap: 'balance' }}
            >
              {settings.name}: massa crocante, recheio generoso e entrega rápida.
            </h1>
            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#C8BEB6] sm:text-sm">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-[#FF6B00]" />
                {settings.address}
              </span>
              <span className="inline-flex items-center gap-1.5 tabular-nums">
                <Clock className="h-4 w-4 text-[#FF6B00]" />
                Entrega média: {settings.avgDeliveryMinutes} min · Retirada: {settings.avgPickupMinutes} min
              </span>
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onStartPizza}
                className="inline-flex items-center gap-2 rounded-lg px-6 py-3 text-sm font-bold text-white shadow-lg transition-transform hover:brightness-110 active:scale-95 whitespace-nowrap"
                style={{ backgroundColor: settings.primaryColor || '#FF6B00' }}
              >
                <Pizza className="h-4 w-4" />
                Montar Minha Pizza
              </button>
              <a
                href="#cardapio"
                className="inline-flex items-center rounded-lg border border-white/20 bg-[#1B1714]/80 px-5 py-3 text-sm font-semibold text-[#F5F2EE] backdrop-blur-sm transition-colors hover:bg-[#2A2420] whitespace-nowrap"
              >
                Ver Cardápio Completo
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
