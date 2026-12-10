/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { 
  Cloud, 
  CloudUpload, 
  CheckCircle2, 
  AlertCircle, 
  RefreshCw, 
  ExternalLink, 
  FolderTree, 
  FileJson, 
  LogOut, 
  FolderCheck,
  Check,
  ShieldCheck,
  Database,
  RotateCcw,
  KeyRound,
  Download
} from 'lucide-react';
import { User } from 'firebase/auth';
import { 
  googleSignIn, 
  logoutGoogle, 
  initAuth, 
  getAccessToken 
} from '../utils/firebaseAuth';
import { APP_VERSION } from '../constants/version';
import { 
  syncToGoogleDriveCloud, 
  restoreFromGoogleDriveCloud,
  DriveSyncResult 
} from '../utils/googleDriveSync';
import {
  isAutoSyncEnabled,
  setAutoSyncEnabled,
  getLastAutoSyncTime,
  getLastAutoPullTime,
  getLastAutoSyncError,
  subscribeAutoSyncStatus,
  type AutoSyncStatus
} from '../utils/autoCloudSync';
import { 
  AppDataBackup,
  ContrattoFitto, 
  Immobile, 
  Inquilino, 
  Proprietario, 
  RicevutaFitto, 
  SoggiornoBreve,
  SpesaBolletta, 
  SpesaManutenzione 
} from '../types';

interface GoogleDriveSyncPanelProps {
  data: {
    immobili: Immobile[];
    inquilini: Inquilino[];
    contratti: ContrattoFitto[];
    proprietari: Proprietario[];
    spese: SpesaBolletta[];
    manutenzioni: SpesaManutenzione[];
    ricevute: RicevutaFitto[];
    soggiorni?: SoggiornoBreve[];
  };
  onRestoreData?: (restoredData: AppDataBackup) => void;
}

export const GoogleDriveSyncPanel: React.FC<GoogleDriveSyncPanelProps> = ({ data, onRestoreData }) => {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [restoreSuccessMsg, setRestoreSuccessMsg] = useState<string | null>(null);
  const [cloudConflict, setCloudConflict] = useState<{ isNewer: boolean; modifiedTime: string } | null>(null);
  const [syncProgress, setSyncProgress] = useState<{ step: string; percentage: number } | null>(null);
  const [syncResult, setSyncResult] = useState<DriveSyncResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [autoSyncOn, setAutoSyncOn] = useState<boolean>(() => isAutoSyncEnabled());
  const [autoSyncStatus, setAutoSyncStatus] = useState<AutoSyncStatus>('idle');
  const [lastAutoSync, setLastAutoSync] = useState<number>(() => getLastAutoSyncTime());
  const [lastAutoPull, setLastAutoPull] = useState<number>(() => getLastAutoPullTime());
  // Il token salvato nel browser basta per Drive: l'account Firebase può mancare
  // (l'accesso con Google Identity Services non crea un utente Firebase).
  const [hasStoredToken, setHasStoredToken] = useState<boolean>(() => {
    try {
      return !!localStorage.getItem('gdrive_access_token');
    } catch {
      return false;
    }
  });
  const isDriveConnected = hasStoredToken || !!accessToken || !!currentUser;

  useEffect(() => {
    return subscribeAutoSyncStatus((status) => {
      setAutoSyncStatus(status);
      if (status === 'synced') {
        setLastAutoSync(getLastAutoSyncTime());
        setLastAutoPull(getLastAutoPullTime());
      }
    });
  }, []);

  const handleToggleAutoSync = () => {
    const next = !autoSyncOn;
    setAutoSyncEnabled(next);
    setAutoSyncOn(next);
  };

  useEffect(() => {
    const unsubscribe = initAuth(
      (user, token) => {
        setCurrentUser(user);
        setAccessToken(token);
      },
      () => {
        setCurrentUser(null);
        setAccessToken(null);
      }
    );
    return () => unsubscribe();
  }, []);

  const handleSignIn = async () => {
    setIsAuthenticating(true);
    setErrorMessage(null);
    try {
      const res = await googleSignIn();
      setCurrentUser(res.user);
      setAccessToken(res.accessToken);
      setHasStoredToken(!!res.accessToken);
    } catch (err: any) {
      setErrorMessage(err.message || 'Errore durante l\'accesso a Google.');
    } finally {
      setIsAuthenticating(false);
    }
  };

  const handleReconnect = async () => {
    setIsAuthenticating(true);
    setErrorMessage(null);
    try {
      await logoutGoogle();
      setCurrentUser(null);
      setAccessToken(null);
      setHasStoredToken(false);
      const res = await googleSignIn();
      setCurrentUser(res.user);
      setAccessToken(res.accessToken);
      setHasStoredToken(!!res.accessToken);
    } catch (err: any) {
      setErrorMessage(err.message || 'Errore durante la riconnessione a Google.');
    } finally {
      setIsAuthenticating(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await logoutGoogle();
      setCurrentUser(null);
      setAccessToken(null);
      setHasStoredToken(false);
      setSyncResult(null);
    } catch (err: any) {
      setErrorMessage(err.message || 'Errore durante la disconnessione.');
    }
  };

  const handleStartSync = async (forceOverwrite: boolean = false) => {
    let token = accessToken || (await getAccessToken());
    if (!token) {
      try {
        const res = await googleSignIn();
        setCurrentUser(res.user);
        setAccessToken(res.accessToken);
        setHasStoredToken(!!res.accessToken);
        token = res.accessToken;
      } catch (e: any) {
        setErrorMessage(e.message || 'Token Google non disponibile. Esegui l\'accesso.');
        return;
      }
    }
    executeSync(token, forceOverwrite);
  };

  const executeSync = async (token: string, forceOverwrite: boolean = false) => {
    setIsSyncing(true);
    setErrorMessage(null);
    setSyncResult(null);
    setCloudConflict(null);
    setRestoreSuccessMsg(null);

    try {
      const result = await syncToGoogleDriveCloud(
        data,
        token,
        (step, percentage) => {
          setSyncProgress({ step, percentage });
        },
        forceOverwrite
      );

      if (result.success) {
        setSyncResult(result);
      } else {
        if (result.cloudIsNewer) {
          setCloudConflict({
            isNewer: true,
            modifiedTime: result.cloudModifiedTime || '',
          });
        }
        setErrorMessage(result.error || 'Errore durante la sincronizzazione.');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Errore durante il salvataggio su Drive.');
    } finally {
      setIsSyncing(false);
      setSyncProgress(null);
    }
  };

  const handleStartRestore = async () => {
    let token = accessToken || (await getAccessToken());
    if (!token) {
      try {
        const res = await googleSignIn();
        setCurrentUser(res.user);
        setAccessToken(res.accessToken);
        setHasStoredToken(!!res.accessToken);
        token = res.accessToken;
      } catch (e: any) {
        setErrorMessage(e.message || 'Token Google non disponibile. Esegui l\'accesso.');
        return;
      }
    }
    executeRestore(token);
  };

  const executeRestore = async (token: string) => {
    setIsRestoring(true);
    setErrorMessage(null);
    setRestoreSuccessMsg(null);
    setCloudConflict(null);

    try {
      const result = await restoreFromGoogleDriveCloud(
        token,
        (step, percentage) => {
          setSyncProgress({ step, percentage });
        }
      );

      if (result.success && result.data) {
        if (onRestoreData) {
          onRestoreData(result.data);
        }
        const immCount = result.data.immobili?.length || 0;
        const inqCount = result.data.inquilini?.length || 0;
        const ricCount = result.data.ricevute?.length || 0;
        setRestoreSuccessMsg(
          `Dati scaricati e ripristinati da Google Drive con successo! (${immCount} immobili, ${inqCount} conduttori, ${ricCount} ricevute). Memoria locale e interfaccia aggiornate all'istante con i dati del PC.`
        );
      } else {
        setErrorMessage(result.error || 'Errore durante il download dal Cloud.');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Errore durante il download dal Cloud.');
    } finally {
      setIsRestoring(false);
      setSyncProgress(null);
    }
  };

  return (
    <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl space-y-5">
      
      {/* Intestazione Sezione */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-2xl bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30">
            <Cloud className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
              Sincronizzazione Cloud & Archiviazione Drive
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Archiviazione cloud gerarchica automatica: cartella master <code className="text-amber-700 dark:text-amber-300 font-mono">Gestione_Immobile</code>, sottocartelle <code className="text-indigo-700 dark:text-indigo-300 font-mono">Inquilini/</code> e <code className="text-amber-700 dark:text-amber-300 font-mono">Soggiorni_Brevi/</code>
            </p>
          </div>
        </div>

        {/* User Account / Sign In State */}
        {isDriveConnected ? (
          <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-2xl bg-slate-100/80 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700">
              {currentUser?.photoURL ? (
                <img 
                  src={currentUser.photoURL} 
                  alt={currentUser.displayName || 'Google'} 
                  className="w-5 h-5 rounded-full"
                />
              ) : (
                <div className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center text-[10px] font-bold">
                  G
                </div>
              )}
              <div className="text-left">
                <span className="text-xs font-semibold text-slate-900 dark:text-white block leading-tight">
                  {currentUser?.displayName || currentUser?.email?.split('@')[0] || 'Account Google'}
                </span>
                <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-mono leading-none">
                  Drive Connesso
                </span>
              </div>
            </div>

            <button
              onClick={handleReconnect}
              disabled={isAuthenticating}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-750 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700 transition"
              title="Riconnetti e rinnova i permessi Google Drive"
            >
              <RotateCcw className={`w-3.5 h-3.5 ${isAuthenticating ? 'animate-spin text-amber-600 dark:text-amber-400' : 'text-slate-600 dark:text-slate-400'}`} />
              <span>Riconnetti</span>
            </button>

            <button
              onClick={handleSignOut}
              className="p-2 text-slate-600 dark:text-slate-400 hover:text-rose-400 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800 transition"
              title="Disconnetti account Google"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <button
            onClick={handleSignIn}
            disabled={isAuthenticating}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-bold text-xs shadow-md transition active:scale-95 disabled:opacity-50 cursor-pointer"
          >
            {/* Google Icon */}
            <svg className="w-4 h-4" viewBox="0 0 48 48">
              <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
              <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
              <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
              <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
            </svg>
            <span>{isAuthenticating ? 'Accesso in corso...' : 'Collega Google Drive'}</span>
          </button>
        )}
      </div>

      {/* Errore o messaggi con pulsante rapido di Riconnessione */}
      {errorMessage && (
        <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 flex-shrink-0" />
            <span className="leading-relaxed">{errorMessage}</span>
          </div>
          <button
            onClick={handleReconnect}
            disabled={isAuthenticating}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shadow-md transition active:scale-95 flex-shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Riconnetti Google Drive</span>
          </button>
        </div>
      )}

      {/* Architettura Cloud Centralizzata JSON-Centric */}
      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 space-y-2.5">
        <div className="flex items-center gap-2 text-sky-600 dark:text-sky-400 font-bold text-xs sm:text-sm">
          <Database className="w-4 h-4 text-sky-600 dark:text-sky-400" />
          <span>Architettura Cloud JSON-Centric Centralizzata:</span>
        </div>
        <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
          L'applicazione archivia l'intero database in un unico file centralizzato su Google Drive:{' '}
          <code className="text-emerald-600 dark:text-emerald-400 font-mono font-bold bg-slate-100 dark:bg-slate-950 px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700">
            gestione_immobili_db.json
          </code>{' '}
          all'interno della cartella <code className="text-amber-700 dark:text-amber-300 font-mono">Gestione_Immobile</code>.
        </p>
        <div className="flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-400 pt-1 border-t border-slate-200 dark:border-slate-800">
          <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
          <span>Tutti i dati, le anagrafiche e gli allegati (PDF, Word, Excel, Foto) sono serializzati e sincronizzati atomicamente, garantendo disponibilità e leggibilità immediata sia su PC che su Smartphone.</span>
        </div>
      </div>

      {/* Interruttore Sincronizzazione Automatica */}
      <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
            Sincronizzazione automatica
          </div>
          <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
            Ogni modifica fatta da questo dispositivo viene salvata da sola su Drive. All'apertura, l'app scarica
            da sola i dati dal Drive se il file è più recente. Funziona su PC e su smartphone, dopo aver collegato
            Google Drive una volta su quel dispositivo.
          </p>
          {lastAutoPull > 0 && (
            <p className="text-[11px] text-slate-500 dark:text-slate-500">
              {`Ultimo download automatico dal Cloud: ${new Date(lastAutoPull).toLocaleString('it-IT')}`}
            </p>
          )}
          <p className="text-[11px] text-slate-500 dark:text-slate-500">
            {autoSyncStatus === 'syncing' && 'Salvataggio in corso...'}
            {autoSyncStatus === 'pending' && 'Modifica rilevata: salvataggio tra pochi secondi...'}
            {autoSyncStatus === 'synced' && `Ultimo salvataggio automatico: ${lastAutoSync ? new Date(lastAutoSync).toLocaleString('it-IT') : 'adesso'}`}
            {autoSyncStatus === 'offline' && 'Offline: salvataggio appena torna la connessione.'}
            {autoSyncStatus === 'not-connected' && 'Collega Google Drive per attivare il salvataggio automatico.'}
            {autoSyncStatus === 'error' &&
              `Ultimo salvataggio automatico non riuscito: ${getLastAutoSyncError() || 'motivo non disponibile'}`}
            {autoSyncStatus === 'idle' &&
              (lastAutoSync
                ? `Ultimo salvataggio automatico: ${new Date(lastAutoSync).toLocaleString('it-IT')}`
                : isDriveConnected
                  ? 'Nessuna modifica da salvare.'
                  : 'Collega Google Drive per attivare il salvataggio automatico.')}
          </p>
        </div>
        <button
          onClick={handleToggleAutoSync}
          role="switch"
          aria-checked={autoSyncOn}
          aria-label="Attiva o disattiva la sincronizzazione automatica"
          className={`flex-shrink-0 w-14 h-8 rounded-full border transition relative ${autoSyncOn ? 'bg-emerald-500 border-emerald-400' : 'bg-slate-300 dark:bg-slate-700 border-slate-400 dark:border-slate-600'}`}
        >
          <span
            className={`absolute top-1 w-6 h-6 rounded-full bg-white shadow transition-all ${autoSyncOn ? 'left-7' : 'left-1'}`}
          />
        </button>
      </div>

      {/* Progress Bar durante sincronizzazione */}
      {isSyncing && syncProgress && (
        <div className="p-4 rounded-2xl bg-indigo-50/90 dark:bg-indigo-950/40 border border-indigo-300 dark:border-indigo-800/50 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-indigo-800 dark:text-indigo-200 flex items-center gap-2">
              <RefreshCw className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 animate-spin" />
              {syncProgress.step}
            </span>
            <span className="font-mono font-bold text-indigo-700 dark:text-indigo-300">{syncProgress.percentage}%</span>
          </div>
          <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div 
              className="h-full bg-gradient-to-r from-indigo-500 to-emerald-400 transition-all duration-300 rounded-full"
              style={{ width: `${syncProgress.percentage}%` }}
            />
          </div>
        </div>
      )}

      {/* Risultato Positivo Sincronizzazione */}
      {syncResult && (
        <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-800 dark:text-emerald-200 space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
            <span>Sincronizzazione completata con successo su Google Drive!</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
            <div className="p-2.5 rounded-xl bg-white/80 dark:bg-slate-900/80 border border-emerald-500/20">
              <span className="text-[10px] text-slate-600 dark:text-slate-400 block">Conduttori Sincronizzati</span>
              <strong className="text-slate-900 dark:text-white font-mono text-sm">{syncResult.tenantsSyncedCount}</strong>
            </div>
            <div className="p-2.5 rounded-xl bg-white/80 dark:bg-slate-900/80 border border-emerald-500/20">
              <span className="text-[10px] text-slate-600 dark:text-slate-400 block">File & Schede Caricate</span>
              <strong className="text-slate-900 dark:text-white font-mono text-sm">{syncResult.filesSyncedCount}</strong>
            </div>
            <div className="p-2.5 rounded-xl bg-white/80 dark:bg-slate-900/80 border border-emerald-500/20 col-span-2 sm:col-span-1">
              <span className="text-[10px] text-slate-600 dark:text-slate-400 block">Cartella Master</span>
              <strong className="text-amber-700 dark:text-amber-300 font-mono text-xs">Gestione_Immobile</strong>
            </div>
          </div>

          {syncResult.mainFolderUrl && (
            <a
              href={syncResult.mainFolderUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition active:scale-95 shadow-md shadow-emerald-500/15 dark:shadow-emerald-950/50"
            >
              <span>Apri Cartella "Gestione_Immobile" su Google Drive</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      )}

      {/* Banner Notifica Successo Ripristino Cloud */}
      {restoreSuccessMsg && (
        <div className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-800 dark:text-emerald-200 text-xs flex items-start gap-3 animate-in fade-in">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 flex-shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-bold text-emerald-700 dark:text-emerald-300 text-sm">Dati Ripristinati da Google Drive!</div>
            <div className="leading-relaxed">{restoreSuccessMsg}</div>
          </div>
        </div>
      )}

      {/* Banner Conflitto Versione Cloud più recente */}
      {cloudConflict && (
        <div className="p-4 rounded-2xl bg-amber-500/15 border border-amber-500/40 text-amber-800 dark:text-amber-200 text-xs space-y-3 animate-in fade-in">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" />
            <div>
              <div className="font-bold text-amber-700 dark:text-amber-300 text-sm">File sul Cloud più recente del salvataggio locale!</div>
              <p className="text-slate-700 dark:text-slate-300 text-xs mt-1">
                Il file <code className="text-amber-700 dark:text-amber-300 font-mono">gestione_immobili_db.json</code> su Google Drive risulta modificato il{' '}
                <strong>{cloudConflict.modifiedTime ? new Date(cloudConflict.modifiedTime).toLocaleString('it-IT') : 'di recente'}</strong> (probabilmente aggiornato dal PC).
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              onClick={handleStartRestore}
              disabled={isRestoring}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md transition active:scale-95 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>SCARICA E RIPRISTINA DA CLOUD DRIVE (Consigliato)</span>
            </button>
            <button
              onClick={() => handleStartSync(true)}
              disabled={isSyncing}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-300 dark:border-slate-700 text-xs font-semibold transition cursor-pointer"
            >
              <span>Forza Sovrascrittura su Drive</span>
            </button>
          </div>
        </div>
      )}

      {/* Progress Bar durante ripristino o sincronizzazione */}
      {isRestoring && syncProgress && (
        <div className="p-4 rounded-2xl bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800/50 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
              <RefreshCw className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 animate-spin" />
              {syncProgress.step}
            </span>
            <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300">{syncProgress.percentage}%</span>
          </div>
          <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div 
              className="h-full bg-gradient-to-r from-emerald-500 to-teal-300 transition-all duration-300 rounded-full"
              style={{ width: `${syncProgress.percentage}%` }}
            />
          </div>
        </div>
      )}

      {/* Pulsanti Azione Principali: Ripristino Forzato da Cloud e Sincronizzazione */}
      <div className="pt-2 border-t border-slate-200 dark:border-slate-800/80 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          
          {/* PULSANTE 1 (PUNTO 2 RICHIESTO): SCARICA E RIPRISTINA DA CLOUD DRIVE */}
          <button
            onClick={handleStartRestore}
            disabled={isRestoring || isSyncing}
            className="flex flex-col items-start gap-1 p-3.5 rounded-2xl bg-emerald-50/90 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 border border-emerald-600/60 text-slate-900 dark:text-white font-bold text-xs shadow-lg shadow-emerald-500/15 dark:shadow-emerald-950/40 transition active:scale-[0.98] disabled:opacity-50 cursor-pointer text-left"
          >
            <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-bold text-sm">
              {isRestoring ? (
                <RefreshCw className="w-4 h-4 animate-spin text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Download className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              )}
              <span>{isRestoring ? 'Download in corso...' : 'SCARICA E RIPRISTINA DA CLOUD DRIVE'}</span>
            </div>
            <span className="text-[11px] text-slate-700 dark:text-slate-300 font-normal leading-relaxed">
              Legge <code className="text-emerald-700 dark:text-emerald-300 font-mono">gestione_immobili_db.json</code> da Drive, sovrascrive la memoria locale e aggiorna all'istante l'interfaccia con i dati del PC.
            </span>
          </button>

          {/* PULSANTE 2: SALVA & SINCRONIZZA SU CLOUD DRIVE */}
          <button
            onClick={() => handleStartSync(false)}
            disabled={isSyncing || isRestoring}
            className="flex flex-col items-start gap-1 p-3.5 rounded-2xl bg-indigo-50/90 dark:bg-indigo-950/50 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 border border-indigo-600/60 text-slate-900 dark:text-white font-bold text-xs shadow-lg shadow-indigo-500/15 dark:shadow-indigo-950/40 transition active:scale-[0.98] disabled:opacity-50 cursor-pointer text-left"
          >
            <div className="flex items-center gap-2 text-indigo-700 dark:text-indigo-300 font-bold text-sm">
              {isSyncing ? (
                <RefreshCw className="w-4 h-4 animate-spin text-indigo-600 dark:text-indigo-400" />
              ) : (
                <CloudUpload className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              )}
              <span>{isSyncing ? 'Sincronizzazione in corso...' : 'SALVA & SINCRONIZZA SU CLOUD DRIVE'}</span>
            </div>
            <span className="text-[11px] text-slate-700 dark:text-slate-300 font-normal leading-relaxed">
              Salva e archivia i dati e documenti correnti nella cartella <code className="text-amber-700 dark:text-amber-300 font-mono">Gestione_Immobile</code> di Google Drive con controllo timestamp preventivo.
            </span>
          </button>

        </div>

        <div className="text-xs text-slate-600 dark:text-slate-400 flex items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
            <span>I dati locali restano sempre memorizzati in locale e protetti nel browser</span>
          </div>
        </div>
      </div>

    </div>
  );
};
