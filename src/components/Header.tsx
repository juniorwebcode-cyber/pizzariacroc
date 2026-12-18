import React from 'react';
import { Download, ShoppingBag } from 'lucide-react';
import { LOCAL_FALLBACK_IMAGES } from '@/src/data/seedData';
import { usePWAInstall } from '@/src/hooks/usePWAInstall';
import { formatBRL, isStoreCurrentlyOpen } from '@/src/lib/format';
import type { StoreSettings } from '@/src/types/store';
import { ResilientImage } from './ResilientImage';

interface HeaderProps {
  settings: StoreSettings;
  cartCount: number;
  cartSubtotal: number;
  onOpenCart: () => void;
  onNavigate: (path: '/' | '/admin') => void;
  currentPath: '/' | '/admin';
}

export const Header: React.FC<HeaderProps> = ({
  settings,
  cartCount,
  cartSubtotal,
  onOpenCart,
  onNavigate,
  currentPath,
}) => {
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const open = isStoreCurrentlyOpen(settings);

  return (
    <header
      className="sticky top-0 z-40 border-b border-white/10 backdrop-blur-md"
      style={{ backgroundColor: `${settings.headerBgColor || '#473E38'}F2` }}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:gap-8">
        {/* Zone 1: Brand Title */}
        <a
          href="#topo"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('/');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="flex items-center gap-2.5 whitespace-nowrap shrink-0"
        >
          <ResilientImage
            src={settings.logoUrl}
            fallbackSrc={LOCAL_FALLBACK_IMAGES.logo}
            alt={settings.name}
            loading="eager"
            className="h-9 w-9 rounded-lg object-cover ring-1 ring-white/15"
          />
          <span className="font-display text-lg font-extrabold tracking-tight text-white">
            {settings.name}
          </span>
        </a>

        {/* Zone 2: Concise Navigation Links */}
        <nav className="hidden items-center gap-6 text-sm font-medium text-[#E7DFD8] md:flex">
          <a
            href="#cardapio"
            onClick={(e) => {
              e.preventDefault();
              if (currentPath !== '/') onNavigate('/');
              setTimeout(() => {
                document.getElementById('cardapio')?.scrollIntoView({ behavior: 'smooth' });
              }, 50);
            }}
            className="transition-colors hover:text-white whitespace-nowrap shrink-0"
          >
            Cardápio
          </a>
          <a
            href="#pizzas"
            onClick={(e) => {
              e.preventDefault();
              if (currentPath !== '/') onNavigate('/');
              setTimeout(() => {
                document.getElementById('pizzas')?.scrollIntoView({ behavior: 'smooth' });
              }, 50);
            }}
            className="transition-colors hover:text-white whitespace-nowrap shrink-0"
          >
            Pizzas
          </a>
          <a
            href="#bebidas"
            onClick={(e) => {
              e.preventDefault();
              if (currentPath !== '/') onNavigate('/');
              setTimeout(() => {
                document.getElementById('bebidas')?.scrollIntoView({ behavior: 'smooth' });
              }, 50);
            }}
            className="transition-colors hover:text-white whitespace-nowrap shrink-0"
          >
            Bebidas
          </a>
          <span className="text-xs text-[#D5C9C0] whitespace-nowrap shrink-0">
            {open ? settings.statusOpenText : settings.statusClosedText} · {settings.openTime}–{settings.closeTime}
          </span>
        </nav>

        {/* Zone 3: Primary Action */}
        <div className="flex items-center gap-2.5 shrink-0">
          {isInstallable && !isInstalled && (
            <button
              type="button"
              onClick={() => install()}
              className="hidden items-center gap-1.5 rounded-lg border border-white/20 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/10 sm:inline-flex whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              App
            </button>
          )}
          <button
            type="button"
            onClick={onOpenCart}
            className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-white shadow-sm transition-transform active:scale-95 whitespace-nowrap shrink-0"
            style={{ backgroundColor: settings.primaryColor || '#FF6B00' }}
          >
            <ShoppingBag className="h-4 w-4" />
            <span>Sacola</span>
            <span className="font-mono text-xs tabular-nums opacity-95">
              ({cartCount}) · {formatBRL(cartSubtotal)}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
};
