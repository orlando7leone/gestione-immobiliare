/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Sincronizzazione automatica su Google Drive.
 *
 * Ogni modifica ai dati dell'applicazione mette in coda un salvataggio sul database
 * centralizzato "gestione_immobili_db.json". La coda attende qualche secondo per
 * raggruppare modifiche ravvicinate, poi salva una sola volta. Funziona allo stesso
 * modo su PC e su smartphone, perché usa solo il token OAuth già concesso in quel browser.
 */

import { getAccessToken } from './firebaseAuth';
import { syncToGoogleDriveCloud } from './googleDriveSync';
import { showToast } from '../components/ToastNotification';

const KEY_AUTO_SYNC_ENABLED = 'app_auto_cloud_sync_enabled';
const KEY_LAST_AUTO_SYNC = 'app_auto_cloud_sync_last';
const KEY_LAST_AUTO_SYNC_ERROR = 'app_auto_cloud_sync_last_error';

/** Attesa prima del salvataggio, per unire più modifiche in un solo invio. */
const DEBOUNCE_MS = 3000;

export type AutoSyncStatus =
  | 'idle'
  | 'pending'
  | 'syncing'
  | 'synced'
  | 'error'
  | 'offline'
  | 'not-connected';

let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let dataProvider: (() => any) | null = null;
let isRunning = false;
let isDirty = false;
let listenersBound = false;
let currentStatus: AutoSyncStatus = 'idle';

const statusSubscribers = new Set<(status: AutoSyncStatus) => void>();

function setStatus(status: AutoSyncStatus): void {
  currentStatus = status;
  statusSubscribers.forEach((cb) => {
    try {
      cb(status);
    } catch {}
  });
}

export function getAutoSyncStatus(): AutoSyncStatus {
  return currentStatus;
}

export function subscribeAutoSyncStatus(cb: (status: AutoSyncStatus) => void): () => void {
  statusSubscribers.add(cb);
  cb(currentStatus);
  return () => statusSubscribers.delete(cb);
}

/** La sincronizzazione automatica è attiva salvo disattivazione esplicita. */
export function isAutoSyncEnabled(): boolean {
  try {
    return localStorage.getItem(KEY_AUTO_SYNC_ENABLED) !== 'false';
  } catch {
    return true;
  }
}

export function setAutoSyncEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(KEY_AUTO_SYNC_ENABLED, enabled ? 'true' : 'false');
  } catch {}
  if (!enabled) {
    if (debounceTimer) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    isDirty = false;
    setStatus('idle');
  } else if (isDirty) {
    scheduleAutoCloudSync();
  }
}

/** Timestamp dell'ultimo salvataggio automatico riuscito. */
export function getLastAutoSyncTime(): number {
  try {
    return Number(localStorage.getItem(KEY_LAST_AUTO_SYNC) || 0);
  } catch {
    return 0;
  }
}

/** Ultimo errore registrato dalla sincronizzazione automatica. */
export function getLastAutoSyncError(): string | null {
  try {
    return localStorage.getItem(KEY_LAST_AUTO_SYNC_ERROR);
  } catch {
    return null;
  }
}

/**
 * Blocca il salvataggio quando non c'è nessun dato reale.
 * Evita di cancellare il database sul Cloud con un archivio vuoto
 * (per esempio al primo avvio su un dispositivo nuovo).
 */
function payloadHasData(payload: any): boolean {
  if (!payload) return false;
  const collections = [
    payload.immobili,
    payload.inquilini,
    payload.contratti,
    payload.proprietari,
    payload.spese,
    payload.manutenzioni,
    payload.ricevute,
    payload.soggiorni,
  ];
  return collections.some((c) => Array.isArray(c) && c.length > 0);
}

function bindGlobalListeners(): void {
  if (listenersBound || typeof window === 'undefined') return;
  listenersBound = true;

  // Torna la connessione: riprova se restano modifiche da salvare.
  window.addEventListener('online', () => {
    if (isDirty && isAutoSyncEnabled()) void runAutoCloudSync();
  });

  // Su smartphone la scheda può passare in secondo piano o chiudersi:
  // salva subito invece di aspettare il timer.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      if (debounceTimer) {
        clearTimeout(debounceTimer);
        debounceTimer = null;
        void runAutoCloudSync();
      }
    } else if (isDirty && isAutoSyncEnabled()) {
      void runAutoCloudSync();
    }
  });

  window.addEventListener('pagehide', () => {
    if (isDirty && isAutoSyncEnabled()) void runAutoCloudSync();
  });
}

/**
 * Mette in coda un salvataggio automatico su Google Drive.
 * getData deve restituire lo stato corrente dell'applicazione.
 */
export function scheduleAutoCloudSync(getData?: () => any): void {
  if (getData) dataProvider = getData;
  if (!isAutoSyncEnabled() || !dataProvider) return;

  isDirty = true;

  // Segna l'ora dell'ultima modifica locale. Il controllo anti-conflitto confronta
  // questa ora con quella del file su Drive: senza questo aggiornamento il Cloud
  // risulterebbe sempre "più recente" e la sincronizzazione si fermerebbe.
  try {
    localStorage.setItem('app_last_local_save_timestamp', String(Date.now()));
  } catch {}

  bindGlobalListeners();

  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    void runAutoCloudSync();
  }, DEBOUNCE_MS);

  if (currentStatus !== 'syncing') setStatus('pending');
}

/**
 * Esegue subito il salvataggio in coda.
 * Le modifiche arrivate durante un invio vengono salvate in un secondo invio.
 */
export async function runAutoCloudSync(): Promise<void> {
  if (isRunning || !isAutoSyncEnabled() || !dataProvider) return;

  isRunning = true;
  try {
    while (isDirty && isAutoSyncEnabled() && dataProvider) {
      isDirty = false;

      const payload = dataProvider();
      if (!payloadHasData(payload)) {
        setStatus('idle');
        continue;
      }

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        isDirty = true;
        setStatus('offline');
        return;
      }

      // Nessun popup automatico: serve un token già concesso in questo browser.
      const token = await getAccessToken();
      if (!token) {
        isDirty = true;
        setStatus('not-connected');
        return;
      }

      setStatus('syncing');
      const result = await syncToGoogleDriveCloud(payload, token, undefined, false, { silent: true });

      if (result.success) {
        try {
          localStorage.setItem(KEY_LAST_AUTO_SYNC, String(Date.now()));
          localStorage.removeItem(KEY_LAST_AUTO_SYNC_ERROR);
        } catch {}
        setStatus('synced');
      } else {
        isDirty = true;
        const message = result.error || 'Errore sconosciuto';
        try {
          localStorage.setItem(KEY_LAST_AUTO_SYNC_ERROR, message);
        } catch {}
        setStatus('error');
        showToast(`Sincronizzazione automatica non riuscita: ${message}`, 'error');
        return;
      }
    }
  } catch (err: any) {
    isDirty = true;
    setStatus('error');
    try {
      localStorage.setItem(KEY_LAST_AUTO_SYNC_ERROR, String(err?.message || err));
    } catch {}
  } finally {
    isRunning = false;
  }
}

/** Annulla il salvataggio in coda (usato al logout). */
export function resetAutoCloudSync(): void {
  if (debounceTimer) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
  isDirty = false;
  setStatus('idle');
}
