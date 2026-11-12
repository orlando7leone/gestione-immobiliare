/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect } from 'react';
import { 
  Receipt, 
  Check, 
  Calendar, 
  Euro, 
  Zap, 
  Droplets, 
  Flame, 
  Trash2, 
  Users, 
  CheckCircle2, 
  FolderDown, 
  FileCheck2, 
  Clock, 
  Filter, 
  Search, 
  ShieldCheck, 
  AlertCircle 
} from 'lucide-react';
import { ContrattoFitto, Immobile, Inquilino, RicevutaFitto, SpesaBolletta, TipoUtenza } from '../types';
import { calcolaRipartizioneBolletta } from '../utils/ripartizione';
import { matchesImmobile, parseDateDDMMYYYY, parseDateFlexible } from '../utils/dateCalculations';
import { showToast } from './ToastNotification';

const MESI_ITALIANI = [
  'Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno',
  'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'
];

interface BollettaAbbinataItem {
  id: string;
  numeroBolletta: string;
  tipoUtenza: TipoUtenza;
  quotaInquilino: number;
  periodoStr: string;
  fornitore: string;
}

export interface ScadenzaAttivaItem {
  id: string; // univoco, es. "ctr123-2024-10"
  contratto: ContrattoFitto;
  immobile: string;
  inquilinoNome: string;
  inquilinoId: string;
  anno: number;
  meseNumero: number;
  meseNome: string;
  meseLabel: string; // "Ottobre 2026"
  dataScadenzaStr: string; // "05/10/2026"
  periodoDaStr: string;
  periodoAStr: string;
  canoneBase: number;
  bolletteAbbinate: BollettaAbbinataItem[];
  totaleUtenze: number;
  totaleRicevuta: number;
  copertoDaCauzione?: boolean;
  giaEmessa: boolean;
  ricevutaEsistente?: RicevutaFitto;
}

interface ScadenzarioGlobaleProps {
  contratti: ContrattoFitto[];
  immobili: Immobile[];
  inquilini: Inquilino[];
  spese: SpesaBolletta[];
  ricevute: RicevutaFitto[];
  onSaveRicevuta: (ric: RicevutaFitto) => void;
  onSaveMultipleRicevute?: (rics: RicevutaFitto[]) => void;
  onMarkSpeseQuietanziate?: (speseIds: string[], inqId: string, inqNome: string) => void;
  onNavigateToArchivio: () => void;
}

export const ScadenzarioGlobale: React.FC<ScadenzarioGlobaleProps> = ({
  contratti,
  immobili,
  inquilini,
  spese,
  ricevute,
  onSaveRicevuta,
  onSaveMultipleRicevute,
  onMarkSpeseQuietanziate,
  onNavigateToArchivio,
}) => {
  // Filtro rapido: default rigoroso "SOLO_NON_EMESSI"
  const [filtroStato, setFiltroStato] = useState<'SOLO_NON_EMESSI' | 'TUTTI' | 'GIA_EMESSI'>('SOLO_NON_EMESSI');
  const [filtroImmobile, setFiltroImmobile] = useState<string>('TUTTI');
  const [ricercaTestuale, setRicercaTestuale] = useState<string>('');

  // Selezione multipla checkbox per emissione batch
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});

  // 1. FILTRO RIGOROSO CONTRATTI ATTIVI (Esclude tassativamente contratti cessati o passati)
  const contrattiAttivi = useMemo(() => {
    return contratti.filter(c => {
      // Esclusione rigida stato cessato
      if (c.stato === 'cessato') return false;
      if (c.dataFineEffettiva && c.dataFineEffettiva.trim() !== '') return false;
      return true;
    });
  }, [contratti]);

  // Mappa bollette quietanziate
  const speseGiaQuietanziateIds = useMemo(() => {
    const s = new Set<string>();
    ricevute.forEach(r => {
      (r.speseCollegateIds || []).forEach(id => s.add(id));
    });
    spese.forEach(sp => {
      if (sp.quietanziata) s.add(sp.id);
    });
    return s;
  }, [ricevute, spese]);

  // 2. CALCOLO UNIFICATO SCADENZE PER TUTTI I CONTRATTI ATTIVI (Senza selettore manuale)
  const allScadenze = useMemo(() => {
    const list: ScadenzaAttivaItem[] = [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const currentYear = today.getFullYear();
    const currentMonth = today.getMonth() + 1; // 1-12

    contrattiAttivi.forEach(c => {
      const canone = c.canoneMensile || 0;
      if (canone <= 0) return;

      const dInizio = parseDateFlexible(c.dataInizio) || new Date(currentYear, 0, 1);
      const dFine = parseDateFlexible(c.dataFineIniziale);

      const gScad = c.giornoScadenzaPagamento || 5;

      // Inizia dal mese di inizio contratto o da un anno fa per evitare sovraccarico
      const minY = Math.max(dInizio.getFullYear(), currentYear - 1);
      const startM = (minY === dInizio.getFullYear()) ? (dInizio.getMonth() + 1) : 1;

      // Calcola fino al mese successivo rispetto a oggi (es. anticipo di 1 mese)
      const maxM = currentMonth === 12 ? 1 : currentMonth + 1;
      const maxY = currentMonth === 12 ? currentYear + 1 : currentYear;

      let y = minY;
      let m = startM;

      while (y < maxY || (y === maxY && m <= maxM)) {
        // Controllo scadenza naturale iniziale
        const dMese = new Date(y, m - 1, gScad);
        if (dFine && dMese > dFine) break;

        const meseNome = MESI_ITALIANI[m - 1];
        const meseLabel = `${meseNome} ${y}`;
        const dataScadStr = `${String(gScad).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
        const itemId = `${c.id}-${y}-${String(m).padStart(2, '0')}`;

        // Periodo competenza canone anticipato (es. 05/10/2026 - 05/11/2026)
        const nextM = m === 12 ? 1 : m + 1;
        const nextY = m === 12 ? y + 1 : y;
        const periodoDaStr = dataScadStr;
        const periodoAStr = `${String(gScad).padStart(2, '0')}/${String(nextM).padStart(2, '0')}/${nextY}`;

        // Verifica se la ricevuta per questo mese è già stata emessa
        const ricEsistente = ricevute.find(r => {
          const matchCtr = (r.contrattoId === c.id || r.contract_id === c.id || r.contract_id === c.contract_id);
          const matchMese = r.mese && (
            r.mese.toLowerCase().includes(meseNome.toLowerCase()) &&
            r.mese.includes(String(y))
          );
          return matchCtr && matchMese;
        });

        const giaEmessa = Boolean(ricEsistente);

        // Associazione Utenze per Competenza (Bollette dell'immobile nel periodo)
        const bolletteAbbinate: BollettaAbbinataItem[] = [];
        let totaleUtenze = 0;

        if (!giaEmessa) {
          // Cerca bollette collegate all'immobile con competenza in questo mese
          const candidateSpese = spese.filter(s => {
            if (!matchesImmobile(s.immobile, c.immobile)) return false;
            if (s.destinazioneSpesa === 'proprietario_non_ripartibile') return false;
            if (speseGiaQuietanziateIds.has(s.id)) return false;

            // Se la bolletta ha contrattoId esplicito diverso, escludi
            if (s.contrattoId && s.contrattoId !== c.id && s.contrattoId !== c.contract_id) return false;

            // Se la data di emissione o competenza coincide con il mese corrente
            const dEm = parseDateFlexible(s.dataEmissione || s.emessa || s.periodoA);
            if (dEm) {
              return dEm.getFullYear() === y && (dEm.getMonth() + 1) === m;
            }
            return false;
          });

          candidateSpese.forEach(sp => {
            const rip = calcolaRipartizioneBolletta(sp, immobili, inquilini, contratti);
            const inqDetail = rip.dettagliInquilini.find(d => 
              (c.contract_id && d.contract_id === c.contract_id) ||
              (c.id && d.contrattoId === c.id) ||
              (c.inquilinoNome && d.inquilinoNome.trim().toLowerCase() === c.inquilinoNome.trim().toLowerCase())
            );
            const quota = inqDetail?.quotaInquilino || rip.importoInquilino || 0;
            if (quota > 0) {
              bolletteAbbinate.push({
                id: sp.id,
                numeroBolletta: sp.numeroBolletta,
                tipoUtenza: sp.tipoUtenza,
                quotaInquilino: quota,
                periodoStr: `${sp.periodoDa || '—'} - ${sp.periodoA || '—'}`,
                fornitore: sp.fornitore,
              });
              totaleUtenze += quota;
            }
          });
        } else if (ricEsistente) {
          totaleUtenze = ricEsistente.speseAccessorie || 0;
        }

        // Il valore della ricevuta di fitto comprende UNICAMENTE il canone mensile (v6.10)
        const totaleRicevuta = canone;

        // Verifica copertura deposito cauzionale a fine contratto (scomputo)
        const hasScomputo = Boolean(c.scomputoCauzioneFineLocazione);
        const mesiScomputo = c.mesiScomputoCauzione || (canone > 0 ? Math.max(1, Math.floor((c.deposito || 0) / canone)) : 0);
        let copertoDaCauzione = false;
        if (hasScomputo && mesiScomputo > 0 && dFine) {
          const diffMonthsFromEnd = (dFine.getFullYear() - y) * 12 + (dFine.getMonth() + 1 - m);
          if (diffMonthsFromEnd >= 0 && diffMonthsFromEnd < mesiScomputo) {
            copertoDaCauzione = true;
          }
        }

        list.push({
          id: itemId,
          contratto: c,
          immobile: c.immobile,
          inquilinoNome: c.inquilinoNome || 'Inquilino',
          inquilinoId: c.inquilinoId || c.id,
          anno: y,
          meseNumero: m,
          meseNome,
          meseLabel,
          dataScadenzaStr: dataScadStr,
          periodoDaStr,
          periodoAStr,
          canoneBase: canone,
          bolletteAbbinate,
          totaleUtenze,
          totaleRicevuta,
          copertoDaCauzione,
          giaEmessa,
          ricevutaEsistente: ricEsistente,
        });

        m++;
        if (m > 12) {
          m = 1;
          y++;
        }
      }
    });

    // Ordina: scadenze più recenti in alto
    return list.sort((a, b) => {
      if (a.anno !== b.anno) return b.anno - a.anno;
      return b.meseNumero - a.meseNumero;
    });
  }, [contrattiAttivi, spese, ricevute, immobili, inquilini, speseGiaQuietanziateIds]);

  // Filtro dinamico per stato, immobile e ricerca
  const scadenzeFiltrate = useMemo(() => {
    return allScadenze.filter(item => {
      // 1. Filtro stato emissione
      if (filtroStato === 'SOLO_NON_EMESSI' && item.giaEmessa) return false;
      if (filtroStato === 'GIA_EMESSI' && !item.giaEmessa) return false;

      // 2. Filtro immobile
      if (filtroImmobile !== 'TUTTI' && !matchesImmobile(item.immobile, filtroImmobile)) return false;

      // 3. Ricerca testuale
      if (ricercaTestuale.trim()) {
        const query = ricercaTestuale.toLowerCase();
        const matchInq = item.inquilinoNome.toLowerCase().includes(query);
        const matchImm = item.immobile.toLowerCase().includes(query);
        const matchMese = item.meseLabel.toLowerCase().includes(query);
        if (!matchInq && !matchImm && !matchMese) return false;
      }

      return true;
    });
  }, [allScadenze, filtroStato, filtroImmobile, ricercaTestuale]);

  const conteggioNonEmessi = useMemo(() => allScadenze.filter(s => !s.giaEmessa).length, [allScadenze]);
  const conteggioGiaEmessi = useMemo(() => allScadenze.filter(s => s.giaEmessa).length, [allScadenze]);

  // Seleziona / Deseleziona tutti
  const handleToggleSelectAll = () => {
    const areAllSelected = scadenzeFiltrate.filter(s => !s.giaEmessa).every(s => selectedIds[s.id]);
    const next: Record<string, boolean> = {};
    if (!areAllSelected) {
      scadenzeFiltrate.forEach(s => {
        if (!s.giaEmessa) next[s.id] = true;
      });
    }
    setSelectedIds(next);
  };

  const selectedCount = useMemo(() => {
    return Object.values(selectedIds).filter(Boolean).length;
  }, [selectedIds]);

  // Generatore numero progressivo univoco ricevuta
  const generateNumeroRicevuta = (indexOffset: number = 0): string => {
    const anno = new Date().getFullYear();
    const count = (ricevute || []).length + 1 + indexOffset;
    return `RIC-${anno}-${String(count).padStart(3, '0')}`;
  };

  // EMISSIONE DIRETTA ED ISTANTANEA (Singola)
  const handleEmettiSingola = (item: ScadenzaAttivaItem) => {
    const isScomputo = Boolean(item.copertoDaCauzione);
    const ricNum = generateNumeroRicevuta(0);
    const newRicevuta: RicevutaFitto = {
      id: `ric-${item.anno}-${item.meseNumero}-${Date.now()}`,
      numeroRicevuta: ricNum,
      anno: item.anno,
      mese: item.meseLabel,
      periodoDa: item.periodoDaStr,
      periodoA: item.periodoAStr,
      immobile: item.immobile,
      inquilinoNome: item.inquilinoNome,
      inquilinoId: item.inquilinoId,
      tenant_id: item.inquilinoId,
      contrattoId: item.contratto.id,
      contract_id: item.contratto.contract_id || item.contratto.id,
      dataEmissione: new Date().toLocaleDateString('it-IT'),
      canoneMensile: parseFloat(item.canoneBase.toFixed(2)),
      speseAccessorie: 0,
      totale: parseFloat(item.canoneBase.toFixed(2)),
      marcaDaBollo: item.canoneBase > 77.47,
      metodoPagamento: isScomputo ? 'Scomputo Deposito Cauzionale' : 'Bonifico Bancario',
      stato: 'emessa',
      tipoDocumento: isScomputo ? 'scomputo_cauzione' : 'canone_fitto',
      speseCollegateIds: [],
      note: isScomputo
        ? `Ricevuta ${item.meseLabel} per ${item.inquilinoNome} (${item.immobile}). Canone saldato mediante scomputo deposito cauzionale a fine locazione (€ ${item.canoneBase.toFixed(2)}).`
        : `Ricevuta ${item.meseLabel} per ${item.inquilinoNome} (${item.immobile}). Canone di locazione: € ${item.canoneBase.toFixed(2)}.`,
    };

    onSaveRicevuta(newRicevuta);

    const msg = isScomputo
      ? `Ricevuta ${ricNum} emessa a saldo tramite Scomputo Cauzione per ${item.inquilinoNome}!`
      : `Ricevuta ${ricNum} (Solo Canone) emessa con successo per ${item.inquilinoNome}!`;
    showToast(msg, 'success');
  };

  // EMISSIONE MULTIPLA SELEZIONATI
  const handleEmettiSelezionate = () => {
    const itemsToEmit = scadenzeFiltrate.filter(s => !s.giaEmessa && selectedIds[s.id]);
    if (itemsToEmit.length === 0) {
      showToast('Nessuna scadenza selezionata per l\'emissione.', 'error');
      return;
    }

    const nuoveRicevute: RicevutaFitto[] = [];

    itemsToEmit.forEach((item, idx) => {
      const isScomputo = Boolean(item.copertoDaCauzione);
      const ricNum = generateNumeroRicevuta(idx);
      const newRicevuta: RicevutaFitto = {
        id: `ric-${item.anno}-${item.meseNumero}-${Date.now()}-${idx}`,
        numeroRicevuta: ricNum,
        anno: item.anno,
        mese: item.meseLabel,
        periodoDa: item.periodoDaStr,
        periodoA: item.periodoAStr,
        immobile: item.immobile,
        inquilinoNome: item.inquilinoNome,
        inquilinoId: item.inquilinoId,
        tenant_id: item.inquilinoId,
        contrattoId: item.contratto.id,
        contract_id: item.contratto.contract_id || item.contratto.id,
        dataEmissione: new Date().toLocaleDateString('it-IT'),
        canoneMensile: parseFloat(item.canoneBase.toFixed(2)),
        speseAccessorie: 0,
        totale: parseFloat(item.canoneBase.toFixed(2)),
        marcaDaBollo: item.canoneBase > 77.47,
        metodoPagamento: isScomputo ? 'Scomputo Deposito Cauzionale' : 'Bonifico Bancario',
        stato: 'emessa',
        tipoDocumento: isScomputo ? 'scomputo_cauzione' : 'canone_fitto',
        speseCollegateIds: [],
        note: isScomputo
          ? `Ricevuta ${item.meseLabel} (${item.immobile}). Canone saldato mediante scomputo deposito cauzionale a fine locazione.`
          : `Ricevuta ${item.meseLabel} (${item.immobile}). Canone mensile di locazione: € ${item.canoneBase.toFixed(2)}.`,
      };
      nuoveRicevute.push(newRicevuta);
    });

    if (onSaveMultipleRicevute) {
      onSaveMultipleRicevute(nuoveRicevute);
    } else {
      nuoveRicevute.forEach(r => onSaveRicevuta(r));
    }

    setSelectedIds({});
    showToast(`${nuoveRicevute.length} ricevute emesse ed archiviate con successo (solo canoni)!`, 'success');
  };

  return (
    <div className="space-y-4">
      {/* Barra di Controllo Scadenzario Globale */}
      <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#0b1329] border-2 border-slate-300 dark:border-[#334155] shadow-xl space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Calendar className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                Scadenzario Globale Automatico (Tutti i Contratti Attivi)
              </h3>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
              Schermata unificata senza obbligo di selezione contratto: elabora in autonomia tutti i {contrattiAttivi.length} contratti in corso, associando bollette ed eliminando le scadenze all'emissione.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={onNavigateToArchivio}
              className="px-3.5 py-2 rounded-xl bg-violet-50/90 dark:bg-violet-950/80 hover:bg-violet-100 dark:hover:bg-violet-900 text-violet-800 dark:text-violet-200 border border-violet-300 dark:border-violet-700/60 text-xs font-black transition cursor-pointer flex items-center gap-1.5 shadow-md"
            >
              <FolderDown className="w-4 h-4 text-violet-600 dark:text-violet-400" />
              <span>Archivio Ricevute PDF</span>
            </button>
            {selectedCount > 0 && (
              <button
                type="button"
                onClick={handleEmettiSelezionate}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black transition cursor-pointer flex items-center gap-1.5 shadow-lg shadow-emerald-500/15 dark:shadow-emerald-950/50 animate-bounce"
              >
                <Check className="w-4 h-4" />
                <span>Emetti {selectedCount} Ricevute Selezionate</span>
              </button>
            )}
          </div>
        </div>

        {/* Filtri Rapidi & Ricerca */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 pt-2 border-t border-slate-300 dark:border-[#334155]/60 items-center">
          
          {/* Selettore Filtro Stato: SOLO NON EMESSI (Default) | TUTTI | GIA EMESSI */}
          <div className="md:col-span-5 flex items-center gap-1.5 bg-white dark:bg-[#0f172a] p-1 rounded-2xl border border-slate-300 dark:border-[#334155]">
            <button
              type="button"
              onClick={() => setFiltroStato('SOLO_NON_EMESSI')}
              className={`flex-1 py-1.5 px-2.5 rounded-xl text-xs font-black transition cursor-pointer text-center ${
                filtroStato === 'SOLO_NON_EMESSI'
                  ? 'bg-emerald-600 text-white shadow-md'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Solo Non Emessi ({conteggioNonEmessi})
            </button>
            <button
              type="button"
              onClick={() => setFiltroStato('TUTTI')}
              className={`flex-1 py-1.5 px-2.5 rounded-xl text-xs font-black transition cursor-pointer text-center ${
                filtroStato === 'TUTTI'
                  ? 'bg-cyan-600 text-white shadow-md'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Tutte ({allScadenze.length})
            </button>
            <button
              type="button"
              onClick={() => setFiltroStato('GIA_EMESSI')}
              className={`flex-1 py-1.5 px-2.5 rounded-xl text-xs font-black transition cursor-pointer text-center ${
                filtroStato === 'GIA_EMESSI'
                  ? 'bg-violet-600 text-white shadow-md'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Già Emessi ({conteggioGiaEmessi})
            </button>
          </div>

          {/* Filtro Immobile */}
          <div className="md:col-span-4">
            <select
              value={filtroImmobile}
              onChange={(e) => setFiltroImmobile(e.target.value)}
              className="w-full bg-white dark:bg-[#0f172a] border border-slate-300 dark:border-[#334155] rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white font-bold cursor-pointer focus:outline-none focus:border-cyan-500"
            >
              <option value="TUTTI">Tutti gli Immobili</option>
              {immobili.map(imm => (
                <option key={imm.id} value={imm.codice}>
                  {imm.codice} - {imm.nome}
                </option>
              ))}
            </select>
          </div>

          {/* Ricerca Testuale Conduttore / Mese */}
          <div className="md:col-span-3 relative">
            <Search className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Cerca conduttore o mese..."
              value={ricercaTestuale}
              onChange={(e) => setRicercaTestuale(e.target.value)}
              className="w-full bg-white dark:bg-[#0f172a] border border-slate-300 dark:border-[#334155] rounded-xl pl-8 pr-3 py-2 text-xs text-slate-900 dark:text-white font-bold focus:outline-none focus:border-cyan-500"
            />
          </div>
        </div>
      </div>

      {/* Pulsante Seleziona Tutti per emissione massiva */}
      {scadenzeFiltrate.some(s => !s.giaEmessa) && (
        <div className="flex items-center justify-between px-2 text-xs">
          <button
            type="button"
            onClick={handleToggleSelectAll}
            className="text-cyan-600 dark:text-cyan-400 hover:text-cyan-800 dark:hover:text-cyan-300 font-bold flex items-center gap-1.5 transition cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Seleziona / Deseleziona tutte le scadenze pendenti</span>
          </button>
          <span className="text-slate-600 dark:text-slate-400 font-mono">
            {scadenzeFiltrate.length} scadenze visualizzate
          </span>
        </div>
      )}

      {/* Griglia / Elenco Unificato delle Scadenze Attive */}
      {scadenzeFiltrate.length === 0 ? (
        <div className="p-8 text-center rounded-3xl bg-white dark:bg-[#0b1329] border-2 border-slate-300 dark:border-[#334155] text-slate-600 dark:text-slate-400 space-y-2">
          <CheckCircle2 className="w-10 h-10 text-emerald-600 dark:text-emerald-400 mx-auto" />
          <p className="text-sm font-bold text-slate-900 dark:text-white">Nessuna scadenza pendente trovata!</p>
          <p className="text-xs text-slate-500">
            Tutte le ricevute dei contratti attivi risultano emesse e salvate nell'archivio.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {scadenzeFiltrate.map((item) => {
            const isSelected = Boolean(selectedIds[item.id]);

            return (
              <div
                key={item.id}
                className={`p-4 rounded-2xl border-2 transition shadow-lg ${
                  item.giaEmessa
                    ? 'bg-white/70 dark:bg-[#0b1329]/70 border-slate-300 dark:border-[#334155]/60 opacity-80'
                    : isSelected
                      ? 'bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-500 shadow-emerald-500/15 dark:shadow-emerald-950/30'
                      : 'bg-white dark:bg-[#0b1329] border-slate-300 dark:border-[#334155] hover:border-slate-500'
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  
                  {/* Blocco Sinistra: Checkbox, Conduttore, Immobile, Mese & Data Scadenza */}
                  <div className="flex items-start gap-3">
                    {!item.giaEmessa && (
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => {
                          setSelectedIds(prev => ({ ...prev, [item.id]: !prev[item.id] }));
                        }}
                        className="mt-1 w-4 h-4 rounded text-emerald-600 focus:ring-0 cursor-pointer"
                      />
                    )}

                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-slate-900 dark:text-white text-sm">
                          👤 {item.inquilinoNome}
                        </span>
                        <span className="font-mono text-xs text-cyan-700 dark:text-cyan-300 bg-cyan-50 dark:bg-cyan-950 px-2 py-0.5 rounded-lg border border-cyan-300 dark:border-cyan-800/60 font-bold">
                          {item.immobile}
                        </span>
                        <span className="text-xs font-bold text-amber-700 dark:text-amber-300">
                          📅 {item.meseLabel}
                        </span>
                        <span className="text-[11px] text-slate-600 dark:text-slate-400 font-mono">
                          (Scadenza: {item.dataScadenzaStr})
                        </span>
                      </div>

                      <div className="text-[11px] text-slate-600 dark:text-slate-400 flex items-center gap-2 flex-wrap">
                        <span>Contratto: {item.contratto.contract_id || item.contratto.id}</span>
                        <span>•</span>
                        <span>Periodo: {item.periodoDaStr} - {item.periodoAStr}</span>
                        {item.copertoDaCauzione && (
                          <span className="px-2 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700/80 text-[10px] font-bold flex items-center gap-1">
                            <ShieldCheck className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                            <span>Coperto da Deposito Cauzionale (Scomputo Fine Locazione)</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Blocco Destra: Importi e Azioni (Solo Canone) */}
                  <div className="flex items-center gap-4 justify-between lg:justify-end border-t lg:border-t-0 pt-2 lg:pt-0 border-slate-300 dark:border-[#334155]/60">
                    <div className="text-right">
                      <div className="text-[11px] font-mono text-slate-600 dark:text-slate-400">
                        Canone Mensile:
                      </div>
                      <div className="text-base font-black font-mono text-emerald-600 dark:text-emerald-400">
                        € {item.canoneBase.toFixed(2)}
                      </div>
                      <div className="text-[10px] text-cyan-700 dark:text-cyan-300 font-medium">
                        (Ricevuta solo fitto)
                      </div>
                    </div>

                    <div>
                      {item.giaEmessa ? (
                        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-violet-50/90 dark:bg-violet-950/80 border border-violet-300 dark:border-violet-700/60 text-violet-700 dark:text-violet-300 text-xs font-mono font-bold">
                          <CheckCircle2 className="w-4 h-4 text-violet-600 dark:text-violet-400" />
                          <span>{item.ricevutaEsistente?.numeroRicevuta || 'Emessa'}</span>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleEmettiSingola(item)}
                          className={`px-3.5 py-2 rounded-xl text-slate-900 dark:text-white text-xs font-black transition cursor-pointer flex items-center gap-1.5 shadow-md ${
                            item.copertoDaCauzione
                              ? 'bg-teal-600 hover:bg-teal-500 shadow-teal-500/15 dark:shadow-teal-950/40'
                              : 'bg-emerald-600 hover:bg-emerald-500 shadow-emerald-500/15 dark:shadow-emerald-950/40'
                          }`}
                        >
                          {item.copertoDaCauzione ? (
                            <>
                              <ShieldCheck className="w-4 h-4" />
                              <span>Emetti con Scomputo</span>
                            </>
                          ) : (
                            <>
                              <Receipt className="w-4 h-4" />
                              <span>Emetti Ricevuta Fitto</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>

                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
