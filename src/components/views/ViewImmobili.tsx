/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { 
  Home, 
  Plus, 
  Building2, 
  MapPin, 
  CheckCircle2, 
  ShieldAlert, 
  Euro, 
  Zap, 
  Droplets, 
  Flame, 
  Trash2, 
  Receipt, 
  Edit, 
  ArrowUpRight, 
  Wrench, 
  Layers, 
  Paperclip, 
  FileText, 
  Image as ImageIcon,
  Clock 
} from 'lucide-react';
import { ContrattoAllegato, ContrattoFitto, Immobile, Inquilino, SoggiornoBreve, SpesaBolletta } from '../../types';
import { calcolaStatoDinamicoImmobile, matchesImmobile } from '../../utils/dateCalculations';
import { ModalViewAllegati } from '../ModalViewAllegati';
import { InfoButton } from '../InfoButton';
import { MenuNuoveAzioni } from '../MenuNuoveAzioni';

interface ViewImmobiliProps {
  immobili: Immobile[];
  inquilini: Inquilino[];
  contratti?: ContrattoFitto[];
  soggiorni?: SoggiornoBreve[];
  spese: SpesaBolletta[];
  onOpenAddProperty: () => void;
  onEditProperty: (imm: Immobile) => void;
  onDeleteProperty: (id: string) => void;
  onSelectPropertyForFitto: (codice: string) => void;
}

export const ViewImmobili: React.FC<ViewImmobiliProps> = ({
  immobili,
  inquilini,
  contratti = [],
  soggiorni = [],
  spese,
  onOpenAddProperty,
  onEditProperty,
  onDeleteProperty,
  onSelectPropertyForFitto,
}) => {
  const [viewingAllegati, setViewingAllegati] = useState<{ title: string; subtitle?: string; allegati: ContrattoAllegato[] } | null>(null);

  return (
    <div className="space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b-2 border-slate-300 dark:border-[#334155]">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <Home className="w-5 h-5 text-cyan-700 dark:text-[#06b6d4]" />
            <h2 className="text-sm sm:text-base md:text-lg font-black text-slate-900 dark:text-white line-clamp-2 leading-tight">
              Proprietà & Immobili ({immobili.length})
            </h2>
            <InfoButton 
              title="Proprietà & Immobili"
              text="Dati catastali, forniture e utenze (POD, PDR, TARI), contratti e visure collegate."
            />
          </div>
        </div>
      </div>

      {/* Grid Schede Immobili */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {immobili.map((imm) => {
          const inqAttivi = inquilini.filter(
            i => matchesImmobile(i.immobile, imm.codice) && i.attivo
          );
          const immSpese = spese.filter(s => matchesImmobile(s.immobile, imm.codice));
          const totSpese = immSpese.reduce((acc, s) => acc + s.importoTotale, 0);

          const isSfitto = imm.stato === 'sfitto';
          const isPermanentlyVacant = imm.stato === 'permanentemente_sfitto';

          return (
            <div
              key={imm.id}
              className="p-5 rounded-3xl bg-slate-100 dark:bg-[#1e293b] border-2 border-slate-300 dark:border-[#334155] shadow-xl flex flex-col justify-between space-y-4 hover:border-[#06b6d4] transition"
            >
              <div>
                {/* Header Scheda: Codice + Badge Stato Dinamico da Contratti + Modifica */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-xs text-indigo-700 dark:text-indigo-300 bg-indigo-50/90 dark:bg-indigo-950/80 px-2.5 py-1 rounded-lg border border-indigo-300 dark:border-indigo-800/40">
                      {imm.codice}
                    </span>

                    {/* Stato Immobile Calcolato Dinamicamente (v3.14) */}
                    {(() => {
                      const dynamicStato = calcolaStatoDinamicoImmobile(imm.codice, contratti, new Date(), soggiorni);
                      if (dynamicStato.stato === 'permanentemente_sfitto') {
                        return (
                          <span 
                            className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30"
                            title={dynamicStato.motivo}
                          >
                            <Clock className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                            Stabilmente Sfitto (P1)
                          </span>
                        );
                      }
                      if (dynamicStato.isAffittato) {
                        return (
                          <span 
                            className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30"
                            title={dynamicStato.motivo}
                          >
                            <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                            Affittato
                          </span>
                        );
                      }
                      return (
                        <span 
                          className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700"
                          title={dynamicStato.motivo}
                        >
                          <Clock className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                          Libero / Sfitto
                        </span>
                      );
                    })()}
                  </div>

                  {/* Pulsante Modifica Immobile Diretto */}
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => onEditProperty(imm)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-900 dark:text-white font-bold text-xs border-2 border-slate-300 dark:border-[#334155] hover:border-cyan-400 transition cursor-pointer active:scale-95 shadow-sm"
                      title="Modifica Immobile"
                    >
                      <Edit className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                      <span>Modifica</span>
                    </button>
                    <button
                      onClick={() => {
                        if (confirm(`Sei sicuro di voler eliminare l'immobile "${imm.codice}"?`)) {
                          onDeleteProperty(imm.id);
                        }
                      }}
                      className="p-1.5 text-rose-500 hover:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-950/40 rounded-lg transition"
                      title="Elimina Immobile"
                    >
                      <Trash2 className="w-4 h-4 text-rose-500" />
                    </button>
                  </div>
                </div>

                <h3 className="font-bold text-base text-slate-900 dark:text-white mt-2.5">
                  {imm.nome}
                </h3>

                <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 mt-1">
                  <MapPin className="w-3.5 h-3.5 text-slate-500 flex-shrink-0" />
                  <span className="truncate">{imm.indirizzo || 'Nessun indirizzo specificato'}</span>
                </div>

                {imm.descrizione && (
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-2 line-clamp-2 leading-relaxed">
                    {imm.descrizione}
                  </p>
                )}
              </div>

              {/* Sezione Codici Utenze & Forniture */}
              {(imm.podLuce || imm.matricolaAcqua || imm.pdrGas || imm.codiceTari) ? (
                <div className="p-3 bg-slate-100/80 dark:bg-slate-950/80 rounded-2xl border border-slate-200 dark:border-slate-850 space-y-1.5 text-xs">
                  <span className="text-[10px] uppercase font-bold text-slate-600 dark:text-slate-400 block tracking-wider">
                    Utenze & Forniture:
                  </span>
                  <div className="grid grid-cols-2 gap-x-2 gap-y-1 font-mono text-[11px]">
                    {imm.podLuce && (
                      <div className="flex items-center gap-1 text-slate-700 dark:text-slate-300 truncate" title={`POD Luce: ${imm.podLuce}`}>
                        <Zap className="w-3 h-3 text-amber-600 dark:text-amber-400 flex-shrink-0" />
                        <span className="truncate">{imm.podLuce}</span>
                      </div>
                    )}
                    {imm.matricolaAcqua && (
                      <div className="flex items-center gap-1 text-slate-700 dark:text-slate-300 truncate" title={`Matricola Acqua: ${imm.matricolaAcqua}`}>
                        <Droplets className="w-3 h-3 text-sky-600 dark:text-sky-400 flex-shrink-0" />
                        <span className="truncate">{imm.matricolaAcqua}</span>
                      </div>
                    )}
                    {imm.pdrGas && (
                      <div className="flex items-center gap-1 text-slate-700 dark:text-slate-300 truncate" title={`PDR Gas: ${imm.pdrGas}`}>
                        <Flame className="w-3 h-3 text-rose-600 dark:text-rose-400 flex-shrink-0" />
                        <span className="truncate">{imm.pdrGas}</span>
                      </div>
                    )}
                    {imm.codiceTari && (
                      <div className="flex items-center gap-1 text-slate-700 dark:text-slate-300 truncate" title={`Codice TARI: ${imm.codiceTari}`}>
                        <Trash2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
                        <span className="truncate">{imm.codiceTari}</span>
                      </div>
                    )}
                  </div>
                </div>
              ) : null}

              {/* Sezione Dati Catastali */}
              {(imm.foglio || imm.particella || imm.subalterno || imm.categoriaCatastale || imm.renditaCatastale !== undefined) ? (
                <div className="p-3 bg-slate-100/80 dark:bg-slate-950/80 rounded-2xl border border-slate-200 dark:border-slate-850 space-y-1 text-xs">
                  <span className="text-[10px] uppercase font-bold text-slate-600 dark:text-slate-400 flex items-center gap-1 tracking-wider">
                    <Layers className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />
                    Dati Catastali:
                  </span>
                  <div className="flex items-center flex-wrap gap-2 text-[11px] font-mono text-slate-700 dark:text-slate-300">
                    {imm.foglio && <span>Fg. <strong className="text-slate-900 dark:text-white">{imm.foglio}</strong></span>}
                    {imm.particella && <span>Part. <strong className="text-slate-900 dark:text-white">{imm.particella}</strong></span>}
                    {imm.subalterno && <span>Sub. <strong className="text-slate-900 dark:text-white">{imm.subalterno}</strong></span>}
                    {imm.categoriaCatastale && <span>Cat. <strong className="text-slate-900 dark:text-white">{imm.categoriaCatastale}</strong></span>}
                    {imm.renditaCatastale !== undefined && (
                      <span className="text-amber-600 dark:text-amber-400">Rend. €{imm.renditaCatastale}</span>
                    )}
                  </div>
                </div>
              ) : null}

              {/* Allegati Immobile (Visure, Planimetrie) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 flex items-center gap-1">
                    <Paperclip className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />
                    Visure & Planimetrie:
                  </span>
                  {imm.allegati && imm.allegati.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setViewingAllegati({
                        title: `Documenti Immobile: ${imm.codice}`,
                        subtitle: `${imm.allegati?.length || 0} allegati catastali e planimetrie`,
                        allegati: imm.allegati || [],
                      })}
                      className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 transition"
                    >
                      Visualizza ({imm.allegati.length})
                    </button>
                  )}
                </div>

                {(!imm.allegati || imm.allegati.length === 0) ? (
                  <span className="text-[10px] text-slate-500 italic block">
                    Nessun documento catastale allegato
                  </span>
                ) : (
                  <div className="flex flex-wrap gap-1">
                    {imm.allegati.map(all => (
                      <span
                        key={all.id}
                        onClick={() => setViewingAllegati({
                          title: `Documenti: ${imm.codice}`,
                          subtitle: all.nome,
                          allegati: imm.allegati || []
                        })}
                        className="cursor-pointer inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 transition"
                      >
                        {all.tipo === 'pdf' ? <FileText className="w-2.5 h-2.5 text-rose-600 dark:text-rose-400" /> : <ImageIcon className="w-2.5 h-2.5 text-sky-600 dark:text-sky-400" />}
                        <span className="max-w-[100px] truncate">{all.nome}</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Riepilogo Bollette & Pulsanti Azione */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs gap-2">
                <div>
                  <span className="text-slate-500 block text-[10px]">Bollette Collegate</span>
                  <strong className="text-slate-900 dark:text-white font-mono">
                    {immSpese.length} fatt. (€ {totSpese.toFixed(0)})
                  </strong>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => onSelectPropertyForFitto(imm.codice)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-700 dark:text-indigo-300 font-semibold text-xs border border-indigo-500/30 transition cursor-pointer active:scale-95"
                  >
                    <span>Ripartizioni</span>
                    <ArrowUpRight className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal View Allegati */}
      {viewingAllegati && (
        <ModalViewAllegati
          isOpen={true}
          onClose={() => setViewingAllegati(null)}
          title={viewingAllegati.title}
          subtitle={viewingAllegati.subtitle}
          allegati={viewingAllegati.allegati}
        />
      )}

    </div>
  );
};
