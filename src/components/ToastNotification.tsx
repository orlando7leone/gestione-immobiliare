/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { MultilineToast } from './common/MultilineToast';

export interface ToastMessage {
  id: string;
  message: string;
  title?: string;
  type: 'success' | 'info' | 'error' | 'warning';
}

export function showToast(
  message: string, 
  type: 'success' | 'info' | 'error' | 'warning' = 'success',
  title?: string
) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('app_toast', { detail: { message, type, title } }));
  }
}

export const ToastContainer: React.FC = () => {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    const handleToastEvent = (e: Event) => {
      const customEvent = e as CustomEvent<{ message: string; type?: 'success' | 'info' | 'error' | 'warning'; title?: string }>;
      if (!customEvent.detail || !customEvent.detail.message) return;

      const newToast: ToastMessage = {
        id: `toast-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        message: customEvent.detail.message,
        title: customEvent.detail.title,
        type: customEvent.detail.type || 'success',
      };

      setToasts(prev => [...prev.slice(-3), newToast]); // keep at most 4 toasts

      setTimeout(() => {
        setToasts(prev => prev.filter(t => t.id !== newToast.id));
      }, 4500);
    };

    window.addEventListener('app_toast', handleToastEvent);
    return () => window.removeEventListener('app_toast', handleToastEvent);
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div className="fixed top-4 right-4 z-9999 flex flex-col gap-2 pointer-events-none max-w-md w-full px-3">
      {toasts.map((t) => {
        // Se c'è un titolo o il testo è multilinea (\n), usa il componente MultilineToast
        if (t.title || t.message.includes('\n')) {
          const toastType = t.type === 'info' ? 'warning' : t.type;
          return (
            <div key={t.id} className="pointer-events-auto">
              <MultilineToast
                type={toastType}
                title={t.title || (t.type === 'error' ? 'Errore' : t.type === 'warning' ? 'Avviso' : 'Operazione Completata')}
                message={t.message}
                onClose={() => setToasts(prev => prev.filter(item => item.id !== t.id))}
              />
            </div>
          );
        }

        return (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-center justify-between gap-3 px-4 py-3 rounded-2xl shadow-2xl border text-xs font-semibold backdrop-blur-md transition-all duration-300 animate-in fade-in slide-in-from-top-3 ${
              t.type === 'success'
                ? 'bg-emerald-50/90 dark:bg-emerald-950/90 border-emerald-500/50 text-emerald-800 dark:text-emerald-100 shadow-emerald-500/15 dark:shadow-emerald-950/40'
                : t.type === 'error'
                ? 'bg-rose-50/90 dark:bg-rose-950/90 border-rose-500/50 text-rose-800 dark:text-rose-100 shadow-rose-500/15 dark:shadow-rose-950/40'
                : t.type === 'warning'
                ? 'bg-amber-50/90 dark:bg-amber-950/90 border-amber-500/50 text-amber-800 dark:text-amber-100 shadow-amber-500/15 dark:shadow-amber-950/40'
                : 'bg-indigo-50/90 dark:bg-indigo-950/90 border-indigo-500/50 text-indigo-800 dark:text-indigo-100 shadow-indigo-500/15 dark:shadow-indigo-950/40'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {t.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
              ) : t.type === 'error' ? (
                <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 flex-shrink-0" />
              ) : (
                <Info className="w-4 h-4 text-indigo-600 dark:text-indigo-400 flex-shrink-0" />
              )}
              <span className="truncate">{t.message}</span>
            </div>
            <button
              onClick={() => setToasts(prev => prev.filter(item => item.id !== t.id))}
              className="p-1 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg transition flex-shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
