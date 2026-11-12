/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef, useState } from 'react';
import { 
  Download, 
  Upload, 
  FileSpreadsheet, 
  Database, 
  HardDrive, 
  Cloud, 
  CheckCircle2, 
  AlertCircle, 
  X,
  RefreshCw,
  FolderDown,
  Layers
} from 'lucide-react';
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
import { 
  exportToJSONBackup, 
  importFromJSONFile, 
  importFromSpreadsheetFile 
} from '../utils/exportImport';
import { GoogleDriveSyncPanel } from './GoogleDriveSyncPanel';
import { ExcelExportManager } from './ExcelExportManager';
import { APP_VERSION } from '../constants/version';

interface ModalBackupSyncProps {
  isOpen: boolean;
  onClose: () => void;
  immobili: Immobile[];
  inquilini: Inquilino[];
  spese: SpesaBolletta[];
  contratti?: ContrattoFitto[];
  proprietari?: Proprietario[];
  manutenzioni?: SpesaManutenzione[];
  ricevute?: RicevutaFitto[];
  soggiorni?: SoggiornoBreve[];
  onRestoreBackup: (backup: AppDataBackup) => void;
  onImportSpeseAndData: (data: { speseImportate: SpesaBolletta[]; inquiliniImportati?: Inquilino[]; immobiliImportati?: Immobile[]; contrattiImportati?: ContrattoFitto[] }) => void;
  onResetToDemoData: () => void;
}

export const ModalBackupSync: React.FC<ModalBackupSyncProps> = ({
  isOpen,
  onClose,
  immobili,
  inquilini,
  spese,
  contratti = [],
  proprietari = [],
  manutenzioni = [],
  ricevute = [],
  soggiorni = [],
  onRestoreBackup,
  onImportSpeseAndData,
  onResetToDemoData,
}) => {
  const [activeTab, setActiveTab] = useState<'drive' | 'excel' | 'backup_json'>('drive');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleExportJSON = () => {
    try {
      exportToJSONBackup(immobili, inquilini, spese, contratti, proprietari, manutenzioni, ricevute, soggiorni);
      setFeedback({ type: 'success', message: 'File "gestione_immobili_backup.json" generato con successo!' });
    } catch (e: any) {
      setFeedback({ type: 'error', message: `Errore salvataggio JSON: ${e.message}` });
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsProcessing(true);
    setFeedback(null);

    try {
      const fileName = file.name.toLowerCase();

      if (fileName.endsWith('.json')) {
        const backup = await importFromJSONFile(file);
        onRestoreBackup(backup);
        setFeedback({
          type: 'success',
          message: `Ripristino completato con successo da "${file.name}": ${backup.immobili.length} immobili, ${backup.inquilini.length} inquilini, ${backup.spese.length} bollette.`,
        });
      } else if (fileName.endsWith('.xlsx') || fileName.endsWith('.xls') || fileName.endsWith('.csv')) {
        const imported = await importFromSpreadsheetFile(file);
        onImportSpeseAndData(imported);
        setFeedback({
          type: 'success',
          message: `Tabella "INSERISCI BOLLETTE" importata con successo da "${file.name}": ${imported.speseImportate.length} righe bolletta elaborate e ripartite.`,
        });
      } else {
        throw new Error('Formato non supportato. Carica un file .xlsx, .csv o .json.');
      }
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: `Errore durante il caricamento del file: ${err.message}`,
      });
    } finally {
      setIsProcessing(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  return (
    <div className="modal-overlay-responsive">
      <div className="modal-container-responsive">
        
        {/* Header Modal */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800 flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30">
              <FolderDown className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Backup, Esportazione Excel & Sincronizzazione Drive
                </h3>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Esporta in Excel (.xlsx/.csv) o sincronizza con Google Drive con archiviazione organizzata per conduttore
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="flex items-center gap-2 pt-3 pb-1 border-b border-slate-200 dark:border-slate-800 flex-shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('drive')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition ${
              activeTab === 'drive'
                ? 'bg-indigo-600 text-white shadow-md'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            <Cloud className="w-4 h-4" />
            <span>Sincronizzazione Google Drive</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('excel')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition ${
              activeTab === 'excel'
                ? 'bg-emerald-600 text-white shadow-md'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Esportazione Excel (.xlsx / .csv)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('backup_json')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition ${
              activeTab === 'backup_json'
                ? 'bg-amber-600 text-white shadow-md'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            <Database className="w-4 h-4" />
            <span>Import / Backup JSON</span>
          </button>
        </div>

        {/* Feedback Message */}
        {feedback && (
          <div className={`mt-3 p-3 rounded-2xl flex items-start gap-2.5 text-xs flex-shrink-0 ${
            feedback.type === 'success' 
              ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300' 
              : 'bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300'
          }`}>
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 flex-shrink-0 mt-0.5" />
            )}
            <div className="leading-relaxed">{feedback.message}</div>
          </div>
        )}

        {/* Modal Body Scrollabile */}
        <div className="flex-1 overflow-y-auto mt-4 pr-1 space-y-4">
          
          {/* TAB 1: SINCRONIZZAZIONE CLOUD & ARCHIVIAZIONE DRIVE */}
          {activeTab === 'drive' && (
            <GoogleDriveSyncPanel
              data={{
                immobili,
                inquilini,
                contratti,
                proprietari,
                spese,
                manutenzioni,
                ricevute,
                soggiorni,
              }}
              onRestoreData={onRestoreBackup}
            />
          )}

          {/* TAB 2: ESPORTAZIONE EXCEL CON FILTRI E REPORT COMPLETO */}
          {activeTab === 'excel' && (
            <ExcelExportManager
              immobili={immobili}
              inquilini={inquilini}
              contratti={contratti}
              proprietari={proprietari}
              spese={spese}
              manutenzioni={manutenzioni}
              ricevute={ricevute}
            />
          )}

          {/* TAB 3: IMPORT & BACKUP JSON */}
          {activeTab === 'backup_json' && (
            <div className="space-y-4">
              {/* Box Salvataggio JSON */}
              <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-50 dark:from-amber-950/40 via-slate-50 dark:via-slate-850 to-slate-50 dark:to-slate-900 border border-amber-300 dark:border-amber-900/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-400 mt-0.5">
                    <Database className="w-5 h-5" />
                  </div>
                  <div>
                    <h5 className="font-bold text-sm text-slate-900 dark:text-white">Backup Integrale JSON</h5>
                    <p className="text-xs text-slate-700 dark:text-slate-300 mt-0.5">
                      Scarica il file <code className="text-amber-700 dark:text-amber-300 font-mono">gestione_immobili_backup.json</code> con tutti i record e contratti
                    </p>
                  </div>
                </div>
                <button
                  onClick={handleExportJSON}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold text-white bg-amber-600 hover:bg-amber-500 rounded-xl shadow-md transition active:scale-95 flex-shrink-0"
                >
                  <Download className="w-4 h-4" />
                  <span>Scarica JSON</span>
                </button>
              </div>

              {/* Upload File */}
              <div 
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-slate-300 dark:border-slate-750 hover:border-indigo-500 bg-slate-100/60 dark:bg-slate-850/60 hover:bg-slate-100 dark:hover:bg-slate-850 p-6 rounded-2xl text-center cursor-pointer transition flex flex-col items-center justify-center group"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,.xlsx,.xls,.csv"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <div className="p-3 rounded-2xl bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 group-hover:scale-110 transition">
                  <Upload className="w-6 h-6" />
                </div>
                <p className="mt-3 text-xs font-bold text-slate-900 dark:text-white group-hover:text-indigo-300 transition">
                  Trascina qui il file o clicca per sfogliare
                </p>
                <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400 max-w-md">
                  Carica <span className="text-slate-800 dark:text-slate-200 font-mono">gestione_immobili_backup.json</span> per il ripristino immediato oppure un foglio <span className="text-slate-800 dark:text-slate-200 font-mono">.xlsx/.csv</span> per importare righe in TAB_SPESE.
                </p>
                {isProcessing && (
                  <div className="mt-3 flex items-center gap-2 text-xs text-indigo-600 dark:text-indigo-400 font-semibold animate-pulse">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    Elaborazione file in corso...
                  </div>
                )}
              </div>

              {/* Reset Demo */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
                <span>Dati salvati in cache locale.</span>
                <button
                  onClick={() => {
                    if (window.confirm('Vuoi davvero ripristinare i dati di default? Tutte le modifiche non esportate andranno perse.')) {
                      onResetToDemoData();
                      setFeedback({ type: 'success', message: 'Dati di fabbrica ripristinati con successo!' });
                    }
                  }}
                  className="text-slate-600 dark:text-slate-400 hover:text-amber-400 underline transition"
                >
                  Ripristina Dati Esempio Iniziali
                </button>
              </div>
            </div>
          )}

        </div>

      </div>
    </div>
  );
};
