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

import { getAccessToken, refreshAccessTokenSilently } from './firebaseAuth';
import { checkCloudMasterTimestamp, restoreFromGoogleDriveCloud, syncToGoogleDriveCloud } from './googleDriveSync';
import { showToast } from '../components/ToastNotification';
import type { AppDataBackup } from '../types';

const KEY_AUTO_SYNC_ENABLED = 'app_auto_cloud_sync_enabled';
const KEY_LAST_AUTO_SYNC = 'app_auto_cloud_sync_last';
const KEY_LAST_AUTO_SYNC_ERROR = 'app_auto_cloud_sync_last_error';
const KEY_LAST_AUTO_PULL = 'app_auto_cloud_last_pull';

/** Attesa prima del salvataggio, per unire più modifiche in un solo invio. */
const DEBOUNCE_MS = 3000;

/**
 * Margine prima di considerare il Cloud più recente dei dati locali.
 * Deve restare a zero: con un margine alto il telefono apre dati vecchi, poi li
 * rimanda al Cloud e cancella le modifiche fatte sul PC.
 */
const PULL_MARGIN_MS = 0;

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
let isSuppressed = false;
let isPulling = false;
let dataApplier: ((data: AppDataBackup) => void) | null = null;
let currentStatus: AutoSyncStatus = 'idle';

/**
 * Registra la funzione che applica all'app i dati scaricati dal Cloud.
 * Serve al controllo sulle date fatto prima di ogni salvataggio.
 */
export function setAutoCloudDataApplier(applier: (data: AppDataBackup) => void): void {
  dataApplier = applier;
}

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
  if (!isAutoSyncEnabled() || !dataProvider || isSuppressed) return;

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

      // Controllo sulle date prima di salvare.
      // Se il file sul Drive è più recente dell'ultima modifica fatta qui,
      // l'altro dispositivo ha dati più nuovi: scarico invece di sovrascrivere.
      if (dataApplier) {
        const cloudTime = await checkCloudMasterTimestamp(token);
        const localTime = readLocalTimestamp();
        if (cloudTime > 0 && localTime > 0 && cloudTime > localTime + 3000) {
          console.log(
            `[Sync Drive] Il Cloud è più recente (Cloud ${new Date(cloudTime).toLocaleString('it-IT')}, locale ${new Date(
              localTime
            ).toLocaleString('it-IT')}): scarico invece di salvare.`
          );
          const pullResult = await pullInternal(dataApplier);
          if (pullResult === 'pulled') {
            isDirty = false;
            return;
          }
        }
      }

      setStatus('syncing');
      // forceOverwrite = true: la modifica appena fatta su questo dispositivo deve arrivare
      // al Cloud. Il controllo anti-conflitto bloccherebbe per sempre il salvataggio quando
      // l'altro dispositivo ha scritto dopo l'ultima modifica locale.
      let result = await syncToGoogleDriveCloud(payload, token, undefined, true, { silent: true });

      // Token scaduto (dura circa un'ora): chiedi un token nuovo in silenzio e riprova una volta.
      if (!result.success && isAuthError(result.error)) {
        const freshToken = await refreshAccessTokenSilently();
        if (freshToken) {
          console.log('[Sync Drive] Token scaduto: nuovo token ottenuto, riprovo il salvataggio.');
          result = await syncToGoogleDriveCloud(payload, freshToken, undefined, true, { silent: true });
        }
      }

      if (result.success) {
        try {
          localStorage.setItem(KEY_LAST_AUTO_SYNC, String(Date.now()));
          // Il file sul Cloud ora è allineato: senza questo aggiornamento il prossimo
          // avvio crederebbe che il Cloud sia più recente e riscaricherebbe i dati appena inviati.
          localStorage.setItem('app_last_local_save_timestamp', String(Date.now()));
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

/**
 * Blocca per qualche istante il salvataggio automatico.
 * Serve mentre si applicano i dati scaricati dal Cloud: evita di rimandarli subito indietro.
 */
export function suppressAutoCloudSync(ms: number = 6000): void {
  isSuppressed = true;
  if (debounceTimer) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
  isDirty = false;
  setTimeout(() => {
    isSuppressed = false;
  }, ms);
}

/** Ora dell'ultima modifica fatta su questo dispositivo. */
function readLocalTimestamp(): number {
  try {
    return Number(localStorage.getItem('app_last_local_save_timestamp') || 0);
  } catch {
    return 0;
  }
}

/**
 * Indica se ci sono modifiche locali non ancora inviate al Cloud.
 * Serve a non scaricare dal Drive mentre l'utente sta lavorando.
 */
export function hasPendingAutoCloudSync(): boolean {
  return isRunning || isDirty || debounceTimer !== null;
}

/** Timestamp dell'ultimo download automatico riuscito dal Cloud. */
export function getLastAutoPullTime(): number {
  try {
    return Number(localStorage.getItem(KEY_LAST_AUTO_PULL) || 0);
  } catch {
    return 0;
  }
}

/** Riconosce gli errori di token scaduto o non valido restituiti da Google Drive. */
function isAuthError(message?: string): boolean {
  if (!message) return false;
  return /401|unauthorized|invalid_credentials|invalid token|invalid_token|expired/i.test(message);
}

export type AutoPullResult =
  | 'pulled'
  | 'up-to-date'
  | 'no-token'
  | 'no-cloud'
  | 'disabled'
  | 'offline'
  | 'error';

/**
 * All'apertura dell'app confronta la data del file sul Cloud con l'ultima modifica locale.
 * Se il Cloud è più recente, scarica il database e lo applica ai dati dell'applicazione.
 * Non chiede conferma e non apre finestre: usa il token Google già presente nel browser.
 */
export async function runAutoCloudPull(
  applyData: (data: AppDataBackup) => void
): Promise<AutoPullResult> {
  if (!isAutoSyncEnabled()) return 'disabled';
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'offline';
  if (isPulling) return 'up-to-date';
  isPulling = true;
  try {
    return await pullInternal(applyData);
  } finally {
    isPulling = false;
  }
}

async function pullInternal(applyData: (data: AppDataBackup) => void): Promise<AutoPullResult> {

  // Nessun popup automatico: serve un token già concesso in questo browser.
  let token = await getAccessToken();
  if (!token) {
    console.log('[Sync Drive] Download automatico: nessun token Google su questo dispositivo.');
    return 'no-token';
  }

  try {
    let cloudTimestamp = await checkCloudMasterTimestamp(token);
    if (!cloudTimestamp) {
      // Il token dura circa un'ora: prova a rinnovarlo senza mostrare nulla.
      const freshToken = await refreshAccessTokenSilently();
      if (freshToken) {
        token = freshToken;
        cloudTimestamp = await checkCloudMasterTimestamp(token);
      }
    }
    if (!cloudTimestamp) {
      console.log('[Sync Drive] Download automatico: file non trovato su Drive o accesso Google non valido.');
      return 'no-cloud';
    }

    let localTimestamp = 0;
    try {
      localTimestamp = Number(localStorage.getItem('app_last_local_save_timestamp') || 0);
    } catch {}

    if (localTimestamp > 0 && cloudTimestamp <= localTimestamp + PULL_MARGIN_MS) {
      console.log('[Sync Drive] Download automatico: i dati locali sono già aggiornati.');
      return 'up-to-date';
    }

    console.log(
      `[Sync Drive] Download automatico: Cloud ${new Date(cloudTimestamp).toLocaleString('it-IT')}, locale ${
        localTimestamp ? new Date(localTimestamp).toLocaleString('it-IT') : 'assente'
      }`
    );

    const result = await restoreFromGoogleDriveCloud(token);
    if (!result.success || !result.data) {
      console.warn('[Sync Drive] Download automatico non riuscito:', result.error);
      return 'error';
    }

    // Blocca solo i salvataggi causati da questo download, non le modifiche dell'utente.
    suppressAutoCloudSync(1500);
    applyData(result.data);
    try {
      localStorage.setItem(KEY_LAST_AUTO_PULL, String(Date.now()));
    } catch {}
    setStatus('synced');
    showToast('Dati aggiornati dal Cloud Drive', 'success');
    console.log('[Sync Drive] Download automatico completato.');
    return 'pulled';
  } catch (err: any) {
    console.warn('[Sync Drive] Download automatico non riuscito:', err);
    return 'error';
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
