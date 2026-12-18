import React, { useState } from 'react';
import { Download, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus } from '@/src/hooks/useOnlineStatus';
import { usePWAInstall } from '@/src/hooks/usePWAInstall';

export const PWAPromptBanner: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const isOnline = useOnlineStatus();
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('croc_pwa_dismissed') === '1';
    } catch {
      return false;
    }
  });
  const [showGuideModal, setShowGuideModal] = useState(false);

  const handleDismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem('croc_pwa_dismissed', '1');
    } catch {
      // ignore storage failure
    }
  };

  const handleInstallClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuideModal(true);
  };

  return (
    <>
      {!isOnline && (
        <div className="fixed left-4 top-20 z-50 flex items-center gap-2 rounded-lg border border-amber-500/40 bg-[#231D19] px-3 py-2 text-xs font-medium text-amber-300 shadow-lg">
          <WifiOff className="h-4 w-4 shrink-0" />
          <span>Sem conexão — exibindo cardápio em cache</span>
        </div>
      )}

      {!isInstalled && !dismissed && (
        <div className="border-b border-[#342D28] bg-[#221D1A] px-4 py-2 text-[#F5F2EE]">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FF6B00]/15 text-[#FF6B00]">
                <Smartphone className="h-4 w-4" />
              </div>
              <p className="truncate text-xs sm:text-sm">
                <span className="font-semibold text-white">App PIZZAS CROC</span>
                <span className="hidden text-[#A89F97] sm:inline">
                  {' '}— Instale na tela inicial para pedir mais rápido
                </span>
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={handleInstallClick}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF6B00] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#e86100] whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                {isInstallable ? 'Instalar Agora' : 'Instalar App'}
              </button>
              <button
                type="button"
                onClick={handleDismiss}
                className="rounded-md p-1.5 text-[#A89F97] transition-colors hover:bg-[#2E2723] hover:text-white"
                aria-label="Dispensar banner de instalação"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {showGuideModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-xl border border-[#342D28] bg-[#1A1715] p-6 text-[#F5F2EE] shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">Instalar PIZZAS CROC</h3>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="rounded-md p-1 text-[#A89F97] hover:text-white"
                aria-label="Fechar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {isIOS ? (
              <div className="mt-3 space-y-2.5 text-sm text-[#CFC7C0]">
                <p>No Safari do iPhone ou iPad:</p>
                <p className="flex items-center gap-2">
                  <Share className="h-4 w-4 shrink-0 text-[#FF6B00]" />
                  <span>1. Toque no botão Compartilhar na barra do Safari.</span>
                </p>
                <p>2. Selecione &ldquo;Adicionar à Tela de Início&rdquo;.</p>
              </div>
            ) : (
              <div className="mt-3 space-y-2 text-sm text-[#CFC7C0]">
                <p>
                  Seu navegador atual não disparou o instalador automático neste momento.
                </p>
                <p>
                  Abra o menu do navegador (três pontos no canto superior) e selecione{' '}
                  <strong className="text-white">Instalar aplicativo</strong> ou{' '}
                  <strong className="text-white">Adicionar à tela inicial</strong>.
                </p>
              </div>
            )}
            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="mt-5 w-full rounded-lg bg-[#FF6B00] py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#e86100]"
            >
              Entendi
            </button>
          </div>
        </div>
      )}
    </>
  );
};
