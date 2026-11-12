/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { 
  Eye, 
  Download, 
  X, 
  FileText, 
  Image as ImageIcon, 
  FileSpreadsheet, 
  File, 
  Check, 
  Sparkles,
  Info
} from 'lucide-react';
import { 
  AttachmentActionType, 
  AttachmentCategory, 
  detectAttachmentCategory, 
  getCategoryLabel 
} from '../utils/attachmentPreferences';

interface ModalAttachmentActionProps {
  isOpen: boolean;
  onClose: () => void;
  fileName: string;
  fileSize?: string | number;
  mimeType?: string;
  onSelectAction: (action: AttachmentActionType, rememberChoice: boolean, applyToAllTypes: boolean) => void;
}

export const ModalAttachmentAction: React.FC<ModalAttachmentActionProps> = ({
  isOpen,
  onClose,
  fileName,
  fileSize,
  mimeType,
  onSelectAction,
}) => {
  const [rememberChoice, setRememberChoice] = useState<boolean>(false);
  const [applyToAllTypes, setApplyToAllTypes] = useState<boolean>(false);

  if (!isOpen) return null;

  const category: AttachmentCategory = detectAttachmentCategory(fileName, mimeType);
  const categoryLabel = getCategoryLabel(category);

  const getCategoryIcon = () => {
    switch (category) {
      case 'image':
        return <ImageIcon className="w-6 h-6 text-rose-600 dark:text-rose-400" />;
      case 'pdf':
        return <FileText className="w-6 h-6 text-amber-600 dark:text-amber-400" />;
      case 'word':
        return <FileText className="w-6 h-6 text-blue-600 dark:text-blue-400" />;
      case 'excel':
        return <FileSpreadsheet className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />;
      default:
        return <File className="w-6 h-6 text-slate-600 dark:text-slate-400" />;
    }
  };

  const formattedSize = fileSize
    ? typeof fileSize === 'number'
      ? `${(fileSize / 1024).toFixed(1)} KB`
      : String(fileSize)
    : undefined;

  const handleAction = (action: AttachmentActionType) => {
    onSelectAction(action, rememberChoice, applyToAllTypes);
  };

  return (
    <div className="modal-overlay-responsive fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-xs animate-in fade-in duration-150">
      <div 
        className="modal-container-responsive w-full max-w-md bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-[#334155] rounded-3xl p-4 sm:p-6 shadow-2xl text-slate-900 dark:text-slate-100 space-y-4 animate-in zoom-in-95 duration-150"
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-action-title"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-3 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700/80 shrink-0">
              {getCategoryIcon()}
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-mono uppercase font-bold tracking-wider text-indigo-600 dark:text-indigo-400 block">
                {categoryLabel}
              </span>
              <h3 
                id="modal-action-title"
                className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate max-w-[240px] sm:max-w-xs"
                title={fileName}
              >
                {fileName}
              </h3>
              {formattedSize && (
                <span className="text-[11px] text-slate-600 dark:text-slate-400 font-mono">
                  Dimensione: {formattedSize}
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800 transition cursor-pointer"
            title="Chiudi"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Informative Subtitle */}
        <p className="text-xs text-slate-700 dark:text-slate-300">
          Cosa desideri fare con questo allegato? Scegli un'opzione:
        </p>

        {/* Options Grid */}
        <div className="grid grid-cols-1 gap-2.5">
          {/* Opzione 1: Visualizza Anteprima */}
          <button
            type="button"
            onClick={() => handleAction('preview')}
            className="group w-full p-3.5 rounded-2xl bg-gradient-to-r from-indigo-50 dark:from-indigo-950/60 to-slate-100/80 dark:to-slate-800/80 hover:from-indigo-900/80 hover:to-slate-800 border-2 border-indigo-500/40 hover:border-indigo-400 transition-all text-left flex items-center justify-between gap-3 active:scale-[0.99] cursor-pointer shadow-sm"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="p-2.5 rounded-xl bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 group-hover:scale-110 transition-transform shrink-0">
                <Eye className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white block">
                  👁️ Visualizza Anteprima
                </span>
                <span className="text-[11px] text-slate-700 dark:text-slate-300 block truncate">
                  Apre il file nell'anteprima integrata ad alta risoluzione
                </span>
              </div>
            </div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30 shrink-0 hidden sm:inline-block">
              Consigliato
            </span>
          </button>

          {/* Opzione 2: Scarica File */}
          <button
            type="button"
            onClick={() => handleAction('download')}
            className="group w-full p-3.5 rounded-2xl bg-gradient-to-r from-emerald-50 dark:from-emerald-950/60 to-slate-100/80 dark:to-slate-800/80 hover:from-emerald-900/80 hover:to-slate-800 border-2 border-emerald-500/40 hover:border-emerald-400 transition-all text-left flex items-center justify-between gap-3 active:scale-[0.99] cursor-pointer shadow-sm"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="p-2.5 rounded-xl bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 group-hover:scale-110 transition-transform shrink-0">
                <Download className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white block">
                  💾 Scarica File
                </span>
                <span className="text-[11px] text-slate-700 dark:text-slate-300 block truncate">
                  Salva direttamente una copia del documento sul dispositivo
                </span>
              </div>
            </div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 shrink-0 hidden sm:inline-block">
              Download
            </span>
          </button>
        </div>

        {/* Checkbox "Ricorda la mia scelta per i file futuri" */}
        <div className="pt-2 border-t border-slate-200 dark:border-slate-800/80 space-y-2">
          <label className="flex items-start gap-2.5 cursor-pointer group">
            <input
              type="checkbox"
              checked={rememberChoice}
              onChange={(e) => setRememberChoice(e.target.checked)}
              className="mt-0.5 w-4 h-4 rounded text-indigo-600 accent-indigo-500 bg-slate-100 dark:bg-slate-950 border-slate-300 dark:border-slate-700 cursor-pointer"
            />
            <div className="text-xs text-slate-700 dark:text-slate-300 select-none">
              <span className="font-semibold text-slate-900 dark:text-white group-hover:text-indigo-300 transition-colors">
                ☑️ Ricorda la mia scelta per i file futuri
              </span>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 leading-snug">
                Nei prossimi clic l'azione selezionata verrà eseguita subito senza mostrare questo menu.
              </p>
            </div>
          </label>

          {rememberChoice && (
            <div className="ml-6 pl-2 border-l-2 border-indigo-500/30 animate-in fade-in duration-150">
              <label className="flex items-center gap-2 cursor-pointer text-[11px] text-indigo-700 dark:text-indigo-300">
                <input
                  type="checkbox"
                  checked={applyToAllTypes}
                  onChange={(e) => setApplyToAllTypes(e.target.checked)}
                  className="w-3.5 h-3.5 rounded text-indigo-600 accent-indigo-500 bg-slate-100 dark:bg-slate-950 border-slate-300 dark:border-slate-700 cursor-pointer"
                />
                <span>Applica a <strong>TUTTI</strong> i tipi di file (non solo per i file {categoryLabel})</span>
              </label>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-1.5 text-[10px] text-slate-600 dark:text-slate-400">
            <Info className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400 flex-shrink-0" />
            <span>Puoi ripristinare le preferenze in ogni momento dalla barra in alto.</span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white text-xs font-semibold transition cursor-pointer"
          >
            Annulla
          </button>
        </div>
      </div>
    </div>
  );
};
