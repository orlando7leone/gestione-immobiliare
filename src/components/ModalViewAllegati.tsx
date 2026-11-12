/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Paperclip, X } from 'lucide-react';
import { ContrattoAllegato } from '../types';
import { UnifiedAttachmentRow } from './UnifiedAttachmentRow';

interface ModalViewAllegatiProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  allegati: ContrattoAllegato[];
  onDeleteAllegato?: (id: string) => void;
}

export const ModalViewAllegati: React.FC<ModalViewAllegatiProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  allegati,
  onDeleteAllegato,
}) => {
  if (!isOpen) return null;

  return (
    <div className="modal-overlay-responsive">
      <div className="modal-container-responsive max-w-xl">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800 flex-shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 rounded-2xl bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30">
              <Paperclip className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base text-slate-900 dark:text-white">
                Allegati: {title}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                {subtitle ||
                  `${allegati.length} ${
                    allegati.length === 1 ? 'documento allegato' : 'documenti allegati'
                  } (PDF, Word, Excel, Immagini)`}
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

        {/* Content list with UnifiedAttachmentRow */}
        <div className="mt-4 space-y-3 flex-1 overflow-y-auto pr-1">
          {allegati.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500 italic">
              Nessun file o documento allegato.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[65vh] overflow-y-auto pr-1">
              {allegati.map((all) => (
                <UnifiedAttachmentRow
                  key={all.id}
                  file={all}
                  allegato={all}
                  onDelete={onDeleteAllegato}
                />
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex justify-end mt-4 flex-shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-medium text-xs transition cursor-pointer"
          >
            Chiudi
          </button>
        </div>
      </div>
    </div>
  );
};
