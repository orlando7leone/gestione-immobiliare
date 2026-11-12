/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { 
  Receipt, 
  Plus, 
  Zap, 
  Droplets, 
  Flame, 
  Trash2, 
  FileSpreadsheet, 
  CheckCircle2, 
  Clock, 
  Info, 
  Edit, 
  HelpCircle,
  Check,
  Building,
  Paperclip,
  User,
  Gauge,
  Camera, 
  X,
  Upload
} from 'lucide-react';
import { Immobile, Inquilino, RipartizioneDettaglio, SpesaBolletta, ContrattoAllegato } from '../types';
import { matchesImmobile } from '../utils/dateCalculations';
import { calcolaRipartizioneBolletta } from '../utils/ripartizione';
import { ModalViewAllegati } from './ModalViewAllegati';
import { exportRegistroSpeseFilteredExcel } from '../utils/exportImport';

interface TabellaSpeseProps {
  selectedImmobile: string;
  immobili: Immobile[];
  inquilini: Inquilino[];
  spese: SpesaBolletta[];
  onOpenAddExpenseModal: () => void;
  onOpenTabSpeseEditor: () => void;
  onEditExpense: (spesa: SpesaBolletta) => void;
  onDeleteExpense: (id: string) => void;
  onTogglePayment: (id: string) => void;
}

export const TabellaSpese: React.FC<TabellaSpeseProps> = ({
  selectedImmobile,
  immobili,
  inquilini,
  spese,
  onOpenAddExpenseModal,
  onOpenTabSpeseEditor,
  onEditExpense,
  onDeleteExpense,
  onTogglePayment,
}) => {
  const [detailModalItem, setDetailModalItem] = useState<RipartizioneDettaglio | null>(null);
  const [viewingAllegati, setViewingAllegati] = useState<{ title: string; subtitle?: string; allegati: ContrattoAllegato[] } | null>(null);
  const [viewingLettureModal, setViewingLettureModal] = useState<SpesaBolletta | null>(null);

  const handleUploadPdfForSpesa = (s: SpesaBolletta, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target?.result as string;
      const newAllegato: ContrattoAllegato = {
        id: `att-${Date.now()}`,
        nome: file.name,
        tipo: file.type.includes('pdf') ? 'pdf' : 'image',
        dimensione: `${(file.size / 1024).toFixed(1)} KB`,
        dataCaricamento: new Date().toLocaleDateString('it-IT'),
        dataUrl: base64,
      };

      const updated: SpesaBolletta = {
        ...s,
        allegati: [...(s.allegati || []), newAllegato],
      };
      onEditExpense(updated);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const isAll = selectedImmobile === 'TUTTI';

  // FILTRAGGIO RIGOROSO NORMALIZZATO: mostra ESCLUSIVAMENTE le bollette collegate a quell'immobile
  const filteredSpese = isAll
    ? spese
    : spese.filter(s => matchesImmobile(s.immobile, selectedImmobile));

  // Ricalcolo in tempo reale delle quote su base immobile selezionato
  const calcoli: RipartizioneDettaglio[] = filteredSpese.map(s => 
    calcolaRipartizioneBolletta(s, immobili, inquilini)
  );

  const totaleBollette = filteredSpese.reduce((sum, s) => sum + s.importoTotale, 0);
  const totaleQuotaInquilini = calcoli.reduce((sum, c) => sum + c.importoInquilino, 0);
  const totaleQuotaProprietario = calcoli.reduce((sum, c) => sum + c.importoProprietario, 0);

  const getUtenzaIcon = (tipo: string) => {
    switch (tipo.toUpperCase()) {
      case 'LUCE':
        return <Zap className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />;
      case 'ACQUA':
        return <Droplets className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />;
      case 'GAS':
        return <Flame className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />;
      case 'TARI':
        return <Trash2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />;
      case 'CONDOMINIO':
        return <Building className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />;
      default:
        return <Receipt className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />;
    }
  };

  return (
    <div className="bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-xl flex flex-col h-full">
      {/* Header & KPI Summary */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <Receipt className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <h3 className="font-bold text-base text-slate-900 dark:text-white">
              Stato Attuale Spese, Utenze & Quote Conduttori
            </h3>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 font-mono font-semibold border border-slate-300 dark:border-slate-700">
              {filteredSpese.length} bollette
            </span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            {isAll 
              ? 'Tutte le bollette del portafoglio associate al rispettivo conduttore' 
              : `Bollette e ripartizioni collegate a: `}
            {!isAll && (
              <span className="font-semibold text-indigo-700 dark:text-indigo-300 font-mono">
                {selectedImmobile}
              </span>
            )}
          </p>
        </div>

        {/* Pulsanti Azione */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => exportRegistroSpeseFilteredExcel(spese, immobili, inquilini, { immobile: isAll ? undefined : selectedImmobile }, 'xlsx')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50/90 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-300 dark:border-emerald-800/50 rounded-xl transition shadow-sm active:scale-95 cursor-pointer"
            title={`Esporta bollette in formato Excel (.xlsx) per ${isAll ? 'tutti gli immobili' : selectedImmobile}`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Esporta Excel (.xlsx)</span>
          </button>

          <button
            onClick={onOpenTabSpeseEditor}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-750 border border-slate-300 dark:border-slate-700 rounded-xl transition"
            title="Apri editor interattivo TAB_SPESE"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Editor TAB_SPESE</span>
          </button>
          <button
            onClick={onOpenAddExpenseModal}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 rounded-xl shadow-md shadow-indigo-600/25 transition active:scale-95 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Nuova Bolletta</span>
          </button>
        </div>
      </div>

      {/* KPI Cards: Ricalcolo in tempo reale per l'immobile selezionato */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 my-4">
        {/* Totale Bollette */}
        <div className="p-3.5 rounded-2xl bg-slate-100/80 dark:bg-slate-850/80 border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-600 dark:text-slate-400 font-medium">Totale Fatture Spese</span>
            <Receipt className="w-4 h-4 text-slate-500" />
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-xl font-bold font-mono text-slate-900 dark:text-white">
              € {totaleBollette.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
          <span className="text-[11px] text-slate-500">
            {isAll ? 'Tutti gli immobili' : `100% fatture ${selectedImmobile}`}
          </span>
        </div>

        {/* Quota Inquilini */}
        <div className="p-3.5 rounded-2xl bg-indigo-50/90 dark:bg-indigo-950/40 border border-indigo-300 dark:border-indigo-800/40">
          <div className="flex items-center justify-between">
            <span className="text-xs text-indigo-700 dark:text-indigo-300 font-medium">Quota Conduttori / Inquilini</span>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 font-bold">
              {totaleBollette > 0 ? ((totaleQuotaInquilini / totaleBollette) * 100).toFixed(1) : 0}%
            </span>
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-xl font-bold font-mono text-indigo-700 dark:text-indigo-300">
              € {totaleQuotaInquilini.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
          <span className="text-[11px] text-indigo-600 dark:text-indigo-400/80">
            Addebitato ai conduttori residenti
          </span>
        </div>

        {/* Quota Proprietario */}
        <div className="p-3.5 rounded-2xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800/40">
          <div className="flex items-center justify-between">
            <span className="text-xs text-amber-700 dark:text-amber-300 font-medium">Quota Proprietario</span>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-700 dark:text-amber-300 font-bold">
              {totaleBollette > 0 ? ((totaleQuotaProprietario / totaleBollette) * 100).toFixed(1) : 0}%
            </span>
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-xl font-bold font-mono text-amber-700 dark:text-amber-300">
              € {totaleQuotaProprietario.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
          <span className="text-[11px] text-amber-600 dark:text-amber-400/80">
            Periodi sfitti & quote a carico proprietario
          </span>
        </div>
      </div>

      {/* Griglia Tabellare Bollette con Nome Conduttore Associato ad Ogni Riga */}
      <div className="flex-1 overflow-x-auto overflow-y-auto max-h-[520px] border border-slate-200 dark:border-slate-800 rounded-2xl scrollbar-thin scrollbar-thumb-slate-300 dark:scrollbar-thumb-slate-700">
        <table className="w-full text-left text-xs border-collapse">
          <thead className="bg-slate-100/90 dark:bg-slate-950/90 sticky top-0 z-10 text-slate-600 dark:text-slate-400 font-semibold border-b border-slate-200 dark:border-slate-800">
            <tr>
              <th className="py-3 px-3">N° Bolletta / Fornitore</th>
              <th className="py-3 px-3">Conduttore / Inquilino</th>
              <th className="py-3 px-3">Immobile</th>
              <th className="py-3 px-3">Dettaglio Utenza</th>
              <th className="py-3 px-3">Periodo</th>
              <th className="py-3 px-3 text-center">Giorni</th>
              <th className="py-3 px-3 text-right">Totale Fattura</th>
              <th className="py-3 px-3 text-right text-indigo-700 dark:text-indigo-300">Quota Inquilino</th>
              <th className="py-3 px-3 text-right text-amber-700 dark:text-amber-300">Quota Proprietario</th>
              <th className="py-3 px-3 text-center">Stato</th>
              <th className="py-3 px-3 text-center">Azioni</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-850">
            {calcoli.length === 0 ? (
              <tr>
                <td colSpan={11} className="py-12 text-center text-slate-500">
                  <Receipt className="w-8 h-8 mx-auto mb-2 opacity-40" />
                  Nessuna bolletta registrata per {selectedImmobile}.
                </td>
              </tr>
            ) : (
              calcoli.map((c) => {
                const s = c.bolletta;

                // Determinazione chiara ed esplicita del nome e cognome dell'inquilino / utente (risolto per ID)
                const inqObj = (s.inquilinoId || s.tenant_id) 
                  ? inquilini.find(i => i.id === (s.inquilinoId || s.tenant_id)) 
                  : undefined;
                const inquilinoNomeAssegnato = 
                  inqObj?.nome ||
                  s.inquilinoNome?.trim() ||
                  (c.dettagliInquilini.length > 0 ? c.dettagliInquilini.map(d => {
                    const dInq = d.inquilinoId ? inquilini.find(i => i.id === d.inquilinoId) : undefined;
                    return dInq?.nome || d.inquilinoNome;
                  }).join(', ') : '') ||
                  inquilini.find(i => matchesImmobile(i.immobile, s.immobile) && i.attivo)?.nome ||
                  '';

                const hasLetture = !!(
                  s.lettureFasce && (
                    s.lettureFasce.inizialeA1?.valore !== undefined ||
                    s.lettureFasce.finaleA1?.valore !== undefined ||
                    s.lettureFasce.inizialeA1?.fotoUrl ||
                    s.lettureFasce.finaleA1?.fotoUrl
                  )
                );

                return (
                  <tr key={s.id} className="hover:bg-slate-100/60 dark:hover:bg-slate-850/60 transition-colors">
                    
                    {/* N° Bolletta */}
                    <td className="py-3 px-3">
                      <div className="font-bold text-slate-900 dark:text-white font-mono">
                        {s.numeroBolletta}
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-400 truncate max-w-[130px]" title={s.fornitore}>
                        {s.fornitore}
                      </div>
                      
                      <div className="flex items-center gap-1 flex-wrap mt-1">
                        {s.allegati && s.allegati.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setViewingAllegati({
                              title: `Bolletta ${s.numeroBolletta}`,
                              subtitle: `${s.fornitore} • ${s.tipoUtenza} (${s.immobile})`,
                              allegati: s.allegati!
                            })}
                            className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-50/90 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 border border-indigo-300 dark:border-indigo-800/60 hover:bg-indigo-100 dark:hover:bg-indigo-900 transition"
                            title="Visualizza allegati bolletta"
                          >
                            <Paperclip className="w-2.5 h-2.5 text-sky-600 dark:text-sky-400" />
                            <span>{s.allegati.length}</span>
                          </button>
                        )}

                        {hasLetture && (
                          <button
                            type="button"
                            onClick={() => setViewingLettureModal(s)}
                            className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-sky-50/90 dark:bg-sky-950/80 text-sky-700 dark:text-sky-300 border border-sky-300 dark:border-sky-800/60 hover:bg-sky-100 dark:hover:bg-sky-900 transition"
                            title="Visualizza letture contatore fasce A1, A2, A3 e foto"
                          >
                            <Gauge className="w-2.5 h-2.5 text-sky-600 dark:text-sky-400" />
                            <span>A1-A3</span>
                          </button>
                        )}
                      </div>
                    </td>

                    {/* NOME E COGNOME DELL'INQUILINO / UTENTE (RICHIESTO AL PUNTO FOTO_6) */}
                    <td className="py-3 px-3">
                      {inquilinoNomeAssegnato ? (
                        <div>
                          <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                            <User className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 flex-shrink-0" />
                            <span className="truncate max-w-[140px]" title={inquilinoNomeAssegnato}>
                              {inquilinoNomeAssegnato}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-600 dark:text-slate-400 mt-0.5">
                            Quota: <strong className="text-indigo-700 dark:text-indigo-300 font-mono">€ {c.importoInquilino.toFixed(2)}</strong>
                          </div>
                        </div>
                      ) : (
                        <span className="text-[10px] font-medium text-slate-500 italic bg-slate-100/60 dark:bg-slate-800/60 px-2 py-0.5 rounded-md border border-slate-300 dark:border-slate-750">
                          Sfitto (Proprietario)
                        </span>
                      )}
                    </td>

                    {/* Immobile */}
                    <td className="py-3 px-3">
                      <span className="px-2 py-1 rounded-lg bg-indigo-50/90 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 font-semibold font-mono text-[11px] border border-indigo-300 dark:border-indigo-800/40">
                        {s.immobile}
                      </span>
                    </td>

                    {/* Dettaglio Utenza (Luce, Acqua, Tari, Gas) */}
                    <td className="py-3 px-3">
                      <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-semibold text-[11px]">
                        {getUtenzaIcon(s.tipoUtenza)}
                        {s.tipoUtenza}
                      </span>
                    </td>

                    {/* Periodo DD/MM/YYYY */}
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="font-mono text-slate-800 dark:text-slate-200">
                        {s.periodoDa} - {s.periodoA}
                      </div>
                      {s.emessa && (
                        <div className="text-[10px] text-amber-700 dark:text-amber-300 font-mono font-medium flex items-center gap-1">
                          <span>Emessa:</span>
                          <strong>{s.emessa}</strong>
                        </div>
                      )}
                      {s.dataScadenza && (
                        <div className="text-[10px] text-slate-500">
                          Scad: {s.dataScadenza}
                        </div>
                      )}
                    </td>

                    {/* Giorni Overlap */}
                    <td className="py-3 px-3 text-center">
                      <div className="inline-flex items-center gap-1 text-[11px] font-mono">
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300" title="Giorni totali">
                          {c.ggTotali}g
                        </span>
                        <span className="text-slate-600">/</span>
                        <span className="px-1.5 py-0.5 rounded bg-indigo-50/90 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-bold" title="Giorni fitto">
                          {c.ggFitto}f
                        </span>
                      </div>
                    </td>

                    {/* Importo Totale */}
                    <td className="py-3 px-3 text-right font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap">
                      € {s.importoTotale.toFixed(2)}
                    </td>

                    {/* Quota Addebitata Inquilino */}
                    <td className="py-3 px-3 text-right font-mono font-bold text-indigo-700 dark:text-indigo-300 whitespace-nowrap">
                      € {c.importoInquilino.toFixed(2)}
                    </td>

                    {/* Quota Proprietario */}
                    <td className="py-3 px-3 text-right font-mono font-bold text-amber-700 dark:text-amber-300 whitespace-nowrap">
                      € {c.importoProprietario.toFixed(2)}
                    </td>

                    {/* Stato Pagamento: Pagata / In Sospeso */}
                    <td className="py-3 px-3 text-center whitespace-nowrap">
                      <button
                        onClick={() => onTogglePayment(s.id)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold transition shadow-sm ${
                          s.pagata
                            ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/30'
                            : 'bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-500/30 hover:bg-rose-500/30'
                        }`}
                        title="Clicca per invertire stato pagamento (Pagata/In Sospeso)"
                      >
                        {s.pagata ? <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" /> : <Clock className="w-3 h-3 text-rose-600 dark:text-rose-400" />}
                        <span>{s.pagata ? 'Pagata' : 'In Sospeso'}</span>
                      </button>
                    </td>

                    {/* Colonna Azioni: 1. Allega/Vedi PDF, 2. Modifica, 3. Elimina */}
                    <td className="py-3 px-3 text-center whitespace-nowrap">
                      <div className="flex items-center justify-center gap-1.5">
                        {/* 1. Allega PDF / Vedi PDF */}
                        {s.allegati && s.allegati.length > 0 ? (
                          <button
                            type="button"
                            onClick={() => setViewingAllegati({
                              title: `Allegati Bolletta n°${s.numeroBolletta} - ${s.fornitore}`,
                              subtitle: `${s.immobile} • ${s.tipoUtenza}`,
                              allegati: s.allegati || []
                            })}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30 rounded-lg text-xs font-semibold transition cursor-pointer"
                            title="📎 Vedi PDF allegato alla spesa"
                          >
                            <Paperclip className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                            <span>Vedi PDF ({s.allegati.length})</span>
                          </button>
                        ) : (
                          <label
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-medium transition cursor-pointer"
                            title="📤 Allega documento o fattura PDF"
                          >
                            <Upload className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            <span>Allega PDF</span>
                            <input
                              type="file"
                              accept="application/pdf,image/*"
                              onChange={(e) => handleUploadPdfForSpesa(s, e)}
                              className="hidden"
                            />
                          </label>
                        )}

                        {/* 2. Modifica Ampia e Visibile */}
                        <button
                          type="button"
                          onClick={() => onEditExpense(s)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-900 dark:text-white font-bold text-xs border-2 border-slate-300 dark:border-[#334155] hover:border-cyan-400 transition cursor-pointer active:scale-95 shadow-sm"
                          title="✏️ Modifica completa bolletta"
                        >
                          <Edit className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                          <span>Modifica</span>
                        </button>

                        {/* 3. Elimina */}
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`Sei sicuro di voler eliminare definitivamente la spesa n°${s.numeroBolletta} (${s.fornitore}) dall'immobile ${s.immobile}?`)) {
                              onDeleteExpense(s.id);
                            }
                          }}
                          className="p-1.5 text-rose-500 hover:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-950/40 rounded-lg transition cursor-pointer"
                          title="🗑️ Elimina bolletta dal registro"
                        >
                          <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Modal Dettaglio Calcolo Ripartizione */}
      {detailModalItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-750 p-6 shadow-2xl text-slate-900 dark:text-slate-100">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Receipt className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                <h4 className="font-bold text-base text-slate-900 dark:text-white">
                  Dettaglio Ripartizione: {detailModalItem.bolletta.numeroBolletta}
                </h4>
              </div>
              <button
                onClick={() => setDetailModalItem(null)}
                className="text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white p-1 rounded-lg"
              >
                ✕
              </button>
            </div>

            <div className="mt-4 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3 bg-slate-100 dark:bg-slate-950 p-3 rounded-xl border border-slate-200 dark:border-slate-850">
                <div>
                  <span className="text-slate-600 dark:text-slate-400 block">Immobile Assegnato:</span>
                  <strong className="text-slate-900 dark:text-white text-sm font-mono">{detailModalItem.immobile}</strong>
                </div>
                <div>
                  <span className="text-slate-600 dark:text-slate-400 block">Utenza & Fornitore:</span>
                  <strong className="text-slate-900 dark:text-white text-sm">{detailModalItem.bolletta.tipoUtenza} ({detailModalItem.bolletta.fornitore})</strong>
                </div>
              </div>

              {/* Dettaglio Conduttore */}
              <div className="p-3 bg-slate-100 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-850 space-y-1.5">
                <span className="text-slate-600 dark:text-slate-400 block font-semibold">Conduttori / Inquilini Assegnatari:</span>
                {detailModalItem.dettagliInquilini.length > 0 ? (
                  detailModalItem.dettagliInquilini.map((inq, idx) => (
                    <div key={idx} className="flex items-center justify-between py-1 border-b border-slate-200 dark:border-slate-800 last:border-b-0">
                      <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                        {inq.inquilinoNome}
                      </span>
                      <span className="font-mono text-indigo-700 dark:text-indigo-300 font-bold">
                        € {inq.quotaInquilino.toFixed(2)} ({inq.ggFitto} gg fitto)
                      </span>
                    </div>
                  ))
                ) : (
                  <p className="text-slate-500 italic">Nessun inquilino attivo nel periodo di fatturazione (100% Proprietario).</p>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2.5 bg-slate-100 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-850">
                  <span className="text-slate-500 block text-[10px]">Totale Fattura</span>
                  <strong className="text-slate-900 dark:text-white font-mono text-sm">€ {detailModalItem.bolletta.importoTotale.toFixed(2)}</strong>
                </div>
                <div className="p-2.5 bg-indigo-50/90 dark:bg-indigo-950/40 rounded-xl border border-indigo-300 dark:border-indigo-800/40">
                  <span className="text-indigo-700 dark:text-indigo-300 block text-[10px]">Quota Inquilini</span>
                  <strong className="text-indigo-700 dark:text-indigo-300 font-mono text-sm">€ {detailModalItem.importoInquilino.toFixed(2)}</strong>
                </div>
                <div className="p-2.5 bg-amber-50/90 dark:bg-amber-950/40 rounded-xl border border-amber-300 dark:border-amber-800/40">
                  <span className="text-amber-700 dark:text-amber-300 block text-[10px]">Quota Proprietario</span>
                  <strong className="text-amber-700 dark:text-amber-300 font-mono text-sm">€ {detailModalItem.importoProprietario.toFixed(2)}</strong>
                </div>
              </div>

              <div className="p-3 bg-slate-100 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-850">
                <span className="text-slate-600 dark:text-slate-400 block mb-1">Formula & Regola di Calcolo:</span>
                <p className="text-slate-700 dark:text-slate-300 font-mono text-[11px] leading-relaxed">
                  {detailModalItem.formulaDescrizione}
                </p>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  onClick={() => setDetailModalItem(null)}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-bold"
                >
                  Chiudi
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal View Allegati Bolletta */}
      {viewingAllegati && (
        <ModalViewAllegati
          isOpen={true}
          onClose={() => setViewingAllegati(null)}
          title={viewingAllegati.title}
          subtitle={viewingAllegati.subtitle}
          allegati={viewingAllegati.allegati}
        />
      )}

      {/* Modal Visualizzazione Letture Fasce A1, A2, A3 e Foto */}
      {viewingLettureModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-750 rounded-3xl p-6 shadow-2xl text-slate-900 dark:text-slate-100 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Gauge className="w-5 h-5 text-sky-600 dark:text-sky-400" />
                <div>
                  <h4 className="font-bold text-base text-slate-900 dark:text-white">
                    Letture Contatori Bolletta {viewingLettureModal.numeroBolletta}
                  </h4>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                    {viewingLettureModal.immobile} • {viewingLettureModal.tipoUtenza} ({viewingLettureModal.periodoDa} - {viewingLettureModal.periodoA})
                  </p>
                </div>
              </div>
              <button
                onClick={() => setViewingLettureModal(null)}
                className="text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Lettura Iniziale */}
            <div className="p-3.5 rounded-2xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 space-y-2">
              <span className="font-bold text-xs text-sky-700 dark:text-sky-300 block">
                Lettura Iniziale Contatore:
              </span>
              <div className="grid grid-cols-3 gap-2">
                {(['inizialeA1', 'inizialeA2', 'inizialeA3'] as const).map((key, i) => {
                  const itm = viewingLettureModal.lettureFasce?.[key];
                  return (
                    <div key={key} className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1">
                      <span className="text-[10px] text-slate-600 dark:text-slate-400 block font-bold">Fascia A{i + 1}</span>
                      <strong className="text-slate-900 dark:text-white font-mono text-sm block">
                        {itm?.valore !== undefined ? itm.valore : 'N/D'}
                      </strong>
                      {itm?.fotoUrl && (
                        <a href={itm.fotoUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[10px] text-sky-600 dark:text-sky-400 hover:underline">
                          <Camera className="w-2.5 h-2.5" />
                          <span>Vedi Foto</span>
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Lettura Finale */}
            <div className="p-3.5 rounded-2xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 space-y-2">
              <span className="font-bold text-xs text-amber-700 dark:text-amber-300 block">
                Lettura Finale Contatore:
              </span>
              <div className="grid grid-cols-3 gap-2">
                {(['finaleA1', 'finaleA2', 'finaleA3'] as const).map((key, i) => {
                  const itm = viewingLettureModal.lettureFasce?.[key];
                  return (
                    <div key={key} className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1">
                      <span className="text-[10px] text-slate-600 dark:text-slate-400 block font-bold">Fascia A{i + 1}</span>
                      <strong className="text-slate-900 dark:text-white font-mono text-sm block">
                        {itm?.valore !== undefined ? itm.valore : 'N/D'}
                      </strong>
                      {itm?.fotoUrl && (
                        <a href={itm.fotoUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[10px] text-sky-600 dark:text-sky-400 hover:underline">
                          <Camera className="w-2.5 h-2.5" />
                          <span>Vedi Foto</span>
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                onClick={() => setViewingLettureModal(null)}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-bold text-xs"
              >
                Chiudi
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
