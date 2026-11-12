/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef, useState } from 'react';
import { Camera, Upload, Loader2, CloudUpload } from 'lucide-react';
import { generateUUID } from '../utils/uuid';
import { processFileForIndexedDB } from '../utils/imageCompression';
import { deleteFileFromIndexedDB } from '../utils/indexedDBStorage';
import { showToast } from './ToastNotification';
import { ModalUniversalMediaChooser } from './ModalUniversalMediaChooser';
import { UnifiedAttachmentRow } from './UnifiedAttachmentRow';
import { ContrattoAllegato } from '../types';

export interface UnifiedFileUploaderProps {
  allegati?: ContrattoAllegato[];
  onAllegatiChange?: (allegati: ContrattoAllegato[]) => void;
  onFileUploaded?: (allegato: ContrattoAllegato) => void;
  onFilesUploaded?: (allegati: ContrattoAllegato[]) => void;
  entityPrefix?: string;
  prefix?: string;
  multiple?: boolean;
  compact?: boolean;
  label?: string;
  subtitle?: string;
  className?: string;
}

export const UnifiedFileUploader: React.FC<UnifiedFileUploaderProps> = ({
  allegati,
  onAllegatiChange,
  onFileUploaded,
  onFilesUploaded,
  entityPrefix,
  prefix = 'doc',
  multiple = true,
  compact = false,
  label = 'Allegati (Foto / PDF / Word / Excel)',
  subtitle,
  className = '',
}) => {
  const [isProcessing, setIsProcessing] = useState(false);
  const [isChooserOpen, setIsChooserOpen] = useState(false);

  const cameraInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  /**
   * Acquisizione e Archiviazione Locale JSON-Centric:
   * Converte il file in Blob, memorizza in IndexedDB e incorpora la stringa persistente Base64 (dataUrl).
   * L'allegato entra a far parte dello stato locale pronto per la sincronizzazione centralizzata gestione_immobili_db.json.
   */
  const handleProcessFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;

    setIsProcessing(true);
    const newItems: ContrattoAllegato[] = [];

    try {
      for (let i = 0; i < fileList.length; i++) {
        const file = fileList[i];
        const tempId = generateUUID();

        // 1. Elaborazione binaria per IndexedDB locale + salvataggio in db_immobili_files
        const processed = await processFileForIndexedDB(file, tempId);

        // 2. Costruzione del record allegato puro: metadati testuali e fileId di collegamento.
        // Base64 e Blob binari risiedono ESCLUSIVAMENTE in IndexedDB per proteggere la quota LocalStorage.
        const item: ContrattoAllegato = {
          id: tempId,
          fileId: tempId,
          nome: file.name,
          tipo: processed.tipo as any,
          dimensione: processed.dimensione,
          dataCaricamento: new Date().toLocaleDateString('it-IT'),
          syncStatus: 'synced',
        };

        newItems.push(item);
        if (onFileUploaded) {
          onFileUploaded(item);
        }
      }

      if (onFilesUploaded && newItems.length > 0) {
        onFilesUploaded(newItems);
      }

      if (onAllegatiChange) {
        onAllegatiChange([...(allegati || []), ...newItems]);
      }

      const total = newItems.length;
      showToast(
        total === 1
          ? `"${newItems[0].nome}" acquisito e salvato in IndexedDB!`
          : `${total} file acquisiti e salvati in IndexedDB!`,
        'success'
      );
    } catch (err: any) {
      console.error('[UnifiedFileUploader] ❌ Errore caricamento allegato:', err);
      showToast(
        `Si è verificato un errore durante l'acquisizione del file:\n${err.message || 'Verifica il formato del file.'}`,
        'error'
      );
    } finally {
      setIsProcessing(false);
      if (cameraInputRef.current) cameraInputRef.current.value = '';
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemoveItem = (id: string) => {
    deleteFileFromIndexedDB(id).catch(() => {});
    if (onAllegatiChange) {
      onAllegatiChange((allegati || []).filter((a) => a.id !== id && a.fileId !== id));
    }
    showToast('Allegato rimosso', 'info');
  };

  const handleReplaceItem = (targetId: string, replacedItem: ContrattoAllegato) => {
    if (onAllegatiChange) {
      onAllegatiChange((allegati || []).map((a) => (a.id === targetId || a.fileId === targetId ? replacedItem : a)));
    }
  };

  return (
    <div className={`space-y-3 ${className}`}>
      {/* Header / Labels */}
      {label && !compact && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 pb-1">
          <div>
            <label className="block text-slate-700 dark:text-slate-300 font-semibold text-xs flex items-center gap-1.5">
              <Upload className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
              <span>{label}</span>
            </label>
            {subtitle && (
              <p className="text-[10px] text-slate-600 dark:text-slate-400 mt-0.5">{subtitle}</p>
            )}
          </div>
          <span className="text-[10px] text-slate-600 dark:text-slate-400 font-mono">
            PDF, Word, Excel, Immagini
          </span>
        </div>
      )}

      {/* Trigger unico [ 📷 / 📄 Carica Allegato ] con stato upload */}
      <div>
        <button
          type="button"
          disabled={isProcessing}
          onClick={() => setIsChooserOpen(true)}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 active:scale-95 text-white font-bold text-xs shadow-lg shadow-indigo-500/15 dark:shadow-indigo-950/40 border-2 border-indigo-400/40 transition cursor-pointer disabled:opacity-50"
          title="📷 / 📄 Carica Allegato (Fotocamera diretta o Galleria/File)"
        >
          {isProcessing ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-700 dark:text-cyan-300" />
              <span>Elaborazione file locale in corso...</span>
            </>
          ) : (
            <>
              <Camera className="w-3.5 h-3.5 text-cyan-700 dark:text-cyan-300" />
              <span>📷 / 📄 Carica Allegato</span>
            </>
          )}
        </button>
      </div>

      <ModalUniversalMediaChooser
        isOpen={isChooserOpen}
        onClose={() => setIsChooserOpen(false)}
        title={label || 'Carica Allegato'}
        onFilesSelected={(files) => handleProcessFiles(files as unknown as FileList)}
        multiple={multiple}
        acceptTypes="all-documents"
      />

      {/* Render allegati list con UnifiedAttachmentRow */}
      {allegati && (
        <div className="space-y-1.5 pt-1">
          {allegati.length === 0 ? (
            <p className="text-[11px] text-slate-500 italic py-1">
              Nessun file o documento allegato.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto pr-1">
              {allegati.map((all) => (
                <UnifiedAttachmentRow
                  key={all.fileId || all.id}
                  file={all}
                  allegato={all}
                  isUploading={all.syncStatus === 'pending'}
                  onDelete={onAllegatiChange ? () => handleRemoveItem(all.fileId || all.id) : undefined}
                  onReplace={onAllegatiChange ? (replaced) => handleReplaceItem(all.fileId || all.id, replaced) : undefined}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
