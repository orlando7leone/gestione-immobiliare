/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import { MoreVertical } from 'lucide-react';

export interface NuovaAzioneItem {
  id?: string;
  label: string;
  icon?: React.ReactNode;
  onClick: () => void;
  description?: string;
  isDivider?: boolean;
}

interface MenuNuoveAzioniProps {
  actions: NuovaAzioneItem[];
  label?: string;
  className?: string;
}

export const MenuNuoveAzioni: React.FC<MenuNuoveAzioniProps> = ({
  actions,
  label = 'Nuove Azioni',
  className = '',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Chiudi cliccando fuori
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  return (
    <div className={`relative inline-block text-left ${className}`} ref={menuRef}>
      <button
        type="button"
        onClick={() => setIsOpen(prev => !prev)}
        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-black text-white bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 rounded-xl shadow-lg shadow-cyan-500/15 dark:shadow-cyan-950/50 border-2 border-[#06b6d4] transition active:scale-95 cursor-pointer"
        title="Apri menu nuove azioni e inserimenti"
      >
        <MoreVertical className="w-4 h-4 flex-shrink-0" />
        <span className="whitespace-nowrap">{label}</span>
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-64 origin-top-right rounded-2xl bg-white dark:bg-[#0f172a] border-2 border-slate-300 dark:border-[#334155] shadow-2xl py-2 z-50 divide-y divide-slate-200 dark:divide-slate-800 animate-in fade-in zoom-in-95">
          <div className="px-3 py-1.5 text-[10px] uppercase font-bold text-slate-600 dark:text-slate-400 tracking-wider">
            Scegli azione rapida:
          </div>
          <div className="py-1">
            {actions.map((act, idx) => {
              if (act.isDivider) {
                return <div key={idx} className="border-t border-slate-200 dark:border-slate-800 my-1" />;
              }

              return (
                <button
                  key={act.id || idx}
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    act.onClick();
                  }}
                  className="w-full text-left px-3.5 py-2 text-xs font-bold text-slate-900 dark:text-white hover:bg-slate-200 dark:hover:bg-slate-800 hover:text-cyan-800 dark:hover:text-cyan-300 flex items-center gap-2.5 transition cursor-pointer"
                >
                  {act.icon && (
                    <span className="flex-shrink-0 text-cyan-600 dark:text-cyan-400">
                      {act.icon}
                    </span>
                  )}
                  <div className="min-w-0">
                    <span className="block truncate">{act.label}</span>
                    {act.description && (
                      <span className="block text-[10px] text-slate-600 dark:text-slate-400 font-normal truncate">
                        {act.description}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
