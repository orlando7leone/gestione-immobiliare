/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { 
  Users, 
  UserPlus, 
  Calendar, 
  Phone, 
  Mail, 
  FileText, 
  CheckCircle, 
  Clock, 
  Trash2, 
  Edit3, 
  ShieldAlert, 
  Euro, 
  Paperclip,
  FileCheck2,
  FileCheck,
  XCircle,
  Eye,
  Plus,
  Home,
  FileSpreadsheet
} from 'lucide-react';
import { ContrattoFitto, Immobile, Inquilino, ContrattoAllegato } from '../types';
import { matchesImmobile } from '../utils/dateCalculations';
import { ModalViewAllegati } from './ModalViewAllegati';
import { InfoButton } from './InfoButton';

interface StoricoInquiliniProps {
  selectedImmobile: string;
  immobili: Immobile[];
  inquilini: Inquilino[];
  contratti?: ContrattoFitto[];
  selectedTargetKey?: string;
  onOpenAddTenantModal: () => void;
  onOpenNewContractModal?: () => void;
  onEditTenant: (inq: Inquilino) => void;
  onDeleteTenant: (id: string) => void;
  onEditContract?: (contratto: ContrattoFitto) => void;
  onDeleteContract?: (id: string) => void;
}

export const StoricoInquilini: React.FC<StoricoInquiliniProps> = ({
  selectedImmobile,
  immobili,
  inquilini,
  contratti = [],
  selectedTargetKey,
  onOpenAddTenantModal,
  onOpenNewContractModal,
  onEditTenant,
  onDeleteTenant,
  onEditContract,
  onDeleteContract,
}) => {
  const [activeTab, setActiveTab] = useState<'contratti' | 'anagrafica'>('contratti');
  const [viewingAllegati, setViewingAllegati] = useState<{
    title: string;
    subtitle: string;
    allegati: ContrattoAllegato[];
  } | null>(null);

  const currentImmobile = immobili.find(imm => matchesImmobile(imm.codice, selectedImmobile));
  const isAll = selectedImmobile === 'TUTTI';

  // FILTRAGGIO CONTRATTI (Con propagazione sincronizzata del target globale)
  const baseContratti = isAll
    ? contratti
    : contratti.filter(c => matchesImmobile(c.immobile, selectedImmobile));

  const filteredContratti = baseContratti.filter(c => {
    if (!selectedTargetKey || selectedTargetKey === 'TUTTI_INQUILINI') return true;
    return (
      `contract:${c.id}` === selectedTargetKey ||
      `ctr-${c.id}` === selectedTargetKey ||
      c.id === selectedTargetKey ||
      c.contract_id === selectedTargetKey ||
      c.inquilinoId === selectedTargetKey ||
      Boolean(c.inquilinoNome && selectedTargetKey.toLowerCase().includes(c.inquilinoNome.toLowerCase()))
    );
  });

  // FILTRAGGIO INQUILINI
  const baseInquilini = isAll
    ? inquilini
    : inquilini.filter(inq => {
        if (inq.immobile && matchesImmobile(inq.immobile, selectedImmobile)) return true;
        // Controlla anche se ha un contratto in questo immobile
        return contratti.some(c => 
          matchesImmobile(c.immobile, selectedImmobile) && 
          (c.inquilinoId === inq.id || (c.inquilinoNome && c.inquilinoNome.trim().toLowerCase() === inq.nome.trim().toLowerCase()))
        );
      });

  const filteredInquilini = baseInquilini.filter(inq => {
    if (!selectedTargetKey || selectedTargetKey === 'TUTTI_INQUILINI') return true;
    return (
      `tenant:${inq.id}` === selectedTargetKey ||
      inq.id === selectedTargetKey ||
      filteredContratti.some(c => c.inquilinoId === inq.id || (c.inquilinoNome && c.inquilinoNome.toLowerCase() === inq.nome.toLowerCase()))
    );
  });

  // Verifica se è permanentemente sfitto (es. CASA MIA-P1)
  const isPermanentlyVacant = 
    currentImmobile?.stato === 'permanentemente_sfitto' ||
    (!isAll && matchesImmobile(selectedImmobile, 'CASA MIA-P1') && filteredContratti.length === 0);

  return (
    <div className="bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-xl flex flex-col h-full space-y-4">
      {/* Header Sezione con Tab Switcher e Pulsanti Nuovi Record */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <FileText className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <h3 className="font-bold text-xs sm:text-base text-slate-900 dark:text-white line-clamp-2 leading-tight">
              Gestione Contratti & Anagrafica Locazioni
            </h3>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 font-mono font-bold">
              {selectedImmobile}
            </span>
            <InfoButton 
              title="Contratti & Locazioni"
              text={isAll 
                ? 'Panoramica di tutti i contratti registrati e anagrafica conduttori.' 
                : `Contratti e conduttori associati all'immobile ${selectedImmobile}.`}
            />
          </div>
        </div>

        {/* Toggle Sub-Tab & Pulsanti Azione */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Selettore Scheda Contratti vs Anagrafica */}
          <div className="flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setActiveTab('contratti')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'contratti'
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/15 dark:shadow-indigo-950/50'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <FileCheck2 className="w-3.5 h-3.5" />
              <span>Contratti ({filteredContratti.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('anagrafica')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'anagrafica'
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/15 dark:shadow-indigo-950/50'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Anagrafica Inquilini ({filteredInquilini.length})</span>
            </button>
          </div>
        </div>
      </div>

      {/* GESTIONE UNITA' PERMANENTEMENTE SFITTA (ES. CASA MIA-P1) */}
      {isPermanentlyVacant && (
        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-200">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-xl bg-amber-500/20 text-amber-700 dark:text-amber-300 flex-shrink-0 mt-0.5">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div className="space-y-1 text-xs">
              <h4 className="font-bold text-sm text-amber-700 dark:text-amber-300">
                Unità Stabilmente Sfitta ({selectedImmobile})
              </h4>
              <p className="text-amber-800 dark:text-amber-200/90 leading-relaxed">
                Nessun contratto attivo presente. Lo stato è calcolato automaticamente come <strong>Libero / Sfitto</strong> e il 100% delle spese viene addebitato al proprietario.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* CONTENUTO SCHEDA 1: CONTRATTI DI LOCAZIONE */}
      {activeTab === 'contratti' && (
        <div className="flex-1 overflow-y-auto space-y-3.5 pr-1 max-h-[620px] scrollbar-thin scrollbar-thumb-slate-300 dark:scrollbar-thumb-slate-700">
          {filteredContratti.length === 0 && !isPermanentlyVacant && (
            <div className="flex flex-col items-center justify-center py-12 px-4 text-center rounded-2xl bg-slate-100/50 dark:bg-slate-850/50 border border-dashed border-slate-200 dark:border-slate-800">
              <FileText className="w-8 h-8 text-slate-600 mb-2" />
              <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Nessun contratto registrato per <strong className="text-slate-700 dark:text-slate-300">{selectedImmobile}</strong>
              </p>
              <p className="text-[11px] text-slate-500 mt-1 max-w-xs">
                Clicca su "+ Nuovo Contratto" per associare un immobile ad un inquilino dall'anagrafica.
              </p>
            </div>
          )}

          {filteredContratti.map((contratto) => {
            const isAttivo = contratto.stato === 'attivo';
            const isRinnovato = contratto.stato === 'rinnovato';
            const associatedTenant = inquilini.find(i => 
              i.id === contratto.inquilinoId || 
              (i.nome && i.nome.trim().toLowerCase() === contratto.inquilinoNome.trim().toLowerCase())
            );

            return (
              <div
                key={contratto.id}
                className={`p-4 rounded-2xl border-2 transition-all ${
                  isAttivo
                    ? 'bg-slate-50 dark:bg-[#0b1120] border-[#06b6d4] shadow-md shadow-[#06b6d4]/10'
                    : isRinnovato
                    ? 'bg-slate-50 dark:bg-[#0b1120] border-[#38bdf8]'
                    : 'bg-slate-50 dark:bg-[#0b1120] border-slate-300 dark:border-[#334155]'
                }`}
              >
                {/* Header Contratto */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-xs text-amber-700 dark:text-amber-300 bg-amber-50/90 dark:bg-amber-950/80 px-2.5 py-1 rounded-xl border border-amber-600/50 shadow-sm flex items-center gap-1.5" title="Codice Univoco Contratto (contract_id)">
                        <FileCheck2 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                        <span>{contratto.contract_id || contratto.id}</span>
                      </span>
                      <span className="font-mono font-bold text-xs text-cyan-700 dark:text-cyan-300 bg-cyan-50/90 dark:bg-cyan-950/80 px-2.5 py-1 rounded-xl border border-cyan-300 dark:border-cyan-800/40">
                        {contratto.immobile}
                      </span>
                      <span className="font-bold text-xs text-slate-900 dark:text-white bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 rounded-lg border border-slate-300 dark:border-[#334155]">
                        {contratto.tipologia}
                      </span>

                      {isAttivo ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                          <CheckCircle className="w-2.5 h-2.5" />
                          ATTIVO
                        </span>
                      ) : isRinnovato ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-700 dark:text-sky-300 border border-sky-500/30">
                          <FileCheck className="w-2.5 h-2.5" />
                          RINNOVATO
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-500/30">
                          <XCircle className="w-2.5 h-2.5" />
                          CESSATO
                        </span>
                      )}
                    </div>

                    <h4 className="text-base font-bold text-slate-900 dark:text-white mt-2 flex items-center gap-2">
                      <span>{contratto.inquilinoNome}</span>
                      {associatedTenant?.codiceFiscale && (
                        <span className="text-xs font-mono text-slate-700 dark:text-white/80 font-bold">
                          (C.F.: {associatedTenant.codiceFiscale})
                        </span>
                      )}
                    </h4>
                  </div>

                  {/* Azioni: ✏️ Modifica Contratto & 🗑️ Elimina */}
                  <div className="flex items-center gap-1.5 self-end sm:self-auto">
                    {onEditContract && (
                      <button
                        onClick={() => onEditContract(contratto)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-600/30 hover:bg-indigo-600 text-slate-900 dark:text-white border-2 border-indigo-500/50 text-xs font-bold transition active:scale-95 cursor-pointer"
                        title="Modifica Contratto Esistente"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Modifica Contratto</span>
                      </button>
                    )}

                    {onDeleteContract && (
                      <button
                        onClick={() => onDeleteContract(contratto.id)}
                        className="p-1.5 text-rose-500 hover:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-950/40 rounded-lg transition cursor-pointer"
                        title="Elimina Contratto"
                      >
                        <Trash2 className="w-4 h-4 text-rose-500" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Periodo di Validità e Importi */}
                <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                  <div className="p-2.5 rounded-xl bg-white dark:bg-[#0f172a] border-2 border-slate-300 dark:border-[#334155] flex items-center justify-between">
                    <span className="text-slate-900 dark:text-white font-bold text-xs flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      Validità:
                    </span>
                    <strong className="font-mono text-slate-900 dark:text-white font-bold">
                      {contratto.dataInizio} → {contratto.dataFineIniziale}
                    </strong>
                  </div>

                  <div className="p-2.5 rounded-xl bg-white dark:bg-[#0f172a] border-2 border-slate-300 dark:border-[#334155] flex items-center justify-between">
                    <span className="text-slate-900 dark:text-white font-bold text-xs flex items-center gap-1">
                      <Euro className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      Canone Mensile:
                    </span>
                    <strong className="font-mono text-emerald-600 dark:text-emerald-400 font-bold text-sm">
                      € {contratto.canoneMensile.toFixed(2)}
                    </strong>
                  </div>

                  <div className="p-2.5 rounded-xl bg-white dark:bg-[#0f172a] border-2 border-slate-300 dark:border-[#334155] flex items-center justify-between">
                    <span className="text-slate-900 dark:text-white font-bold text-xs">Deposito Cauzionale:</span>
                    <strong className="font-mono text-amber-700 dark:text-amber-300 font-bold">
                      € {contratto.deposito.toFixed(2)}
                    </strong>
                  </div>
                </div>

                {/* Allegati PDF / Scansioni del Contratto */}
                {contratto.allegati && contratto.allegati.length > 0 && (
                  <div className="mt-2.5 pt-2 border-t border-slate-200 dark:border-slate-800/80 flex items-center justify-between text-xs">
                    <span className="text-slate-600 dark:text-slate-400 text-[11px] flex items-center gap-1">
                      <Paperclip className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />
                      {contratto.allegati.length} documenti / scansioni allegate
                    </span>
                    <button
                      type="button"
                      onClick={() => setViewingAllegati({
                        title: `Allegati Contratto: ${contratto.inquilinoNome}`,
                        subtitle: `${contratto.immobile} • ${contratto.tipologia}`,
                        allegati: contratto.allegati,
                      })}
                      className="text-xs text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 font-semibold flex items-center gap-1 transition cursor-pointer"
                    >
                      <Eye className="w-3 h-3" />
                      <span>Visualizza Allegati</span>
                    </button>
                  </div>
                )}

                {/* Note */}
                {contratto.note && (
                  <p className="mt-2 text-[11px] text-slate-600 dark:text-slate-400 italic">
                    Note: {contratto.note}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* CONTENUTO SCHEDA 2: ANAGRAFICA INQUILINI */}
      {activeTab === 'anagrafica' && (
        <div className="flex-1 overflow-y-auto space-y-3 pr-1 max-h-[620px] scrollbar-thin scrollbar-thumb-slate-300 dark:scrollbar-thumb-slate-700">
          {filteredInquilini.length === 0 && (
            <div className="flex flex-col items-center justify-center py-12 px-4 text-center rounded-2xl bg-slate-100/50 dark:bg-slate-850/50 border border-dashed border-slate-200 dark:border-slate-800">
              <Users className="w-8 h-8 text-slate-600 mb-2" />
              <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Nessun inquilino registrato in anagrafica per <strong className="text-slate-700 dark:text-slate-300">{selectedImmobile}</strong>
              </p>
            </div>
          )}

          {filteredInquilini.map((inq) => {
            const hasActiveContract = contratti.some(c => 
              (c.inquilinoId === inq.id || (c.inquilinoNome && c.inquilinoNome.trim().toLowerCase() === inq.nome.trim().toLowerCase())) &&
              c.stato !== 'cessato'
            );

            return (
              <div
                key={inq.id}
                className="p-4 rounded-2xl bg-slate-100/80 dark:bg-slate-850/80 border border-slate-200 dark:border-slate-800 flex flex-col justify-between space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                      {inq.nome}
                    </h4>
                    {inq.codiceFiscale && (
                      <span className="text-[11px] font-mono text-slate-600 dark:text-slate-400 block mt-0.5">
                        C.F.: {inq.codiceFiscale}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {hasActiveContract ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                        <CheckCircle className="w-2.5 h-2.5" />
                        Con Contratto
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-300 dark:border-slate-700">
                        <Clock className="w-2.5 h-2.5" />
                        Solo Anagrafica
                      </span>
                    )}

                    <button
                      onClick={() => onEditTenant(inq)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-900 dark:text-white font-bold text-xs border-2 border-slate-300 dark:border-[#334155] hover:border-cyan-400 transition cursor-pointer active:scale-95 shadow-sm"
                      title="Modifica Anagrafica Inquilino"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                      <span>Modifica</span>
                    </button>
                    <button
                      onClick={() => onDeleteTenant(inq.id)}
                      className="p-1.5 text-rose-500 hover:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-950/40 rounded-lg transition cursor-pointer"
                      title="Elimina Inquilino"
                    >
                      <Trash2 className="w-4 h-4 text-rose-500" />
                    </button>
                  </div>
                </div>

                {/* Storico Completo Contratti e Locazioni (v4.08) */}
                {(() => {
                  const tenantContracts = contratti.filter(c => 
                    (c.inquilinoId && c.inquilinoId === inq.id) || 
                    (c.inquilinoNome && inq.nome && c.inquilinoNome.trim().toLowerCase() === inq.nome.trim().toLowerCase())
                  );
                  if (tenantContracts.length === 0) return null;

                  return (
                    <div className="p-2.5 bg-white/90 dark:bg-slate-900/90 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between text-slate-700 dark:text-slate-300">
                        <span className="text-indigo-700 dark:text-indigo-300 font-bold flex items-center gap-1 text-[11px]">
                          <Calendar className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />
                          <span>Storico Contratti ({tenantContracts.length}):</span>
                        </span>
                      </div>
                      <div className="space-y-1 max-h-36 overflow-y-auto pr-0.5 scrollbar-thin scrollbar-thumb-slate-300 dark:scrollbar-thumb-slate-700">
                        {tenantContracts.map((c) => (
                          <div key={c.id} className="p-1.5 rounded-lg bg-slate-100/80 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800/80 text-[10px] space-y-0.5">
                            <div className="flex items-center justify-between">
                              <span className="font-semibold text-slate-900 dark:text-white flex items-center gap-1">
                                <span className="font-mono text-indigo-700 dark:text-indigo-300 bg-indigo-50/90 dark:bg-indigo-950/80 px-1 py-0.2 rounded border border-indigo-300 dark:border-indigo-800/40">{c.immobile}</span>
                                <span className="truncate max-w-[120px]">{c.tipologia}</span>
                              </span>
                              <span className={`text-[8px] font-bold px-1.5 py-0.2 rounded uppercase ${
                                c.stato === 'attivo' ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30' :
                                c.stato === 'rinnovato' ? 'bg-sky-500/20 text-sky-700 dark:text-sky-300 border border-sky-500/30' : 'bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-500/30'
                              }`}>
                                {c.stato}
                              </span>
                            </div>
                            <div className="flex items-center justify-between text-slate-600 dark:text-slate-400 pt-0.5">
                              <span className="font-mono text-slate-700 dark:text-slate-300">{c.dataInizio} → {c.dataFineIniziale}</span>
                              <strong className="font-mono text-emerald-600 dark:text-emerald-400">€ {c.canoneMensile.toFixed(2)}</strong>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                {/* Recapiti e Residenza */}
                {(inq.telefono || inq.email || inq.residenteIn || inq.citta) && (
                  <div className="text-xs text-slate-600 dark:text-slate-400 space-y-1 p-2.5 bg-white/90 dark:bg-slate-900/90 rounded-xl border border-slate-200 dark:border-slate-850">
                    {inq.telefono && (
                      <div className="flex items-center gap-1.5">
                        <Phone className="w-3 h-3 text-slate-500" />
                        <span>{inq.telefono}</span>
                      </div>
                    )}
                    {inq.email && (
                      <div className="flex items-center gap-1.5">
                        <Mail className="w-3 h-3 text-slate-500" />
                        <span>{inq.email}</span>
                      </div>
                    )}
                    {(inq.residenteIn || inq.citta) && (
                      <div className="text-[11px] text-slate-600 dark:text-slate-400">
                        Residenza: {inq.residenteIn}{inq.residenteIn && inq.citta ? ', ' : ''}{inq.citta}
                      </div>
                    )}
                  </div>
                )}

                {/* Allegati Esclusivi Anagrafica Inquilino (CI, Codice Fiscale - Isolamento Totale) */}
                {inq.allegati && inq.allegati.length > 0 && (
                  <div className="p-2.5 bg-white/90 dark:bg-slate-900/90 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                    <span className="text-slate-700 dark:text-slate-300 text-[11px] flex items-center gap-1.5 font-medium">
                      <Paperclip className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>{inq.allegati.length} doc. anagrafici (CI / CF)</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setViewingAllegati({
                        title: `Documenti Anagrafica: ${inq.nome}`,
                        subtitle: `Documenti d'Identità & Codice Fiscale (Esclusivi Anagrafica Inquilino)`,
                        allegati: inq.allegati || [],
                      })}
                      className="px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:text-slate-900 dark:hover:text-white bg-emerald-50/90 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/80 border border-emerald-300 dark:border-emerald-800/60 rounded-lg transition flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                      <span>Visualizza Doc. Inquilino</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* MODAL ANTEPRIMA ALLEGATI PDF / IMMAGINI */}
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
