import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import type { ToastMessage } from '@/src/types/store';

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export const ToastContainer: React.FC<ToastContainerProps> = ({
  toasts,
  onDismiss,
}) => {
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed right-4 top-20 z-50 flex w-full max-w-sm flex-col gap-2"
    >
      <AnimatePresence>
        {toasts.map((toast) => {
          const isError = toast.variant === 'error';
          const isInfo = toast.variant === 'info';
          return (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: -12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.96 }}
              transition={{ duration: 0.18 }}
              className="pointer-events-auto flex items-start gap-3 rounded-xl border border-[#342D28] bg-[#1E1A17] p-3.5 shadow-xl"
            >
              {isError ? (
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#DC2626]" />
              ) : isInfo ? (
                <Info className="mt-0.5 h-5 w-5 shrink-0 text-[#FF6B00]" />
              ) : (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
              )}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-[#F5F2EE]">{toast.title}</p>
                {toast.description && (
                  <p className="mt-0.5 text-xs text-[#A89F97]">{toast.description}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => onDismiss(toast.id)}
                className="rounded-md p-1 text-[#A89F97] transition-colors hover:bg-[#2A2420] hover:text-white"
                aria-label="Fechar notificação"
              >
                <X className="h-4 w-4" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
};
