/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef, useState } from 'react';
import { 
  FileSpreadsheet, 
  Plus, 
  Trash2, 
  Search, 
  Filter, 
  Check, 
  X, 
  Save, 
  RotateCcw, 
  AlertCircle, 
  Upload, 
  Calendar,
  Paperclip,
  Pencil,
  RefreshCw,
  Camera,
  FileText,
  Info,
  Loader2
} from 'lucide-react';
import { ContrattoAllegato, ContrattoFitto, DestinazioneSpesaBolletta, Immobile, Inquilino, SpesaBolletta, TipoUtenza } from '../types';
import { formatDateDDMMYYYY, normalizeImmobile, parseDateFlexible, parseDateDDMMYYYY, matchesImmobile } from '../utils/dateCalculations';
import { importFromSpreadsheetFile, parseImportoExcel } from '../utils/exportImport';
import { processFileForIndexedDB } from '../utils/imageCompression';
import { deleteFileFromIndexedDB } from '../utils/indexedDBStorage';
import { generateUUID } from '../utils/uuid';
import { ModalViewAllegati } from './ModalViewAllegati';
import { ModalExpense } from './ModalExpense';
import { showToast } from './ToastNotification';

interface ModalTabSpeseEditorProps {
  isOpen: boolean;
  onClose: () => void;
  spese: SpesaBolletta[];
  onUpdateSpese: (updated: SpesaBolletta[]) => void;
  immobili: Immobile[];
  contratti?: ContrattoFitto[];
  inquilini?: Inquilino[];
}

export const ModalTabSpeseEditor: React.FC<ModalTabSpeseEditorProps> = ({
  isOpen,
  onClose,
  spese,
  onUpdateSpese,
  immobili,
  contratti = [],
  inquilini = [],
}) => {
  const [localRows, setLocalRows] = useState<SpesaBolletta[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterImmobile, setFilterImmobile] = useState('ALL');
  const [filterTipo, setFilterTipo] = useState('ALL');
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const [isInfoModalOpen, setIsInfoModalOpen] = useState(false);

  // Stati per Allegati e Modifica Completa (Requisito 1)
  const [viewingAllegati, setViewingAllegati] = useState<{ title: string; subtitle?: string; allegati: ContrattoAllegato[] } | null>(null);
  const [editingFullExpense, setEditingFullExpense] = useState<SpesaBolletta | null>(null);
  const [isNewExpenseModalOpen, setIsNewExpenseModalOpen] = useState(false);

  // Mappe input stringa per digitazione fluida con punto e virgola (Requisito 4)
  const [importoInputs, setImportoInputs] = useState<Record<string, string>>({});
  const [consumoInputs, setConsumoInputs] = useState<Record<string, string>>({});

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Apertura "Aggiungi Bolletta" - su mobile apre Registra Nuova Bolletta (Requisito 3)
  const handleAddBollettaClick = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
    if (isMobile) {
      setIsNewExpenseModalOpen(true);
    } else {
      handleAddNewRow(e);
    }
  };

  const handleSaveNewExpense = (newExp: SpesaBolletta) => {
    const next = [newExp, ...localRows];
    setLocalRows(next);
    setImportoInputs(prev => ({
      ...prev,
      [newExp.id]: String(newExp.importoTotale).replace('.', ',')
    }));
    setConsumoInputs(prev => ({
      ...prev,
      [newExp.id]: newExp.consumoAcquaLuce !== undefined ? String(newExp.consumoAcquaLuce) : ''
    }));
    onUpdateSpese(next);
    setHasUnsavedChanges(true);
    setIsNewExpenseModalOpen(false);
    showToast(`Bolletta N° ${newExp.numeroBolletta || newExp.id} registrata con successo!`, 'success');
  };

  // Inizializza le righe all'apertura del modal
  React.useEffect(() => {
    if (isOpen) {
      setLocalRows(JSON.parse(JSON.stringify(spese)));
      const inMap: Record<string, string> = {};
      const conMap: Record<string, string> = {};
      spese.forEach(s => {
        inMap[s.id] = s.importoTotale !== undefined ? String(s.importoTotale).replace('.', ',') : '0,00';
        conMap[s.id] = s.consumoAcquaLuce !== undefined ? String(s.consumoAcquaLuce) : '';
      });
      setImportoInputs(inMap);
      setConsumoInputs(conMap);
      setHasUnsavedChanges(false);
      setImportNotice(null);
    }
  }, [isOpen, spese]);

  if (!isOpen) return null;

  const computeDaysBetween = (daStr?: string, aStr?: string): number | undefined => {
    if (!daStr || !aStr) return undefined;
    const d1 = parseDateFlexible(daStr) || parseDateDDMMYYYY(daStr);
    const d2 = parseDateFlexible(aStr) || parseDateDDMMYYYY(aStr);
    if (d1 && d2 && !isNaN(d1.getTime()) && !isNaN(d2.getTime()) && d2 >= d1) {
      const diffTime = Math.abs(d2.getTime() - d1.getTime());
      return Math.round(diffTime / (1000 * 60 * 60 * 24)) + 1;
    }
    return undefined;
  };

  const handleFieldChange = (id: string, field: keyof SpesaBolletta, value: any) => {
    setLocalRows(prev => {
      const next = prev.map(row => {
        if (row.id === id) {
          const updated: SpesaBolletta = { ...row, [field]: value };
          if (field === 'emessa') {
            updated.dataEmissione = value;
          }
          if (field === 'periodoDa' || field === 'periodoA') {
            const da = field === 'periodoDa' ? value : row.periodoDa;
            const a = field === 'periodoA' ? value : row.periodoA;
            const days = computeDaysBetween(da, a);
            if (days !== undefined && days > 0) {
              updated.ggTotali = days;
            }
          }
          if (field === 'contrattoId' || field === 'contract_id') {
            const selectedVal = value;
            const matchedC = contratti.find(c => c.id === selectedVal || c.contract_id === selectedVal);
            updated.contrattoId = matchedC?.id || selectedVal || undefined;
            updated.contract_id = matchedC?.contract_id || matchedC?.id || selectedVal || undefined;
            if (matchedC) {
              updated.inquilinoId = matchedC.inquilinoId;
              updated.tenant_id = matchedC.inquilinoId;
              updated.inquilinoNome = matchedC.inquilinoNome;
              if (!updated.immobile && matchedC.immobile) {
                updated.immobile = matchedC.immobile;
              }
            }
          }
          // Auto-matching intelligente del contratto quando cambiano immobile o date da/a
          if ((field === 'immobile' || field === 'periodoDa' || field === 'periodoA') && contratti.length > 0) {
            const currentImm = field === 'immobile' ? value : (updated.immobile || row.immobile);
            const currentDa = field === 'periodoDa' ? value : (updated.periodoDa || row.periodoDa);
            const currentA = field === 'periodoA' ? value : (updated.periodoA || row.periodoA);
            
            const dStart = parseDateFlexible(currentDa) || parseDateDDMMYYYY(currentDa);
            const dEnd = parseDateFlexible(currentA) || parseDateDDMMYYYY(currentA);

            const matching = contratti.find(c => {
              if (normalizeImmobile(c.immobile) !== normalizeImmobile(currentImm)) return false;
              if (!dStart || !dEnd) return true;
              const cStart = parseDateFlexible(c.dataInizio) || parseDateDDMMYYYY(c.dataInizio);
              const cEnd = (c.dataFineEffettiva || c.dataFineIniziale) 
                ? (parseDateFlexible(c.dataFineEffettiva || c.dataFineIniziale) || parseDateDDMMYYYY(c.dataFineEffettiva || c.dataFineIniziale)) 
                : null;
              if (cStart && cStart > dEnd) return false;
              if (cEnd && cEnd < dStart) return false;
              return true;
            });

            if (matching && (!updated.contract_id || field === 'immobile')) {
              updated.contrattoId = matching.id;
              updated.contract_id = matching.contract_id || matching.id;
              updated.inquilinoId = matching.inquilinoId;
              updated.tenant_id = matching.inquilinoId;
              updated.inquilinoNome = matching.inquilinoNome;
            }
          }
          return updated;
        }
        return row;
      });
      // Sincronizzazione reattiva immediata verso TAB_SPESE ed Estratto Conto senza reload
      onUpdateSpese(next);
      return next;
    });
    setHasUnsavedChanges(true);
  };

  const handleUploadFileForRow = async (rowId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const fileId = generateUUID();
      const processed = await processFileForIndexedDB(file, fileId);
      const isPdf = processed.tipo === 'pdf' || processed.tipo === 'application/pdf';
      const isImg = processed.tipo === 'image' || processed.tipo.startsWith('image/');

      const newAllegato: ContrattoAllegato = {
        id: fileId,
        nome: processed.nome,
        tipo: isPdf ? 'pdf' : (isImg ? 'image' : 'file'),
        dimensione: processed.dimensione,
        dataCaricamento: processed.dataCaricamento || new Date().toLocaleDateString('it-IT'),
        dataUrl: processed.dataUrl,
      };

      setLocalRows(prev => {
        const next = prev.map(r => {
          if (r.id === rowId) {
            const allegati = [...(r.allegati || []), newAllegato];
            return { ...r, allegati };
          }
          return r;
        });
        onUpdateSpese(next);
        return next;
      });
      setHasUnsavedChanges(true);
    } catch (err: any) {
      alert(err.message || 'Errore durante l\'elaborazione dell\'allegato.');
    } finally {
      e.target.value = '';
    }
  };

  const handleEditFullRow = (row: SpesaBolletta, e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setEditingFullExpense(row);
  };

  const handleSaveFullExpense = (saved: SpesaBolletta) => {
    const next = localRows.map(r => r.id === saved.id ? saved : r);
    setLocalRows(next);
    setImportoInputs(prev => ({ ...prev, [saved.id]: String(saved.importoTotale).replace('.', ',') }));
    setConsumoInputs(prev => ({ ...prev, [saved.id]: saved.consumoAcquaLuce !== undefined ? String(saved.consumoAcquaLuce) : '' }));
    onUpdateSpese(next);
    setHasUnsavedChanges(true);
    setEditingFullExpense(null);
    showToast(`Bolletta N° ${saved.numeroBolletta || saved.id} aggiornata con successo!`, 'success');
  };

  const handleAddNewRow = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    const defaultImm = filterImmobile !== 'ALL' ? filterImmobile : (immobili[0]?.codice || 'CASA MIA-PT');
    // Calcola il prossimo numero progressivo pulito (es. "41", "42")
    const numericIds = localRows.map(r => parseInt(r.numeroBolletta, 10)).filter(n => !isNaN(n));
    const nextNum = String(numericIds.length > 0 ? Math.max(...numericIds) + 1 : localRows.length + 1);
    const newId = generateUUID();

    // Auto-match contratto iniziale per defaultImm
    const matchedC = contratti.find(c => normalizeImmobile(c.immobile) === normalizeImmobile(defaultImm));

    const newRow: SpesaBolletta = {
      id: newId,
      numeroBolletta: nextNum,
      immobile: defaultImm,
      tipoUtenza: filterTipo !== 'ALL' ? (filterTipo as TipoUtenza) : 'LUCE',
      destinazioneSpesa: 'inquilino',
      nonRipartibile: false,
      fornitore: 'Servizio Elettrico',
      periodoDa: '01/01/2024',
      periodoA: '29/02/2024',
      emessa: '05/03/2024',
      dataEmissione: '05/03/2024',
      importoTotale: 100.00,
      ggTotali: 60,
      contrattoId: matchedC?.id,
      contract_id: matchedC?.id,
      inquilinoId: matchedC?.inquilinoId,
      inquilinoNome: matchedC?.inquilinoNome,
      tenant_id: matchedC?.inquilinoId,
      consumiAcquaInquilino: undefined,
      tariffaAcquaUnitario: undefined,
      quotaTariFissa: undefined,
      quotaP1Fissa: undefined,
      note: 'Inserimento manuale tabella',
      pagata: false,
    };

    // Azzera eventuale termine di ricerca per mostrare subito la nuova riga in cima alla lista
    setSearchTerm('');
    const next = [newRow, ...localRows];
    setLocalRows(next);
    setImportoInputs(prev => ({ ...prev, [newId]: '100,00' }));
    setConsumoInputs(prev => ({ ...prev, [newId]: '' }));
    onUpdateSpese(next);
    setHasUnsavedChanges(true);
    showToast(`✅ Nuova bolletta n°${nextNum} inserita in cima alla tabella!`, 'success');
  };

  const handleDeleteRow = (id: string, e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    const toDelete = localRows.find(r => r.id === id);
    if (toDelete?.allegati && toDelete.allegati.length > 0) {
      toDelete.allegati.forEach(att => {
        deleteFileFromIndexedDB(att.id).catch(() => {});
      });
    }
    const next = localRows.filter(r => r.id !== id);
    setLocalRows(next);
    onUpdateSpese(next);
    setHasUnsavedChanges(true);
    showToast('Bolletta eliminata dal registro', 'info');
  };

  const handleImportExcelFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const data = await importFromSpreadsheetFile(file);
      if (data.speseImportate.length > 0) {
        setLocalRows(prev => {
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
          const result = Array.from(map.values());
          onUpdateSpese(result);
          return result;
        });
        setHasUnsavedChanges(true);
        setImportNotice(`Importate con successo ${data.speseImportate.length} bollette con ID/Numeri fedeli!`);
        showToast(`Importate ${data.speseImportate.length} bollette con successo!`, 'success');
      }
    } catch (err: any) {
      alert(`Errore importazione: ${err.message}`);
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRecalculateAndSyncAll = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    const updated = localRows.map(row => {
      const days = computeDaysBetween(row.periodoDa, row.periodoA);
      let contrattoId = row.contrattoId;
      let contract_id = row.contract_id;
      let inquilinoId = row.inquilinoId;
      let inquilinoNome = row.inquilinoNome;
      let tenant_id = row.tenant_id;

      if (!contrattoId && contratti.length > 0 && row.immobile) {
        const dStart = parseDateFlexible(row.periodoDa) || parseDateDDMMYYYY(row.periodoDa);
        const dEnd = parseDateFlexible(row.periodoA) || parseDateDDMMYYYY(row.periodoA);
        const matched = contratti.find(c => {
          if (normalizeImmobile(c.immobile) !== normalizeImmobile(row.immobile)) return false;
          if (!dStart || !dEnd) return true;
          const cStart = parseDateFlexible(c.dataInizio) || parseDateDDMMYYYY(c.dataInizio);
          const cEnd = c.dataFineIniziale ? (parseDateFlexible(c.dataFineIniziale) || parseDateDDMMYYYY(c.dataFineIniziale)) : null;
          if (cStart && cStart > dEnd) return false;
          if (cEnd && cEnd < dStart) return false;
          return true;
        });
        if (matched) {
          contrattoId = matched.id;
          contract_id = matched.id;
          inquilinoId = matched.inquilinoId;
          tenant_id = matched.inquilinoId;
          inquilinoNome = matched.inquilinoNome;
        }
      }

      return {
        ...row,
        ggTotali: (days !== undefined && days > 0) ? days : row.ggTotali,
        contrattoId,
        contract_id: contract_id || contrattoId,
        inquilinoId,
        tenant_id: tenant_id || inquilinoId,
        inquilinoNome,
      };
    });
    setLocalRows(updated);
    onUpdateSpese(updated);
    localStorage.setItem('app_last_local_save_timestamp', String(Date.now()));
    setHasUnsavedChanges(false);
    setImportNotice(`✅ 2° Passaggio completato: Ricalcolati i giorni totali, verificati i contratti attivi e sincronizzate le quote per ${updated.length} bollette in TAB_SPESE ed Estratto Conto! Ora puoi cliccare su "3. Conferma & Chiudi".`);
    showToast(`🔄 2° Passaggio completato: quote ricalcolate per ${updated.length} bollette!`, 'success');
  };

  /**
   * 1° Passaggio: Salva & Sincronizza (Proprietario-Centric)
   * - Salva tutte le modifiche correnti nello stato globale React e nel database locale IndexedDB/LocalStorage.
   * - Autentica o recupera il token Google OAuth ed esegue la sincronizzazione cloud con albero Proprietario-Centric.
   * - Invia i Blob binari (PDF bollette, contratti, ricevute) alla cartella "Spese_e_Documenti" di ciascun proprietario.
   * - Fornisce logging dettagliato in console e notifiche UI chiare.
   * - Usa e.preventDefault() e rimane stabilmente all'interno della schermata senza reload o chiusure impreviste.
   */
  /**
   * 1° Passaggio: Salva Modifiche in locale
   * Salva le modifiche delle bollette nello stato dell'applicazione e in memoria locale IndexedDB / localStorage.
   */
  const handleSaveRows = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    onUpdateSpese(localRows);
    localStorage.setItem('app_last_local_save_timestamp', String(Date.now()));
    setHasUnsavedChanges(false);
    console.log(`[TAB_SPESE] Salvataggio locale completato per ${localRows.length} bollette.`);
    showToast(`💾 Salvataggio completato (${localRows.length} bollette salvate)!`, 'success');
    setImportNotice(`✅ Modifiche salvate con successo (${localRows.length} righe). Procedi con "2. Ricalcola Quote" se necessario.`);
  };

  /**
   * 3° Passaggio: Conferma & Chiudi
   * Salva e consolida tutte le modifiche e chiude definitivamente la schermata.
   */
  const handleConfirmAndClose = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    onUpdateSpese(localRows);
    localStorage.setItem('app_last_local_save_timestamp', String(Date.now()));
    setHasUnsavedChanges(false);
    showToast(`✓ 3° Passaggio completato: registro bollette confermato e sincronizzato!`, 'success');
    onClose();
  };

  const handleReset = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setLocalRows(JSON.parse(JSON.stringify(spese)));
    setHasUnsavedChanges(false);
    setImportNotice(null);
    showToast('Valori originali ripristinati', 'info');
  };

  // Filtraggio delle righe nella griglia dell'editor
  const filteredRows = localRows.filter(row => {
    const matchesSearch = 
      row.numeroBolletta.toLowerCase().includes(searchTerm.toLowerCase()) ||
      row.fornitore.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (row.pod || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (row.inquilinoNome || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (row.note || '').toLowerCase().includes(searchTerm.toLowerCase());

    const matchesImm = filterImmobile === 'ALL' || normalizeImmobile(row.immobile) === normalizeImmobile(filterImmobile);
    const matchesTp = filterTipo === 'ALL' || row.tipoUtenza === filterTipo;

    return matchesSearch && matchesImm && matchesTp;
  });

  const uniqueImmobili = Array.from(new Set([
    ...immobili.map(i => i.codice),
    ...localRows.map(r => r.immobile)
  ]));

  return (
    <div className="modal-overlay-responsive">
      <div className="modal-container-responsive">
        
        {/* Header Modal - UNICA PARTE FISSA IN ALTO (Requisito 4) */}
        <div className="px-3 py-2.5 sm:px-5 sm:py-3 border-b-2 border-slate-300 dark:border-[#334155] bg-slate-50 dark:bg-[#0b1120] flex-shrink-0 flex items-center justify-between gap-3 z-30">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 flex-shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div className="flex items-center gap-2 min-w-0">
              <h3 className="text-xs sm:text-base font-extrabold text-slate-900 dark:text-white line-clamp-2 leading-tight">
                TAB_SPESE - Inserisci Bollette
              </h3>
              <button
                type="button"
                onClick={() => setIsInfoModalOpen(true)}
                className="p-1 rounded-lg text-cyan-600 dark:text-cyan-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800 border border-cyan-500/50 bg-white/80 dark:bg-slate-900/80 transition cursor-pointer active:scale-95 inline-flex items-center justify-center shadow-xs flex-shrink-0"
                title="Informazioni, Formati e Mappatura Colonne"
                aria-label="Informazioni"
              >
                <Info className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
              </button>
              <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 border border-slate-300 dark:border-slate-700 flex-shrink-0">
                {localRows.length} righe
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            {hasUnsavedChanges && (
              <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400 font-semibold bg-amber-500/10 px-2 py-1 rounded-lg border border-amber-500/30">
                <AlertCircle className="w-3.5 h-3.5" />
                Modifiche attive
              </span>
            )}

            {/* Tasto Chiudi */}
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onClose();
              }}
              className="p-1.5 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 border-2 border-slate-300 dark:border-[#334155] transition cursor-pointer"
              title="Chiudi"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* CONTENITORE PRINCIPALE SCORREVOLE (TUTTO IL RESTO È MOBILE - Requisito 4) */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-4">

          {/* Banner Avviso di Importazione se presente */}
          {importNotice && (
            <div className="bg-emerald-500/10 border-2 border-emerald-500/30 rounded-2xl p-3 text-xs text-emerald-700 dark:text-emerald-300 flex items-center justify-between">
              <span>{importNotice}</span>
              <button 
                type="button" 
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setImportNotice(null);
                }} 
                className="text-emerald-600 dark:text-emerald-400 hover:text-slate-900 dark:hover:text-white p-1"
              >✕</button>
            </div>
          )}

          {/* TABELLA COMANDI A GRIGLIA: 2x2 SU MOBILE, 3 COLONNE SU DESKTOP (Requisito 4) */}
          <div className="p-2 sm:p-3 rounded-2xl bg-slate-50 dark:bg-[#0b1120] border-2 border-slate-300 dark:border-[#334155] shadow-xl">
            {/* Input file Excel nascosto */}
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleImportExcelFile}
              className="hidden"
            />

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 sm:gap-2.5">
              
              {/* 1° PASSAGGIO: 💾 Salva Modifiche (Resta nella schermata) */}
              <button
                id="btnSalvaModifiche"
                type="button"
                onClick={(e) => handleSaveRows(e)}
                className="w-full min-h-[48px] px-2 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white font-black text-[11px] sm:text-xs border-2 border-emerald-400 flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 text-center shadow-lg shadow-emerald-500/15 dark:shadow-emerald-950/50 transition cursor-pointer"
                title="1° Passaggio: Salva le modifiche delle bollette in memoria locale"
              >
                <Save className="w-4 h-4 flex-shrink-0" />
                <span className="leading-tight">1. Salva Modifiche</span>
              </button>

              {/* 2° PASSAGGIO: 🔄 Ricalcola Quote (Resta nella schermata) */}
              <button
                type="button"
                onClick={(e) => handleRecalculateAndSyncAll(e)}
                className="w-full min-h-[48px] px-2 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 active:scale-95 text-white font-black text-[11px] sm:text-xs border-2 border-indigo-400 flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 text-center shadow-lg shadow-indigo-500/15 dark:shadow-indigo-950/50 transition cursor-pointer"
                title="2° Passaggio: Ricalcola automaticamente i giorni totali e sincronizza quote coi contratti attivi"
              >
                <RefreshCw className="w-4 h-4 flex-shrink-0" />
                <span className="leading-tight">2. Ricalcola Quote</span>
              </button>

              {/* 3° PASSAGGIO: ✓ Chiudi (Chiude la schermata) */}
              <button
                type="button"
                onClick={(e) => handleConfirmAndClose(e)}
                className="w-full min-h-[48px] px-2 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 active:scale-95 text-white font-black text-[11px] sm:text-xs border-2 border-cyan-400 flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 text-center shadow-lg shadow-cyan-500/15 dark:shadow-cyan-950/50 transition cursor-pointer"
                title="3° Passaggio: Salva e chiudi la schermata"
              >
                <Check className="w-4 h-4 flex-shrink-0" />
                <span className="leading-tight">3. Chiudi</span>
              </button>

              {/* RIGA 2, COLONNA 1: + Aggiungi Bolletta */}
              <button
                type="button"
                onClick={(e) => handleAddBollettaClick(e)}
                className="w-full min-h-[48px] px-2 py-2 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-850 active:scale-95 text-slate-900 dark:text-white font-bold text-[11px] sm:text-xs border-2 border-emerald-500/70 hover:border-emerald-400 flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 text-center shadow-md shadow-emerald-500/15 dark:shadow-emerald-950/40 transition cursor-pointer"
                title="Aggiungi una nuova bolletta (apre scheda su mobile, riga su desktop)"
              >
                <Plus className="w-4 h-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
                <span className="leading-tight">+ Aggiungi Bolletta</span>
              </button>

              {/* RIGA 2, COLONNA 2: ⬆ Importa Excel/CSV */}
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }}
                className="w-full min-h-[48px] px-2 py-2 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-850 active:scale-95 text-slate-900 dark:text-white font-bold text-[11px] sm:text-xs border-2 border-sky-500/70 hover:border-sky-400 flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 text-center shadow-md transition cursor-pointer"
                title="Importa file Excel o CSV con le bollette"
              >
                <Upload className="w-4 h-4 text-sky-600 dark:text-sky-400 flex-shrink-0" />
                <span className="leading-tight">Importa Excel/CSV</span>
              </button>

              {/* RIGA 2, COLONNA 3: ✕ Annulla */}
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onClose();
                }}
                className="w-full min-h-[48px] px-2 py-2 rounded-xl bg-slate-50 dark:bg-slate-850 hover:bg-slate-200 dark:hover:bg-slate-800 active:scale-95 text-rose-700 dark:text-rose-300 hover:text-slate-900 dark:hover:text-white font-bold text-[11px] sm:text-xs border-2 border-rose-500/60 hover:border-rose-400 flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 text-center shadow-md transition cursor-pointer"
                title="Annulla e chiudi"
              >
                <X className="w-4 h-4 text-rose-600 dark:text-rose-400 flex-shrink-0" />
                <span className="leading-tight">Annulla</span>
              </button>

              {/* RIGA 3, COLONNA 1: ↺ Ripristina */}
              <button
                type="button"
                onClick={(e) => handleReset(e)}
                className="w-full min-h-[48px] px-2 py-2 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-850 active:scale-95 text-slate-800 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white font-bold text-[11px] sm:text-xs border-2 border-slate-300 dark:border-[#334155] hover:border-slate-400 flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 text-center shadow-sm transition cursor-pointer"
                title="Ripristina valori originali"
              >
                <RotateCcw className="w-4 h-4 text-amber-600 dark:text-amber-400 flex-shrink-0" />
                <span className="leading-tight">Ripristina</span>
              </button>

              {/* RIGA 3, COLONNA 2: ℹ️ Info Colonne */}
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsInfoModalOpen(true);
                }}
                className="w-full min-h-[48px] px-2 py-2 rounded-xl bg-cyan-50/90 dark:bg-cyan-950/60 hover:bg-cyan-100 dark:hover:bg-cyan-900 active:scale-95 text-cyan-700 dark:text-cyan-300 font-bold text-[11px] sm:text-xs border-2 border-cyan-500/70 flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 text-center shadow-sm transition cursor-pointer"
                title="Guida colonne Excel e formati supportati"
              >
                <Info className="w-4 h-4 text-cyan-600 dark:text-cyan-400 flex-shrink-0" />
                <span className="leading-tight">(ℹ️) Info Colonne</span>
              </button>

              {/* RIGA 3, COLONNA 3: 🔍 Azzera Filtri */}
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  setSearchTerm('');
                  setFilterImmobile('ALL');
                  setFilterTipo('ALL');
                }}
                className="w-full min-h-[48px] px-2 py-2 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-850 active:scale-95 text-slate-800 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white font-bold text-[11px] sm:text-xs border-2 border-slate-300 dark:border-[#334155] hover:border-slate-400 flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 text-center shadow-sm transition cursor-pointer"
                title="Mostra tutte le bollette azzerando filtri e ricerca"
              >
                <Filter className="w-4 h-4 text-indigo-600 dark:text-indigo-400 flex-shrink-0" />
                <span className="leading-tight">Azzera Filtri</span>
              </button>

            </div>
          </div>

          {/* Toolbar Filtri & Ricerca Desktop (>= md) */}
          <div className="hidden md:flex flex-wrap items-center justify-between gap-3 p-3 rounded-2xl border-2 border-slate-300 dark:border-[#334155] bg-slate-50 dark:bg-[#0b1120] text-xs">
            <div className="flex items-center gap-3 flex-1 min-w-[240px]">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Cerca per n° bolletta, immobile, inquilino o POD..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl pl-9 pr-3 py-1.5 text-slate-900 dark:text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <Filter className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                <select
                  value={filterImmobile}
                  onChange={(e) => setFilterImmobile(e.target.value)}
                  className="bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-1.5 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-500 font-mono text-xs"
                >
                  <option value="ALL">Tutti gli Immobili</option>
                  {uniqueImmobili.map(imm => (
                    <option key={imm} value={imm}>{imm}</option>
                  ))}
                </select>

                <select
                  value={filterTipo}
                  onChange={(e) => setFilterTipo(e.target.value)}
                  className="bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-1.5 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-500 text-xs"
                >
                  <option value="ALL">Tutte le Utenze</option>
                  <option value="LUCE">LUCE</option>
                  <option value="ACQUA">ACQUA</option>
                  <option value="GAS">GAS</option>
                  <option value="TARI">TARI</option>
                  <option value="MANUTENZIONE">MANUTENZIONE</option>
                  <option value="ALTRE SPESE">ALTRE SPESE</option>
                </select>
              </div>
            </div>

            <div className="flex items-center gap-2 text-slate-600 dark:text-slate-400">
              <span>Visualizzate: <strong className="text-slate-900 dark:text-white font-mono">{filteredRows.length}</strong> su {localRows.length}</span>
              <button
                type="button"
                onClick={(e) => handleReset(e)}
                className="inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition"
                title="Ripristina valori originali"
              >
                <RotateCcw className="w-3 h-3" />
                Ripristina
              </button>
            </div>
          </div>

          {/* Toolbar Filtri & Ricerca Mobile (< md): Griglia 2x2 Simmetrica (Foto 6) */}
          <div className="md:hidden grid grid-cols-2 gap-2 p-3 rounded-2xl border-2 border-slate-300 dark:border-[#334155] bg-slate-50 dark:bg-[#0b1120] text-xs">
            {/* Riga 1, Col 1: Cerca */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Cerca..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full bg-slate-100 dark:bg-slate-950 border-2 border-slate-300 dark:border-[#334155] rounded-xl pl-8 pr-2 py-2 text-slate-900 dark:text-white placeholder-slate-400 text-xs focus:outline-none focus:border-cyan-400 font-sans"
              />
            </div>

            {/* Riga 1, Col 2: Filtro Immobile */}
            <div className="relative">
              <select
                value={filterImmobile}
                onChange={(e) => setFilterImmobile(e.target.value)}
                className="w-full bg-slate-100 dark:bg-slate-950 border-2 border-slate-300 dark:border-[#334155] rounded-xl px-2.5 py-2 text-slate-900 dark:text-slate-100 text-xs focus:outline-none focus:border-cyan-400 font-mono"
              >
                <option value="ALL">Tutti gli Immobili</option>
                {uniqueImmobili.map(imm => (
                  <option key={imm} value={imm}>{imm}</option>
                ))}
              </select>
            </div>

            {/* Riga 2, Col 1: Filtro Utenze */}
            <div className="relative">
              <select
                value={filterTipo}
                onChange={(e) => setFilterTipo(e.target.value)}
                className="w-full bg-slate-100 dark:bg-slate-950 border-2 border-slate-300 dark:border-[#334155] rounded-xl px-2.5 py-2 text-slate-900 dark:text-slate-100 text-xs focus:outline-none focus:border-cyan-400 font-sans"
              >
                <option value="ALL">Tutte le Utenze</option>
                <option value="LUCE">LUCE</option>
                <option value="ACQUA">ACQUA</option>
                <option value="GAS">GAS</option>
                <option value="TARI">TARI</option>
                <option value="MANUTENZIONE">MANUTENZIONE</option>
                <option value="ALTRE SPESE">ALTRE SPESE</option>
              </select>
            </div>

            {/* Riga 2, Col 2: Contatore & Ripristina */}
            <div className="flex items-center justify-between gap-1 bg-slate-100 dark:bg-slate-950 border-2 border-slate-300 dark:border-[#334155] rounded-xl px-2.5 py-1.5">
              <span className="text-[11px] text-slate-700 dark:text-slate-300 font-mono font-medium truncate">
                {filteredRows.length}/{localRows.length}
              </span>
              <button
                type="button"
                onClick={(e) => handleReset(e)}
                className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-900 dark:text-white transition active:scale-95 cursor-pointer flex-shrink-0"
                title="Ripristina valori originali"
              >
                <RotateCcw className="w-3 h-3 text-cyan-600 dark:text-cyan-400" />
                <span>Ripristina</span>
              </button>
            </div>
          </div>

          {/* Tabella Dati Griglia Interattiva con Mappatura Esatta */}
          <div className="overflow-x-auto">
            <div className="hidden md:block">
            <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-100 dark:bg-slate-950 text-slate-600 dark:text-slate-400 font-semibold sticky top-0 z-10 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2.5 px-2 w-20 text-center font-mono">n°Bolletta</th>
                <th className="py-2.5 px-2 w-28">Bolletta</th>
                <th className="py-2.5 px-2 w-32 text-center">Destinazione</th>
                <th className="py-2.5 px-2 w-28">da</th>
                <th className="py-2.5 px-2 w-28">a</th>
                <th className="py-2.5 px-2 w-28 text-right">importo (€)</th>
                <th className="py-2.5 px-2 w-36">Ripartizione su</th>
                <th className="py-2.5 px-2 w-20 text-center">gg_totali</th>
                <th className="py-2.5 px-2 w-28">emessa</th>
                <th className="py-2.5 px-2 w-32">POD</th>
                <th className="py-2.5 px-2 w-36">INDIRIZZO</th>
                <th className="py-2.5 px-2 w-24">CONSUMO</th>
                <th className="py-2.5 px-2 w-36">INQUILINO</th>
                <th className="py-2.5 px-2 w-16 text-center">Pagata</th>
                <th className="py-2.5 px-2 w-36 text-center">Azioni</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80">
              {filteredRows.map((row) => (
                <tr key={row.id} className="hover:bg-slate-100/50 dark:hover:bg-slate-850/50 transition">
                  {/* Colonna A: n°Bolletta (es. "40", "39", "38") */}
                  <td className="py-2 px-1 text-center">
                    <input
                      type="text"
                      value={row.numeroBolletta}
                      onChange={(e) => handleFieldChange(row.id, 'numeroBolletta', e.target.value)}
                      className="w-full bg-slate-100/70 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 rounded-lg px-2 py-1 text-slate-900 dark:text-white font-mono font-bold text-center focus:border-indigo-500 focus:outline-none"
                    />
                  </td>

                  {/* Colonna B: Bolletta (Tipo utenza) */}
                  <td className="py-2 px-1">
                    <select
                      value={row.tipoUtenza}
                      onChange={(e) => handleFieldChange(row.id, 'tipoUtenza', e.target.value as TipoUtenza)}
                      className="w-full bg-slate-100/70 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 rounded-lg px-2 py-1 text-slate-800 dark:text-slate-200 font-bold focus:border-indigo-500 focus:outline-none"
                    >
                      <option value="LUCE">LUCE</option>
                      <option value="ACQUA">ACQUA</option>
                      <option value="GAS">GAS</option>
                      <option value="TARI">TARI</option>
                      <option value="MANUTENZIONE">MANUTENZIONE</option>
                      <option value="ALTRE SPESE">ALTRE SPESE</option>
                    </select>
                  </td>

                  {/* Colonna Destinazione Spesa (Inquilino vs Proprietario / Non Ripartibile) */}
                  <td className="py-2 px-1 text-center">
                    <select
                      value={row.destinazioneSpesa || 'inquilino'}
                      onChange={(e) => {
                        const val = e.target.value as 'inquilino' | 'proprietario_non_ripartibile';
                        const isProp = val === 'proprietario_non_ripartibile';
                        const immObj = immobili.find(i => matchesImmobile(i.codice, row.immobile));
                        setLocalRows(prev => {
                          const next = prev.map(r => r.id === row.id ? {
                            ...r,
                            destinazioneSpesa: val,
                            nonRipartibile: isProp,
                            proprietarioId: isProp ? (r.proprietarioId || immObj?.proprietarioId) : r.proprietarioId
                          } : r);
                          onUpdateSpese(next);
                          return next;
                        });
                        setHasUnsavedChanges(true);
                      }}
                      className={`w-full text-[11px] font-bold rounded-lg px-1.5 py-1 border focus:outline-none cursor-pointer ${
                        row.destinazioneSpesa === 'proprietario_non_ripartibile'
                          ? 'bg-amber-50/90 dark:bg-amber-950/80 border-amber-600/70 text-amber-700 dark:text-amber-300'
                          : 'bg-emerald-50/90 dark:bg-emerald-950/80 border-emerald-600/70 text-emerald-700 dark:text-emerald-300'
                      }`}
                    >
                      <option value="inquilino">👤 Inquilino</option>
                      <option value="proprietario_non_ripartibile">🏛️ Proprietà</option>
                    </select>
                  </td>

                  {/* Colonna C: da (DD/MM/YYYY) */}
                  <td className="py-2 px-1">
                    <input
                      type="text"
                      placeholder="DD/MM/YYYY"
                      value={row.periodoDa}
                      onChange={(e) => handleFieldChange(row.id, 'periodoDa', e.target.value)}
                      className="w-full bg-slate-100/70 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 rounded-lg px-1.5 py-1 text-slate-800 dark:text-slate-200 font-mono text-center focus:border-indigo-500 focus:outline-none"
                    />
                  </td>

                  {/* Colonna D: a (DD/MM/YYYY) */}
                  <td className="py-2 px-1">
                    <input
                      type="text"
                      placeholder="DD/MM/YYYY"
                      value={row.periodoA}
                      onChange={(e) => handleFieldChange(row.id, 'periodoA', e.target.value)}
                      className="w-full bg-slate-100/70 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 rounded-lg px-1.5 py-1 text-slate-800 dark:text-slate-200 font-mono text-center focus:border-indigo-500 focus:outline-none"
                    />
                  </td>

                  {/* Colonna E: importo (con digitazione fluida virgola e punto) */}
                  <td className="py-2 px-1">
                    <input
                      type="text"
                      value={importoInputs[row.id] !== undefined ? importoInputs[row.id] : String(row.importoTotale).replace('.', ',')}
                      onChange={(e) => {
                        const val = e.target.value;
                        setImportoInputs(prev => ({ ...prev, [row.id]: val }));
                        handleFieldChange(row.id, 'importoTotale', parseImportoExcel(val));
                      }}
                      className="w-full bg-slate-100/70 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 rounded-lg px-2 py-1 text-emerald-600 dark:text-emerald-400 font-mono font-bold text-right focus:border-indigo-500 focus:outline-none"
                    />
                  </td>

                  {/* Colonna F: Ripartizione su (Immobile) */}
                  <td className="py-2 px-1">
                    <input
                      type="text"
                      value={row.immobile}
                      onChange={(e) => handleFieldChange(row.id, 'immobile', e.target.value)}
                      className="w-full bg-slate-100/70 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 rounded-lg px-2 py-1 text-indigo-700 dark:text-indigo-300 font-bold focus:border-indigo-500 focus:outline-none font-mono text-[11px]"
                    />
                  </td>

                  {/* Colonna G: gg_totali */}
                  <td className="py-2 px-1 text-center">
                    <input
                      type="number"
                      value={row.ggTotali ?? ''}
                      onChange={(e) => handleFieldChange(row.id, 'ggTotali', parseInt(e.target.value, 10) || undefined)}
                      placeholder="gg"
                      className="w-full bg-slate-100/70 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 rounded-lg px-1.5 py-1 text-slate-700 dark:text-slate-300 font-mono text-center focus:border-indigo-500 focus:outline-none text-[11px]"
                    />
                  </td>

                  {/* Colonna H: emessa */}
                  <td className="py-2 px-1">
                    <input
                      type="text"
                      placeholder="DD/MM/YYYY"
                      value={row.emessa || ''}
                      onChange={(e) => handleFieldChange(row.id, 'emessa', e.target.value)}
                      className="w-full bg-slate-100/70 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 rounded-lg px-1.5 py-1 text-slate-600 dark:text-slate-400 font-mono text-center focus:border-indigo-500 focus:outline-none text-[11px]"
                    />
                  </td>

                  {/* Colonna I: POD */}
                  <td className="py-2 px-1">
                    <input
                      type="text"
                      placeholder="IT001E..."
                      value={row.pod || ''}
                      onChange={(e) => handleFieldChange(row.id, 'pod', e.target.value)}
                      className="w-full bg-slate-100/70 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 rounded-lg px-1.5 py-1 text-slate-700 dark:text-slate-300 font-mono focus:border-indigo-500 focus:outline-none text-[11px]"
                    />
                  </td>

                  {/* Colonna J: INDIRIZZO */}
                  <td className="py-2 px-1">
                    <input
                      type="text"
                      placeholder="Via..."
                      value={row.indirizzoFornitura || ''}
                      onChange={(e) => handleFieldChange(row.id, 'indirizzoFornitura', e.target.value)}
                      className="w-full bg-slate-100/70 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 rounded-lg px-1.5 py-1 text-slate-700 dark:text-slate-300 focus:border-indigo-500 focus:outline-none text-[11px]"
                    />
                  </td>

                  {/* Colonna K: CONSUMO (con digitazione fluida virgola e punto) */}
                  <td className="py-2 px-1">
                    <input
                      type="text"
                      placeholder="kWh / m³"
                      value={consumoInputs[row.id] !== undefined ? consumoInputs[row.id] : (row.consumoAcquaLuce ?? '')}
                      onChange={(e) => {
                        const val = e.target.value;
                        setConsumoInputs(prev => ({ ...prev, [row.id]: val }));
                        handleFieldChange(row.id, 'consumoAcquaLuce', val);
                        if (row.tipoUtenza === 'ACQUA') {
                          handleFieldChange(row.id, 'consumiAcquaInquilino', parseImportoExcel(val));
                        }
                      }}
                      className="w-full bg-slate-100/70 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 rounded-lg px-1.5 py-1 text-sky-700 dark:text-sky-300 font-mono focus:border-indigo-500 focus:outline-none text-[11px]"
                    />
                  </td>

                  {/* Colonna L: INQUILINO */}
                  <td className="py-2 px-1">
                    <input
                      type="text"
                      placeholder="Nome Inquilino"
                      value={row.inquilinoNome || ''}
                      onChange={(e) => handleFieldChange(row.id, 'inquilinoNome', e.target.value)}
                      className="w-full bg-slate-100/70 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 rounded-lg px-2 py-1 text-slate-800 dark:text-slate-200 focus:border-indigo-500 focus:outline-none text-[11px]"
                    />
                  </td>

                  {/* Pagata */}
                  <td className="py-2 px-1 text-center">
                    <input
                      type="checkbox"
                      checked={row.pagata}
                      onChange={(e) => handleFieldChange(row.id, 'pagata', e.target.checked)}
                      className="w-4 h-4 accent-emerald-500 cursor-pointer"
                    />
                  </td>

                  {/* Azioni: 1. Allega Foto / Allega PDF / Vedi Allegati, 2. Modifica, 3. Elimina */}
                  <td className="py-2 px-1 text-center whitespace-nowrap">
                    <div className="flex items-center justify-center gap-1.5">
                      {/* 1. Allegati */}
                      {row.allegati && row.allegati.length > 0 ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setViewingAllegati({
                              title: `Allegati Bolletta n°${row.numeroBolletta} - ${row.fornitore}`,
                              subtitle: `${row.immobile} • ${row.tipoUtenza}`,
                              allegati: row.allegati || []
                            })}
                            className="inline-flex items-center gap-1 px-2 py-1 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30 rounded-lg text-[11px] font-semibold transition cursor-pointer"
                            title="📎 Vedi allegati alla bolletta"
                          >
                            <Paperclip className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />
                            <span>Vedi ({row.allegati.length})</span>
                          </button>
                          <label
                            className="p-1 text-slate-600 dark:text-slate-400 hover:text-sky-400 hover:bg-slate-200 dark:hover:bg-slate-800 rounded transition cursor-pointer"
                            title="📷 Allega Foto (Camera o Galleria)"
                          >
                            <Camera className="w-3.5 h-3.5" />
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => handleUploadFileForRow(row.id, e)}
                              className="hidden"
                            />
                          </label>
                          <label
                            className="p-1 text-slate-600 dark:text-slate-400 hover:text-rose-400 hover:bg-slate-200 dark:hover:bg-slate-800 rounded transition cursor-pointer"
                            title="📄 Allega Documento (PDF)"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <input
                              type="file"
                              accept="application/pdf,.pdf"
                              onChange={(e) => handleUploadFileForRow(row.id, e)}
                              className="hidden"
                            />
                          </label>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1">
                          <label
                            className="inline-flex items-center gap-1 px-2 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-300 hover:text-sky-800 dark:hover:text-sky-300 border border-slate-300 dark:border-slate-700 rounded-lg text-[11px] font-medium transition cursor-pointer"
                            title="📷 Allega Foto (Camera vs Galleria, compressione automatica Canvas)"
                          >
                            <Camera className="w-3 h-3 text-sky-600 dark:text-sky-400" />
                            <span>📷 Foto</span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => handleUploadFileForRow(row.id, e)}
                              className="hidden"
                            />
                          </label>
                          <label
                            className="inline-flex items-center gap-1 px-2 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-300 hover:text-rose-800 dark:hover:text-rose-300 border border-slate-300 dark:border-slate-700 rounded-lg text-[11px] font-medium transition cursor-pointer"
                            title="📄 Allega Documento PDF"
                          >
                            <FileText className="w-3 h-3 text-rose-600 dark:text-rose-400" />
                            <span>📄 PDF</span>
                            <input
                              type="file"
                              accept="application/pdf,.pdf"
                              onChange={(e) => handleUploadFileForRow(row.id, e)}
                              className="hidden"
                            />
                          </label>
                        </div>
                      )}

                      {/* 2. Modifica Completa Ampia e Visibile */}
                      <button
                        type="button"
                        onClick={(e) => handleEditFullRow(row, e)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-900 dark:text-white font-bold text-xs border-2 border-slate-300 dark:border-[#334155] hover:border-[#06b6d4] transition cursor-pointer active:scale-95 shadow-sm"
                        title="✏️ Modifica completa bolletta"
                      >
                        <Pencil className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                        <span>Modifica</span>
                      </button>

                      {/* 3. Elimina */}
                      <button
                        type="button"
                        onClick={(e) => handleDeleteRow(row.id, e)}
                        className="inline-flex items-center gap-1 px-2 py-1.5 rounded-xl bg-rose-50/90 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 hover:text-slate-900 dark:hover:text-white font-bold text-xs border-2 border-rose-300 dark:border-rose-900/60 transition cursor-pointer active:scale-95"
                        title="🗑️ Elimina bolletta dal registro"
                      >
                        <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>

          {/* LAYOUT MOBILE TESSERE (< 768px) - REQUISITO 4 */}
          <div className="block md:hidden space-y-3 pb-3">
            {filteredRows.length === 0 ? (
              <div className="p-6 text-center text-slate-600 dark:text-slate-400 bg-white/60 dark:bg-slate-900/60 rounded-2xl border-2 border-slate-300 dark:border-[#334155] text-xs">
                Nessuna bolletta trovata con i filtri selezionati.
              </div>
            ) : (
              filteredRows.map((row) => {
                const badgeColor = 
                  row.tipoUtenza === 'ACQUA' ? 'bg-cyan-500/20 text-cyan-700 dark:text-[#06b6d4] border-2 border-[#06b6d4]/60 shadow-[0_0_10px_rgba(6,182,212,0.3)]' :
                  row.tipoUtenza === 'LUCE' ? 'bg-yellow-500/20 text-amber-600 dark:text-[#eab308] border-2 border-[#eab308]/60 shadow-[0_0_10px_rgba(234,179,8,0.3)]' :
                  row.tipoUtenza === 'GAS' ? 'bg-orange-500/20 text-orange-600 dark:text-[#f97316] border-2 border-[#f97316]/60 shadow-[0_0_10px_rgba(249,115,22,0.3)]' :
                  row.tipoUtenza === 'TARI' ? 'bg-emerald-500/20 text-emerald-700 dark:text-[#10b981] border-2 border-[#10b981]/60 shadow-[0_0_10px_rgba(16,185,129,0.3)]' :
                  'bg-purple-500/20 text-purple-700 dark:text-purple-300 border-2 border-purple-500/60';

                return (
                  <div
                    key={row.id}
                    className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border-2 border-slate-300 dark:border-[#334155] hover:border-[#06b6d4] transition shadow-lg space-y-3"
                  >
                    {/* Header Card Mobile */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`px-2.5 py-0.5 rounded-lg text-xs font-black uppercase tracking-wider ${badgeColor}`}>
                            {row.tipoUtenza}
                          </span>
                          <span className="font-mono font-bold text-xs text-slate-900 dark:text-white">
                            n° {row.numeroBolletta || '—'}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const nextVal: DestinazioneSpesaBolletta = row.destinazioneSpesa === 'proprietario_non_ripartibile' ? 'inquilino' : 'proprietario_non_ripartibile';
                              const isProp = nextVal === 'proprietario_non_ripartibile';
                              const immObj = immobili.find(i => matchesImmobile(i.codice, row.immobile));
                              setLocalRows(prev => {
                                const next = prev.map(r => r.id === row.id ? {
                                  ...r,
                                  destinazioneSpesa: nextVal,
                                  nonRipartibile: isProp,
                                  proprietarioId: isProp ? (r.proprietarioId || immObj?.proprietarioId) : r.proprietarioId
                                } : r);
                                onUpdateSpese(next);
                                return next;
                              });
                              setHasUnsavedChanges(true);
                              showToast(isProp ? 'Spesa impostata come Non Ripartibile (Proprietario)' : 'Spesa assegnata a Inquilino', 'info');
                            }}
                            className={`text-[10px] font-black px-2 py-0.5 rounded-lg border transition cursor-pointer active:scale-95 ${
                              row.destinazioneSpesa === 'proprietario_non_ripartibile'
                                ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-500/50 hover:bg-amber-500/30'
                                : 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/50 hover:bg-emerald-500/30'
                            }`}
                            title="Tocca per commutare Inquilino / Proprietà"
                          >
                            {row.destinazioneSpesa === 'proprietario_non_ripartibile' ? '🏛️ Proprietario' : '👤 Inquilino'}
                          </button>
                        </div>
                        <p className="text-[11px] text-slate-700 dark:text-slate-300 font-medium">
                          🏠 {row.immobile || 'Tutti gli Immobili'}
                        </p>
                      </div>

                      <div className="text-right flex-shrink-0">
                        <span className="text-[10px] text-slate-600 dark:text-slate-400 uppercase font-mono block">Importo</span>
                        <span className="text-lg font-black text-slate-900 dark:text-white font-mono block">
                          € {row.importoTotale !== undefined ? Number(row.importoTotale).toFixed(2) : '0,00'}
                        </span>
                      </div>
                    </div>

                    {/* Dettagli Periodo e Giorni Totali */}
                    <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-slate-200 dark:border-slate-800">
                      <div className="space-y-0.5">
                        <span className="text-[10px] text-slate-600 dark:text-slate-400 font-bold uppercase tracking-wider block">Periodo da / a</span>
                        <div className="flex items-center gap-1 text-slate-900 dark:text-white font-mono font-bold text-xs">
                          <Calendar className="w-3 h-3 text-cyan-600 dark:text-cyan-400 flex-shrink-0" />
                          <span className="truncate">{row.periodoDa || '—'} ➔ {row.periodoA || '—'}</span>
                        </div>
                      </div>
                      <div className="space-y-0.5">
                        <span className="text-[10px] text-slate-600 dark:text-slate-400 font-bold uppercase tracking-wider block">Giorni Totali</span>
                        <span className="text-slate-900 dark:text-white font-mono font-bold text-xs block">
                          {row.ggTotali !== undefined ? `${row.ggTotali} giorni` : '—'}
                        </span>
                      </div>
                      <div className="space-y-0.5">
                        <span className="text-[10px] text-slate-600 dark:text-slate-400 font-bold uppercase tracking-wider block">Ripartizione</span>
                        <span className="text-slate-800 dark:text-slate-200 text-xs truncate block font-medium">
                          {row.immobile || 'Pro-rata giorni'}
                        </span>
                      </div>
                      <div className="space-y-0.5">
                        <span className="text-[10px] text-slate-600 dark:text-slate-400 font-bold uppercase tracking-wider block">Inquilino</span>
                        <span className="text-slate-800 dark:text-slate-200 text-xs truncate block font-medium">
                          {row.inquilinoNome || 'Tutti / Pro-rata'}
                        </span>
                      </div>
                    </div>

                    {/* Allegati & Stato Pagamento */}
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800/80">
                      {row.allegati && row.allegati.length > 0 ? (
                        <button
                          type="button"
                          onClick={() => setViewingAllegati({
                            title: `Bolletta ${row.tipoUtenza} n° ${row.numeroBolletta}`,
                            subtitle: `${row.immobile} • ${row.periodoDa} - ${row.periodoA}`,
                            allegati: row.allegati || []
                          })}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50/90 dark:bg-indigo-950/80 border-2 border-indigo-300 dark:border-indigo-700/60 rounded-xl text-indigo-700 dark:text-indigo-300 text-xs font-bold cursor-pointer hover:bg-indigo-100 dark:hover:bg-indigo-900 transition"
                        >
                          <Paperclip className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                          <span>Allegati ({row.allegati.length})</span>
                        </button>
                      ) : (
                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-[#334155] rounded-xl text-slate-800 dark:text-slate-200 text-xs font-bold cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-850 transition">
                          <Camera className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                          <span>📷 Allega Foto</span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => handleUploadFileForRow(row.id, e)}
                            className="hidden"
                          />
                        </label>
                      )}

                      <label className="inline-flex items-center gap-1.5 text-xs text-slate-900 dark:text-white font-bold cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={!!row.pagata}
                          onChange={(e) => handleFieldChange(row.id, 'pagata', e.target.checked)}
                          className="rounded border-slate-300 dark:border-slate-700 text-emerald-500 focus:ring-0 w-4 h-4 cursor-pointer"
                        />
                        <span className={row.pagata ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'text-slate-700 dark:text-slate-300'}>
                          {row.pagata ? 'Pagata ✓' : 'Da Saldare'}
                        </span>
                      </label>
                    </div>

                    {/* Pulsanti Azione Mobile Ampi ed Ergonomici */}
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={(e) => handleEditFullRow(row, e)}
                        className="flex-1 py-2.5 px-4 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-850 border-2 border-slate-300 dark:border-[#334155] hover:border-[#06b6d4] text-slate-900 dark:text-white font-bold text-xs flex items-center justify-center gap-2 shadow-md active:scale-95 transition cursor-pointer"
                      >
                        <Pencil className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                        <span>✏️ Modifica Bolletta</span>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => handleDeleteRow(row.id, e)}
                        className="py-2.5 px-3.5 rounded-xl bg-rose-50/90 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/60 border-2 border-rose-300 dark:border-rose-900/60 text-rose-700 dark:text-rose-300 hover:text-slate-900 dark:hover:text-white font-bold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition cursor-pointer"
                        title="Elimina bolletta"
                      >
                        <Trash2 className="w-4 h-4 text-rose-500" />
                        <span>Elimina</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

          {/* Chiusura corpo tabella/schede (Comandi tutti spostati nella tabella 3x3 in alto) */}
          <div className="pt-3 pb-8 text-center text-xs text-slate-600 dark:text-slate-400 font-medium">
            Tutte le quote e ripartizioni sono sincronizzate in tempo reale con Estratto Conto ({localRows.length} bollette gestite).
          </div>

        </div>

      </div>

      {/* MODALE INFORMATIVA (ℹ️) - REQUISITO 3 */}
      {isInfoModalOpen && (
        <div className="fixed inset-0 z-60 bg-black/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
          <div className="w-full max-w-lg bg-white dark:bg-[#0f172a] border-2 border-slate-300 dark:border-[#334155] rounded-3xl p-5 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b-2 border-slate-300 dark:border-[#334155]">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-cyan-500/20 text-cyan-600 dark:text-cyan-400 border border-cyan-500/30">
                  <Info className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
                </div>
                <div>
                  <h4 className="font-extrabold text-slate-900 dark:text-white text-base">
                    Informazioni & Mappatura TAB_SPESE
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-400">Guida alle colonne e formati</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsInfoModalOpen(false)}
                className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 text-xs text-slate-900 dark:text-white">
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-[#0b1120] border-2 border-slate-300 dark:border-[#334155] space-y-1.5">
                <span className="font-bold text-cyan-600 dark:text-cyan-400 uppercase tracking-wide text-[11px] block">
                  📋 Mappatura Colonne Excel / CSV
                </span>
                <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                  L'importatore riconosce automaticamente le seguenti intestazioni di colonna:
                </p>
                <code className="block p-2 bg-slate-100 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 font-mono text-[11px] text-emerald-600 dark:text-emerald-400 break-all">
                  n°Bolletta, Bolletta, da, a, importo, Ripartizione su, gg_totali, emessa, POD, INDIRIZZO, CONSUMO, INQUILINO
                </code>
              </div>

              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-[#0b1120] border-2 border-slate-300 dark:border-[#334155] space-y-1.5">
                <span className="font-bold text-cyan-600 dark:text-cyan-400 uppercase tracking-wide text-[11px] block">
                  💶 Formato Valuta & Decimali
                </span>
                <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                  Supporta sia la virgola che il punto (es. <strong className="text-emerald-600 dark:text-emerald-400">120,50 €</strong> o <strong className="text-emerald-600 dark:text-emerald-400">120.50</strong>). È possibile digitare liberamente qualsiasi cifra.
                </p>
              </div>

              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-[#0b1120] border-2 border-slate-300 dark:border-[#334155] space-y-1.5">
                <span className="font-bold text-cyan-600 dark:text-cyan-400 uppercase tracking-wide text-[11px] block">
                  🔄 Ricalcolo Automatico & Sincronizzazione
                </span>
                <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                  Il tasto <strong className="text-indigo-700 dark:text-indigo-300">🔄 Ricalcola Quote</strong> ricalcola all'istante i giorni totali compresi tra le date "da" e "a", verificando la sovrapposizione con i contratti attivi e aggiornando in tempo reale le quote a carico degli inquilini in TAB_SPESE ed Estratto Conto.
                </p>
              </div>

              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-[#0b1120] border-2 border-slate-300 dark:border-[#334155] space-y-1.5">
                <span className="font-bold text-cyan-600 dark:text-cyan-400 uppercase tracking-wide text-[11px] block">
                  ⚡ Utenze Riconosciute
                </span>
                <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                  LUCE, ACQUA, GAS, TARI, MANUTENZIONE, ALTRE SPESE. Ciascuna dotata di badge cromatico dedicato e associazione diretta all'immobile o all'inquilino.
                </p>
              </div>
            </div>

            <div className="pt-2 text-right">
              <button
                type="button"
                onClick={() => setIsInfoModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 font-bold text-white shadow-md transition"
              >
                Ho Capito
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Visualizzatore Allegati PDF (Requisito 1) */}
      {viewingAllegati && (
        <ModalViewAllegati
          isOpen={true}
          onClose={() => setViewingAllegati(null)}
          title={viewingAllegati.title}
          subtitle={viewingAllegati.subtitle}
          allegati={viewingAllegati.allegati}
          onDeleteAllegato={(attId) => {
            setLocalRows(prev => {
              const updated = prev.map(r => r.allegati ? { ...r, allegati: r.allegati.filter(a => a.id !== attId) } : r);
              onUpdateSpese(updated);
              return updated;
            });
            setViewingAllegati(prev => prev ? { ...prev, allegati: prev.allegati.filter(a => a.id !== attId) } : null);
            setHasUnsavedChanges(true);
          }}
        />
      )}

      {/* Modale Modifica Completa Spesa (Requisito 1) */}
      {editingFullExpense && (
        <ModalExpense
          isOpen={true}
          onClose={() => setEditingFullExpense(null)}
          onSave={handleSaveFullExpense}
          editingSpesa={editingFullExpense}
          immobili={immobili}
          contratti={contratti}
          inquilini={inquilini}
          defaultImmobile={editingFullExpense.immobile}
        />
      )}

      {/* Modale Registra Nuova Bolletta su Mobile (Requisito 3) */}
      {isNewExpenseModalOpen && (
        <ModalExpense
          isOpen={true}
          onClose={() => setIsNewExpenseModalOpen(false)}
          onSave={handleSaveNewExpense}
          immobili={immobili}
          contratti={contratti}
          inquilini={inquilini}
          defaultImmobile={filterImmobile !== 'ALL' ? filterImmobile : (immobili[0]?.codice || '')}
        />
      )}
    </div>
  );
};
