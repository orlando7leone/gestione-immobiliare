/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { Sparkles, RefreshCw, X, ShieldCheck } from 'lucide-react';
import { checkForAppUpdates, forceUpdateAndClearCache } from '../utils/pwaUpdater';

export const PWAUpdateManager: React.FC = () => {
  const [newVersionAvailable, setNewVersionAvailable] = useState<boolean>(false);
  const [isUpdating, setIsUpdating] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
      return;
    }

    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!refreshing) {
        refreshing = true;
        window.location.reload();
      }
    });

    const checkRegistration = async () => {
      try {
        const registration = await navigator.serviceWorker.getRegistration();
        if (!registration) return;

        // Se c'è già un worker in attesa
        if (registration.waiting) {
          setNewVersionAvailable(true);
        }

        // Listener su nuovo worker in installazione
        registration.addEventListener('updatefound', () => {
          const newWorker = registration.installing;
          if (newWorker) {
            newWorker.addEventListener('statechange', () => {
              if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                setNewVersionAvailable(true);
              }
            });
          }
        });
      } catch (err) {
        console.warn('Errore verifica service worker:', err);
      }
    };

    checkRegistration();

    // Controllo periodico ogni 10 minuti
    const interval = setInterval(async () => {
      const hasUpdate = await checkForAppUpdates();
      if (hasUpdate) setNewVersionAvailable(true);
    }, 10 * 60 * 1000);

    return () => clearInterval(interval);
  }, []);

  const handleUpdateNow = async () => {
    setIsUpdating(true);
    await forceUpdateAndClearCache();
  };

  if (!newVersionAvailable) {
    return null;
  }

  return (
    <div className="fixed bottom-4 right-4 left-4 sm:left-auto sm:max-w-md z-50 animate-bounce-subtle">
      <div className="p-4 rounded-2xl bg-gradient-to-r from-indigo-50 dark:from-indigo-900 via-white dark:via-slate-900 to-indigo-50/80 dark:to-indigo-950 border border-indigo-500/50 shadow-2xl shadow-indigo-500/15 dark:shadow-indigo-950/80 text-slate-900 dark:text-white flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 flex-shrink-0 animate-pulse">
            <Sparkles className="w-5 h-5 text-indigo-700 dark:text-indigo-300" />
          </div>
          <div>
            <h5 className="font-bold text-xs text-slate-900 dark:text-white">Nuova versione disponibile!</h5>
            <p className="text-[11px] text-indigo-800 dark:text-indigo-200/80">
              Aggiorna per applicare le ultime modifiche (i dati in memoria restano salvati).
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          <button
            onClick={handleUpdateNow}
            disabled={isUpdating}
            className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-md shadow-indigo-600/40 transition active:scale-95 flex items-center gap-1.5 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isUpdating ? 'animate-spin' : ''}`} />
            <span>{isUpdating ? 'Aggiornamento...' : 'Aggiorna Ora'}</span>
          </button>
          <button
            onClick={() => setNewVersionAvailable(false)}
            className="p-1 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg transition"
            title="Chiudi avviso"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

/**
 * Pulsante per ricarica forzata e pulizia cache da inserire nella barra o footer
 */
export const PWAReloadButton: React.FC<{ className?: string }> = ({ className = '' }) => {
  const [loading, setLoading] = useState(false);

  const handleClick = async () => {
    setLoading(true);
    await forceUpdateAndClearCache();
  };

  return (
    <button
      onClick={handleClick}
      disabled={loading}
      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs text-indigo-700 dark:text-indigo-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-800 hover:border-indigo-500/50 shadow-sm transition active:scale-95 ${className}`}
      title="Pulisce la cache del browser (CacheStorage) e ricarica l'applicazione all'ultima versione"
    >
      <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-indigo-600 dark:text-indigo-400' : ''}`} />
      <span className="font-semibold">{loading ? 'Pulizia Cache & Aggiornamento...' : '🔄 Aggiorna & Ricarica PWA'}</span>
    </button>
  );
};
