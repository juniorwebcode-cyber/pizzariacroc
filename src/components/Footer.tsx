import React from 'react';
import { BarChart3, Clock, ExternalLink, MapPin } from 'lucide-react';
import type { StoreSettings } from '@/src/types/store';

interface FooterProps {
  settings: StoreSettings;
  isAdmin: boolean;
  onNavigateAdmin: () => void;
}

export const Footer: React.FC<FooterProps> = ({
  settings,
  isAdmin,
  onNavigateAdmin,
}) => {
  const mapsUrl = `https://www.google.com/maps?q=${settings.latitude},${settings.longitude}`;

  return (
    <footer className="border-t border-[#2A2420] bg-[#14110F] pb-24 pt-10 text-sm text-[#A89F97] md:pb-10">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-3 md:items-center">
          {/* Left: Address & Hours */}
          <div className="space-y-2">
            <p className="font-display text-base font-bold text-white">
              {settings.name}
            </p>
            <p className="flex items-start gap-2 text-xs">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#FF6B00]" />
              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 hover:text-white"
              >
                {settings.address}
                <ExternalLink className="h-3 w-3 shrink-0" />
              </a>
            </p>
            <p className="flex items-center gap-2 text-xs">
              <Clock className="h-4 w-4 shrink-0 text-[#FF6B00]" />
              Todos os dias das {settings.openTime} às {settings.closeTime}
            </p>
          </div>

          {/* Center: Admin / Reports Quick Access */}
          <div className="flex flex-col items-start md:items-center">
            {isAdmin ? (
              <button
                type="button"
                onClick={onNavigateAdmin}
                className="inline-flex items-center gap-2 rounded-lg border border-[#FF6B00]/40 bg-[#FF6B00]/10 px-4 py-2 text-xs font-semibold text-[#FF6B00] transition-colors hover:bg-[#FF6B00]/20"
              >
                <BarChart3 className="h-4 w-4" />
                Relatório & Painel Admin / PDV
              </button>
            ) : (
              <button
                type="button"
                onClick={onNavigateAdmin}
                className="text-xs font-medium text-[#7D736B] transition-colors hover:text-[#FF6B00]"
              >
                Acesso Administrativo
              </button>
            )}
          </div>

          {/* Right: Socials */}
          <div className="flex flex-wrap items-center gap-4 md:justify-end">
            {settings.instagramActive && settings.instagramUrl && (
              <a
                href={settings.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-medium hover:text-white"
              >
                Instagram
              </a>
            )}
            {settings.facebookActive && settings.facebookUrl && (
              <a
                href={settings.facebookUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-medium hover:text-white"
              >
                Facebook
              </a>
            )}
            {settings.tiktokActive && settings.tiktokUrl && (
              <a
                href={settings.tiktokUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-medium hover:text-white"
              >
                TikTok
              </a>
            )}
            {settings.whatsappActive && settings.whatsappNumber && (
              <a
                href={`https://wa.me/${settings.whatsappNumber.replace(/\D/g, '')}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-medium hover:text-white"
              >
                WhatsApp
              </a>
            )}
          </div>
        </div>

        <div className="mt-8 border-t border-[#241E1B] pt-5 text-center text-xs text-[#6E655E]">
          © {new Date().getFullYear()} {settings.name}. Todos os direitos reservados.
        </div>
      </div>
    </footer>
  );
};
