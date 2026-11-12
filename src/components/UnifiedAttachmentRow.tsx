/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef } from 'react';
import { 
  FileText, 
  Image as ImageIcon, 
  FileSpreadsheet, 
  File, 
  Eye, 
  Download, 
  Trash2, 
  Loader2,
  RefreshCw
} from 'lucide-react';
import { ContrattoAllegato } from '../types';
import { 
  downloadAttachmentFile, 
  resolveAttachmentBlob,
  dataURItoBlobSafe,
  deleteFileFromIndexedDB
} from '../utils/indexedDBStorage';
import { 
  detectAttachmentCategory, 
  getCategoryLabel 
} from '../utils/attachmentPreferences';
import { showToast } from './ToastNotification';
import { ModalIntegratedAttachmentViewer } from './ModalIntegratedAttachmentViewer';
import { processFileForIndexedDB } from '../utils/imageCompression';

export interface AttachmentItemData {
  id?: string;
  fileId?: string;
  driveId?: string;
  driveFileId?: string;
  name?: string;
  nome?: string;
  webViewLink?: string;
  size?: string | number;
  dimensione?: string;
  mimeType?: string;
  tipo?: string;
  date?: string;
  dataCaricamento?: string;
  uploadedAt?: string;
  fileUrl?: string;
  dataUrl?: string;
  syncStatus?: string;
  isOffline?: boolean;
}

export interface AttachmentProps {
  file?: AttachmentItemData;
  allegato?: AttachmentItemData | ContrattoAllegato;
  attachment?: AttachmentItemData | any;
  onDelete?: (fileIdOrItem: any) => void;
  onReplace?: (replacedItem: ContrattoAllegato) => void;
  compact?: boolean;
  className?: string;
  onPreviewClick?: (item: any) => void;
  isUploading?: boolean;
}

/**
 * Componente Allegati Unificato a 2 Pulsanti:
 * Standardizzato per Immobili, Proprietari, Contratti, Inquilini e Bollette.
 * - Pulsante 1 (Visualizza / Scarica): Apertura/Download sicuro da IndexedDB (senza iframe/object rischiosi o prompt Google Drive)
 * - Pulsante 2 (Elimina / Sostituisci): Eliminazione atomica da IndexedDB e pulizia istantanea dello state
 */
export const UnifiedAttachmentRow: React.FC<AttachmentProps> = ({ 
  file, 
  allegato, 
  attachment,
  onDelete,
  onReplace,
  className = '',
  onPreviewClick,
  isUploading = false,
}) => {
  const [isProcessing, setIsProcessing] = useState(false);
  const [isViewerOpen, setIsViewerOpen] = useState(false);
  const [resolvedBlob, setResolvedBlob] = useState<Blob | null>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);

  // Normalizzazione dati
  const item: AttachmentItemData = attachment || file || (allegato as AttachmentItemData) || {};
  const fileId = item.fileId || item.id;
  const fileName = item.name || item.nome || 'Documento allegato';
  const mimeType = item.mimeType || item.tipo;
  const size = item.size || item.dimensione;
  const date = item.date || item.dataCaricamento || item.uploadedAt;

  const category = detectAttachmentCategory(fileName, mimeType);
  const categoryLabel = getCategoryLabel(category);

  const getFileDetails = (name: string, mime?: string) => {
    const ext = name.split('.').pop()?.toLowerCase() || '';
    if (['jpg', 'jpeg', 'png', 'webp', 'heic'].includes(ext) || mime?.startsWith('image/')) {
      return { label: 'Foto', icon: <ImageIcon className="w-5 h-5 text-rose-600 dark:text-rose-400"/>, color: 'bg-rose-500/10 border-rose-500/20' };
    }
    if (['pdf'].includes(ext) || mime === 'application/pdf') {
      return { label: 'PDF', icon: <FileText className="w-5 h-5 text-amber-600 dark:text-amber-400"/>, color: 'bg-amber-500/10 border-amber-500/20' };
    }
    if (['doc', 'docx'].includes(ext) || mime?.includes('word')) {
      return { label: 'Word', icon: <FileText className="w-5 h-5 text-blue-600 dark:text-blue-400"/>, color: 'bg-blue-500/10 border-blue-500/20' };
    }
    if (['xls', 'xlsx', 'csv'].includes(ext) || mime?.includes('sheet')) {
      return { label: 'Excel', icon: <FileSpreadsheet className="w-5 h-5 text-emerald-600 dark:text-emerald-400"/>, color: 'bg-emerald-500/10 border-emerald-500/20' };
    }
    return { label: 'File', icon: <File className="w-5 h-5 text-slate-600 dark:text-slate-400"/>, color: 'bg-slate-500/10 border-slate-500/20' };
  };

  const { label, icon, color } = getFileDetails(fileName, mimeType);

  /**
   * PULSANTE 1: Visualizza / Scarica
   * Risolve il file direttamente da IndexedDB in modo sicuro, senza iframe rischiosi
   * e senza attivare prompt Google Drive su mobile.
   */
  const handleViewOrDownload = async () => {
    if (onPreviewClick) {
      onPreviewClick(item);
      return;
    }

    setIsProcessing(true);
    try {
      // 1. Risolvi il Blob da IndexedDB / cache
      let blob = resolvedBlob;
      if (!blob) {
        blob = await resolveAttachmentBlob(item as any);
        if (blob) setResolvedBlob(blob);
      }

      if (!blob && item.dataUrl && item.dataUrl.startsWith('data:')) {
        blob = dataURItoBlobSafe(item.dataUrl);
        if (blob) setResolvedBlob(blob);
      }

      if (category === 'image') {
        // Le immagini si aprono direttamente nell'anteprima in-app sicura
        setIsViewerOpen(true);
        setIsProcessing(false);
        return;
      }

      // Per PDF, Word, Excel e altri documenti: avvia download/apertura sicura da Blob locale
      if (blob && blob.size > 0) {
        const success = await downloadAttachmentFile(item as any);
        if (success) {
          showToast(`"${fileName}" scaricato sul tuo dispositivo!`, 'success');
        } else {
          const objUrl = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = objUrl;
          a.download = fileName;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(() => URL.revokeObjectURL(objUrl), 2500);
          showToast(`"${fileName}" scaricato con successo!`, 'success');
        }
      } else {
        // Se non trovato direttamente, apri il visualizzatore che offre schermo di ricerca/retry
        setIsViewerOpen(true);
      }
    } catch (err) {
      console.warn('[UnifiedAttachmentRow] Errore apertura/scarica allegato:', err);
      showToast('Errore durante il recupero del file da IndexedDB.', 'error');
    } finally {
      setIsProcessing(false);
    }
  };

  /**
   * PULSANTE 2: Elimina (o Sostituisci)
   * Cancella il file binario da IndexedDB ed espelle istantaneamente il riferimento dallo state
   */
  const handleDelete = () => {
    if (onDelete && (fileId || item.id)) {
      const idToDelete = fileId || item.id!;
      if (window.confirm(`Eliminare definitivamente l'allegato "${fileName}"?`)) {
        deleteFileFromIndexedDB(idToDelete).catch(() => {});
        onDelete(item);
        showToast(`Allegato "${fileName}" rimosso.`, 'info');
      }
    }
  };

  /**
   * Sostituzione facoltativa del file
   */
  const handleReplaceFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileToUpload = e.target.files?.[0];
    if (!fileToUpload) return;

    setIsProcessing(true);
    try {
      const oldId = fileId || item.id || `doc-${Date.now()}`;
      // Cancella vecchio file da IndexedDB
      await deleteFileFromIndexedDB(oldId).catch(() => {});

      // Salva nuovo file con lo stesso ID o nuovo
      const processed = await processFileForIndexedDB(fileToUpload, oldId);
      const replacedItem: ContrattoAllegato = {
        id: oldId,
        fileId: oldId,
        nome: fileToUpload.name,
        tipo: processed.tipo as any,
        dimensione: processed.dimensione,
        dataCaricamento: new Date().toLocaleDateString('it-IT'),
        syncStatus: 'synced',
      };

      if (onReplace) {
        onReplace(replacedItem);
      } else if (onDelete) {
        onDelete(item);
      }
      setResolvedBlob(null);
      showToast(`Allegato sostituito con "${fileToUpload.name}"!`, 'success');
    } catch (err: any) {
      console.error('[UnifiedAttachmentRow] Errore sostituzione file:', err);
      showToast('Errore durante la sostituzione del file.', 'error');
    } finally {
      setIsProcessing(false);
      if (replaceInputRef.current) replaceInputRef.current.value = '';
    }
  };

  return (
    <>
      <input
        ref={replaceInputRef}
        type="file"
        onChange={handleReplaceFileSelected}
        className="hidden"
      />

      <div className={`bg-white/90 dark:bg-slate-900/90 border-2 border-slate-200 dark:border-slate-800 hover:border-slate-700 rounded-2xl p-3 transition-colors shadow-md ${className}`}>
        {/* RIGA 1: Dati File (Icona, Nome, Categoria, Dimensione, Data) */}
        <div className="flex items-center space-x-3 overflow-hidden min-w-0 mb-2.5">
          <div className={`p-2 rounded-xl border ${color} shrink-0`}>
            {icon}
          </div>
          <div className="truncate min-w-0 flex-1">
            <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate" title={fileName}>
              {fileName}
            </h4>
            <div className="flex items-center space-x-2 text-[10px] text-slate-600 dark:text-slate-400 mt-0.5 flex-wrap">
              <span className="uppercase font-semibold tracking-wider text-indigo-600 dark:text-indigo-400 bg-indigo-50/90 dark:bg-indigo-950/60 px-1 py-0.2 rounded border border-indigo-300 dark:border-indigo-800/40">
                {label}
              </span>
              {size && <span>• {size}</span>}
              {date && <span>• {date}</span>}
            </div>
          </div>
        </div>

        {/* RIGA 2: ESATTAMENTE 2 PULSANTI (Visualizza/Scarica e Elimina/Sostituisci) */}
        <div className="flex items-center gap-2 border-t border-slate-200 dark:border-slate-800/80 pt-2.5">
          {/* PULSANTE 1: Visualizza / Scarica */}
          <button
            type="button"
            onClick={handleViewOrDownload}
            disabled={isProcessing || isUploading}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-700 dark:text-indigo-300 hover:text-slate-900 dark:hover:text-white border border-indigo-500/40 hover:border-indigo-400 text-xs font-bold transition-all cursor-pointer active:scale-95 disabled:opacity-50"
            title={category === 'image' ? 'Visualizza Anteprima Immagine' : 'Scarica/Apri documento in modo sicuro'}
          >
            {isProcessing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600 dark:text-indigo-400" />
            ) : category === 'image' ? (
              <Eye className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            ) : (
              <Download className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            )}
            <span>{category === 'image' ? 'Visualizza' : 'Visualizza / Scarica'}</span>
          </button>

          {/* PULSANTE 2: Elimina (o Sostituisci) */}
          {onDelete && (fileId || item.id) && (
            <button
              type="button"
              onClick={handleDelete}
              disabled={isProcessing}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-700 dark:text-rose-300 hover:text-slate-900 dark:hover:text-white border border-rose-500/30 hover:border-rose-400 text-xs font-bold transition-all cursor-pointer active:scale-95 disabled:opacity-50"
              title="Elimina allegato definitivamente da IndexedDB e dallo stato"
            >
              <Trash2 className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
              <span>Elimina</span>
            </button>
          )}

          {/* Opzione Sostituisci rapida */}
          {onReplace && (
            <button
              type="button"
              onClick={() => replaceInputRef.current?.click()}
              disabled={isProcessing}
              className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-300 dark:border-slate-700 transition cursor-pointer"
              title="Sostituisci questo file con uno nuovo"
            >
              <RefreshCw className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400" />
            </button>
          )}
        </div>
      </div>

      {/* Visualizzatore Anteprima per immagini o fallback guidato */}
      <ModalIntegratedAttachmentViewer
        isOpen={isViewerOpen}
        onClose={() => setIsViewerOpen(false)}
        item={item}
        blob={resolvedBlob}
      />
    </>
  );
};
