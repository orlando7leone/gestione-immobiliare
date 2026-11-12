/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef, useState } from 'react';
import { 
  Wrench, 
  Plus, 
  Euro, 
  Calendar, 
  Check, 
  X, 
  Trash2, 
  Edit, 
  AlertCircle, 
  Building2, 
  Upload, 
  FileText, 
  Image as ImageIcon, 
  Eye, 
  Download,
  Paperclip,
  Camera,
  User
} from 'lucide-react';
import { ContrattoAllegato, Immobile, Inquilino, SpesaManutenzione, MacroInterventoManutenzione, CausaGuastoManutenzione } from '../../types';
import { processFileForIndexedDB } from '../../utils/imageCompression';
import { downloadAttachmentFile } from '../../utils/indexedDBStorage';
import { ModalViewAllegati } from '../ModalViewAllegati';
import { InfoButton } from '../InfoButton';
import { ModalManutenzione } from '../ModalManutenzione';
import { showToast } from '../ToastNotification';

interface ViewManutenzioniProps {
  manutenzioni: SpesaManutenzione[];
  immobili: Immobile[];
  inquilini?: Inquilino[];
  selectedImmobile?: string;
  onSaveManutenzione: (m: SpesaManutenzione) => void;
  onDeleteManutenzione: (id: string) => void;
}

const getSuggestedAssignment = (
  macro: MacroInterventoManutenzione,
  causa: CausaGuastoManutenzione
): 'inquilino' | 'proprietario' | 'ripartito' => {
  if (macro === 'servizi_consumo') return 'ripartito';
  if (macro === 'condominio') return 'inquilino';
  if (causa === 'danno_accidentale') return 'inquilino';
  if (macro === 'ordinaria' && causa === 'normale_usura') return 'inquilino';
  if (macro === 'straordinaria' || causa === 'rottura_improvvisa') return 'proprietario';
  if (causa === 'controllo_periodico') return 'inquilino';
  return 'proprietario';
};

export const ViewManutenzioni: React.FC<ViewManutenzioniProps> = ({
  manutenzioni,
  immobili,
  inquilini = [],
  selectedImmobile,
  onSaveManutenzione,
  onDeleteManutenzione,
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingManut, setEditingManut] = useState<SpesaManutenzione | null>(null);
  const [anteprimaAllegato, setAnteprimaAllegato] = useState<ContrattoAllegato | null>(null);
  const [viewingAllegati, setViewingAllegati] = useState<{ title: string; subtitle?: string; allegati: ContrattoAllegato[] } | null>(null);

  const handleOpenEdit = (m: SpesaManutenzione) => {
    setEditingManut(m);
    setIsModalOpen(true);
  };

  const totaleSpeseManutenzione = manutenzioni.reduce((sum, m) => sum + m.importo, 0);

  return (
    <div className="space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <Wrench className="w-5 h-5 text-rose-600 dark:text-rose-400" />
            <h2 className="text-sm sm:text-base md:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2 flex-wrap line-clamp-2 leading-tight">
              <span>Spese Manutenzione</span>
              <InfoButton 
                title="Spese Manutenzione"
                text="Modulo guidato a 3 livelli (Macro-Intervento, Causa Guasto, Competenza Spesa) con gestione multi-allegati."
              />
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="px-3.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs">
            <span className="text-slate-600 dark:text-slate-400 mr-2">Totale Registrato:</span>
            <strong className="text-slate-900 dark:text-white font-mono font-bold">€ {totaleSpeseManutenzione.toFixed(2)}</strong>
          </div>
        </div>
      </div>

      {/* Cards List */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {manutenzioni.map((m) => (
          <div
            key={m.id}
            className="p-4 rounded-2xl bg-slate-100 dark:bg-[#1e293b] border-2 border-slate-300 dark:border-[#334155] shadow-lg flex flex-col justify-between space-y-3 hover:border-cyan-500/60 transition"
          >
            {/* RIGA 1: [Icona] + Titolo + [Badge Immobile] + [Badge Tipo] */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="p-1.5 rounded-xl bg-rose-50/90 dark:bg-rose-950/80 text-rose-600 dark:text-rose-400 border border-rose-300 dark:border-rose-700/50 flex-shrink-0">
                  <Wrench className="w-4 h-4" />
                </div>
                <h4 className="font-bold text-sm text-slate-900 dark:text-white truncate" title={m.descrizione}>
                  {m.descrizione}
                </h4>
              </div>

              <div className="flex items-center gap-1.5 flex-shrink-0">
                <span className="font-mono font-bold text-[10px] text-indigo-700 dark:text-indigo-300 bg-indigo-50/90 dark:bg-indigo-950/80 px-2 py-0.5 rounded-lg border border-indigo-300 dark:border-indigo-700/50">
                  {m.immobile}
                </span>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                  m.tipoIntervento === 'urgente'
                    ? 'bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-500/30'
                    : m.tipoIntervento === 'straordinaria'
                    ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-500/30'
                    : 'bg-sky-500/20 text-sky-700 dark:text-sky-300 border-sky-500/30'
                }`}>
                  {m.tipoIntervento.toUpperCase()}
                </span>
              </div>
            </div>

            {/* RIGA 2 (Dati Economici / Sintesi Orizzontale Fluida) */}
            <div className="text-xs text-slate-700 dark:text-slate-300 font-mono flex items-center justify-between gap-2 flex-wrap py-2 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2 flex-wrap">
                <span>
                  Importo: <strong className="text-emerald-600 dark:text-emerald-400 font-black">€ {m.importo.toFixed(2)}</strong>
                </span>
                <span className="text-slate-600">•</span>
                <span>
                  Data: <strong className="text-slate-900 dark:text-white">{m.data}</strong>
                </span>
                <span className="text-slate-600">•</span>
                <span>
                  Carico: <strong className="text-indigo-700 dark:text-indigo-300 capitalize">{m.aCaricoDi}</strong>
                </span>
                {m.fornitore && (
                  <>
                    <span className="text-slate-600">•</span>
                    <span className="truncate max-w-[150px]">
                      Ditta: <strong className="text-slate-800 dark:text-slate-200">{m.fornitore}</strong>
                    </span>
                  </>
                )}
              </div>

              {m.inquilinoNome && (
                <span className="text-[10px] text-indigo-700 dark:text-indigo-300 bg-indigo-50/90 dark:bg-indigo-950/60 px-1.5 py-0.5 rounded border border-indigo-300 dark:border-indigo-800/40 font-mono">
                  👤 {m.inquilinoNome}
                </span>
              )}
            </div>

            {/* RIGA 3 (Pulsanti d'Azione/Comandi su unica linea orizzontale) */}
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <div>
                {m.allegati && m.allegati.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setViewingAllegati({
                      title: `Intervento ${m.numeroIntervento}`,
                      subtitle: `${m.descrizione} • ${m.immobile} (${m.fornitore || 'Ditta'})`,
                      allegati: m.allegati!
                    })}
                    className="inline-flex items-center gap-1 text-[11px] font-mono text-cyan-600 dark:text-cyan-400 hover:text-cyan-800 dark:hover:text-cyan-300 bg-white dark:bg-slate-900 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-800 transition cursor-pointer"
                  >
                    <Paperclip className="w-3 h-3 text-cyan-600 dark:text-cyan-400" />
                    <span>{m.allegati.length} doc</span>
                  </button>
                ) : (
                  <span className="text-[11px] text-slate-500 font-mono">
                    {m.numeroIntervento}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleOpenEdit(m)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-850 text-slate-900 dark:text-white font-bold text-xs border-2 border-slate-300 dark:border-[#334155] hover:border-cyan-400 transition cursor-pointer active:scale-95 shadow-sm"
                  title="Modifica Intervento"
                >
                  <Edit className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                  <span>✏️ Modifica</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteManutenzione(m.id)}
                  className="p-1.5 rounded-xl bg-rose-50/90 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 hover:text-slate-900 dark:hover:text-white border-2 border-rose-300 dark:border-rose-900/60 transition cursor-pointer active:scale-95"
                  title="Elimina Intervento"
                >
                  <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Modal Aggiungi / Modifica Intervento */}
      <ModalManutenzione
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingManut(null);
        }}
        onSave={(payload) => {
          onSaveManutenzione(payload);
          setIsModalOpen(false);
          setEditingManut(null);
        }}
        editingManut={editingManut}
        immobili={immobili}
        inquilini={inquilini}
        selectedImmobile={selectedImmobile}
        totalManutenzioniCount={manutenzioni.length}
      />

      {/* Modal Anteprima Allegato */}
      {anteprimaAllegato && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/90 p-4">
          <div className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 flex flex-col max-h-[85vh]">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <span className="font-bold text-slate-900 dark:text-white text-sm truncate">{anteprimaAllegato.nome}</span>
              <div className="flex items-center gap-2">
                {anteprimaAllegato.dataUrl && (
                  <a
                    href={anteprimaAllegato.dataUrl}
                    download={anteprimaAllegato.nome}
                    className="p-1.5 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800 rounded-lg transition"
                    title="Scarica File"
                  >
                    <Download className="w-4 h-4" />
                  </a>
                )}
                <button
                  onClick={() => setAnteprimaAllegato(null)}
                  className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg transition"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto p-4 flex items-center justify-center min-h-[300px]">
              {anteprimaAllegato.tipo === 'image' && anteprimaAllegato.dataUrl ? (
                <img src={anteprimaAllegato.dataUrl} alt={anteprimaAllegato.nome} className="max-w-full max-h-[60vh] object-contain rounded-xl" />
              ) : (
                <iframe src={anteprimaAllegato.dataUrl} className="w-full h-[60vh] rounded-xl" title={anteprimaAllegato.nome} />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Visualizzazione Allegati Intervento (Punto 5) */}
      {viewingAllegati && (
        <ModalViewAllegati
          isOpen={!!viewingAllegati}
          onClose={() => setViewingAllegati(null)}
          title={viewingAllegati.title}
          subtitle={viewingAllegati.subtitle}
          allegati={viewingAllegati.allegati}
        />
      )}

    </div>
  );
};
