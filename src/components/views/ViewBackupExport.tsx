/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef, useState } from 'react';
import { 
  FolderDown, 
  Download, 
  Upload, 
  FileSpreadsheet, 
  Database, 
  FileText, 
  CheckCircle2, 
  AlertCircle, 
  RefreshCw, 
  ShieldCheck, 
  HardDrive,
  Cloud
} from 'lucide-react';
import { AppDataBackup, ContrattoFitto, Immobile, Inquilino, Proprietario, RicevutaFitto, SoggiornoBreve, SpesaBolletta, SpesaManutenzione } from '../../types';
import { exportToJSONBackup, importFromJSONFile, importFromSpreadsheetFile } from '../../utils/exportImport';
import { ExcelExportManager } from '../ExcelExportManager';
import { GoogleDriveSyncPanel } from '../GoogleDriveSyncPanel';
import { InfoButton } from '../InfoButton';

interface ViewBackupExportProps {
  immobili: Immobile[];
  inquilini: Inquilino[];
  contratti: ContrattoFitto[];
  proprietari: Proprietario[];
  spese: SpesaBolletta[];
  manutenzioni: SpesaManutenzione[];
  ricevute: RicevutaFitto[];
  soggiorni?: SoggiornoBreve[];
  onRestoreBackup: (backup: AppDataBackup) => void;
  onImportData: (data: { speseImportate: SpesaBolletta[]; inquiliniImportati?: Inquilino[]; immobiliImportati?: Immobile[]; contrattiImportati?: ContrattoFitto[] }) => void;
  onResetToDemo: () => void;
}

export const ViewBackupExport: React.FC<ViewBackupExportProps> = ({
  immobili,
  inquilini,
  contratti,
  proprietari,
  spese,
  manutenzioni,
  ricevute,
  soggiorni,
  onRestoreBackup,
  onImportData,
  onResetToDemo,
}) => {
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error' | 'warning'; message: string } | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleExportJSON = () => {
    try {
      exportToJSONBackup(immobili, inquilini, spese, contratti, proprietari, manutenzioni, ricevute);
      setFeedback({
        type: 'success',
        message: 'File "gestione_immobili_backup.json" generato e scaricato con successo. Conservalo per il ripristino istantaneo!',
      });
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
        onImportData(imported);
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
    <div className="space-y-6 w-full max-w-full overflow-x-hidden">
      
      {/* Header Sezione */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-slate-100 dark:bg-[#1e293b] border-2 border-slate-300 dark:border-[#334155] shadow-xl">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <FolderDown className="w-5 h-5 text-cyan-700 dark:text-[#06b6d4] flex-shrink-0" />
            <h2 className="text-xs sm:text-base md:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2 line-clamp-2 leading-tight">
              <span>Centro Esportazione Excel & Sincronizzazione Drive</span>
              <InfoButton 
                title="Esportazione & Backup"
                text="Esporta prospetti contabili in Excel (.xlsx / .csv) e sincronizza l'archivio cloud su Google Drive con cartelle dedicate per ogni conduttore."
              />
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleExportJSON}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-[#0f172a] hover:bg-slate-200 dark:hover:bg-[#1e293b] text-slate-900 dark:text-white text-xs font-bold border-2 border-slate-300 dark:border-[#334155] hover:border-[#06b6d4] transition shadow-md"
          >
            <Download className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>Backup JSON</span>
          </button>
        </div>
      </div>

      {/* Feedback Messaggi */}
      {feedback && (
        <div className={`p-4 rounded-2xl flex items-start gap-2.5 text-xs ${
          feedback.type === 'success'
            ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
            : feedback.type === 'warning'
            ? 'bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300'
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

      {/* 2. SINCRONIZZAZIONE CLOUD & ARCHIVIAZIONE DRIVE */}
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

      {/* 1. ESPORTAZIONI EXCEL COMPLETE E FILTRATE */}
      <div>
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-3 flex items-center gap-2">
          <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          Esportazioni Dati in Formato Excel (.xlsx / .csv)
        </h3>

        <ExcelExportManager
          immobili={immobili}
          inquilini={inquilini}
          contratti={contratti}
          proprietari={proprietari}
          spese={spese}
          manutenzioni={manutenzioni}
          ricevute={ricevute}
        />
      </div>

      {/* 3. IMPORTAZIONE FILE (EXCEL / CSV / JSON) */}
      <div className="p-6 rounded-3xl bg-slate-100 dark:bg-[#1e293b] border-2 border-slate-300 dark:border-[#334155] shadow-xl space-y-4">
        <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
          <Upload className="w-4 h-4 text-emerald-700 dark:text-[#10b981]" />
          Importazione Tabella "INSERISCI BOLLETTE" o Ripristino JSON
        </h3>
        <p className="text-xs text-slate-700 dark:text-slate-300">
          Carica un file Excel o CSV per importare nuove spese bollette, oppure un file <code className="text-cyan-700 dark:text-[#06b6d4] font-mono">.json</code> per il ripristino istantaneo di tutto l'archivio:
        </p>

        <div
          onClick={() => fileInputRef.current?.click()}
          className="border-2 border-dashed border-slate-300 dark:border-[#334155] hover:border-[#06b6d4] bg-white dark:bg-[#0f172a] hover:bg-slate-100/80 dark:hover:bg-[#0f172a]/80 p-8 rounded-2xl text-center cursor-pointer transition flex flex-col items-center justify-center group"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv,.json"
            onChange={handleFileChange}
            className="hidden"
          />
          <div className="p-3.5 rounded-2xl bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 group-hover:scale-110 transition">
            <Upload className="w-6 h-6" />
          </div>
          <p className="mt-3 text-xs font-bold text-slate-900 dark:text-white group-hover:text-indigo-300 transition">
            Trascina qui il file o fai clic per sfogliare
          </p>
          <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400 max-w-md">
            Supporta file di backup <strong className="text-slate-700 dark:text-slate-300">.json</strong> per ripristino istantaneo o fogli di calcolo <strong className="text-slate-700 dark:text-slate-300">.xlsx / .csv</strong> per acquisire nuove bollette.
          </p>
          {isProcessing && (
            <div className="mt-3 flex items-center gap-2 text-xs text-indigo-600 dark:text-indigo-400 font-semibold animate-pulse">
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              Elaborazione file in corso...
            </div>
          )}
        </div>
      </div>

      {/* Reset Demo Footer */}
      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400">
        <div>
          <span className="font-semibold text-slate-700 dark:text-slate-300">Archivio Locale Attivo.</span>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Tutti i dati inseriti sono memorizzati permanentemente nel browser e pronti per la sincronizzazione su Google Drive.
          </p>
        </div>
        <button
          onClick={() => {
            if (window.confirm('Attenzione: azzerare l\'archivio cancellerà tutti i dati correnti creando un database completamente vuoto. Continuare?')) {
              onResetToDemo();
              setFeedback({
                type: 'success',
                message: 'Archivio azzerato con successo: database completamente vuoto pronto per nuovi inserimenti.',
              });
            }
          }}
          className="text-rose-600 dark:text-rose-400 hover:text-rose-800 dark:hover:text-rose-300 underline font-semibold transition"
        >
          Azzera Archivio (Database Vuoto)
        </button>
      </div>

    </div>
  );
};
