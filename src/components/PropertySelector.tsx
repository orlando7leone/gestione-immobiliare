/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Building2, Home, CheckCircle2, ShieldAlert, Sparkles, Plus } from 'lucide-react';
import { Immobile, Inquilino, SpesaBolletta } from '../types';
import { matchesImmobile } from '../utils/dateCalculations';
import { calcolaRipartizioneBolletta } from '../utils/ripartizione';

interface PropertySelectorProps {
  immobili: Immobile[];
  selectedImmobile: string; // Codice immobile selezionato oppure 'TUTTI'
  onSelectImmobile: (codice: string) => void;
  inquilini: Inquilino[];
  spese: SpesaBolletta[];
  onOpenNewImmobileModal?: () => void;
}

export const PropertySelector: React.FC<PropertySelectorProps> = ({
  immobili,
  selectedImmobile,
  onSelectImmobile,
  inquilini,
  spese,
  onOpenNewImmobileModal,
}) => {
  return (
    <div className="w-full space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Building2 className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
          <h2 className="text-sm font-semibold tracking-wide uppercase text-slate-700 dark:text-slate-300">
            Seleziona Unità Immobiliare
          </h2>
          <span className="text-xs text-slate-500">
            (Filtro attivo e ricalcolo quote in tempo reale)
          </span>
        </div>
      </div>

      {/* Griglia Schede Immobili */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
        {/* Opzione Globale: Tutti gli immobili */}
        <button
          onClick={() => onSelectImmobile('TUTTI')}
          className={`flex flex-col text-left p-3.5 rounded-2xl border-2 transition-all relative overflow-hidden ${
            selectedImmobile === 'TUTTI'
              ? 'border-2 border-[#06b6d4] bg-[#06b6d4]/20 shadow-xl shadow-[#06b6d4]/25 ring-1 ring-[#06b6d4]'
              : 'border-2 border-slate-300 dark:border-[#334155] bg-slate-100 dark:bg-[#1e293b] hover:border-[#06b6d4] hover:bg-slate-200 dark:hover:bg-slate-800'
          }`}
        >
          <div className="flex items-center justify-between w-full mb-1.5">
            <span className="p-1.5 rounded-lg bg-indigo-500/20 text-indigo-600 dark:text-indigo-400">
              <Sparkles className="w-4 h-4" />
            </span>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-300 dark:border-[#334155]">
              {spese.length} bollette
            </span>
          </div>
          <span className="font-black text-sm text-slate-900 dark:text-white truncate">TUTTI</span>
          <span className="text-xs text-slate-900 dark:text-white truncate font-bold">Vista consolidata</span>
        </button>

        {/* Schede dei singoli immobili */}
        {immobili.map((imm) => {
          const isSelected = matchesImmobile(selectedImmobile, imm.codice);
          const isVacant = imm.stato === 'permanentemente_sfitto';
          
          // Inquilini filtrati rigorosamente con trim e lowercase
          const inqCount = inquilini.filter(i => matchesImmobile(i.immobile, imm.codice)).length;
          
          // Spese filtrate con trim e lowercase
          const immSpese = spese.filter(s => matchesImmobile(s.immobile, imm.codice));
          
          // Totale bollette per questo immobile
          const totImporto = immSpese.reduce((acc, s) => acc + s.importoTotale, 0);

          return (
            <button
              key={imm.id}
              onClick={() => onSelectImmobile(imm.codice)}
              className={`flex flex-col text-left p-3.5 rounded-2xl border-2 transition-all relative group ${
                isSelected
                  ? 'border-2 border-[#06b6d4] bg-[#06b6d4]/20 shadow-xl shadow-[#06b6d4]/25 ring-1 ring-[#06b6d4] scale-[1.02]'
                  : 'border-2 border-slate-300 dark:border-[#334155] bg-slate-100 dark:bg-[#1e293b] hover:border-[#06b6d4] hover:bg-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              <div className="flex items-center justify-between w-full mb-1.5">
                <span className={`p-1.5 rounded-lg ${
                  isVacant 
                    ? 'bg-rose-500/20 text-rose-600 dark:text-rose-400' 
                    : isSelected 
                      ? 'bg-cyan-500/30 text-cyan-700 dark:text-cyan-300' 
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                }`}>
                  <Home className="w-4 h-4" />
                </span>
                {isVacant ? (
                  <span className="inline-flex items-center gap-1 text-[10px] font-black px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-500/30">
                    <ShieldAlert className="w-2.5 h-2.5" />
                    SFITTO
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                    <CheckCircle2 className="w-2.5 h-2.5" />
                    {inqCount} inq.
                  </span>
                )}
              </div>

              <div className="flex items-baseline gap-1.5 w-full">
                <span className="font-black text-sm text-slate-900 dark:text-white tracking-tight truncate">
                  {imm.codice}
                </span>
              </div>
              <span className="text-xs text-slate-900 dark:text-white truncate w-full font-bold" title={imm.nome}>
                {imm.nome}
              </span>

              <div className="mt-2 pt-2 border-t-2 border-slate-300 dark:border-[#334155] flex items-center justify-between w-full text-[11px]">
                <span className="text-slate-900 dark:text-white font-mono font-bold">
                  {immSpese.length} fatt.
                </span>
                <span className="font-black font-mono text-emerald-600 dark:text-emerald-400">
                  € {totImporto.toFixed(0)}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
