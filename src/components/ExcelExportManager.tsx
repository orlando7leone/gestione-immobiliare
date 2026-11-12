/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { 
  FileSpreadsheet, 
  FileText, 
  Download, 
  Filter, 
  Receipt, 
  Users, 
  Calendar, 
  Building2, 
  CheckCircle2, 
  FolderDown,
  Layers
} from 'lucide-react';
import { 
  ContrattoFitto, 
  Immobile, 
  Inquilino, 
  Proprietario, 
  RicevutaFitto, 
  SpesaBolletta, 
  SpesaManutenzione,
  TipoUtenza
} from '../types';
import { 
  exportReportCompletoExcel, 
  exportRegistroSpeseFilteredExcel, 
  exportStoricoRicevuteExcel, 
  exportAnagraficaInquiliniContrattiExcel 
} from '../utils/exportImport';

interface ExcelExportManagerProps {
  immobili: Immobile[];
  inquilini: Inquilino[];
  contratti: ContrattoFitto[];
  proprietari: Proprietario[];
  spese: SpesaBolletta[];
  manutenzioni: SpesaManutenzione[];
  ricevute: RicevutaFitto[];
}

export const ExcelExportManager: React.FC<ExcelExportManagerProps> = ({
  immobili,
  inquilini,
  contratti,
  proprietari,
  spese,
  manutenzioni,
  ricevute,
}) => {
  // Filtri specifici per il Registro Spese
  const [filterImmobile, setFilterImmobile] = useState('ALL');
  const [filterInquilino, setFilterInquilino] = useState('ALL');
  const [filterTipoUtenza, setFilterTipoUtenza] = useState('ALL');
  const [filterDateFrom, setFilterDateFrom] = useState('');
  const [filterDateTo, setFilterDateTo] = useState('');

  const [notification, setNotification] = useState<string | null>(null);

  const showNotify = (msg: string) => {
    setNotification(msg);
    setTimeout(() => setNotification(null), 4000);
  };

  // Calcolo conteggio spese filtrate per anteprima
  const filteredSpeseCount = spese.filter(s => {
    if (filterImmobile !== 'ALL' && s.immobile !== filterImmobile) return false;
    if (filterTipoUtenza !== 'ALL' && s.tipoUtenza !== filterTipoUtenza) return false;
    if (filterInquilino !== 'ALL' && s.inquilinoNome && s.inquilinoNome.toLowerCase() !== filterInquilino.toLowerCase()) return false;
    return true;
  }).length;

  // d) Esporta Report Completo Excel
  const handleExportFullReport = () => {
    try {
      exportReportCompletoExcel(
        immobili,
        inquilini,
        spese,
        contratti,
        proprietari,
        manutenzioni,
        ricevute
      );
      showNotify('Report Completo Excel (.xlsx) scaricato con successo con tutti i prospetti organizzati!');
    } catch (e: any) {
      alert(`Errore esportazione: ${e.message}`);
    }
  };

  // a) Esporta Registro Spese
  const handleExportSpese = (format: 'xlsx' | 'csv') => {
    try {
      exportRegistroSpeseFilteredExcel(
        spese,
        immobili,
        inquilini,
        {
          immobile: filterImmobile,
          inquilino: filterInquilino,
          tipoUtenza: filterTipoUtenza,
          dateFrom: filterDateFrom,
          dateTo: filterDateTo,
        },
        format
      );
      showNotify(`Registro Spese e Utenze esportato in .${format} con filtri applicati!`);
    } catch (e: any) {
      alert(`Errore: ${e.message}`);
    }
  };

  // b) Esporta Storico Ricevute
  const handleExportRicevute = (format: 'xlsx' | 'csv') => {
    try {
      exportStoricoRicevuteExcel(ricevute, format);
      showNotify(`Storico Ricevute di Fitto (${ricevute.length} ricevute) esportato in .${format}!`);
    } catch (e: any) {
      alert(`Errore: ${e.message}`);
    }
  };

  // c) Esporta Anagrafica Inquilini e Contratti
  const handleExportInquiliniContratti = (format: 'xlsx' | 'csv') => {
    try {
      exportAnagraficaInquiliniContrattiExcel(inquilini, contratti, immobili, format);
      showNotify(`Anagrafica Conduttori e Contratti esportata in .${format}!`);
    } catch (e: any) {
      alert(`Errore: ${e.message}`);
    }
  };

  return (
    <div className="space-y-5">
      
      {/* Toast Feedback */}
      {notification && (
        <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-2 animate-fadeIn">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
          <span>{notification}</span>
        </div>
      )}

      {/* 1.d) Report Completo Excel Big Banner */}
      <div className="p-5 rounded-3xl bg-gradient-to-r from-emerald-50 dark:from-emerald-950/70 via-white dark:via-slate-900 to-slate-50 dark:to-slate-900 border border-emerald-300 dark:border-emerald-700/50 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="p-3 rounded-2xl bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 flex-shrink-0">
            <Layers className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-extrabold text-base text-slate-900 dark:text-white">
                Esporta Report Completo Excel (.xlsx)
              </h3>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                Tutte le Tabelle
              </span>
            </div>
            <p className="text-xs text-slate-700 dark:text-slate-300 mt-1 max-w-2xl leading-relaxed">
              Include in un unico file multi-foglio la cartella completa: <strong className="text-slate-900 dark:text-white">INSERISCI BOLLETTE</strong> (formato 1:1), <strong className="text-slate-900 dark:text-white">Ripartizione Spese</strong> calcolata, <strong className="text-slate-900 dark:text-white">Contratti di Fitto</strong>, <strong className="text-slate-900 dark:text-white">Inquilini</strong>, <strong className="text-slate-900 dark:text-white">Immobili</strong>, <strong className="text-slate-900 dark:text-white">Manutenzioni</strong> e <strong className="text-slate-900 dark:text-white">Ricevute</strong>.
            </p>
          </div>
        </div>

        <button
          onClick={handleExportFullReport}
          className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-lg shadow-emerald-500/15 dark:shadow-emerald-950/50 transition active:scale-95 flex-shrink-0 cursor-pointer"
        >
          <FileSpreadsheet className="w-4 h-4" />
          <span>Esporta Report Completo Excel</span>
        </button>
      </div>

      {/* Griglia delle 3 Esportazioni Dedicate */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        
        {/* 1.a) REGISTRO SPESE E UTENZE CON FILTRI */}
        <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-400">
                  <Receipt className="w-4 h-4" />
                </div>
                <h4 className="font-bold text-sm text-slate-900 dark:text-white">Registro Spese & Utenze</h4>
              </div>
              <span className="text-[11px] font-mono text-amber-600 dark:text-amber-400 bg-amber-50/90 dark:bg-amber-950/60 px-2 py-0.5 rounded border border-amber-300 dark:border-amber-800/40">
                {filteredSpeseCount} bollette
              </span>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400">
              Esporta il registro con quote inquilino/proprietario e date di emissione, applicando i filtri desiderati:
            </p>

            {/* Controlli Filtro Spese */}
            <div className="space-y-2 pt-1 text-xs">
              <div>
                <label className="text-[11px] text-slate-600 dark:text-slate-400 block mb-1">Filtra per Immobile:</label>
                <select
                  value={filterImmobile}
                  onChange={(e) => setFilterImmobile(e.target.value)}
                  className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-1.5 text-slate-800 dark:text-slate-200 text-xs font-mono focus:outline-none focus:border-indigo-500"
                >
                  <option value="ALL">Tutti gli Immobili ({immobili.length})</option>
                  {immobili.map(imm => (
                    <option key={imm.codice} value={imm.codice}>{imm.codice} - {imm.nome}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[11px] text-slate-600 dark:text-slate-400 block mb-1">Filtra per Inquilino:</label>
                <select
                  value={filterInquilino}
                  onChange={(e) => setFilterInquilino(e.target.value)}
                  className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-1.5 text-slate-800 dark:text-slate-200 text-xs focus:outline-none focus:border-indigo-500"
                >
                  <option value="ALL">Tutti gli Inquilini ({inquilini.length})</option>
                  {inquilini.map(inq => (
                    <option key={inq.id} value={inq.nome}>{inq.nome.replace(/\s*\([^)]*\)/g, '').trim()}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[11px] text-slate-600 dark:text-slate-400 block mb-1">Tipo Utenza:</label>
                <select
                  value={filterTipoUtenza}
                  onChange={(e) => setFilterTipoUtenza(e.target.value)}
                  className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-1.5 text-slate-800 dark:text-slate-200 text-xs focus:outline-none focus:border-indigo-500"
                >
                  <option value="ALL">Tutte le Utenze</option>
                  <option value="LUCE">LUCE</option>
                  <option value="ACQUA">ACQUA</option>
                  <option value="GAS">GAS</option>
                  <option value="TARI">TARI</option>
                  <option value="MANUTENZIONE">MANUTENZIONE</option>
                  <option value="ALTRE SPESE">ALTRE SPESE</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-slate-600 dark:text-slate-400 block mb-1">Da (Periodo):</label>
                  <input
                    type="text"
                    placeholder="01/01/2024"
                    value={filterDateFrom}
                    onChange={(e) => setFilterDateFrom(e.target.value)}
                    className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-2 py-1 text-slate-800 dark:text-slate-200 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-slate-600 dark:text-slate-400 block mb-1">A (Periodo):</label>
                  <input
                    type="text"
                    placeholder="31/12/2024"
                    value={filterDateTo}
                    onChange={(e) => setFilterDateTo(e.target.value)}
                    className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-2 py-1 text-slate-800 dark:text-slate-200 text-xs font-mono"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="flex gap-2 pt-2">
            <button
              onClick={() => handleExportSpese('xlsx')}
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-amber-600/30 hover:bg-amber-600/50 text-amber-700 dark:text-amber-300 font-bold text-xs border border-amber-500/50 transition active:scale-95 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel (.xlsx)</span>
            </button>
            <button
              onClick={() => handleExportSpese('csv')}
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-300 font-semibold text-xs border border-slate-300 dark:border-slate-700 transition active:scale-95 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
              <span>CSV (.csv)</span>
            </button>
          </div>
        </div>

        {/* 1.b) STORICO RICEVUTE DI FITTO EMESSE */}
        <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-violet-500/20 text-violet-600 dark:text-violet-400">
                  <FileText className="w-4 h-4" />
                </div>
                <h4 className="font-bold text-sm text-slate-900 dark:text-white">Storico Ricevute di Fitto</h4>
              </div>
              <span className="text-[11px] font-mono text-violet-600 dark:text-violet-400 bg-violet-50/90 dark:bg-violet-950/60 px-2 py-0.5 rounded border border-violet-300 dark:border-violet-800/40">
                {ricevute.length} emesse
              </span>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Esporta il registro analitico di tutte le ricevute di fitto emesse: numero progressivo, canone, spese accessorie e utenze, marche da bollo applicate e data di incasso.
            </p>

            <div className="p-3 bg-slate-100/60 dark:bg-slate-950/60 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-1.5 text-xs">
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                <span>Totale canoni riscossi:</span>
                <strong className="text-slate-900 dark:text-white font-mono">
                  € {ricevute.reduce((sum, r) => sum + r.canoneMensile, 0).toFixed(2)}
                </strong>
              </div>
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                <span>Totale utenze rimborsate:</span>
                <strong className="text-emerald-600 dark:text-emerald-400 font-mono">
                  € {ricevute.reduce((sum, r) => sum + r.speseAccessorie, 0).toFixed(2)}
                </strong>
              </div>
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-400 border-t border-slate-200 dark:border-slate-800/80 pt-1">
                <span>Totale generale ricevute:</span>
                <strong className="text-indigo-700 dark:text-indigo-300 font-mono font-bold">
                  € {ricevute.reduce((sum, r) => sum + r.totale, 0).toFixed(2)}
                </strong>
              </div>
            </div>
          </div>

          <div className="flex gap-2 pt-2">
            <button
              onClick={() => handleExportRicevute('xlsx')}
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-violet-600/30 hover:bg-violet-600/50 text-violet-700 dark:text-violet-300 font-bold text-xs border border-violet-500/50 transition active:scale-95 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel (.xlsx)</span>
            </button>
            <button
              onClick={() => handleExportRicevute('csv')}
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-300 font-semibold text-xs border border-slate-300 dark:border-slate-700 transition active:scale-95 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
              <span>CSV (.csv)</span>
            </button>
          </div>
        </div>

        {/* 1.c) ANAGRAFICA INQUILINI E CONTRATTI */}
        <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-teal-500/20 text-teal-600 dark:text-teal-400">
                  <Users className="w-4 h-4" />
                </div>
                <h4 className="font-bold text-sm text-slate-900 dark:text-white">Anagrafica Inquilini & Contratti</h4>
              </div>
              <span className="text-[11px] font-mono text-teal-600 dark:text-teal-400 bg-teal-50/90 dark:bg-teal-950/60 px-2 py-0.5 rounded border border-teal-300 dark:border-teal-800/40">
                {inquilini.length} inquilini • {contratti.length} contratti
              </span>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Esporta in un unico prospetto tutti i conduttori, dati anagrafici, date contrattuali (inizio e cessazione), canoni pattuiti, cauzioni e numero di documenti allegati.
            </p>

            <div className="p-3 bg-slate-100/60 dark:bg-slate-950/60 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-1.5 text-xs">
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                <span>Inquilini Attivi:</span>
                <strong className="text-emerald-600 dark:text-emerald-400 font-mono">
                  {inquilini.filter(i => i.attivo).length} su {inquilini.length}
                </strong>
              </div>
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                <span>Contratti Attivi / Rinnovati:</span>
                <strong className="text-sky-600 dark:text-sky-400 font-mono">
                  {contratti.filter(c => c.stato !== 'cessato').length} su {contratti.length}
                </strong>
              </div>
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-400 border-t border-slate-200 dark:border-slate-800/80 pt-1">
                <span>Immobili a Reddito:</span>
                <strong className="text-indigo-700 dark:text-indigo-300 font-mono font-bold">
                  {immobili.length} Unità
                </strong>
              </div>
            </div>
          </div>

          <div className="flex gap-2 pt-2">
            <button
              onClick={() => handleExportInquiliniContratti('xlsx')}
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-teal-600/30 hover:bg-teal-600/50 text-teal-700 dark:text-teal-300 font-bold text-xs border border-teal-500/50 transition active:scale-95 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel (.xlsx)</span>
            </button>
            <button
              onClick={() => handleExportInquiliniContratti('csv')}
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-300 font-semibold text-xs border border-slate-300 dark:border-slate-700 transition active:scale-95 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
              <span>CSV (.csv)</span>
            </button>
          </div>
        </div>

      </div>

    </div>
  );
};
