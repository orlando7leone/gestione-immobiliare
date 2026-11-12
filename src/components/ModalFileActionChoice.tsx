/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  X,
  Globe,
  Download,
  Copy,
  Check,
  FileText,
  FileCode,
  Smartphone,
  ExternalLink,
  RotateCcw,
  Sparkles,
  Share2,
  Image as ImageIcon,
} from 'lucide-react';
import {
  FileTypeCategory,
  FileOpenAction,
  getFileTypeCategory,
  getFileCategoryLabel,
  getStoredFilePreference,
  setStoredFilePreference,
} from '../utils/fileActionPreferences';
import { ContrattoAllegato } from '../types';

export interface ModalFileActionChoiceProps {
  isOpen: boolean;
  onClose: () => void;
  item: ContrattoAllegato | {
    id: string;
    nome: string;
    tipo?: string;
    dimensione?: string;
    dataCaricamento?: string;
    driveId?: string;
    webViewLink?: string;
    fileUrl?: string;
    downloadUrl?: string;
  };
  onSelectShareOpen?: () => void;
  onSelectCloudPreview: () => void;
  onSelectNativeOpen: () => void;
  onSelectCopyLink: () => void;
  forceShowPreferences?: boolean;
}

export const ModalFileActionChoice: React.FC<ModalFileActionChoiceProps> = ({
  isOpen,
  onClose,
  item,
  onSelectShareOpen,
  onSelectCloudPreview,
  onSelectNativeOpen,
  onSelectCopyLink,
  forceShowPreferences = false,
}) => {
  const category = getFileTypeCategory(item.nome, item.tipo);
  const categoryLabel = getFileCategoryLabel(category);
  const currentSavedPref = getStoredFilePreference(category);

  const [rememberChoice, setRememberChoice] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      setRememberChoice(false);
      setCopied(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleAction = (action: FileOpenAction) => {
    if (rememberChoice) {
      setStoredFilePreference(category, action);
    }
    if (action === 'share') {
      if (onSelectShareOpen) {
        onSelectShareOpen();
      } else {
        onSelectNativeOpen();
      }
    } else if (action === 'cloud') {
      onSelectCloudPreview();
    } else {
      onSelectNativeOpen();
    }
    onClose();
  };

  const handleCopy = () => {
    onSelectCopyLink();
    setCopied(true);
    setTimeout(() => {
      setCopied(false);
      onClose();
    }, 1200);
  };

  const handleClearPref = () => {
    setStoredFilePreference(category, null);
    setRememberChoice(false);
  };

  const isPdf = category === 'pdf';
  const isWord = category === 'word';
  const isExcel = category === 'excel';
  const isImg = category === 'image';

  return (
    <div className="fixed inset-0 z-70 bg-black/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150">
      <div className="w-full max-w-lg bg-white dark:bg-[#0f172a] border-2 border-slate-300 dark:border-slate-700/80 rounded-3xl p-5 sm:p-6 shadow-2xl flex flex-col space-y-4 max-h-[92vh] overflow-y-auto">
        
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <div className={`p-3 rounded-2xl flex-shrink-0 border ${
              isPdf
                ? 'bg-rose-500/20 text-rose-600 dark:text-rose-400 border-rose-500/40'
                : isWord
                ? 'bg-blue-500/20 text-blue-600 dark:text-blue-400 border-blue-500/40'
                : isExcel
                ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border-emerald-500/40'
                : isImg
                ? 'bg-sky-500/20 text-sky-600 dark:text-sky-400 border-sky-500/40'
                : 'bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 border-indigo-500/40'
            }`}>
              {isPdf ? (
                <FileText className="w-6 h-6" />
              ) : isWord ? (
                <FileText className="w-6 h-6" />
              ) : isExcel ? (
                <FileCode className="w-6 h-6" />
              ) : isImg ? (
                <ImageIcon className="w-6 h-6" />
              ) : (
                <FileText className="w-6 h-6" />
              )}
            </div>
            <div className="min-w-0">
              <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full inline-block border mb-1 ${
                isPdf
                  ? 'bg-rose-50/90 dark:bg-rose-950/80 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-800'
                  : isWord
                  ? 'bg-blue-50/90 dark:bg-blue-950/80 text-blue-700 dark:text-blue-300 border-blue-300 dark:border-blue-800'
                  : isExcel
                  ? 'bg-emerald-50/90 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                  : isImg
                  ? 'bg-sky-50/90 dark:bg-sky-950/80 text-sky-700 dark:text-sky-300 border-sky-300 dark:border-sky-800'
                  : 'bg-indigo-50/90 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 border-indigo-300 dark:border-indigo-800'
              }`}>
                {categoryLabel}
              </span>
              <h3 className="font-bold text-slate-900 dark:text-white text-base truncate block" title={item.nome}>
                {item.nome}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                Scegli la modalità di apertura o condivisione:
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Notifica se preferenza già attiva */}
        {currentSavedPref && (
          <div className="flex items-center justify-between p-2.5 rounded-xl bg-indigo-50/90 dark:bg-indigo-950/40 border border-indigo-300 dark:border-indigo-800/50 text-xs">
            <div className="flex items-center gap-2 text-indigo-700 dark:text-indigo-300">
              <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400 flex-shrink-0" />
              <span>
                Scelta predefinita attiva:{' '}
                <strong>
                  {currentSavedPref === 'share'
                    ? '📱 App del dispositivo / Condividi'
                    : currentSavedPref === 'cloud'
                    ? '🌐 Anteprima Cloud'
                    : '📥 Scarica e Salva'}
                </strong>
              </span>
            </div>
            <button
              type="button"
              onClick={handleClearPref}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 transition cursor-pointer"
              title="Dimentica la scelta predefinita"
            >
              <RotateCcw className="w-3 h-3 text-amber-600 dark:text-amber-400" />
              <span>Reimposta</span>
            </button>
          </div>
        )}

        {/* 4 Opzioni Principali */}
        <div className="space-y-2.5 pt-1">
          {/* Opzione 1: Apri con un'altra app del dispositivo / Condividi (Web Share API) */}
          <button
            type="button"
            onClick={() => handleAction('share')}
            className="w-full text-left p-3.5 rounded-2xl bg-gradient-to-r from-white dark:from-slate-900 to-violet-50/80 dark:to-violet-950/60 border-2 border-violet-300 dark:border-violet-800/70 hover:border-violet-500/90 text-slate-900 dark:text-white transition active:scale-[0.99] cursor-pointer group shadow-sm flex items-start gap-3.5"
          >
            <div className="p-2.5 rounded-xl bg-violet-500/20 text-violet-600 dark:text-violet-400 border border-violet-500/40 group-hover:scale-105 transition flex-shrink-0">
              <Share2 className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between">
                <span className="font-bold text-sm text-slate-900 dark:text-white group-hover:text-violet-300 transition flex items-center gap-1.5">
                  📱 Apri con un'altra app del dispositivo / Condividi
                </span>
                <Smartphone className="w-4 h-4 text-violet-600 dark:text-violet-400 group-hover:text-violet-300 transition" />
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-300 mt-1 leading-relaxed">
                Apre il menu nativo ufficiale del sistema operativo (Android, iOS, Windows, Mac) per scegliere qualsiasi app installata (tutte le gallerie, editor foto, visualizzatori PDF, Word, Excel, WhatsApp, ecc.).
              </p>
            </div>
          </button>

          {/* Opzione 2: Anteprima Cloud / Web View */}
          <button
            type="button"
            onClick={() => handleAction('cloud')}
            className="w-full text-left p-3.5 rounded-2xl bg-gradient-to-r from-white dark:from-slate-900 to-indigo-50/80 dark:to-indigo-950/50 border-2 border-indigo-300 dark:border-indigo-900/60 hover:border-indigo-500/80 text-slate-900 dark:text-white transition active:scale-[0.99] cursor-pointer group shadow-sm flex items-start gap-3.5"
          >
            <div className="p-2.5 rounded-xl bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 border border-indigo-500/40 group-hover:scale-105 transition flex-shrink-0">
              <Globe className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between">
                <span className="font-bold text-sm text-slate-900 dark:text-white group-hover:text-indigo-300 transition flex items-center gap-1.5">
                  🌐 Anteprima Cloud / Web View
                </span>
                <ExternalLink className="w-4 h-4 text-slate-600 dark:text-slate-400 group-hover:text-indigo-400 transition" />
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-300 mt-1 leading-relaxed">
                Visualizza online con il lettore integrato di Google Drive nel browser senza occupare spazio sul dispositivo.
              </p>
            </div>
          </button>

          {/* Opzione 3: Scarica e Salva sul Dispositivo */}
          <button
            type="button"
            onClick={() => handleAction('native')}
            className="w-full text-left p-3.5 rounded-2xl bg-gradient-to-r from-white dark:from-slate-900 to-emerald-50/80 dark:to-emerald-950/50 border-2 border-emerald-300 dark:border-emerald-900/60 hover:border-emerald-500/80 text-slate-900 dark:text-white transition active:scale-[0.99] cursor-pointer group shadow-sm flex items-start gap-3.5"
          >
            <div className="p-2.5 rounded-xl bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/40 group-hover:scale-105 transition flex-shrink-0">
              <Download className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between">
                <span className="font-bold text-sm text-slate-900 dark:text-white group-hover:text-emerald-300 transition flex items-center gap-1.5">
                  📥 Scarica e Salva sul Dispositivo
                </span>
                <Download className="w-4 h-4 text-slate-600 dark:text-slate-400 group-hover:text-emerald-400 transition" />
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-300 mt-1 leading-relaxed">
                Scarica il file nella cartella Download del dispositivo per archiviarlo o aprirlo con l'applicazione di sistema predefinita.
              </p>
            </div>
          </button>

          {/* Opzione 4: Copia Link negli Appunti */}
          <button
            type="button"
            onClick={handleCopy}
            className="w-full text-left p-3.5 rounded-2xl bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 hover:border-slate-700 text-slate-900 dark:text-white transition active:scale-[0.99] cursor-pointer group shadow-sm flex items-start gap-3.5"
          >
            <div className={`p-2.5 rounded-xl border flex-shrink-0 transition ${
              copied
                ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border-emerald-500/40'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
            }`}>
              {copied ? <Check className="w-5 h-5 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-5 h-5" />}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between">
                <span className="font-bold text-sm text-slate-900 dark:text-white group-hover:text-slate-200 transition flex items-center gap-1.5">
                  📋 {copied ? 'Link Copiato negli Appunti!' : 'Copia Link negli Appunti'}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                Copia il link web o di Google Drive negli appunti per incollarlo su WhatsApp, email o note.
              </p>
            </div>
          </button>
        </div>

        {/* Checkbox "Ricorda la mia scelta per questo tipo di file" */}
        <div className="pt-2 border-t border-slate-200 dark:border-slate-800/80">
          <label className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-100/80 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 hover:border-slate-700 transition cursor-pointer select-none">
            <input
              type="checkbox"
              checked={rememberChoice}
              onChange={(e) => setRememberChoice(e.target.checked)}
              className="w-4 h-4 text-indigo-600 bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 rounded focus:ring-indigo-500 focus:ring-offset-slate-900 cursor-pointer"
            />
            <div className="text-xs">
              <span className="font-semibold text-slate-800 dark:text-slate-200 block">
                Ricorda la mia scelta per i file {categoryLabel}
              </span>
              <span className="text-[11px] text-slate-600 dark:text-slate-400 block">
                Non mostrare più questo menu e applica direttamente la scelta sui file {categoryLabel}.
              </span>
            </div>
          </label>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold transition cursor-pointer"
          >
            Annulla
          </button>
        </div>

      </div>
    </div>
  );
};
