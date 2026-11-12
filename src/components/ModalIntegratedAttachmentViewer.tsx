/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  X, 
  Download, 
  ExternalLink, 
  ZoomIn, 
  ZoomOut, 
  RotateCw, 
  Maximize2, 
  FileText, 
  FileSpreadsheet, 
  File, 
  Loader2,
  Image as ImageIcon
} from 'lucide-react';
import { detectAttachmentCategory, getCategoryLabel } from '../utils/attachmentPreferences';
import { downloadAttachmentFile } from '../utils/indexedDBStorage';
import { showToast } from './ToastNotification';

interface ModalIntegratedAttachmentViewerProps {
  isOpen: boolean;
  onClose: () => void;
  item: {
    id?: string;
    nome?: string;
    name?: string;
    tipo?: string;
    mimeType?: string;
    dimensione?: string | number;
    size?: string | number;
    dataUrl?: string;
    url?: string;
    dataCaricamento?: string;
  } | null;
  blob?: Blob | null;
}

export const ModalIntegratedAttachmentViewer: React.FC<ModalIntegratedAttachmentViewerProps> = ({
  isOpen,
  onClose,
  item,
  blob,
}) => {
  const [zoom, setZoom] = useState<number>(1);
  const [rotation, setRotation] = useState<number>(0);
  const [activeUrl, setActiveUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const fileName = item?.nome || item?.name || 'Documento';
  const mimeType = item?.tipo || item?.mimeType;
  const category = detectAttachmentCategory(fileName, mimeType);
  const categoryLabel = getCategoryLabel(category);

  // Genera URL locale sicuro (Blob URL o Data-URI con self-healing da IndexedDB/cache)
  useEffect(() => {
    let isCancelled = false;
    let localCreatedUrl: string | null = null;

    if (!isOpen || !item) {
      setActiveUrl(null);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);

    if (blob) {
      const objUrl = URL.createObjectURL(blob);
      setActiveUrl(objUrl);
      setIsLoading(false);
      return () => {
        URL.revokeObjectURL(objUrl);
      };
    }

    if (item.dataUrl && item.dataUrl.startsWith('data:')) {
      setActiveUrl(item.dataUrl);
      setIsLoading(false);
      return;
    }

    if (item.url && (item.url.startsWith('blob:') || item.url.startsWith('data:'))) {
      setActiveUrl(item.url);
      setIsLoading(false);
      return;
    }

    // Self-healing: tenta il recupero da IndexedDB o cache in memoria
    const resolveAsync = async () => {
      try {
        const { resolveAttachmentBlob } = await import('../utils/indexedDBStorage');
        const resolved = await resolveAttachmentBlob(item as any);
        if (!isCancelled) {
          if (resolved && resolved.size > 0) {
            localCreatedUrl = URL.createObjectURL(resolved);
            setActiveUrl(localCreatedUrl);
          }
          setIsLoading(false);
        }
      } catch (e) {
        console.warn('[ModalIntegratedAttachmentViewer] Impossibile risolvere Blob in self-healing:', e);
        if (!isCancelled) setIsLoading(false);
      }
    };

    resolveAsync();

    return () => {
      isCancelled = true;
      if (localCreatedUrl) {
        URL.revokeObjectURL(localCreatedUrl);
      }
    };
  }, [isOpen, item, blob]);

  // Reset zoom e rotazione alla chiusura o cambio file
  useEffect(() => {
    if (isOpen) {
      setZoom(1);
      setRotation(0);
    }
  }, [isOpen, item]);

  if (!isOpen || !item) return null;

  const handleDownload = async () => {
    try {
      const success = await downloadAttachmentFile(item as any);
      if (success) {
        showToast(`Download di "${fileName}" avviato!`, 'success');
      } else if (activeUrl) {
        const a = document.createElement('a');
        a.href = activeUrl;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        showToast(`Download di "${fileName}" avviato!`, 'success');
      } else {
        showToast('Impossibile scaricare: file non disponibile in locale.', 'warning');
      }
    } catch {
      showToast('Errore durante il download.', 'error');
    }
  };

  const isMobile = typeof navigator !== 'undefined' && /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);

  const handleShareMobile = async () => {
    if (navigator.share) {
      try {
        let b = blob;
        if (!b && activeUrl && activeUrl.startsWith('data:')) {
          const { dataURItoBlobSafe } = await import('../utils/indexedDBStorage');
          b = dataURItoBlobSafe(activeUrl);
        } else if (!b && activeUrl && activeUrl.startsWith('blob:')) {
          const res = await fetch(activeUrl);
          b = await res.blob();
        }
        if (b && (navigator as any).canShare) {
          const fileObj = new window.File([b], fileName, { type: b.type || mimeType || 'application/pdf' });
          if ((navigator as any).canShare({ files: [fileObj] })) {
            await navigator.share({
              files: [fileObj],
              title: fileName,
            });
            return;
          }
        }
        await navigator.share({
          title: fileName,
          text: `Documento: ${fileName}`,
        });
      } catch (e: any) {
        if (e?.name !== 'AbortError') {
          console.warn('[ModalIntegratedAttachmentViewer] Errore condivisione:', e);
        }
      }
    } else {
      handleDownload();
    }
  };

  const handleRetryLoad = async () => {
    setIsLoading(true);
    try {
      const { resolveAttachmentBlob } = await import('../utils/indexedDBStorage');
      const resolved = await resolveAttachmentBlob(item as any);
      if (resolved && resolved.size > 0) {
        const url = URL.createObjectURL(resolved);
        setActiveUrl(url);
      }
    } catch (e) {
      console.warn('[ModalIntegratedAttachmentViewer] Riprova fallita:', e);
    } finally {
      setIsLoading(false);
    }
  };

  const handleOpenNewTab = () => {
    if (activeUrl) {
      window.open(activeUrl, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <div className="modal-overlay-responsive fixed inset-0 z-[10000] flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-sm animate-in fade-in duration-150">
      <div 
        className="modal-container-responsive w-full max-w-5xl h-[92vh] max-h-[92vh] bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-[#334155] rounded-3xl shadow-2xl flex flex-col overflow-hidden text-slate-900 dark:text-slate-100"
        role="dialog"
        aria-modal="true"
      >
        {/* Header Toolbar */}
        <div className="flex items-center justify-between px-4 py-3 bg-slate-100/80 dark:bg-slate-950/80 border-b border-slate-200 dark:border-slate-800 flex-shrink-0 gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shrink-0">
              {category === 'image' && <ImageIcon className="w-5 h-5 text-rose-600 dark:text-rose-400" />}
              {category === 'pdf' && <FileText className="w-5 h-5 text-amber-600 dark:text-amber-400" />}
              {category === 'word' && <FileText className="w-5 h-5 text-blue-600 dark:text-blue-400" />}
              {category === 'excel' && <FileSpreadsheet className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />}
              {category === 'other' && <File className="w-5 h-5 text-slate-600 dark:text-slate-400" />}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono uppercase font-bold text-indigo-600 dark:text-indigo-400 px-1.5 py-0.2 bg-indigo-50/90 dark:bg-indigo-950/60 rounded border border-indigo-300 dark:border-indigo-800/40">
                  {categoryLabel}
                </span>
                <span className="text-xs text-slate-600 dark:text-slate-400 font-mono hidden sm:inline">
                  {item.dimensione || item.size ? `• ${item.dimensione || item.size}` : ''}
                </span>
              </div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate max-w-[200px] sm:max-w-md lg:max-w-xl" title={fileName}>
                {fileName}
              </h3>
            </div>
          </div>

          {/* Action Buttons in Header */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {/* Controlli specifici per Immagini */}
            {category === 'image' && activeUrl && (
              <div className="hidden sm:flex items-center gap-1 bg-slate-50 dark:bg-slate-850 p-1 rounded-xl border border-slate-300 dark:border-slate-700/60 mr-1">
                <button
                  type="button"
                  onClick={() => setZoom(prev => Math.max(0.5, prev - 0.25))}
                  className="p-1.5 rounded-lg text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-750 transition cursor-pointer"
                  title="Riduci Zoom"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <span className="text-[10px] font-mono text-slate-600 dark:text-slate-400 px-1">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom(prev => Math.min(3, prev + 0.25))}
                  className="p-1.5 rounded-lg text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-750 transition cursor-pointer"
                  title="Aumenta Zoom"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setRotation(prev => (prev + 90) % 360)}
                  className="p-1.5 rounded-lg text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-750 transition cursor-pointer"
                  title="Ruota 90°"
                >
                  <RotateCw className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Scarica File */}
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md transition active:scale-95 cursor-pointer"
              title="Scarica File sul dispositivo"
            >
              <Download className="w-4 h-4" />
              <span className="hidden sm:inline">Scarica</span>
            </button>

            {/* Apri in nuova scheda (solo Desktop per evitare prompt account Google su Android) */}
            {!isMobile && activeUrl && (category === 'pdf' || category === 'image') && (
              <button
                type="button"
                onClick={handleOpenNewTab}
                className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
                title="Apri in nuova scheda del browser"
              >
                <ExternalLink className="w-4 h-4" />
              </button>
            )}

            {/* Chiudi */}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition cursor-pointer ml-1"
              title="Chiudi Anteprima"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content Area */}
        <div className="flex-1 bg-slate-100/95 dark:bg-slate-950/95 overflow-auto flex items-center justify-center p-2 sm:p-4 min-h-0 relative">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center gap-3 p-8">
              <Loader2 className="w-9 h-9 animate-spin text-indigo-600 dark:text-indigo-400" />
              <p className="text-xs text-slate-700 dark:text-slate-300 font-medium">Caricamento anteprima in corso...</p>
            </div>
          ) : category === 'image' && activeUrl ? (
            <div className="w-full h-full flex items-center justify-center overflow-auto p-2">
              <img
                src={activeUrl}
                alt={fileName}
                style={{
                  transform: `scale(${zoom}) rotate(${rotation}deg)`,
                  transition: 'transform 0.15s ease-out',
                }}
                className="max-w-full max-h-full object-contain rounded-lg shadow-2xl select-none"
              />
            </div>
          ) : category === 'pdf' && activeUrl && !isMobile ? (
            /* Visualizzazione Desktop PDF nativa con <object> */
            <div className="w-full h-full rounded-2xl overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col">
              <object
                data={activeUrl}
                type="application/pdf"
                className="w-full h-full flex-1"
              >
                <div className="flex flex-col items-center justify-center h-full p-6 text-center space-y-3">
                  <p className="text-sm text-slate-700 dark:text-slate-300">Il browser non supporta la visualizzazione diretta del PDF.</p>
                  <button
                    type="button"
                    onClick={handleDownload}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow transition cursor-pointer"
                  >
                    Scarica il PDF per visualizzarlo
                  </button>
                </div>
              </object>
            </div>
          ) : category === 'pdf' ? (
            /* Visualizzazione Mobile PDF: Previene schermo nero e il prompt Android di Google Account */
            <div className="max-w-md w-full p-6 rounded-3xl bg-white/95 dark:bg-slate-900/95 border-2 border-slate-300 dark:border-[#334155] text-center space-y-4 shadow-2xl">
              <div className="w-16 h-16 mx-auto rounded-3xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center">
                <FileText className="w-8 h-8 text-amber-600 dark:text-amber-400" />
              </div>

              <div>
                <span className="text-[10px] font-mono uppercase font-bold text-amber-600 dark:text-amber-400 tracking-wider px-2 py-0.5 bg-amber-50/90 dark:bg-amber-950/60 rounded border border-amber-300 dark:border-amber-800/40">
                  DOCUMENTO PDF (LOCALE)
                </span>
                <h4 className="font-bold text-base text-slate-900 dark:text-white mt-2 break-words" title={fileName}>
                  {fileName}
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                  {item.dimensione || item.size || 'PDF'} • Salvato in locale sicuro (IndexedDB/JSON).
                </p>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 bg-slate-100/60 dark:bg-slate-950/60 p-3 rounded-2xl border border-slate-200 dark:border-slate-800 mt-3 text-left">
                  🔒 <strong className="text-slate-800 dark:text-slate-200">Zero dipendenza Google Cloud:</strong> Questo file è memorizzato sul tuo dispositivo senza richiedere autorizzazioni o account Google. Aprilo o salvalo con le app del telefono.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleDownload}
                  className="w-full sm:w-auto flex-1 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-lg transition active:scale-95 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Scarica PDF</span>
                </button>
                {typeof navigator !== 'undefined' && (navigator as any).share && (
                  <button
                    type="button"
                    onClick={handleShareMobile}
                    className="w-full sm:w-auto flex-1 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-lg transition active:scale-95 cursor-pointer"
                  >
                    <ExternalLink className="w-4 h-4" />
                    <span>Apri con App</span>
                  </button>
                )}
              </div>
            </div>
          ) : !activeUrl ? (
            /* Schermo di Fallback / File non trovato in locale */
            <div className="max-w-md w-full p-6 rounded-3xl bg-white/95 dark:bg-slate-900/95 border-2 border-rose-300 dark:border-rose-900/40 text-center space-y-4 shadow-2xl">
              <div className="w-16 h-16 mx-auto rounded-3xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center">
                <File className="w-8 h-8 text-rose-600 dark:text-rose-400" />
              </div>
              <div>
                <h4 className="font-bold text-base text-slate-900 dark:text-white">File non trovato in memoria locale</h4>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                  Il file &quot;{fileName}&quot; non è stato recuperato da IndexedDB o dalla memoria temporanea.
                </p>
              </div>
              <div className="flex items-center justify-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleRetryLoad}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs transition cursor-pointer"
                >
                  Riprova Ricerca
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs transition cursor-pointer"
                >
                  Chiudi
                </button>
              </div>
            </div>
          ) : (
            /* Word, Excel o altro file non visualizzabile nativamente in iframe senza cloud esterno */
            <div className="max-w-md w-full p-6 rounded-3xl bg-white/90 dark:bg-slate-900/90 border-2 border-slate-300 dark:border-[#334155] text-center space-y-4 shadow-xl">
              <div className="w-16 h-16 mx-auto rounded-3xl bg-slate-100/80 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 flex items-center justify-center">
                {category === 'word' ? (
                  <FileText className="w-8 h-8 text-blue-600 dark:text-blue-400" />
                ) : category === 'excel' ? (
                  <FileSpreadsheet className="w-8 h-8 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <File className="w-8 h-8 text-slate-600 dark:text-slate-400" />
                )}
              </div>

              <div>
                <span className="text-[10px] font-mono uppercase font-bold text-indigo-600 dark:text-indigo-400 tracking-wider">
                  {categoryLabel}
                </span>
                <h4 className="font-bold text-base text-slate-900 dark:text-white mt-1 break-words">
                  {fileName}
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                  I documenti {categoryLabel} sono conservati in locale. Per consultarli o modificarli, scaricali o aprilo con l&apos;applicazione installata sul tuo dispositivo (es. Microsoft Word, Excel o LibreOffice).
                </p>
              </div>

              <div className="flex items-center justify-center pt-2">
                <button
                  type="button"
                  onClick={handleDownload}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-lg transition active:scale-95 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Scarica File ({item.dimensione || item.size || 'Locale'})</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
