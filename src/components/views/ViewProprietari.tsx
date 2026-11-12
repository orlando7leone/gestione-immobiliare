/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { 
  UserCheck, 
  User,
  Plus, 
  Phone, 
  Mail, 
  CreditCard, 
  Building2, 
  Edit, 
  Trash2, 
  MapPin, 
  Paperclip, 
} from 'lucide-react';
import { ContrattoAllegato, Immobile, Proprietario } from '../../types';
import { ModalViewAllegati } from '../ModalViewAllegati';
import { InfoButton } from '../InfoButton';
import { ModalProprietario } from '../ModalProprietario';

interface ViewProprietariProps {
  proprietari: Proprietario[];
  immobili: Immobile[];
  onSaveProprietario: (prop: Proprietario) => void;
  onDeleteProprietario: (id: string) => void;
}

export const ViewProprietari: React.FC<ViewProprietariProps> = ({
  proprietari,
  immobili,
  onSaveProprietario,
  onDeleteProprietario,
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProp, setEditingProp] = useState<Proprietario | null>(null);
  const [viewingAllegati, setViewingAllegati] = useState<{ title: string; subtitle?: string; allegati: ContrattoAllegato[] } | null>(null);

  const handleOpenAdd = () => {
    setEditingProp(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (p: Proprietario) => {
    setEditingProp(p);
    setIsModalOpen(true);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b-2 border-slate-300 dark:border-[#334155]">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <UserCheck className="w-5 h-5 text-cyan-700 dark:text-[#06b6d4]" />
            <h2 className="text-sm sm:text-base md:text-lg font-black text-slate-900 dark:text-white line-clamp-2 leading-tight">
              Anagrafica Proprietari & Locatori ({proprietari.length})
            </h2>
            <InfoButton 
              title="Anagrafica Proprietari & Locatori"
              text="Gestione anagrafica, residenza, coordinate bancarie e documenti di identità / visure dei locatori."
            />
          </div>
        </div>
      </div>

      {/* Grid Schede Proprietari (Compattata a 3 Righe) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {proprietari.map((prop) => (
          <div
            key={prop.id}
            className="p-4 bg-slate-100/90 dark:bg-slate-800/90 border border-slate-300 dark:border-slate-700 rounded-xl space-y-3 hover:border-slate-600 transition shadow-lg flex flex-col justify-between"
          >
            {/* Prima Riga: Nome Completo esteso senza troncamento */}
            <div className="w-full">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white tracking-wide break-words">
                {prop.nome}
              </h3>
            </div>

            {/* Seconda Riga: Badge e Dati identificativi */}
            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-300 dark:border-slate-700/50">
              <span className="px-2.5 py-0.5 text-xs font-semibold bg-purple-500/20 text-purple-700 dark:text-purple-300 border border-purple-500/30 rounded-md">
                {prop.immobiliAssegnati && prop.immobiliAssegnati.length > 0 
                  ? prop.immobiliAssegnati.join(', ') 
                  : 'NESSUN IMMOBILE'}
              </span>
              <span className="px-2.5 py-0.5 text-xs font-semibold bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 rounded-md">
                PROPRIETARIO
              </span>
              {prop.codiceFiscale && (
                <span className="text-xs font-mono text-slate-600 dark:text-slate-400 bg-white/60 dark:bg-slate-900/60 px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700">
                  {prop.codiceFiscale}
                </span>
              )}
            </div>

            {/* RIGA 2 (Dati Anagrafici / Sintesi Orizzontale Fluida) */}
            <div className="text-xs text-slate-700 dark:text-slate-300 font-mono flex items-center justify-between gap-2 flex-wrap py-2 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2 flex-wrap">
                {prop.telefono && (
                  <span>
                    Tel: <strong className="text-slate-900 dark:text-white">{prop.telefono}</strong>
                  </span>
                )}
                {prop.telefono && prop.email && <span className="text-slate-600">•</span>}
                {prop.email && (
                  <span className="truncate max-w-[170px]">
                    Email: <strong className="text-slate-900 dark:text-white">{prop.email}</strong>
                  </span>
                )}
                {prop.iban && (
                  <>
                    <span className="text-slate-600">•</span>
                    <span>
                      IBAN: <strong className="text-amber-600 dark:text-amber-400 font-mono text-[10px]">{prop.iban}</strong>
                    </span>
                  </>
                )}
              </div>

              {prop.immobiliAssegnati && prop.immobiliAssegnati.length > 0 && (
                <div className="flex items-center gap-1">
                  {prop.immobiliAssegnati.map(cod => (
                    <span key={cod} className="text-[10px] font-mono font-bold px-1.5 py-0.2 rounded bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border border-indigo-300 dark:border-indigo-800/40">
                      {cod}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* RIGA 3 (Pulsanti d'Azione/Comandi su unica linea orizzontale) */}
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <div>
                {prop.allegati && prop.allegati.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setViewingAllegati({
                      title: `Documenti: ${prop.nome}`,
                      subtitle: `${prop.allegati?.length || 0} documenti/visure del proprietario`,
                      allegati: prop.allegati || [],
                    })}
                    className="inline-flex items-center gap-1 text-[11px] font-mono text-cyan-600 dark:text-cyan-400 hover:text-cyan-800 dark:hover:text-cyan-300 bg-white dark:bg-slate-900 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-800 transition cursor-pointer"
                  >
                    <Paperclip className="w-3 h-3 text-cyan-600 dark:text-cyan-400" />
                    <span>{prop.allegati.length} doc</span>
                  </button>
                ) : (
                  <span className="text-[11px] text-slate-500 font-mono">
                    {prop.citta || 'Nessun doc'}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleOpenEdit(prop)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-850 text-slate-900 dark:text-white font-bold text-xs border-2 border-slate-300 dark:border-[#334155] hover:border-cyan-400 transition cursor-pointer active:scale-95 shadow-sm"
                  title="Modifica Proprietario"
                >
                  <Edit className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                  <span>✏️ Modifica</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteProprietario(prop.id)}
                  className="p-1.5 rounded-xl bg-rose-50/90 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 hover:text-slate-900 dark:hover:text-white border-2 border-rose-300 dark:border-rose-900/60 transition cursor-pointer active:scale-95"
                  title="Elimina Proprietario"
                >
                  <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Modal Proprietario */}
      <ModalProprietario
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingProp(null);
        }}
        onSave={onSaveProprietario}
        editingProprietario={editingProp}
        immobili={immobili}
      />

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
