/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Info, X, Check } from 'lucide-react';

interface InfoButtonProps {
  title?: string;
  text: string;
  className?: string;
}

export const InfoButton: React.FC<InfoButtonProps> = ({ title, text, className = '' }) => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <span className={`inline-flex items-center align-middle ${className}`}>
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setIsOpen(!isOpen);
        }}
        className="p-1 rounded-lg text-cyan-600 dark:text-cyan-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800 border border-cyan-500/50 bg-white/80 dark:bg-slate-900/80 transition cursor-pointer active:scale-95 inline-flex items-center justify-center shadow-xs focus:outline-none focus:ring-2 focus:ring-cyan-400/50"
        title="Visualizza Informazioni"
        aria-label="Informazioni"
      >
        <Info className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
      </button>

      {isOpen && (
        <div 
          className="fixed inset-0 z-[999] flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs animate-in fade-in duration-150"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsOpen(false);
          }}
        >
          <div 
            className="relative w-full max-w-sm sm:max-w-md bg-white dark:bg-[#0f172a] border-2 border-slate-300 dark:border-[#334155] rounded-3xl p-5 shadow-2xl text-slate-900 dark:text-white space-y-3.5 animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header Dialog */}
            <div className="flex items-center justify-between pb-2.5 border-b-2 border-slate-200 dark:border-[#1e293b]">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-xl bg-cyan-50/90 dark:bg-cyan-950/70 text-cyan-600 dark:text-cyan-400 border border-cyan-500/40">
                  <Info className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                </div>
                <h4 className="font-bold text-slate-900 dark:text-white text-xs sm:text-sm uppercase tracking-wide">
                  {title || 'Informazioni'}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800 transition cursor-pointer"
                title="Chiudi"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Content Text - Fully readable on any screen without overflow */}
            <div className="text-slate-800 dark:text-slate-200 text-xs sm:text-sm leading-relaxed whitespace-pre-line max-h-[60vh] overflow-y-auto pr-1">
              {text}
            </div>

            {/* Footer Dialog */}
            <div className="flex items-center justify-end pt-2 border-t-2 border-slate-200 dark:border-[#1e293b]">
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs shadow-md shadow-cyan-500/15 dark:shadow-cyan-950/50 transition cursor-pointer active:scale-95"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Ho Capito</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </span>
  );
};
