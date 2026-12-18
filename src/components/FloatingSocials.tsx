import React from 'react';
import { MessageCircle } from 'lucide-react';
import type { StoreSettings } from '@/src/types/store';

interface FloatingSocialsProps {
  settings: StoreSettings;
}

export const FloatingSocials: React.FC<FloatingSocialsProps> = ({ settings }) => {
  if (!settings.whatsappActive || !settings.showFloatingWhatsApp || !settings.whatsappNumber) {
    return null;
  }

  const cleanPhone = settings.whatsappNumber.replace(/\D/g, '');
  if (!cleanPhone) return null;

  return (
    <a
      href={`https://wa.me/${cleanPhone}?text=${encodeURIComponent(
        `Olá ${settings.name}! Gostaria de tirar uma dúvida sobre o cardápio.`
      )}`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Falar no WhatsApp"
      className="fixed bottom-20 right-4 z-30 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-600 text-white shadow-lg transition-transform hover:scale-105 hover:bg-emerald-500 md:bottom-6"
    >
      <MessageCircle className="h-6 w-6" />
    </a>
  );
};
