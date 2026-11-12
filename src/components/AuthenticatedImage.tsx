/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Image as ImageIcon, Download, ExternalLink, Loader2, AlertCircle } from 'lucide-react';
import { getAuthenticatedImageBlob, downloadAttachmentFile } from '../utils/indexedDBStorage';

export interface AuthenticatedImageProps {
  id?: string;
  driveId?: string;
  fileName?: string;
  src?: string;
  alt: string;
  className?: string;
  thumbnail?: boolean;
  onClick?: () => void;
}

export const AuthenticatedImage: React.FC<AuthenticatedImageProps> = ({
  id,
  driveId,
  fileName,
  src,
  alt,
  className = '',
  thumbnail = false,
  onClick,
}) => {
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(null);
  const [isBlobUrl, setIsBlobUrl] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [hasError, setHasError] = useState<boolean>(false);
  const [driveMeta, setDriveMeta] = useState<any>(null);
  const [triedCdn, setTriedCdn] = useState<boolean>(false);

  useEffect(() => {
    let isCancelled = false;

    const load = async () => {
      setLoading(true);
      setHasError(false);
      setTriedCdn(false);

      // Se già passato un dataUrl base64 o blob valido
      if (src && (src.startsWith('data:') || src.startsWith('blob:'))) {
        if (!isCancelled) {
          setResolvedUrl(src);
          setIsBlobUrl(src.startsWith('blob:'));
          setLoading(false);
        }
        return;
      }

      try {
        const result = await getAuthenticatedImageBlob(id || '', fileName, driveId);
        if (isCancelled) return;

        if (result?.url) {
          setResolvedUrl(result.url);
          setIsBlobUrl(result.isBlobUrl);
          setDriveMeta(result.driveMeta || null);
          setLoading(false);
          return;
        }

        // Se non trovato tramite getAuthenticatedImageBlob, usa src come fallback
        if (src) {
          setResolvedUrl(src);
          setLoading(false);
          return;
        }

        setHasError(true);
      } catch (err) {
        if (!isCancelled) {
          console.warn('[AuthenticatedImage] Errore caricamento immagine:', err);
          if (src) {
            setResolvedUrl(src);
          } else {
            setHasError(true);
          }
        }
      } finally {
        if (!isCancelled) {
          setLoading(false);
        }
      }
    };

    load();

    return () => {
      isCancelled = true;
      if (isBlobUrl && resolvedUrl) {
        URL.revokeObjectURL(resolvedUrl);
      }
    };
  }, [id, driveId, fileName, src]);

  const handleDownload = async (e: React.MouseEvent) => {
    e.stopPropagation();
    await downloadAttachmentFile({
      id: id || driveId || '',
      nome: fileName || 'immagine.jpg',
      tipo: 'image',
    });
  };

  const handleOpenDrive = (e: React.MouseEvent) => {
    e.stopPropagation();
    const effectiveDriveId = driveId || driveMeta?.id;
    if (driveMeta?.webViewLink) {
      window.open(driveMeta.webViewLink, '_blank');
    } else if (effectiveDriveId) {
      window.open(`https://drive.google.com/file/d/${effectiveDriveId}/view`, '_blank');
    }
  };

  const handleImgError = () => {
    const effectiveDriveId = driveId || driveMeta?.id;
    if (!triedCdn && effectiveDriveId) {
      setTriedCdn(true);
      setResolvedUrl(`https://lh3.googleusercontent.com/d/${effectiveDriveId}`);
    } else {
      setHasError(true);
    }
  };

  // 1. Stato di caricamento
  if (loading) {
    if (thumbnail) {
      return (
        <div className={`w-7 h-7 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-500 animate-pulse ${className}`}>
          <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-600 dark:text-sky-400" />
        </div>
      );
    }
    return (
      <div className={`min-h-[220px] p-6 rounded-2xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-col items-center justify-center gap-2.5 text-slate-600 dark:text-slate-400 ${className}`}>
        <Loader2 className="w-8 h-8 animate-spin text-sky-600 dark:text-sky-400" />
        <span className="text-xs text-slate-600 dark:text-slate-400 font-medium">
          Caricamento autenticato immagine...
        </span>
      </div>
    );
  }

  // 2. Errore o immagine mancante: Mostra UI pulita senza MAI icona spezzata
  if (hasError || !resolvedUrl) {
    if (thumbnail) {
      return (
        <div
          onClick={handleDownload}
          className={`w-7 h-7 rounded-lg bg-amber-50/90 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800/80 flex items-center justify-center text-amber-600 dark:text-amber-400 cursor-pointer hover:bg-amber-100 dark:hover:bg-amber-900/60 transition ${className}`}
          title="Immagine protetta o non presente in cache: Clicca per scaricare"
        >
          <Download className="w-3.5 h-3.5" />
        </div>
      );
    }

    return (
      <div className="w-full p-6 sm:p-8 rounded-2xl bg-slate-100/90 dark:bg-slate-950/90 border-2 border-slate-200 dark:border-slate-800 flex flex-col items-center text-center justify-center gap-3.5 shadow-xl max-w-md mx-auto my-2">
        <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400">
          <AlertCircle className="w-8 h-8" />
        </div>
        <div>
          <h4 className="font-bold text-slate-900 dark:text-white text-sm">
            {fileName || 'Immagine protetta'}
          </h4>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 max-w-sm">
            Non è stato possibile renderizzare l'anteprima diretta nel browser. Puoi scaricare l'immagine originale sul dispositivo o aprirla tramite Google Drive:
          </p>
        </div>
        <div className="flex items-center gap-2.5 pt-1 flex-wrap justify-center">
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold shadow-lg shadow-sky-600/30 active:scale-95 transition cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>📥 Scarica Immagine</span>
          </button>
          {(driveId || driveMeta?.id || driveMeta?.webViewLink) && (
            <button
              type="button"
              onClick={handleOpenDrive}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-750 text-slate-800 dark:text-slate-200 text-xs font-semibold border border-slate-300 dark:border-slate-700 active:scale-95 transition cursor-pointer"
            >
              <ExternalLink className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>🌐 Apri su Drive</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  // 3. Immagine pronta e visualizzabile
  return (
    <img
      src={resolvedUrl}
      alt={alt}
      className={className}
      onClick={onClick}
      onError={handleImgError}
    />
  );
};
