/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef } from 'react';
import { Camera, Image as ImageIcon, X } from 'lucide-react';

export interface ModalUniversalMediaChooserProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  onFilesSelected: (files: FileList | File[]) => void;
  multiple?: boolean;
  acceptTypes?: 'image-only' | 'all-documents';
}

export const ModalUniversalMediaChooser: React.FC<ModalUniversalMediaChooserProps> = ({
  isOpen,
  onClose,
  title,
  subtitle = 'Scegli la modalità di acquisizione della foto o del documento:',
  onFilesSelected,
  multiple = false,
  acceptTypes = 'all-documents',
}) => {
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleCameraChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onFilesSelected(e.target.files);
      onClose();
    }
  };

  const handleGalleryChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onFilesSelected(e.target.files);
      onClose();
    }
  };

  const galleryAccept = acceptTypes === 'image-only'
    ? 'image/*'
    : 'image/*,.pdf,.doc,.docx,.xls,.xlsx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

  return (
    <div className="fixed inset-0 z-70 bg-black/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-3 sm:p-4 animate-in fade-in">
      {/* Input nascosto Fotocamera DIRETTA Mobile (senza popup di sistema) */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleCameraChange}
        className="hidden"
      />

      {/* Input nascosto Galleria & File multi-formato */}
      <input
        ref={galleryInputRef}
        type="file"
        multiple={multiple}
        accept={galleryAccept}
        onChange={handleGalleryChange}
        className="hidden"
      />

      <div className="w-full max-w-sm bg-white dark:bg-[#0f172a] border-2 border-slate-300 dark:border-[#334155] rounded-3xl p-5 shadow-2xl space-y-4">
        {/* Header Modale stile FOTO 1 */}
        <div className="flex items-center justify-between pb-2 border-b-2 border-slate-300 dark:border-[#334155]">
          <h4 className="font-black text-slate-900 dark:text-white text-sm flex items-center gap-2 truncate pr-2">
            <Camera className="w-4 h-4 text-cyan-600 dark:text-cyan-400 flex-shrink-0" />
            <span className="truncate">{title}</span>
          </h4>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-slate-700 dark:text-slate-300">
          {subtitle}
        </p>

        {/* Le 2 Card ad alto contrasto come in FOTO 1 */}
        <div className="grid grid-cols-2 gap-3 pt-1">
          {/* Card 1: Fotocamera */}
          <button
            type="button"
            onClick={() => {
              if (cameraInputRef.current) {
                cameraInputRef.current.value = '';
                cameraInputRef.current.click();
              }
            }}
            className="p-4 rounded-2xl bg-cyan-50/90 dark:bg-cyan-950/40 hover:bg-cyan-100 dark:hover:bg-cyan-900/60 border-2 border-cyan-400 text-cyan-700 dark:text-cyan-300 font-bold text-xs flex flex-col items-center justify-center gap-2.5 transition active:scale-95 cursor-pointer shadow-lg shadow-cyan-500/15 dark:shadow-cyan-950/50"
          >
            <div className="p-3 rounded-xl bg-cyan-500/20 text-cyan-600 dark:text-cyan-400">
              <Camera className="w-6 h-6" />
            </div>
            <div className="text-center">
              <span className="block text-slate-900 dark:text-white font-bold text-xs">📷 Fotocamera</span>
              <span className="text-[10px] text-cyan-700 dark:text-cyan-300 font-normal mt-0.5 block">Scatta ora</span>
            </div>
          </button>

          {/* Card 2: Galleria / File */}
          <button
            type="button"
            onClick={() => {
              if (galleryInputRef.current) {
                galleryInputRef.current.value = '';
                galleryInputRef.current.click();
              }
            }}
            className="p-4 rounded-2xl bg-indigo-50/90 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 border-2 border-indigo-400 text-indigo-700 dark:text-indigo-300 font-bold text-xs flex flex-col items-center justify-center gap-2.5 transition active:scale-95 cursor-pointer shadow-lg shadow-indigo-500/15 dark:shadow-indigo-950/50"
          >
            <div className="p-3 rounded-xl bg-indigo-500/20 text-indigo-600 dark:text-indigo-400">
              <ImageIcon className="w-6 h-6" />
            </div>
            <div className="text-center">
              <span className="block text-slate-900 dark:text-white font-bold text-xs">🖼️ Galleria</span>
              <span className="text-[10px] text-indigo-700 dark:text-indigo-300 font-normal mt-0.5 block">Scegli da file</span>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
};
