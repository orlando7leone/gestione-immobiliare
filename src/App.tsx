/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { 
  Building2, 
  Menu, 
  Plus, 
  FileSpreadsheet, 
  Database, 
  FileCheck2, 
  Receipt, 
  ShieldCheck,
  MoreVertical,
  X,
  Cloud,
  CloudUpload,
  CloudDownload,
  Loader2,
  CalendarDays,
  UserCheck,
  Users,
  Download,
  Wrench,
  RotateCcw
} from 'lucide-react';
import { resetAttachmentPreferences } from './utils/attachmentPreferences';

import { 
  AppDataBackup, 
  ContrattoFitto, 
  Immobile, 
  Inquilino, 
  Proprietario, 
  RicevutaFitto, 
  SezioneMenu, 
  SoggiornoBreve,
  SpesaBolletta, 
  SpesaManutenzione,
  SubTabFitto 
} from './types';
import { 
  INITIAL_CONTRATTI, 
  INITIAL_IMMOBILI, 
  INITIAL_INQUILINI, 
  INITIAL_MANUTENZIONI, 
  INITIAL_PROPRIETARI, 
  INITIAL_RICEVUTE, 
  INITIAL_SOGGIORNI,
  INITIAL_SPESE 
} from './data/initialData';

import { SidebarNavigation } from './components/SidebarNavigation';
import { LoginScreen } from './components/LoginScreen';
import { LocalUserBadge } from './components/LocalUserBadge';
import { ViewPanoramica } from './components/views/ViewPanoramica';
import { ViewProprietari } from './components/views/ViewProprietari';
import { ViewImmobili } from './components/views/ViewImmobili';
import { ViewInquilini } from './components/views/ViewInquilini';
import { ViewFittoRipartizioni } from './components/views/ViewFittoRipartizioni';
import { ViewSoggiorni } from './components/views/ViewSoggiorni';
import { ViewManutenzioni } from './components/views/ViewManutenzioni';
import { ViewRicevute } from './components/views/ViewRicevute';
import { ViewBackupExport } from './components/views/ViewBackupExport';

import { ModalNuovoContratto } from './components/ModalNuovoContratto';
import { ModalTenant } from './components/ModalTenant';
import { ModalExpense } from './components/ModalExpense';
import { ModalProperty } from './components/ModalProperty';
import { ModalProprietario } from './components/ModalProprietario';
import { ModalSoggiorno } from './components/ModalSoggiorno';
import { ModalManutenzione } from './components/ModalManutenzione';
import { ModalTabSpeseEditor } from './components/ModalTabSpeseEditor';
import { ModalBackupSync } from './components/ModalBackupSync';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ThemeToggle } from './components/common/ThemeToggle';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAUpdateManager } from './components/PWAUpdateManager';
import { APP_VERSION } from './constants/version';
import { deleteFileFromIndexedDB } from './utils/indexedDBStorage';
import { syncToGoogleDriveCloud, restoreFromGoogleDriveCloud } from './utils/googleDriveSync';
import { getOrRequestAccessToken } from './utils/firebaseAuth';
import {
  scheduleAutoCloudSync,
  resetAutoCloudSync,
  runAutoCloudPull,
  hasPendingAutoCloudSync,
  setAutoCloudDataApplier,
  markAutoCloudReady,
} from './utils/autoCloudSync';
import { generateContractId, normalizeImmobile, parseDateDDMMYYYY, parseDateFlexible, matchesImmobile } from './utils/dateCalculations';
import { exportReportCompletoExcel } from './utils/exportImport';
import { ToastContainer, showToast } from './components/ToastNotification';
import { validateAndPreserveAttachments, sanitizeEntityDeep } from './utils/attachmentIntegrity';

const CURRENT_APP_VERSION = APP_VERSION;
const STORAGE_KEY_VERSION = 'app_current_version_v3';
const STORAGE_KEY_IMMOBILI = 'app_immobili_v3';
const STORAGE_KEY_INQUILINI = 'app_inquilini_v3';
const STORAGE_KEY_CONTRATTI = 'app_contratti_v3';
const STORAGE_KEY_PROPRIETARI = 'app_proprietari_v3';
const STORAGE_KEY_SPESE = 'app_spese_v3';
const STORAGE_KEY_MANUTENZIONI = 'app_manutenzioni_v3';
const STORAGE_KEY_RICEVUTE = 'app_ricevute_v3';
const STORAGE_KEY_SOGGIORNI = 'app_soggiorni_v3';
const STORAGE_KEY_SELECTED_IMM = 'app_selected_immobile_v3';
const STORAGE_KEY_ACTIVE_SECTION = 'app_active_section_v3';
const STORAGE_KEY_AUTH_SESSION = 'app_auth_session_v3';
const STORAGE_KEY_AUTH_USERNAME = 'app_auth_username';

export default function App() {
  // Autenticazione Locale Semplice (v3.6)
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    return localStorage.getItem(STORAGE_KEY_AUTH_SESSION) === 'true';
  });

  const [currentUsername, setCurrentUsername] = useState<string>(() => {
    return localStorage.getItem(STORAGE_KEY_AUTH_USERNAME) || 'admin';
  });

  const handleLogout = () => {
    localStorage.removeItem(STORAGE_KEY_AUTH_SESSION);
    resetAutoCloudSync();
    setIsAuthenticated(false);
  };

  // Controllo versione v3.6 e svuotamento cache statica PWA
  useEffect(() => {
    const savedVer = localStorage.getItem(STORAGE_KEY_VERSION);
    if (savedVer !== CURRENT_APP_VERSION) {
      localStorage.setItem(STORAGE_KEY_VERSION, CURRENT_APP_VERSION);
      if ('caches' in window) {
        caches.keys().then((names) => {
          names.forEach((name) => {
            caches.delete(name);
          });
        }).catch((err) => console.warn('Cache clearing error:', err));
      }
    }
  }, []);

  // Funzione universale di reset scorrimento a inizio pagina (Requisito 2)
  const forceScrollToTop = () => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as any });
    if (document.documentElement) document.documentElement.scrollTop = 0;
    if (document.body) document.body.scrollTop = 0;
    const mainEl = document.querySelector('main');
    if (mainEl) mainEl.scrollTop = 0;
  };

  // 1. STATO SEZIONE ATTIVA - All'avvio dell'applicazione posizionarsi sempre al menu "Gestionale" (Requisito 10)
  const [activeSection, setActiveSection] = useState<SezioneMenu>('panoramica');

  const [isOpenMobileMenu, setIsOpenMobileMenu] = useState(false);
  const [isMobileQuickMenuOpen, setIsMobileQuickMenuOpen] = useState(false);

  // 2. STATO ENTITA' CON LOCALSTORAGE PERSISTENCE (RIMOZIONE CARICAMENTO AUTOMATICO DATI DEMO)
  // Se LocalStorage è vuoto, il sistema rimane pulito ([]) in attesa di Cloud Drive o importazione utente.
  const [immobili, setImmobili] = useState<Immobile[]>(() => {
    const s = localStorage.getItem(STORAGE_KEY_IMMOBILI);
    if (s) { try { return JSON.parse(s); } catch (e) { /* fallback */ } }
    return [];
  });

  const [inquilini, setInquilini] = useState<Inquilino[]>(() => {
    const s = localStorage.getItem(STORAGE_KEY_INQUILINI);
    if (s) { try { return JSON.parse(s); } catch (e) { /* fallback */ } }
    return [];
  });

  const [contratti, setContratti] = useState<ContrattoFitto[]>(() => {
    const s = localStorage.getItem(STORAGE_KEY_CONTRATTI);
    if (s) { try { return JSON.parse(s); } catch (e) { /* fallback */ } }
    return [];
  });

  const [proprietari, setProprietari] = useState<Proprietario[]>(() => {
    const s = localStorage.getItem(STORAGE_KEY_PROPRIETARI);
    if (s) { try { return JSON.parse(s); } catch (e) { /* fallback */ } }
    return [];
  });

  const [spese, setSpese] = useState<SpesaBolletta[]>(() => {
    const s = localStorage.getItem(STORAGE_KEY_SPESE);
    if (s) { try { return JSON.parse(s); } catch (e) { /* fallback */ } }
    return [];
  });

  const [manutenzioni, setManutenzioni] = useState<SpesaManutenzione[]>(() => {
    const s = localStorage.getItem(STORAGE_KEY_MANUTENZIONI);
    if (s) { try { return JSON.parse(s); } catch (e) { /* fallback */ } }
    return [];
  });

  const [ricevute, setRicevute] = useState<RicevutaFitto[]>(() => {
    const s = localStorage.getItem(STORAGE_KEY_RICEVUTE);
    if (s) { try { return JSON.parse(s); } catch (e) { /* fallback */ } }
    return [];
  });

  const [soggiorni, setSoggiorni] = useState<SoggiornoBreve[]>(() => {
    const s = localStorage.getItem(STORAGE_KEY_SOGGIORNI);
    if (s) { try { return JSON.parse(s); } catch (e) { /* fallback */ } }
    return [];
  });

  const [selectedImmobile, setSelectedImmobile] = useState<string>(() => {
    return localStorage.getItem(STORAGE_KEY_SELECTED_IMM) || 'TUTTI';
  });

  const [fittoSubTab, setFittoSubTab] = useState<SubTabFitto>('storico_spese_inquilino');
  const [targetInquilinoId, setTargetInquilinoId] = useState<string | undefined>(undefined);

  // 3. STATI MODALI
  const [isContractModalOpen, setIsContractModalOpen] = useState(false);
  const [editingContract, setEditingContract] = useState<ContrattoFitto | null>(null);
  const [isTenantModalOpen, setIsTenantModalOpen] = useState(false);
  const [editingTenant, setEditingTenant] = useState<Inquilino | null>(null);
  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<SpesaBolletta | null>(null);
  const [isPropertyModalOpen, setIsPropertyModalOpen] = useState(false);
  const [editingProperty, setEditingProperty] = useState<Immobile | null>(null);
  const [isProprietarioModalOpen, setIsProprietarioModalOpen] = useState(false);
  const [editingProprietario, setEditingProprietario] = useState<Proprietario | null>(null);
  const [isSoggiornoModalOpen, setIsSoggiornoModalOpen] = useState(false);
  const [editingSoggiorno, setEditingSoggiorno] = useState<SoggiornoBreve | null>(null);
  const [isManutenzioneModalOpen, setIsManutenzioneModalOpen] = useState(false);
  const [editingManutenzione, setEditingManutenzione] = useState<SpesaManutenzione | null>(null);
  const [isTabSpeseEditorOpen, setIsTabSpeseEditorOpen] = useState(false);
  const [isBackupSyncOpen, setIsBackupSyncOpen] = useState(false);

  // Reset scorrimento forzato a inizio pagina (Requisito 2)
  useEffect(() => {
    forceScrollToTop();
  }, [
    activeSection,
    fittoSubTab,
    isContractModalOpen,
    isTenantModalOpen,
    isExpenseModalOpen,
    isManutenzioneModalOpen,
    isPropertyModalOpen,
    isTabSpeseEditorOpen,
    isBackupSyncOpen
  ]);

  // Funzione di bonifica e spurgo di emergenza per azzerare Base64 orfani e chiavi duplicate legacy
  const purgeLegacyLocalStorageBloat = () => {
    try {
      // 1. Rimuovi le chiavi duplicate legacy che raddoppiavano il consumo di memoria
      const legacyDuplicateKeys = [
        'app_spese', 'app_contratti', 'app_inquilini', 'app_immobili', 
        'app_proprietari', 'app_soggiorni', 'app_manutenzioni', 'app_ricevute'
      ];
      legacyDuplicateKeys.forEach(k => {
        try { localStorage.removeItem(k); } catch {}
      });

      // 2. Bonifica e pulizia profonda delle chiavi primarie _v3
      const primaryKeys = [
        STORAGE_KEY_SPESE,
        STORAGE_KEY_CONTRATTI,
        STORAGE_KEY_INQUILINI,
        STORAGE_KEY_IMMOBILI,
        STORAGE_KEY_PROPRIETARI,
        STORAGE_KEY_SOGGIORNI,
        STORAGE_KEY_MANUTENZIONI,
        STORAGE_KEY_RICEVUTE
      ];

      primaryKeys.forEach(k => {
        try {
          const raw = localStorage.getItem(k);
          if (raw && (raw.length > 50000 || raw.includes('data:') || raw.includes('dataUrl') || raw.includes('fileData') || raw.includes('blob') || raw.includes('base64'))) {
            const parsed = JSON.parse(raw);
            const cleaned = sanitizeEntityDeep(parsed);
            localStorage.removeItem(k);
            localStorage.setItem(k, JSON.stringify(cleaned));
            console.log(`[StoragePurge] Bonificata e alleggerita chiave "${k}". Spazio liberato!`);
          }
        } catch {}
      });
    } catch (e) {
      console.warn('[StoragePurge] Errore bonifica memoria:', e);
    }
  };

  // Bonifica storage all'avvio dell'applicazione
  useEffect(() => {
    purgeLegacyLocalStorageBloat();
  }, []);

  // Sincronizzazione automatica e difensiva con LocalStorage (Safe Rendering & Quota Protection v5.63)
  const safeSaveToLocalStorage = (key: string, data: any) => {
    try {
      if (typeof data === 'string') {
        localStorage.setItem(key, data);
        return;
      }
      // Sanitizzazione totale v5.63: rimuove proprietà dataUrl, blob, fileData e qualsiasi stringa Base64
      // Garantisce che il LocalStorage contenga ESCLUSIVAMENTE metadati testuali e fileId (<100KB)
      const cleaned = sanitizeEntityDeep(data);
      const serialized = JSON.stringify(cleaned);
      localStorage.setItem(key, serialized);
    } catch (err) {
      console.warn(`[SafeStorage] Attenzione: salvataggio su ${key} non riuscito, avvio bonifica emergenza:`, err);
      try {
        purgeLegacyLocalStorageBloat();
        const cleaned = sanitizeEntityDeep(data);
        localStorage.setItem(key, JSON.stringify(cleaned));
      } catch (retryErr) {
        console.error(`[SafeStorage] Errore quota su ${key} arginato con successo:`, retryErr);
      }
    }
  };

  useEffect(() => { safeSaveToLocalStorage(STORAGE_KEY_ACTIVE_SECTION, activeSection); }, [activeSection]);
  useEffect(() => { safeSaveToLocalStorage(STORAGE_KEY_SELECTED_IMM, selectedImmobile); }, [selectedImmobile]);
  useEffect(() => { safeSaveToLocalStorage(STORAGE_KEY_IMMOBILI, immobili); }, [immobili]);
  useEffect(() => { safeSaveToLocalStorage(STORAGE_KEY_INQUILINI, inquilini); }, [inquilini]);
  useEffect(() => { safeSaveToLocalStorage(STORAGE_KEY_CONTRATTI, contratti); }, [contratti]);
  useEffect(() => { safeSaveToLocalStorage(STORAGE_KEY_PROPRIETARI, proprietari); }, [proprietari]);
  useEffect(() => { safeSaveToLocalStorage(STORAGE_KEY_SPESE, spese); }, [spese]);
  useEffect(() => { safeSaveToLocalStorage(STORAGE_KEY_MANUTENZIONI, manutenzioni); }, [manutenzioni]);
  useEffect(() => { safeSaveToLocalStorage(STORAGE_KEY_RICEVUTE, ricevute); }, [ricevute]);
  useEffect(() => { safeSaveToLocalStorage(STORAGE_KEY_SOGGIORNI, soggiorni); }, [soggiorni]);

  // Sincronizzazione automatica su Google Drive (PC e smartphone)
  // Ogni modifica ai dati mette in coda un salvataggio del database "gestione_immobili_db.json".
  const hasMountedAutoSync = useRef(false);
  useEffect(() => {
    if (!isAuthenticated) return;
    // Il primo avvio non deve salvare: evita di sovrascrivere il Cloud con lo stato iniziale.
    if (!hasMountedAutoSync.current) {
      hasMountedAutoSync.current = true;
      return;
    }
    scheduleAutoCloudSync(() => ({
      immobili,
      inquilini,
      contratti,
      proprietari,
      spese,
      manutenzioni,
      ricevute,
      soggiorni,
    }));
  }, [immobili, inquilini, contratti, proprietari, spese, manutenzioni, ricevute, soggiorni, isAuthenticated]);

  // Download automatico all'apertura: se il file su Google Drive è più recente dei dati
  // di questo dispositivo, scarica il database e lo applica. Vale per PC e smartphone.
  // Permette al salvataggio automatico di scaricare dal Cloud quando il file è più recente.
  useEffect(() => {
    if (!isAuthenticated) return;
    setAutoCloudDataApplier(handleRestoreBackup);
  }, [isAuthenticated]);

  const hasPulledAutoCloud = useRef(false);
  useEffect(() => {
    if (!isAuthenticated || hasPulledAutoCloud.current) return;
    hasPulledAutoCloud.current = true;
    const timer = setTimeout(() => {
      // Solo dopo questo primo download il salvataggio automatico può partire.
      void runAutoCloudPull(handleRestoreBackup).finally(() => markAutoCloudReady());
    }, 2000);
    return () => clearTimeout(timer);
  }, [isAuthenticated]);

  // Ritorno in primo piano (caso tipico dello smartphone: l'app resta aperta in background).
  // Senza questo controllo l'app mostrerebbe dati vecchi finché non viene ricaricata.
  useEffect(() => {
    if (!isAuthenticated) return;
    let lastCheck = 0;
    const onVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      const now = Date.now();
      if (now - lastCheck < 10000) return;
      // Non scaricare mentre ci sono modifiche locali non ancora inviate al Cloud.
      if (hasPendingAutoCloudSync()) return;
      lastCheck = now;
      void runAutoCloudPull(handleRestoreBackup);
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [isAuthenticated]);

  // ASSEGNAZIONE E MIGRAZIONE RETROATTIVA CONTRACT_ID (v5.01)
  // Per le bollette mono-contratto, collega il contract_id corrispondente.
  // Per le bollette multi-contratto o annuali (es. TARI, Acqua conguagli che intersecano più contratti):
  // NON associa un singolo contract_id e lascia la spesa a livello di immobile in modo che
  // venga ripartita pro-quota giorni su ciascun contratto da calcolaRipartizioneBolletta.
  useEffect(() => {
    if (spese.length > 0 && contratti.length > 0) {
      let hasChanges = false;
      const migrated = spese.map(s => {
        const dStart = parseDateFlexible(s.periodoDa) || parseDateDDMMYYYY(s.periodoDa);
        const dEnd = parseDateFlexible(s.periodoA) || parseDateDDMMYYYY(s.periodoA);

        const overlappingContracts = contratti.filter(c => {
          if (normalizeImmobile(c.immobile) !== normalizeImmobile(s.immobile)) return false;
          if (!dStart || !dEnd) return false;
          const cStart = parseDateFlexible(c.dataInizio) || parseDateDDMMYYYY(c.dataInizio);
          const cEnd = (c.dataFineEffettiva || c.dataFineIniziale) 
            ? (parseDateFlexible(c.dataFineEffettiva || c.dataFineIniziale) || parseDateDDMMYYYY(c.dataFineEffettiva || c.dataFineIniziale))
            : null;
          if (cStart && cStart > dEnd) return false;
          if (cEnd && cEnd < dStart) return false;
          return true;
        });

        // Caso 1: Bolletta multi-contratto (es. TARI annuale che copre più locazioni nello stesso anno)
        if (overlappingContracts.length > 1) {
          if (s.contract_id || s.contrattoId) {
            hasChanges = true;
            return {
              ...s,
              contrattoId: undefined,
              contract_id: undefined,
            };
          }
          return s;
        }

        // Caso 2: Bolletta che copre esattamente un solo contratto specifico ed era priva di ID
        if (overlappingContracts.length === 1 && (!s.contract_id || !s.contrattoId)) {
          const matchedC = overlappingContracts[0];
          hasChanges = true;
          const cId = matchedC.contract_id || matchedC.id;
          return {
            ...s,
            contrattoId: matchedC.id,
            contract_id: cId,
            inquilinoId: s.inquilinoId || matchedC.inquilinoId,
            tenant_id: s.tenant_id || matchedC.inquilinoId,
            inquilinoNome: s.inquilinoNome || matchedC.inquilinoNome,
          };
        }

        return s;
      });

      if (hasChanges) {
        setSpese(migrated);
        safeSaveToLocalStorage(STORAGE_KEY_SPESE, migrated);
      }
    }
  }, [contratti]);

  // Handler Contratti (con modifica manuale di contract_id, aggiornamento a cascata in TAB_SPESE e preservazione allegati)
  const handleSaveContract = async (saved: ContrattoFitto) => {
    console.log('[App:handleSaveContract] START -> Ricevuto contratto:', {
      id: saved.id,
      contract_id: saved.contract_id,
      immobile: saved.immobile,
      inquilinoNome: saved.inquilinoNome,
      allegatiCount: saved.allegati?.length,
      allegati: saved.allegati?.map(a => ({ id: a.id, fileId: a.fileId, nome: a.nome, hasDataUrl: Boolean(a.dataUrl && a.dataUrl.length > 50) }))
    });

    let oldContractId: string | undefined;
    const existing = contratti.find(c => c.id === saved.id || (c.contract_id && saved.contract_id && c.contract_id === saved.contract_id));
    const preservedAllegati = await validateAndPreserveAttachments(saved.allegati, existing?.allegati);
    const finalSaved = sanitizeEntityDeep<ContrattoFitto>({ ...saved, allegati: preservedAllegati });

    setContratti(prev => {
      // Cerca corrispondenza univoca per ID o per contract_id per evitare la creazione di doppi contratti
      const idx = prev.findIndex(c => c.id === finalSaved.id || (c.contract_id && finalSaved.contract_id && c.contract_id === finalSaved.contract_id));
      let next: ContrattoFitto[];
      if (idx >= 0) {
        oldContractId = prev[idx].contract_id || prev[idx].id;
        next = [...prev];
        next[idx] = {
          ...finalSaved,
          id: prev[idx].id,
          contract_id: finalSaved.contract_id || oldContractId,
        };
      } else {
        const generatedId = finalSaved.contract_id || generateContractId(finalSaved.immobile, finalSaved.dataInizio, prev);
        next = [{ ...finalSaved, contract_id: generatedId }, ...prev];
      }
      safeSaveToLocalStorage(STORAGE_KEY_CONTRATTI, next);
      console.log(`[App:handleSaveContract] SUCCESS -> Contratto salvato in state e storage:`, {
        id: finalSaved.id,
        contract_id: finalSaved.contract_id,
        allegatiCount: finalSaved.allegati?.length,
      });
      return next;
    });

    // Aggiornamento automatico in cascata del contract_id su tutte le ripartizioni collegate in TAB_SPESE (v5.01)
    if (finalSaved.contract_id) {
      setSpese(prevSpese => {
        let hasChanges = false;
        const updated = prevSpese.map(s => {
          const isMatch = Boolean(
            (s.contrattoId && (s.contrattoId === finalSaved.id || (oldContractId && s.contrattoId === oldContractId))) ||
            (s.contract_id && (s.contract_id === finalSaved.id || (oldContractId && s.contract_id === oldContractId)))
          );
          if (isMatch && s.contract_id !== finalSaved.contract_id) {
            hasChanges = true;
            return {
              ...s,
              contract_id: finalSaved.contract_id,
              contrattoId: finalSaved.id,
            };
          }
          return s;
        });
        if (hasChanges) {
          safeSaveToLocalStorage(STORAGE_KEY_SPESE, updated);
          return updated;
        }
        return prevSpese;
      });
    }

    // Sincronizza i dati anagrafici essenziali dell'inquilino (MAI gli allegati del contratto, che risiedono esclusivamente sotto il contract_id)
    setInquilini(prev => {
      const idx = prev.findIndex(i => 
        (finalSaved.inquilinoId && i.id === finalSaved.inquilinoId) ||
        (i.nome && i.nome.trim().toLowerCase() === finalSaved.inquilinoNome.trim().toLowerCase())
      );
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = {
          ...next[idx],
          immobile: finalSaved.immobile,
          canoneMensile: finalSaved.canoneMensile,
          dataEntrata: finalSaved.dataInizio,
          dataUscita: finalSaved.stato === 'attivo' ? '' : (finalSaved.dataFineEffettiva || finalSaved.dataFineIniziale),
          attivo: finalSaved.stato === 'attivo',
          depositoCauzionale: finalSaved.deposito,
          // Allegati contratto isolati e NON propagati alla scheda personale dell'inquilino
        };
        safeSaveToLocalStorage(STORAGE_KEY_INQUILINI, next);
        return next;
      }
      return prev;
    });

    // Ricalcola TAB_SPESE in tempo reale alla modifica del contratto o delle date
    setSpese(sps => [...sps]);

    setEditingContract(null);
  };

  // Effetto di Allineamento e Re-linking per ID Unico (v5.01)
  // Garantisce integrità relazionale: contract_id univoco e immutabile su tutti i contratti
  // Effetto di Allineamento e Re-linking per ID Unico (v5.01)
  // BLOCCO RESET DATI DI DEFAULT AL REFRESH (PERSISTENZA RIGIDA):
  // Non inietta MAI dati di esempio se l'utente ha già salvato i propri dati o se lo storage è inizializzato.
  useEffect(() => {
    const isAlreadyInitialized = Boolean(
      localStorage.getItem('gestione_immobili_initialized_v5') ||
      localStorage.getItem(STORAGE_KEY_SPESE) ||
      localStorage.getItem(STORAGE_KEY_CONTRATTI) ||
      localStorage.getItem(STORAGE_KEY_INQUILINI)
    );

    // Se l'applicazione è appena stata avviata per la prima volta assoluta (storage vergine), marca l'avvenuta inizializzazione
    if (!isAlreadyInitialized) {
      localStorage.setItem('gestione_immobili_initialized_v5', 'true');
    }

    // 1. Garantisce contract_id valido per ogni contratto esistente senza sovrascrivere o iniettare contratti demo
    setContratti(prevCtrs => prevCtrs.map((c, idx) => {
      if (!c.contract_id) {
        const cId = generateContractId(c.immobile, c.dataInizio, prevCtrs.slice(0, idx));
        return { ...c, contract_id: cId };
      }
      return c;
    }));

    // 2. Auto-allineamento di sicurezza relazionale per entità esistenti (inquilinoId e tenant_id)
    setContratti(prevCtrs => prevCtrs.map(c => {
      if (!c.inquilinoId || !c.tenant_id) {
        const match = inquilini.find(i => i.nome.trim().toLowerCase() === c.inquilinoNome.trim().toLowerCase());
        if (match) return { ...c, inquilinoId: match.id, tenant_id: match.id };
      }
      return c;
    }));

    setSpese(prevSpese => prevSpese.map(s => {
      if ((!s.inquilinoId || !s.tenant_id) && s.inquilinoNome) {
        const match = inquilini.find(i => i.nome.trim().toLowerCase() === s.inquilinoNome?.trim().toLowerCase());
        if (match) return { ...s, inquilinoId: match.id, tenant_id: match.id };
      }
      return s;
    }));

    setRicevute(prevRicevute => prevRicevute.map(r => {
      if ((!r.inquilinoId || !r.tenant_id) && r.inquilinoNome) {
        const match = inquilini.find(i => i.nome.trim().toLowerCase() === r.inquilinoNome?.trim().toLowerCase());
        if (match) return { ...r, inquilinoId: match.id, tenant_id: match.id };
      }
      return r;
    }));
  }, []);

  // Handler Inquilini (Single Source of Truth per ID unico - v4.12.3 / v5.61 / v5.62)
  const handleSaveTenant = async (saved: Inquilino) => {
    console.log('[App:handleSaveTenant] START -> Ricevuto inquilino:', {
      id: saved.id,
      nome: saved.nome,
      codiceFiscale: saved.codiceFiscale,
      allegatiCount: saved.allegati?.length,
      allegati: saved.allegati?.map(a => ({ id: a.id, fileId: a.fileId, nome: a.nome, hasDataUrl: Boolean(a.dataUrl && a.dataUrl.length > 50) }))
    });

    let oldTenantName: string | undefined = undefined;
    const existing = inquilini.find(i => i.id === saved.id || (i.nome && saved.nome && i.nome.trim().toLowerCase() === saved.nome.trim().toLowerCase()));
    const preservedAllegati = await validateAndPreserveAttachments(saved.allegati, existing?.allegati);
    const finalSaved = sanitizeEntityDeep<Inquilino>({ ...saved, id: existing?.id || saved.id, allegati: preservedAllegati });

    setInquilini(prev => {
      const idx = prev.findIndex(i => i.id === finalSaved.id || (i.nome && finalSaved.nome && i.nome.trim().toLowerCase() === finalSaved.nome.trim().toLowerCase()));
      let next: Inquilino[];
      if (idx >= 0) {
        oldTenantName = prev[idx].nome;
        next = [...prev];
        next[idx] = { ...finalSaved, id: prev[idx].id };
      } else {
        next = [finalSaved, ...prev];
      }
      safeSaveToLocalStorage(STORAGE_KEY_INQUILINI, next);
      console.log(`[App:handleSaveTenant] SUCCESS -> Inquilino salvato in state e storage:`, {
        id: finalSaved.id,
        nome: finalSaved.nome,
        allegatiCount: finalSaved.allegati?.length,
      });
      return next;
    });

    // 1. RE-LINKING E PROPAGAZIONE RINOMINA SU TUTTI I CONTRATTI STORICI E ATTIVI
    setContratti(prev => prev.map(c => {
      const isMatch = (c.inquilinoId && c.inquilinoId === finalSaved.id) ||
                      (c.tenant_id && c.tenant_id === finalSaved.id) ||
                      (oldTenantName && c.inquilinoNome && c.inquilinoNome.trim().toLowerCase() === oldTenantName.trim().toLowerCase()) ||
                      (c.inquilinoNome && c.inquilinoNome.trim().toLowerCase() === finalSaved.nome.trim().toLowerCase());
      if (isMatch) {
        return {
          ...c,
          inquilinoId: finalSaved.id,
          tenant_id: finalSaved.id,
          inquilinoNome: finalSaved.nome,
        };
      }
      return c;
    }));

    // 2. RE-LINKING E PROPAGAZIONE RINOMINA SU TUTTE LE SPESE (TAB_SPESE)
    setSpese(prev => prev.map(sp => {
      const isMatch = (sp.inquilinoId && sp.inquilinoId === finalSaved.id) ||
                      (sp.tenant_id && sp.tenant_id === finalSaved.id) ||
                      (oldTenantName && sp.inquilinoNome && sp.inquilinoNome.trim().toLowerCase() === oldTenantName.trim().toLowerCase()) ||
                      (sp.inquilinoNome && sp.inquilinoNome.trim().toLowerCase() === finalSaved.nome.trim().toLowerCase());
      if (isMatch) {
        return {
          ...sp,
          inquilinoId: finalSaved.id,
          tenant_id: finalSaved.id,
          inquilinoNome: finalSaved.nome,
        };
      }
      return sp;
    }));

    // 3. RE-LINKING E PROPAGAZIONE SU TUTTE LE RICEVUTE (PREGRESSE ED EMETTENDE)
    setRicevute(prev => prev.map(r => {
      const isMatch = (r.inquilinoId && r.inquilinoId === finalSaved.id) ||
                      (r.tenant_id && r.tenant_id === finalSaved.id) ||
                      (oldTenantName && r.inquilinoNome && r.inquilinoNome.trim().toLowerCase() === oldTenantName.trim().toLowerCase()) ||
                      (r.inquilinoNome && r.inquilinoNome.trim().toLowerCase() === finalSaved.nome.trim().toLowerCase());
      if (isMatch) {
        return {
          ...r,
          inquilinoId: finalSaved.id,
          tenant_id: finalSaved.id,
          inquilinoNome: finalSaved.nome,
        };
      }
      return r;
    }));

    // 4. RE-LINKING E PROPAGAZIONE SU TUTTI I SOGGIORNI BREVI
    setSoggiorni(prev => prev.map(s => {
      const isMatch = (s.ospiteId && s.ospiteId === finalSaved.id) ||
                      (oldTenantName && s.ospiteNome && s.ospiteNome.trim().toLowerCase() === oldTenantName.trim().toLowerCase()) ||
                      (s.ospiteNome && s.ospiteNome.trim().toLowerCase() === finalSaved.nome.trim().toLowerCase());
      if (isMatch) {
        return {
          ...s,
          ospiteId: finalSaved.id,
          ospiteNome: finalSaved.nome,
          ospiteCodiceFiscale: finalSaved.codiceFiscale || s.ospiteCodiceFiscale,
          ospiteTelefono: finalSaved.telefono || s.ospiteTelefono,
          ospiteEmail: finalSaved.email || s.ospiteEmail,
        };
      }
      return s;
    }));

    // 5. RE-LINKING E PROPAGAZIONE SU TUTTE LE MANUTENZIONI
    setManutenzioni(prev => prev.map(m => {
      const isMatch = (m.inquilinoId && m.inquilinoId === finalSaved.id) ||
                      (oldTenantName && m.inquilinoNome && m.inquilinoNome.trim().toLowerCase() === oldTenantName.trim().toLowerCase()) ||
                      (m.inquilinoNome && m.inquilinoNome.trim().toLowerCase() === finalSaved.nome.trim().toLowerCase());
      if (isMatch) {
        return {
          ...m,
          inquilinoId: finalSaved.id,
          inquilinoNome: finalSaved.nome,
        };
      }
      return m;
    }));

    setEditingTenant(null);
  };

  const hardDeleteAttachments = (allegatiList?: any[]) => {
    if (!allegatiList || !Array.isArray(allegatiList) || allegatiList.length === 0) return;
    allegatiList.forEach(att => {
      if (att && att.id) {
        deleteFileFromIndexedDB(att.id).catch(() => {});
      }
    });
  };

  const handleDeleteTenant = (id: string) => {
    if (window.confirm('Eliminare questo inquilino dallo storico?')) {
      const toDelete = inquilini.find(i => i.id === id);
      if (toDelete?.allegati) {
        hardDeleteAttachments(toDelete.allegati);
      }
      const updatedInqs = inquilini.filter(i => i.id !== id);
      setInquilini(updatedInqs);
      safeSaveToLocalStorage(STORAGE_KEY_INQUILINI, updatedInqs);

      // Ripulisci all'istante contratti fantasma collegati a questo inquilino eliminato
      setContratti(prevCtrs => {
        const updatedCtrs = prevCtrs.filter(c => {
          const matchId = c.inquilinoId && c.inquilinoId === id;
          const matchName = toDelete && c.inquilinoNome && c.inquilinoNome.trim().toLowerCase() === toDelete.nome.trim().toLowerCase();
          if (matchId || matchName) {
            hardDeleteAttachments(c.allegati);
          }
          return !matchId && !matchName;
        });
        safeSaveToLocalStorage(STORAGE_KEY_CONTRATTI, updatedCtrs);
        return updatedCtrs;
      });
      showToast('Inquilino eliminato con successo', 'info');
    }
  };

  const handleDeleteContract = (id: string) => {
    if (window.confirm('Eliminare questo contratto di locazione?')) {
      const toDelete = contratti.find(c => c.id === id);
      if (toDelete?.allegati) {
        hardDeleteAttachments(toDelete.allegati);
      }
      const updated = contratti.filter(c => c.id !== id);
      setContratti(updated);
      safeSaveToLocalStorage(STORAGE_KEY_CONTRATTI, updated);

      // Ripulisci referenze residue e azzera lo stato di fitto per l'inquilino associato
      if (toDelete) {
        setInquilini(prevInqs => {
          const updatedInqs = prevInqs.map(inq => {
            if (
              (toDelete.inquilinoId && inq.id === toDelete.inquilinoId) ||
              (inq.nome && inq.nome.trim().toLowerCase() === toDelete.inquilinoNome.trim().toLowerCase())
            ) {
              return { ...inq, immobile: undefined, attivo: false };
            }
            return inq;
          });
          safeSaveToLocalStorage(STORAGE_KEY_INQUILINI, updatedInqs);
          return updatedInqs;
        });
      }
      showToast('Contratto eliminato con successo', 'info');
    }
  };

  // Handler Spese
  const handleSaveExpense = async (saved: SpesaBolletta) => {
    const existing = spese.find(s => s.id === saved.id);
    const preservedAllegati = await validateAndPreserveAttachments(saved.allegati, existing?.allegati);
    const finalSaved = sanitizeEntityDeep<SpesaBolletta>({ ...saved, allegati: preservedAllegati });

    setSpese(prev => {
      const idx = prev.findIndex(s => s.id === finalSaved.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = finalSaved;
        return next;
      }
      return [finalSaved, ...prev];
    });
    setEditingExpense(null);
  };

  const handleDeleteExpense = (id: string) => {
    if (window.confirm('Eliminare questa spesa/bolletta?')) {
      const toDelete = spese.find(s => s.id === id);
      if (toDelete?.allegati) {
        hardDeleteAttachments(toDelete.allegati);
      }
      setSpese(prev => prev.filter(s => s.id !== id));
    }
  };

  const handleTogglePayment = (id: string) => {
    setSpese(prev => prev.map(s => s.id === id ? { ...s, pagata: !s.pagata } : s));
  };

  // Handler Proprietari (con allineamento bidirezionale per ID e immobili assegnati)
  const handleSaveProprietario = async (saved: Proprietario) => {
    const existing = proprietari.find(p => p.id === saved.id);
    const preservedAllegati = await validateAndPreserveAttachments(saved.allegati, existing?.allegati);
    const finalSaved = sanitizeEntityDeep<Proprietario>({ ...saved, allegati: preservedAllegati });

    setProprietari(prev => {
      const idx = prev.findIndex(p => p.id === finalSaved.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = finalSaved;
        return next;
      }
      return [finalSaved, ...prev];
    });

    // Allinea gli immobili: se il codice è in finalSaved.immobiliAssegnati, imposta proprietarioId
    if (finalSaved.immobiliAssegnati && Array.isArray(finalSaved.immobiliAssegnati)) {
      setImmobili(prevImms => prevImms.map(imm => {
        const isAssigned = finalSaved.immobiliAssegnati.includes(imm.codice);
        if (isAssigned && imm.proprietarioId !== finalSaved.id) {
          return { ...imm, proprietarioId: finalSaved.id };
        } else if (!isAssigned && imm.proprietarioId === finalSaved.id) {
          return { ...imm, proprietarioId: undefined };
        }
        return imm;
      }));
    }

    // Allinea le spese non ripartibili della proprietà
    setSpese(prevSpese => prevSpese.map(sp => {
      if (sp.destinazioneSpesa === 'proprietario_non_ripartibile' || sp.nonRipartibile) {
        const immObj = immobili.find(i => matchesImmobile(i.codice, sp.immobile));
        if (immObj && finalSaved.immobiliAssegnati?.includes(immObj.codice)) {
          return { ...sp, proprietarioId: finalSaved.id };
        }
      }
      return sp;
    }));
  };

  const handleExportAllExcel = () => {
    try {
      exportReportCompletoExcel(
        immobili,
        inquilini,
        spese,
        contratti,
        proprietari,
        manutenzioni,
        ricevute
      );
      showToast('Report completo esportato con successo (.xlsx)', 'success');
    } catch (err) {
      showToast('Impossibile completare l\'esportazione.', 'error');
    }
  };

  const handleResetAttachmentPreferences = () => {
    resetAttachmentPreferences();
    showToast(
      'Preferenze allegati ripristinate con successo! Il menu di scelta universale (Anteprima / Download) riapparirà al prossimo clic.',
      'success',
      'Preferenze Reset'
    );
  };

  const handleDeleteProprietario = (id: string) => {
    if (window.confirm('Rimuovere questo proprietario?')) {
      const toDelete = proprietari.find(p => p.id === id);
      if (toDelete?.allegati) {
        hardDeleteAttachments(toDelete.allegati);
      }
      setProprietari(prev => prev.filter(p => p.id !== id));
    }
  };

  // Handler Immobili con aggiornamento istantaneo e propagazione modifiche a tutte le collezioni
  const handleSaveProperty = async (saved: Immobile) => {
    const existing = immobili.find(i => i.id === saved.id);
    const preservedAllegati = await validateAndPreserveAttachments(saved.allegati, existing?.allegati);
    const finalSaved = sanitizeEntityDeep<Immobile>({ ...saved, allegati: preservedAllegati });
    const oldCode = existing?.codice;

    setImmobili(prev => {
      const idx = prev.findIndex(i => i.id === finalSaved.id || i.codice.trim().toLowerCase() === finalSaved.codice.trim().toLowerCase());
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = finalSaved;
        return next;
      }
      return [...prev, finalSaved];
    });

    // Se il codice immobile è stato modificato, propaga il nuovo codice a inquilini, contratti, spese, soggiorni, manutenzioni e proprietari
    if (oldCode && oldCode.trim().toLowerCase() !== finalSaved.codice.trim().toLowerCase()) {
      setInquilini(inqs => inqs.map(inq => 
        (inq.immobile && inq.immobile.trim().toLowerCase() === oldCode.trim().toLowerCase())
          ? { ...inq, immobile: finalSaved.codice } 
          : inq
      ));
      setContratti(ctrs => ctrs.map(ctr => 
        ctr.immobile.trim().toLowerCase() === oldCode.trim().toLowerCase() 
          ? { ...ctr, immobile: finalSaved.codice } 
          : ctr
      ));
      setSpese(sps => sps.map(sp => 
        sp.immobile.trim().toLowerCase() === oldCode.trim().toLowerCase() 
          ? { ...sp, immobile: finalSaved.codice, indirizzoFornitura: finalSaved.indirizzo || sp.indirizzoFornitura } 
          : sp
      ));
      setSoggiorni(sogs => sogs.map(sog => 
        sog.immobileCodice.trim().toLowerCase() === oldCode.trim().toLowerCase() 
          ? { ...sog, immobileCodice: finalSaved.codice } 
          : sog
      ));
      setManutenzioni(ms => ms.map(m => 
        m.immobile.trim().toLowerCase() === oldCode.trim().toLowerCase() 
          ? { ...m, immobile: finalSaved.codice } 
          : m
      ));
      setProprietari(props => props.map(p => ({
        ...p,
        immobiliAssegnati: (p.immobiliAssegnati || []).map(c => 
          c.trim().toLowerCase() === oldCode.trim().toLowerCase() ? finalSaved.codice : c
        )
      })));
      if (selectedImmobile.trim().toLowerCase() === oldCode.trim().toLowerCase()) {
        setSelectedImmobile(finalSaved.codice);
      }
    }

    // Se l'immobile ha un proprietarioId associato, sincronizza la lista del proprietario
    if (finalSaved.proprietarioId) {
      setProprietari(props => props.map(p => {
        if (p.id === finalSaved.proprietarioId) {
          const currentList = p.immobiliAssegnati || [];
          if (!currentList.includes(finalSaved.codice)) {
            return { ...p, immobiliAssegnati: [...currentList, finalSaved.codice] };
          }
        } else {
          // Rimuovi da altri proprietari se presente
          if (p.immobiliAssegnati && p.immobiliAssegnati.includes(finalSaved.codice)) {
            return { ...p, immobiliAssegnati: p.immobiliAssegnati.filter(c => c !== finalSaved.codice) };
          }
        }
        return p;
      }));
    }

    setSelectedImmobile(finalSaved.codice);
    setEditingProperty(null);
  };

  const handleDeleteProperty = (id: string) => {
    const toDelete = immobili.find(i => i.id === id);
    if (!toDelete) return;
    if (window.confirm(`Sei sicuro di voler eliminare definitivamente l'immobile "${toDelete.codice} - ${toDelete.nome}"?`)) {
      if (toDelete.allegati) {
        hardDeleteAttachments(toDelete.allegati);
      }
      setImmobili(prev => {
        const next = prev.filter(i => i.id !== id);
        if (selectedImmobile.trim().toLowerCase() === toDelete.codice.trim().toLowerCase()) {
          setSelectedImmobile(next[0]?.codice || 'TUTTI');
        }
        return next;
      });
    }
  };

  // Handler Manutenzioni
  const handleSaveManutenzione = async (saved: SpesaManutenzione) => {
    const existing = manutenzioni.find(m => m.id === saved.id);
    const preservedAllegati = await validateAndPreserveAttachments(saved.allegati, existing?.allegati);
    const finalSaved = sanitizeEntityDeep<SpesaManutenzione>({ ...saved, allegati: preservedAllegati });

    setManutenzioni(prev => {
      const idx = prev.findIndex(m => m.id === finalSaved.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = finalSaved;
        return next;
      }
      return [finalSaved, ...prev];
    });
  };

  const handleDeleteManutenzione = (id: string) => {
    if (window.confirm('Eliminare questo intervento dal registro?')) {
      const toDelete = manutenzioni.find(m => m.id === id);
      if (toDelete?.allegati) {
        hardDeleteAttachments(toDelete.allegati);
      }
      setManutenzioni(prev => prev.filter(m => m.id !== id));
    }
  };

  // Handler Ricevute
  const handleSaveRicevuta = (saved: RicevutaFitto) => {
    setRicevute(prev => [saved, ...prev]);
  };

  const handleSaveMultipleRicevute = (savedList: RicevutaFitto[]) => {
    setRicevute(prev => [...savedList, ...prev]);
  };

  const handleMarkSpeseQuietanziate = (speseIds: string[], inqId: string, inqNome: string) => {
    if (!speseIds || speseIds.length === 0) return;
    setSpese(prev => {
      const next = prev.map(s => {
        if (speseIds.includes(s.id)) {
          const currentList = s.quietanzataInquilini || [];
          const updatedList = Array.from(new Set([...currentList, inqId, inqNome.trim().toLowerCase()]));
          return {
            ...s,
            quietanziata: true,
            quietanzataInquilini: updatedList,
          };
        }
        return s;
      });
      return next;
    });
  };

  const handleDeleteRicevuta = (id: string) => {
    const ric = ricevute.find(r => r.id === id);
    if (!ric) return;
    if (window.confirm(`Eliminare la ricevuta ${ric.numeroRicevuta}? Le spese collegate torneranno allo stato da quietanzare.`)) {
      setRicevute(prev => prev.filter(r => r.id !== id));
      if (ric.speseCollegateIds && ric.speseCollegateIds.length > 0) {
        setSpese(prev => prev.map(s => {
          if (ric.speseCollegateIds!.includes(s.id)) {
            return {
              ...s,
              quietanziata: false,
              quietanzataInquilini: [],
            };
          }
          return s;
        }));
      }
    }
  };

  const handleDeleteMultipleRicevute = (ids: string[]) => {
    if (!ids || ids.length === 0) return;
    const ricsToDelete = ricevute.filter(r => ids.includes(r.id));
    const allLinkedSpeseIds: string[] = [];
    ricsToDelete.forEach(r => {
      if (r.speseCollegateIds && r.speseCollegateIds.length > 0) {
        allLinkedSpeseIds.push(...r.speseCollegateIds);
      }
    });

    setRicevute(prev => prev.filter(r => !ids.includes(r.id)));

    if (allLinkedSpeseIds.length > 0) {
      setSpese(prev => prev.map(s => {
        if (allLinkedSpeseIds.includes(s.id)) {
          return {
            ...s,
            quietanziata: false,
            quietanzataInquilini: [],
          };
        }
        return s;
      }));
    }
  };

  // Handler Soggiorni & Affitti Brevi (v3.14 / v5.61)
  const handleSaveSoggiorno = async (saved: SoggiornoBreve) => {
    const existing = soggiorni.find(s => s.id === saved.id);
    const preservedAllegati = await validateAndPreserveAttachments(saved.allegati, existing?.allegati);
    
    // Assicura che il nome ospite sia allineato con l'anagrafica madre se ospiteId è presente
    const matchedGuest = saved.ospiteId ? inquilini.find(i => i.id === saved.ospiteId) : undefined;
    const finalSaved = sanitizeEntityDeep<SoggiornoBreve>({
      ...saved,
      ospiteNome: matchedGuest?.nome || saved.ospiteNome,
      ospiteCodiceFiscale: matchedGuest?.codiceFiscale || saved.ospiteCodiceFiscale,
      ospiteTelefono: matchedGuest?.telefono || saved.ospiteTelefono,
      ospiteEmail: matchedGuest?.email || saved.ospiteEmail,
      allegati: preservedAllegati,
    });

    setSoggiorni(prev => {
      const idx = prev.findIndex(s => s.id === finalSaved.id);
      let next: SoggiornoBreve[];
      if (idx >= 0) {
        next = [...prev];
        next[idx] = finalSaved;
      } else {
        next = [finalSaved, ...prev];
      }
      safeSaveToLocalStorage(STORAGE_KEY_SOGGIORNI, next);
      return next;
    });
  };

  const handleDeleteSoggiorno = (id: string) => {
    if (window.confirm('Eliminare questo soggiorno e la relativa rilevazione utenze?')) {
      setSoggiorni(prev => {
        const next = prev.filter(s => s.id !== id);
        safeSaveToLocalStorage(STORAGE_KEY_SOGGIORNI, next);
        return next;
      });
    }
  };

  // Handler Ripristino Backup e Importazione
  const handleRestoreBackup = (backup: AppDataBackup) => {
    if (backup.immobili) setImmobili(backup.immobili);
    if (backup.inquilini) setInquilini(backup.inquilini);
    if (backup.spese) setSpese(backup.spese);
    if (backup.contratti) setContratti(backup.contratti);
    if (backup.proprietari) setProprietari(backup.proprietari);
    if (backup.manutenzioni) setManutenzioni(backup.manutenzioni);
    if (backup.ricevute) setRicevute(backup.ricevute);
    if (backup.soggiorni) setSoggiorni(backup.soggiorni);
    if (backup.immobili && backup.immobili.length > 0) {
      setSelectedImmobile(backup.immobili[0].codice);
    }
  };

  // 3. Sincronizzazione Globale Centralizzata JSON-Centric (gestione_immobili_db.json)
  const [isCloudSaving, setIsCloudSaving] = useState(false);
  const [isCloudDownloading, setIsCloudDownloading] = useState(false);

  const handleGlobalCloudSave = async () => {
    setIsCloudSaving(true);
    try {
      showToast('Autenticazione Google Drive in corso...', 'info');
      const token = await getOrRequestAccessToken();
      if (!token) {
        showToast('Accesso a Google Drive non riuscito o annullato.', 'warning');
        return;
      }
      showToast('Salvataggio database "gestione_immobili_db.json" in corso...', 'info');
      const result = await syncToGoogleDriveCloud(
        {
          immobili,
          inquilini,
          contratti,
          proprietari,
          spese,
          manutenzioni,
          ricevute,
          soggiorni,
        },
        token,
        undefined,
        true
      );
      if (result.success) {
        showToast(
          `✅ Database salvato con successo su Google Drive! (${result.filesSyncedCount} allegati inclusi)`,
          'success',
          'Salvataggio Cloud'
        );
      } else {
        showToast(`Errore salvataggio Cloud: ${result.error || 'Operazione fallita'}`, 'error');
      }
    } catch (err: any) {
      showToast(`Errore salvataggio su Cloud: ${err?.message || err}`, 'error');
    } finally {
      setIsCloudSaving(false);
    }
  };

  const handleGlobalCloudDownload = async () => {
    if (!window.confirm("Scaricare l'ultimo database da Google Drive?\nI dati correnti verranno aggiornati con il file centralizzato gestione_immobili_db.json.")) {
      return;
    }
    setIsCloudDownloading(true);
    try {
      showToast('Accesso a Google Drive in corso...', 'info');
      const token = await getOrRequestAccessToken();
      if (!token) {
        showToast('Accesso a Google Drive non riuscito o annullato.', 'warning');
        return;
      }
      showToast('Download e reidratazione database gestione_immobili_db.json...', 'info');
      const result = await restoreFromGoogleDriveCloud(token);
      if (result.success && result.data) {
        handleRestoreBackup(result.data);
        showToast(
          `✅ Dati scaricati con successo da Google Drive! (${result.data.immobili?.length || 0} immobili ripristinati)`,
          'success',
          'Download Cloud'
        );
      } else {
        showToast(`Errore download Cloud: ${result.error || 'Database non trovato'}`, 'error');
      }
    } catch (err: any) {
      showToast(`Errore durante il download dal Cloud: ${err?.message || err}`, 'error');
    } finally {
      setIsCloudDownloading(false);
    }
  };

  const handleImportSpreadsheetData = (data: {
    speseImportate: SpesaBolletta[];
    inquiliniImportati?: Inquilino[];
    immobiliImportati?: Immobile[];
    contrattiImportati?: ContrattoFitto[];
  }) => {
    if (data.speseImportate.length > 0) {
      setSpese(prev => {
        const map = new Map<string, SpesaBolletta>();
        for (const imp of data.speseImportate) {
          map.set(imp.numeroBolletta.trim().toLowerCase(), imp);
        }
        for (const old of prev) {
          const key = old.numeroBolletta.trim().toLowerCase();
          if (!map.has(key)) {
            map.set(key, old);
          }
        }
        return Array.from(map.values());
      });
    }
    if (data.inquiliniImportati && data.inquiliniImportati.length > 0) {
      setInquilini(prev => [...data.inquiliniImportati!, ...prev]);
    }
    if (data.immobiliImportati && data.immobiliImportati.length > 0) {
      setImmobili(prev => [...data.immobiliImportati!, ...prev]);
    }
    if (data.contrattiImportati && data.contrattiImportati.length > 0) {
      setContratti(prev => [...data.contrattiImportati!, ...prev]);
    }
  };

  const handleResetToDemo = () => {
    setImmobili([]);
    setInquilini([]);
    setContratti([]);
    setProprietari([]);
    setSpese([]);
    setManutenzioni([]);
    setRicevute([]);
    setSoggiorni([]);
    setSelectedImmobile('TUTTI');
    localStorage.removeItem(STORAGE_KEY_IMMOBILI);
    localStorage.removeItem(STORAGE_KEY_INQUILINI);
    localStorage.removeItem(STORAGE_KEY_CONTRATTI);
    localStorage.removeItem(STORAGE_KEY_PROPRIETARI);
    localStorage.removeItem(STORAGE_KEY_SPESE);
    localStorage.removeItem(STORAGE_KEY_MANUTENZIONI);
    localStorage.removeItem(STORAGE_KEY_RICEVUTE);
    localStorage.removeItem(STORAGE_KEY_SOGGIORNI);
    localStorage.removeItem(STORAGE_KEY_SELECTED_IMM);
    showToast('Archivio azzerato con successo: database completamente vuoto', 'info');
  };

  // Se non autenticato, mostra LoginScreen pulita con modulo tradizionale e accesso diretto
  if (!isAuthenticated) {
    return (
      <LoginScreen
        onLoginSuccess={(user) => {
          setIsAuthenticated(true);
          setCurrentUsername(user);
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col lg:flex-row antialiased">
      {/* Offline PWA Indicator */}
      <OfflineIndicator />

      {/* 1. MENU DI NAVIGAZIONE LATERALE COMPLETO */}
      <SidebarNavigation
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        isOpenMobile={isOpenMobileMenu}
        onToggleMobile={() => setIsOpenMobileMenu(!isOpenMobileMenu)}
      />

      {/* 2. AREA CONTENUTI PRINCIPALE */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        
        {/* Top Navbar */}
        <header className="app-header no-print sticky top-0 z-30 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-3 sm:px-6 py-2.5 sm:py-3.5 flex flex-wrap items-center justify-between gap-2.5 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              onClick={() => setIsOpenMobileMenu(true)}
              className="p-1.5 sm:p-2 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-xl bg-slate-100/80 dark:bg-slate-800/80 lg:hidden flex-shrink-0 cursor-pointer"
              title="Menu Navigazione"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white capitalize flex items-center gap-1.5 sm:gap-2 truncate">
                <span className="truncate">{activeSection.replace('_', ' & ')}</span>
              </h1>
              <span className="text-[11px] text-slate-600 dark:text-slate-400 hidden sm:block truncate">
                Gestionale Immobili, Contratti & Ripartizione Utenze Pro
              </span>
            </div>
          </div>

          {/* Quick Actions: Distinzione netta tra Mobile (< 768px) e Desktop (>= 768px) - Requisito 1 */}
          <div className="flex items-center gap-1.5 sm:gap-2 justify-end">
            <ThemeToggle variant="header" />
            <PWAInstallButton />

            {/* Desktop Actions (>= 768px) - SEMPRE VISIBILI E ACCESSIBILI */}
            <div className="hidden md:flex items-center gap-1.5 lg:gap-2 flex-wrap">
              {/* Sincronizzazione Centralizzata Google Drive (gestione_immobili_db.json) */}
              <button
                type="button"
                disabled={isCloudSaving}
                onClick={handleGlobalCloudSave}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-black text-white bg-emerald-600 hover:bg-emerald-500 active:scale-95 border border-emerald-400 rounded-xl transition shadow-md shadow-emerald-500/15 dark:shadow-emerald-950/40 cursor-pointer disabled:opacity-60"
                title="Salva l'intero database e tutti gli allegati su Google Drive (gestione_immobili_db.json)"
              >
                {isCloudSaving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin flex-shrink-0" />
                ) : (
                  <CloudUpload className="w-3.5 h-3.5 flex-shrink-0" />
                )}
                <span>Salva su Cloud</span>
              </button>

              <button
                type="button"
                disabled={isCloudDownloading}
                onClick={handleGlobalCloudDownload}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-black text-white bg-sky-600 hover:bg-sky-500 active:scale-95 border border-sky-400 rounded-xl transition shadow-md shadow-sky-500/15 dark:shadow-sky-950/40 cursor-pointer disabled:opacity-60"
                title="Scarica e ripristina l'ultimo database da Google Drive (gestione_immobili_db.json)"
              >
                {isCloudDownloading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin flex-shrink-0" />
                ) : (
                  <CloudDownload className="w-3.5 h-3.5 flex-shrink-0" />
                )}
                <span>Scarica dal Cloud</span>
              </button>

              <button
                type="button"
                onClick={() => setIsTabSpeseEditorOpen(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-cyan-700 dark:text-cyan-300 bg-cyan-50/90 dark:bg-cyan-950/80 hover:bg-cyan-100 dark:hover:bg-cyan-900 border border-cyan-600/60 rounded-xl transition shadow-sm cursor-pointer"
                title="Apri Tabella Spese & Ripartizioni Fabbricato"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                <span>📑 TAB_SPESE</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setEditingExpense(null);
                  setIsExpenseModalOpen(true);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-indigo-800 dark:text-indigo-200 bg-indigo-50/90 dark:bg-indigo-950/80 hover:bg-indigo-100 dark:hover:bg-indigo-900 border border-indigo-300 dark:border-indigo-700/60 rounded-xl transition shadow-sm cursor-pointer"
                title="Nuova Bolletta / Spesa Utenza"
              >
                <Receipt className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                <span>+ Nuova Bolletta</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setEditingManutenzione(null);
                  setIsManutenzioneModalOpen(true);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-rose-800 dark:text-rose-200 bg-rose-50/90 dark:bg-rose-950/80 hover:bg-rose-100 dark:hover:bg-rose-900 border border-rose-300 dark:border-rose-700/60 rounded-xl transition shadow-sm cursor-pointer"
                title="Nuovo Intervento Manutenzione"
              >
                <Wrench className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                <span>+ Nuovo Intervento</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setEditingContract(null);
                  setIsContractModalOpen(true);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-750 border border-slate-300 dark:border-slate-700 rounded-xl transition shadow-sm cursor-pointer"
                title="Nuovo Contratto"
              >
                <FileCheck2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>+ Nuovo Contratto</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setEditingTenant(null);
                  setIsTenantModalOpen(true);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-750 border border-slate-300 dark:border-slate-700 rounded-xl transition shadow-sm cursor-pointer"
                title="Nuovo Inquilino"
              >
                <Users className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>+ Nuovo Inquilino</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setEditingProperty(null);
                  setIsPropertyModalOpen(true);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-750 border border-slate-300 dark:border-slate-700 rounded-xl transition shadow-sm cursor-pointer"
                title="Nuovo Immobile"
              >
                <Building2 className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                <span>+ Nuovo Immobile</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setEditingProprietario(null);
                  setIsProprietarioModalOpen(true);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-750 border border-slate-300 dark:border-slate-700 rounded-xl transition shadow-sm cursor-pointer"
                title="Nuovo Proprietario"
              >
                <UserCheck className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                <span>+ Nuovo Proprietario</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setEditingSoggiorno(null);
                  setIsSoggiornoModalOpen(true);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-white bg-fuchsia-600 hover:bg-fuchsia-500 rounded-xl shadow-md shadow-fuchsia-600/30 transition active:scale-95 cursor-pointer"
                title="Nuovo Soggiorno Breve"
              >
                <CalendarDays className="w-3.5 h-3.5" />
                <span>+ Nuovo Soggiorno</span>
              </button>

              <button
                type="button"
                onClick={handleExportAllExcel}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-750 border border-slate-300 dark:border-slate-700 rounded-xl transition shadow-sm cursor-pointer"
                title="Esporta Tutto in Excel"
              >
                <Download className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>📥 Esporta Excel</span>
              </button>

              <button
                type="button"
                onClick={handleResetAttachmentPreferences}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-750 border border-slate-300 dark:border-slate-700 rounded-xl transition shadow-sm cursor-pointer active:scale-95"
                title="Ripristina preferenze allegati (fa riapparire il menu di scelta per i file)"
              >
                <RotateCcw className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                <span>Preferenze File</span>
              </button>

              <LocalUserBadge username={currentUsername} onLogout={handleLogout} />
            </div>

            {/* Pulsanti Rapidi Mobile (< 768px) */}
            <div className="flex md:hidden items-center gap-1.5">
              <button
                type="button"
                disabled={isCloudSaving}
                onClick={handleGlobalCloudSave}
                className="p-2 text-white bg-emerald-600 hover:bg-emerald-500 rounded-xl border border-emerald-400 active:scale-95 transition shadow-sm cursor-pointer disabled:opacity-60 flex items-center justify-center"
                title="Salva su Cloud (gestione_immobili_db.json)"
              >
                {isCloudSaving ? <Loader2 className="w-5 h-5 animate-spin" /> : <CloudUpload className="w-5 h-5" />}
              </button>

              <button
                type="button"
                onClick={() => setIsMobileQuickMenuOpen(prev => !prev)}
                className="p-2 text-slate-800 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-750 border border-slate-300 dark:border-slate-700 rounded-xl transition shadow-sm active:scale-95 cursor-pointer"
                title="Nuove Azioni"
                aria-label="Menu Nuove Azioni"
              >
                <MoreVertical className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              </button>
            </div>
          </div>
        </header>

        {/* Dynamic Main Views Content */}
        <main id="main-content-scroll" className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          {activeSection === 'panoramica' && (
            <ViewPanoramica
              immobili={immobili}
              inquilini={inquilini}
              contratti={contratti}
              spese={spese}
              proprietari={proprietari}
              manutenzioni={manutenzioni}
              ricevute={ricevute}
              soggiorni={soggiorni}
              selectedImmobile={selectedImmobile}
              onNavigate={setActiveSection}
              onSelectImmobile={setSelectedImmobile}
              onSaveRicevuta={handleSaveRicevuta}
              onSaveMultipleRicevute={handleSaveMultipleRicevute}
              onTogglePayment={handleTogglePayment}
              onEditExpense={(s) => {
                setEditingExpense(s);
                setIsExpenseModalOpen(true);
              }}
              onMarkSpeseQuietanziate={handleMarkSpeseQuietanziate}
            />
          )}

          {activeSection === 'soggiorni_brevi' && (
            <ViewSoggiorni
              immobili={immobili}
              inquilini={inquilini}
              contratti={contratti}
              spese={spese}
              soggiorni={soggiorni}
              onSaveSoggiorno={handleSaveSoggiorno}
              onDeleteSoggiorno={handleDeleteSoggiorno}
              onAddNewGuest={() => {
                // Separazione rigida e isolamento anagrafica: gli ospiti dei soggiorni brevi rimangono confinati al registro breve
              }}
            />
          )}

          {activeSection === 'proprietari' && (
            <ViewProprietari
              proprietari={proprietari}
              immobili={immobili}
              onSaveProprietario={handleSaveProprietario}
              onDeleteProprietario={handleDeleteProprietario}
            />
          )}

          {activeSection === 'immobili' && (
            <ViewImmobili
              immobili={immobili}
              inquilini={inquilini}
              contratti={contratti}
              soggiorni={soggiorni}
              spese={spese}
              onOpenAddProperty={() => {
                setEditingProperty(null);
                setIsPropertyModalOpen(true);
              }}
              onEditProperty={(imm) => {
                setEditingProperty(imm);
                setIsPropertyModalOpen(true);
              }}
              onDeleteProperty={handleDeleteProperty}
              onSelectPropertyForFitto={(cod) => {
                setSelectedImmobile(cod);
                setActiveSection('fitto_ripartizioni');
              }}
            />
          )}

          {activeSection === 'inquilini' && (
            <ViewInquilini
              inquilini={inquilini}
              contratti={contratti}
              immobili={immobili}
              onOpenAddTenant={() => {
                setEditingTenant(null);
                setIsTenantModalOpen(true);
              }}
              onEditTenant={(inq) => {
                setEditingTenant(inq);
                setIsTenantModalOpen(true);
              }}
              onDeleteTenant={handleDeleteTenant}
              onOpenNewContract={() => {
                setEditingContract(null);
                setIsContractModalOpen(true);
              }}
              onViewTenantExpenses={(inq) => {
                setSelectedImmobile(inq.immobile || immobili[0]?.codice || '');
                setFittoSubTab('storico_spese_inquilino');
                setTargetInquilinoId(inq.id);
                setActiveSection('fitto_ripartizioni');
              }}
            />
          )}

          {activeSection === 'fitto_ripartizioni' && (
            <ViewFittoRipartizioni
              immobili={immobili}
              inquilini={inquilini}
              contratti={contratti}
              spese={spese}
              proprietari={proprietari}
              selectedImmobile={selectedImmobile}
              onSelectImmobile={setSelectedImmobile}
              initialSubTab={fittoSubTab}
              targetInquilinoId={targetInquilinoId}
              onOpenAddExpenseModal={() => {
                setEditingExpense(null);
                setIsExpenseModalOpen(true);
              }}
              onOpenTabSpeseEditor={() => setIsTabSpeseEditorOpen(true)}
              onOpenNewContractModal={() => {
                setEditingContract(null);
                setIsContractModalOpen(true);
              }}
              onOpenAddTenantModal={() => {
                setEditingTenant(null);
                setIsTenantModalOpen(true);
              }}
              onOpenNewPropertyModal={() => setIsPropertyModalOpen(true)}
              onEditExpense={(s) => {
                setEditingExpense(s);
                setIsExpenseModalOpen(true);
              }}
              onUpdateExpense={handleSaveExpense}
              onDeleteExpense={handleDeleteExpense}
              onTogglePayment={handleTogglePayment}
              onEditTenant={(inq) => {
                setEditingTenant(inq);
                setIsTenantModalOpen(true);
              }}
              onDeleteTenant={handleDeleteTenant}
              onEditContract={(c) => {
                setEditingContract(c);
                setIsContractModalOpen(true);
              }}
              onDeleteContract={handleDeleteContract}
              manutenzioni={manutenzioni}
              onSaveManutenzione={handleSaveManutenzione}
              onDeleteManutenzione={handleDeleteManutenzione}
              ricevute={ricevute}
              onSaveRicevuta={handleSaveRicevuta}
              onSaveMultipleRicevute={handleSaveMultipleRicevute}
              onNavigateToRicevute={() => setActiveSection('ricevute')}
              onMarkSpeseQuietanziate={handleMarkSpeseQuietanziate}
            />
          )}

          {activeSection === 'manutenzione' && (
            <ViewManutenzioni
              manutenzioni={manutenzioni}
              immobili={immobili}
              onSaveManutenzione={handleSaveManutenzione}
              onDeleteManutenzione={handleDeleteManutenzione}
            />
          )}

          {activeSection === 'ricevute' && (
            <ViewRicevute
              ricevute={ricevute}
              immobili={immobili}
              inquilini={inquilini}
              contratti={contratti}
              proprietari={proprietari}
              spese={spese}
              manutenzioni={manutenzioni}
              onSaveRicevuta={handleSaveRicevuta}
              onSaveMultipleRicevute={handleSaveMultipleRicevute}
              onDeleteRicevuta={handleDeleteRicevuta}
              onDeleteMultipleRicevute={handleDeleteMultipleRicevute}
              onMarkSpeseQuietanziate={handleMarkSpeseQuietanziate}
              onNavigateToFitto={() => {
                setActiveSection('fitto_ripartizioni');
                setFittoSubTab('ricevute_fitto_tab');
              }}
            />
          )}

          {activeSection === 'backup_export' && (
            <ViewBackupExport
              immobili={immobili}
              inquilini={inquilini}
              contratti={contratti}
              proprietari={proprietari}
              spese={spese}
              manutenzioni={manutenzioni}
              ricevute={ricevute}
              soggiorni={soggiorni}
              onRestoreBackup={handleRestoreBackup}
              onImportData={handleImportSpreadsheetData}
              onResetToDemo={handleResetToDemo}
            />
          )}
        </main>

        {/* Global Footer */}
        <footer className="border-t border-slate-200 dark:border-slate-900 bg-slate-100 dark:bg-slate-950 py-4 px-6 text-xs text-slate-500 flex flex-col sm:flex-row items-center justify-between gap-3">
          <span>Gestione Immobili & Ripartizione Bollette • Progressive Web App</span>
          <div className="flex flex-wrap items-center gap-3">
            <button onClick={() => setIsBackupSyncOpen(true)} className="hover:text-slate-900 dark:hover:text-slate-300">
              Backup Cloud & Drive
            </button>
            <span>•</span>
            <button onClick={handleResetToDemo} className="hover:text-amber-400">
              Reset Dati Demo
            </button>
          </div>
        </footer>

      </div>

      {/* --- MODALI GLOBALI --- */}

      {/* Modal Nuovo/Modifica Contratto con allegati multi-file/PDF (Punto 4) */}
      <ModalNuovoContratto
        isOpen={isContractModalOpen}
        onClose={() => {
          setIsContractModalOpen(false);
          setEditingContract(null);
        }}
        onSave={handleSaveContract}
        immobili={immobili}
        inquilini={inquilini}
        contratti={contratti}
        defaultImmobile={selectedImmobile}
        editingContratto={editingContract}
      />

      {/* Modal Nuovo Inquilino */}
      <ModalTenant
        isOpen={isTenantModalOpen}
        onClose={() => {
          setIsTenantModalOpen(false);
          setEditingTenant(null);
        }}
        onSave={handleSaveTenant}
        editingInquilino={editingTenant}
        immobili={immobili}
        defaultImmobile={selectedImmobile}
      />

      {/* Modal Nuova Bolletta con allegati multi-file/PDF (Punto 4) */}
      <ModalExpense
        isOpen={isExpenseModalOpen}
        onClose={() => {
          setIsExpenseModalOpen(false);
          setEditingExpense(null);
        }}
        onSave={handleSaveExpense}
        editingSpesa={editingExpense}
        immobili={immobili}
        contratti={contratti}
        inquilini={inquilini}
        defaultImmobile={selectedImmobile}
      />

      {/* Modal Nuovo / Modifica Immobile (Punto 2) */}
      <ModalProperty
        isOpen={isPropertyModalOpen}
        onClose={() => {
          setIsPropertyModalOpen(false);
          setEditingProperty(null);
        }}
        onSave={handleSaveProperty}
        editingProperty={editingProperty}
        proprietari={proprietari}
        inquilini={inquilini}
        contratti={contratti}
      />

      {/* Modal Editor Interattivo TAB_SPESE */}
      <ModalTabSpeseEditor
        isOpen={isTabSpeseEditorOpen}
        onClose={() => setIsTabSpeseEditorOpen(false)}
        spese={spese}
        onUpdateSpese={setSpese}
        immobili={immobili}
        contratti={contratti}
        inquilini={inquilini}
      />

      {/* Modal Backup & Esportazione Dati */}
      <ModalBackupSync
        isOpen={isBackupSyncOpen}
        onClose={() => setIsBackupSyncOpen(false)}
        immobili={immobili}
        inquilini={inquilini}
        spese={spese}
        contratti={contratti}
        proprietari={proprietari}
        manutenzioni={manutenzioni}
        ricevute={ricevute}
        soggiorni={soggiorni}
        onRestoreBackup={handleRestoreBackup}
        onImportSpeseAndData={handleImportSpreadsheetData}
        onResetToDemoData={handleResetToDemo}
      />

      {/* Modal Nuovo/Modifica Proprietario Globale (Punto 1) */}
      <ModalProprietario
        isOpen={isProprietarioModalOpen}
        onClose={() => {
          setIsProprietarioModalOpen(false);
          setEditingProprietario(null);
        }}
        onSave={handleSaveProprietario}
        editingProprietario={editingProprietario}
        immobili={immobili}
      />

      {/* Modal Nuovo/Modifica Soggiorno Globale (Punto 1) */}
      <ModalSoggiorno
        isOpen={isSoggiornoModalOpen}
        onClose={() => {
          setIsSoggiornoModalOpen(false);
          setEditingSoggiorno(null);
        }}
        onSave={handleSaveSoggiorno}
        editingSoggiorno={editingSoggiorno}
        immobili={immobili}
        inquilini={inquilini}
        contratti={contratti}
        spese={spese}
      />

      {/* Modal Nuovo/Modifica Intervento Manutenzione Globale (Foto 4) */}
      <ModalManutenzione
        isOpen={isManutenzioneModalOpen}
        onClose={() => {
          setIsManutenzioneModalOpen(false);
          setEditingManutenzione(null);
        }}
        onSave={(saved) => {
          handleSaveManutenzione(saved);
          setIsManutenzioneModalOpen(false);
          setEditingManutenzione(null);
        }}
        editingManut={editingManutenzione}
        immobili={immobili}
        inquilini={inquilini}
        selectedImmobile={selectedImmobile}
        totalManutenzioniCount={manutenzioni.length}
      />

      {/* Banner Notifica Auto-Update Service Worker PWA (Punto 6) */}
      <PWAUpdateManager />

      {/* Menu Rapido a Comparsa per Cellulari (< 768px) - Tutti i comandi della navbar superiore racchiusi nel pulsante a tre puntini */}
      {isMobileQuickMenuOpen && (
        <div className="fixed inset-0 z-[9999] md:hidden">
          {/* Backdrop a tutto schermo per chiusura al tocco esterno */}
          <div 
            className="fixed inset-0 bg-black/70 backdrop-blur-xs z-[9998] transition-opacity"
            onClick={() => setIsMobileQuickMenuOpen(false)}
          />
          
          {/* Pannello menu ancorato in alto a destra, sempre visibile, isolato e mai tagliato da schede sottostanti */}
          <div className="fixed top-14 right-2 sm:right-4 w-72 max-w-[calc(100vw-1rem)] max-h-[85vh] overflow-y-auto p-3.5 bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-[#334155] rounded-3xl shadow-2xl z-[9999] space-y-2 animate-in fade-in zoom-in-95 duration-150">
            <div className="px-1 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between pb-2">
              <span className="flex items-center gap-1.5 text-slate-900 dark:text-white font-bold">
                <MoreVertical className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                Azioni Rapide
              </span>
              <button 
                type="button"
                onClick={() => setIsMobileQuickMenuOpen(false)}
                className="p-1 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 transition cursor-pointer"
                title="Chiudi"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <ThemeToggle variant="menu" />

            {/* Sincronizzazione Centralizzata JSON-Centric Cloud */}
            <div className="pt-1 pb-1.5 border-b border-slate-200 dark:border-slate-800 space-y-1.5">
              <button
                type="button"
                disabled={isCloudSaving}
                onClick={() => {
                  setIsMobileQuickMenuOpen(false);
                  handleGlobalCloudSave();
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-black text-white bg-emerald-600 hover:bg-emerald-500 border border-emerald-400 transition cursor-pointer disabled:opacity-60"
              >
                {isCloudSaving ? <Loader2 className="w-4 h-4 animate-spin flex-shrink-0" /> : <CloudUpload className="w-4 h-4 flex-shrink-0" />}
                <span>☁️ Salva su Cloud</span>
              </button>

              <button
                type="button"
                disabled={isCloudDownloading}
                onClick={() => {
                  setIsMobileQuickMenuOpen(false);
                  handleGlobalCloudDownload();
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-black text-white bg-sky-600 hover:bg-sky-500 border border-sky-400 transition cursor-pointer disabled:opacity-60"
              >
                {isCloudDownloading ? <Loader2 className="w-4 h-4 animate-spin flex-shrink-0" /> : <CloudDownload className="w-4 h-4 flex-shrink-0" />}
                <span>📥 Scarica dal Cloud</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setIsMobileQuickMenuOpen(false);
                setIsTabSpeseEditorOpen(true);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-cyan-700 dark:text-cyan-300 bg-cyan-50/90 dark:bg-cyan-950/80 hover:bg-cyan-100 dark:hover:bg-cyan-900 border border-cyan-300 dark:border-cyan-700/60 transition cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
              <span>📑 TAB_SPESE</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsMobileQuickMenuOpen(false);
                setEditingExpense(null);
                setIsExpenseModalOpen(true);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-indigo-800 dark:text-indigo-200 bg-indigo-50/90 dark:bg-indigo-950/80 hover:bg-indigo-100 dark:hover:bg-indigo-900 border border-indigo-300 dark:border-indigo-700/60 transition cursor-pointer"
            >
              <Receipt className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>+ Nuova Bolletta</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsMobileQuickMenuOpen(false);
                setEditingManutenzione(null);
                setIsManutenzioneModalOpen(true);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-rose-800 dark:text-rose-200 bg-rose-50/90 dark:bg-rose-950/80 hover:bg-rose-100 dark:hover:bg-rose-900 border border-rose-300 dark:border-rose-700/60 transition cursor-pointer"
            >
              <Wrench className="w-4 h-4 text-rose-600 dark:text-rose-400" />
              <span>+ Nuovo Intervento</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsMobileQuickMenuOpen(false);
                setEditingContract(null);
                setIsContractModalOpen(true);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-750 border border-slate-300 dark:border-slate-700 transition cursor-pointer"
            >
              <FileCheck2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>+ Nuovo Contratto</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsMobileQuickMenuOpen(false);
                setEditingTenant(null);
                setIsTenantModalOpen(true);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-750 border border-slate-300 dark:border-slate-700 transition cursor-pointer"
            >
              <Users className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>+ Nuovo Inquilino</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsMobileQuickMenuOpen(false);
                setEditingProperty(null);
                setIsPropertyModalOpen(true);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-750 border border-slate-300 dark:border-slate-700 transition cursor-pointer"
            >
              <Building2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>+ Nuovo Immobile</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsMobileQuickMenuOpen(false);
                setEditingProprietario(null);
                setIsProprietarioModalOpen(true);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-750 border border-slate-300 dark:border-slate-700 transition cursor-pointer"
            >
              <UserCheck className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              <span>+ Nuovo Proprietario</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsMobileQuickMenuOpen(false);
                setEditingSoggiorno(null);
                setIsSoggiornoModalOpen(true);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-bold text-white bg-fuchsia-600 hover:bg-fuchsia-500 transition shadow-md shadow-fuchsia-500/15 dark:shadow-fuchsia-900/40 cursor-pointer"
            >
              <CalendarDays className="w-4 h-4" />
              <span>+ Nuovo Soggiorno</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsMobileQuickMenuOpen(false);
                handleExportAllExcel();
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-750 border border-slate-300 dark:border-slate-700 transition cursor-pointer"
            >
              <Download className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>📥 Esporta Excel</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsMobileQuickMenuOpen(false);
                handleResetAttachmentPreferences();
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-50 dark:bg-slate-850 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-750 transition cursor-pointer"
            >
              <RotateCcw className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>🔄 Ripristina Preferenze Allegati</span>
            </button>

            <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
              <LocalUserBadge username={currentUsername} onLogout={handleLogout} className="w-full justify-between" />
            </div>
          </div>
        </div>
      )}
      
      {/* Toast Notification Container per feedback asincrono non invasivo */}
      <ToastContainer />
    </div>
  );
}
