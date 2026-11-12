/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { 
  Users, 
  UserPlus, 
  Phone, 
  Mail, 
  Calendar, 
  FileText, 
  CheckCircle2, 
  Clock, 
  Trash2, 
  Edit, 
  Receipt,
  MapPin,
  Paperclip,
  Image as ImageIcon,
  FileSpreadsheet
} from 'lucide-react';
import { ContrattoAllegato, ContrattoFitto, Immobile, Inquilino } from '../../types';
import { ModalViewAllegati } from '../ModalViewAllegati';
import { InfoButton } from '../InfoButton';
import { exportAnagraficaInquiliniContrattiExcel } from '../../utils/exportImport';
import { MenuNuoveAzioni, NuovaAzioneItem } from '../MenuNuoveAzioni';
import { Plus } from 'lucide-react';

interface ViewInquiliniProps {
  inquilini: Inquilino[];
  contratti: ContrattoFitto[];
  immobili: Immobile[];
  onOpenAddTenant: () => void;
  onEditTenant: (inq: Inquilino) => void;
  onDeleteTenant: (id: string) => void;
  onOpenNewContract: () => void;
  onViewTenantExpenses?: (inq: Inquilino) => void;
}

export const ViewInquilini: React.FC<ViewInquiliniProps> = ({
  inquilini,
  contratti,
  immobili,
  onOpenAddTenant,
  onEditTenant,
  onDeleteTenant,
  onOpenNewContract,
  onViewTenantExpenses,
}) => {
  const [viewingAllegati, setViewingAllegati] = useState<{ title: string; subtitle?: string; allegati: ContrattoAllegato[] } | null>(null);

  // Isolamento rigido anagrafica (Requisito 4): visualizza solo conduttori dei contratti di lungo termine
  const conduttoriStandard = inquilini.filter(inq => 
    !inq.id?.startsWith('inq-ospite-') && 
    !inq.id?.startsWith('ospite-') &&
    !(inq.note && inq.note.toLowerCase().includes('ospite breve'))
  );

  const nuoveAzioni: NuovaAzioneItem[] = [
    {
      id: 'nuovo-inquilino',
      label: '+ Nuovo Inquilino',
      description: 'Registra nuovo conduttore in anagrafica',
      icon: <UserPlus className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />,
      onClick: onOpenAddTenant,
    },
    {
      id: 'nuovo-contratto',
      label: '+ Nuovo Contratto',
      description: 'Crea un nuovo contratto di locazione',
      icon: <FileText className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
      onClick: onOpenNewContract,
    },
    {
      isDivider: true,
      label: '',
      onClick: () => {},
    },
    {
      id: 'esporta-excel',
      label: '📥 Esporta Excel',
      description: 'Scarica anagrafica inquilini e contratti (.xlsx)',
      icon: <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
      onClick: () => exportAnagraficaInquiliniContrattiExcel(conduttoriStandard, contratti, immobili, 'xlsx'),
    },
  ];

  return (
    <div className="space-y-6">
      
      {/* Header Sezione */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b-2 border-slate-300 dark:border-[#334155]">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <Users className="w-5 h-5 text-cyan-700 dark:text-[#06b6d4]" />
            <h2 className="text-sm sm:text-base md:text-lg font-black text-slate-900 dark:text-white line-clamp-2 leading-tight">
              Anagrafica Inquilini & Schede Conduttori ({conduttoriStandard.length})
            </h2>
            <InfoButton 
              title="Anagrafica Inquilini"
              text="Dati anagrafici, recapiti, codice fiscale e allegati di identità dei conduttori."
            />
          </div>
        </div>
      </div>

      {/* Grid Schede Inquilini */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {conduttoriStandard.map((inq) => {
          // Ricerca di TUTTI i contratti collegati nel modulo Contratti (v4.08)
          const tenantContracts = contratti.filter(c => 
            (c.inquilinoId && c.inquilinoId === inq.id) || 
            (c.inquilinoNome && inq.nome && c.inquilinoNome.trim().toLowerCase() === inq.nome.trim().toLowerCase())
          );
          const activeContract = tenantContracts.find(c => c.stato !== 'cessato');
          const primaryImmobile = activeContract?.immobile || (tenantContracts.length > 0 ? tenantContracts[0].immobile : inq.immobile);

          const canoneVal = activeContract?.canoneMensile ?? inq.canoneMensile ?? 0;
          const depositoVal = activeContract?.deposito ?? inq.depositoCauzionale ?? 0;
          const personalDocs = inq.allegati || [];

          return (
            <div
              key={inq.id}
              className="p-4 bg-slate-100/90 dark:bg-slate-800/90 border border-slate-300 dark:border-slate-700 rounded-xl space-y-3 hover:border-slate-600 transition shadow-lg flex flex-col justify-between"
            >
              {/* Prima Riga: Nome Completo esteso senza troncamento */}
              <div className="w-full">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white tracking-wide break-words">
                  {inq.nome}
                </h3>
              </div>

              {/* Seconda Riga: Badge e Dati identificativi */}
              <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-300 dark:border-slate-700/50">
                <span className="px-2.5 py-0.5 text-xs font-semibold bg-purple-500/20 text-purple-700 dark:text-purple-300 border border-purple-500/30 rounded-md">
                  {primaryImmobile || 'NESSUN IMMOBILE'}
                </span>
                <span className={`px-2.5 py-0.5 text-xs font-semibold rounded-md border ${
                  activeContract
                    ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                    : tenantContracts.length > 0
                    ? 'bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-500/30'
                    : 'bg-slate-200/60 dark:bg-slate-700/60 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-600'
                }`}>
                  {(activeContract ? 'ATTIVO' : tenantContracts.length > 0 ? 'CESSATO' : 'LIBERO').toUpperCase()}
                </span>
                {inq.codiceFiscale && (
                  <span className="text-xs font-mono text-slate-600 dark:text-slate-400 bg-white/60 dark:bg-slate-900/60 px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700">
                    {inq.codiceFiscale}
                  </span>
                )}
              </div>

              {/* RIGA 2 (Dati Economici / Sintesi Orizzontale Fluida) */}
              <div className="text-xs text-slate-700 dark:text-slate-300 font-mono flex items-center justify-between gap-2 flex-wrap py-2 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-2 flex-wrap">
                  <span>
                    Canone: <strong className="text-emerald-600 dark:text-emerald-400">€ {canoneVal.toFixed(2)}</strong>
                  </span>
                  <span className="text-slate-600">•</span>
                  <span>
                    Deposito: <strong className="text-cyan-700 dark:text-cyan-300">€ {depositoVal.toFixed(2)}</strong>
                  </span>
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-400 truncate max-w-[170px]">
                  {inq.codiceFiscale ? `C.F.: ${inq.codiceFiscale}` : (inq.telefono || inq.email || '')}
                </div>
              </div>

              {/* Documenti anagrafici se presenti */}
              {personalDocs.length > 0 && (
                <div className="flex items-center justify-between text-[11px] px-1 text-slate-600 dark:text-slate-400">
                  <span className="flex items-center gap-1">
                    <Paperclip className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />
                    <span>{personalDocs.length} documenti anagrafici</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setViewingAllegati({
                      title: `Documenti Identità: ${inq.nome}`,
                      subtitle: `${personalDocs.length} documenti personali`,
                      allegati: personalDocs,
                    })}
                    className="text-cyan-600 dark:text-cyan-400 hover:text-cyan-800 dark:hover:text-cyan-300 font-bold transition cursor-pointer"
                  >
                    Visualizza
                  </button>
                </div>
              )}

              {/* RIGA 3 (Pulsanti d'Azione/Comandi su unica linea orizzontale) */}
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                {onViewTenantExpenses ? (
                  <button
                    type="button"
                    onClick={() => onViewTenantExpenses(inq)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-indigo-50/90 dark:bg-indigo-950/80 hover:bg-indigo-100 dark:hover:bg-indigo-900 text-indigo-700 dark:text-indigo-300 hover:text-slate-900 dark:hover:text-white border border-indigo-300 dark:border-indigo-700/60 text-xs font-bold transition active:scale-95 cursor-pointer"
                    title="Visualizza tutte le spese relative a questo conduttore"
                  >
                    <Receipt className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>Vedi Spese</span>
                  </button>
                ) : (
                  <div />
                )}

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onEditTenant(inq)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-900 dark:text-white font-bold text-xs border-2 border-slate-300 dark:border-[#334155] hover:border-cyan-400 transition cursor-pointer active:scale-95 shadow-sm"
                    title="Modifica Inquilino / Contratto"
                  >
                    <Edit className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                    <span>Modifica</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteTenant(inq.id)}
                    className="p-1.5 text-rose-500 hover:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-950/40 rounded-xl border border-rose-300 dark:border-rose-900/40 transition cursor-pointer"
                    title="Elimina Inquilino"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal View Allegati Inquilino */}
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
