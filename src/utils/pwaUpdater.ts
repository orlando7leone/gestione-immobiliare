/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Pulisce tutte le cache del Service Worker (Cache Storage)
 * preservando integralmente tutti i dati salvati in LocalStorage
 * (immobili, spese, contratti, inquilini, ricevute)
 * e ricarica immediatamente la pagina PWA all'ultima versione pubblicata.
 */
export async function forceUpdateAndClearCache(): Promise<void> {
  try {
    // 1. Azzeramento completo delle cache del Service Worker
    if (typeof window !== 'undefined' && 'caches' in window) {
      const cacheKeys = await caches.keys();
      await Promise.all(cacheKeys.map(key => caches.delete(key)));
    }

    // 2. Se è presente un Service Worker registrato, invia messaggio di skipWaiting e aggiornamento
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      for (const reg of registrations) {
        if (reg.waiting) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
        try {
          await reg.update();
        } catch {
          // Ignora errori di rete se offline
        }
      }
    }
  } catch (err) {
    console.warn('Avviso pulizia cache PWA:', err);
  } finally {
    // 3. Ricarica la pagina senza perdere dati salvati in LocalStorage
    window.location.reload();
  }
}

/**
 * Controlla manualmente se è presente un aggiornamento del Service Worker
 */
export async function checkForAppUpdates(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const registration = await navigator.serviceWorker.getRegistration();
      if (registration) {
        await registration.update();
        return !!registration.waiting;
      }
    } catch (e) {
      console.warn('Impossibile verificare aggiornamenti SW:', e);
    }
  }
  return false;
}
