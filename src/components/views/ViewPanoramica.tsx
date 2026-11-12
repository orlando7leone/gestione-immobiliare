/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import { 
  Building2, 
  Home, 
  Users, 
  Receipt, 
  Wrench, 
  TrendingUp, 
  AlertTriangle, 
  ShieldCheck, 
  Euro, 
  CheckCircle2, 
  Clock, 
  ArrowUpRight, 
  Zap, 
  Droplets, 
  Flame, 
  Trash2, 
  PieChart as PieChartIcon, 
  Filter, 
  Check, 
  X, 
  FileCheck2, 
  Calendar, 
  AlertCircle, 
  Copy, 
  FolderDown, 
  Sparkles, 
  UserCheck,
  CalendarDays,
  LineChart as LineChartIcon,
  Activity
} from 'lucide-react';
import { 
  ContrattoFitto, 
  Immobile, 
  Inquilino, 
  Proprietario, 
  RicevutaFitto, 
  SoggiornoBreve, 
  SpesaBolletta, 
  SpesaManutenzione,
  TipoUtenza 
} from '../../types';
import { calcolaRipartizioneBolletta } from '../../utils/ripartizione';
import { calcolaStatoDinamicoImmobile, matchesImmobile, parseDateDDMMYYYY, parseDateFlexible } from '../../utils/dateCalculations';
import { InfoButton } from '../InfoButton';
import { PieChartExpenses, ExpenseSlice } from '../PieChartExpenses';
import { ScadenzarioGlobale } from '../ScadenzarioGlobale';
import { TrendLineChart, TrendDataPoint } from '../TrendLineChart';
import { showToast } from '../ToastNotification';
import { APP_VERSION } from '../../constants/version';

export type CruscottoSezione = 'andamento' | 'scadenze_ricevute' | 'scaduti_insoluti';

interface ViewPanoramicaProps {
  immobili: Immobile[];
  inquilini: Inquilino[];
  contratti: ContrattoFitto[];
  spese: SpesaBolletta[];
  proprietari?: Proprietario[];
  manutenzioni?: SpesaManutenzione[];
  ricevute?: RicevutaFitto[];
  soggiorni?: SoggiornoBreve[];
  selectedImmobile?: string;
  onNavigate: (section: any) => void;
  onSelectImmobile: (imm: string) => void;
  onSaveRicevuta?: (ric: RicevutaFitto) => void;
  onSaveMultipleRicevute?: (rics: RicevutaFitto[]) => void;
  onTogglePayment?: (id: string) => void;
  onEditExpense?: (spesa: SpesaBolletta) => void;
  onMarkSpeseQuietanziate?: (speseIds: string[], inqId: string, inqNome: string) => void;
}

const MESI_NOMI_IT = [
  'Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno',
  'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'
];

const MESI_SHORT_IT = [
  'Gen', 'Feb', 'Mar', 'Apr', 'Mag', 'Giu',
  'Lug', 'Ago', 'Set', 'Ott', 'Nov', 'Dic'
];

export const ViewPanoramica: React.FC<ViewPanoramicaProps> = ({
  immobili,
  inquilini,
  contratti,
  spese,
  proprietari = [],
  manutenzioni = [],
  ricevute = [],
  soggiorni = [],
  selectedImmobile = 'TUTTI',
  onNavigate,
  onSelectImmobile,
  onSaveRicevuta,
  onSaveMultipleRicevute,
  onTogglePayment,
  onEditExpense,
  onMarkSpeseQuietanziate,
}) => {
  // STATO SEZIONE ATTIVA (3 SEZIONI OPERATIVE - ACCENTRAMENTO IN [ANDAMENTO])
  const [activeSezione, setActiveSezione] = useState<CruscottoSezione>('andamento');

  // Filtri per Sezione 1 [ANDAMENTO] (Controllo Finanziario, Spese & Trend 01/01 - 31/12)
  const currentCalendarYear = new Date().getFullYear();
  const [trendYearFilter, setTrendYearFilter] = useState<string>(String(currentCalendarYear));
  const [trendImmobileFilter, setTrendImmobileFilter] = useState<string>('TUTTI');

  // Filtro posizioni per Sezione [SCADUTI & INSOLUTI] (Tutti, Solo Bollette, Solo Canoni)
  const [filtroInsolutiTipo, setFiltroInsolutiTipo] = useState<'TUTTI' | 'BOLLETTE' | 'CANONI'>('TUTTI');

  // ==========================================
  // 1. STATISTICHE GENERALI & DISTINZIONE ENTRATE
  // ==========================================
  const totalImmobili = immobili.length;
  const affittati = immobili.filter(i => calcolaStatoDinamicoImmobile(i.codice, contratti, new Date(), soggiorni).isAffittato).length;
  const sfitti = totalImmobili - affittati;
  const contrattiAttivi = contratti.filter(c => c.stato === 'attivo' && (!c.dataFineEffettiva || c.dataFineEffettiva.trim() === ''));

  // Anni disponibili per i filtri temporali
  const availableYears = useMemo(() => {
    const ySet = new Set<number>();
    spese.forEach(s => {
      const d = parseDateFlexible(s.dataEmissione || s.emessa || s.periodoA);
      if (d) ySet.add(d.getFullYear());
    });
    ricevute.forEach(r => {
      if (r.anno) ySet.add(r.anno);
    });
    contratti.forEach(c => {
      const d = parseDateFlexible(c.dataInizio);
      if (d) ySet.add(d.getFullYear());
    });
    soggiorni.forEach(s => {
      const d = parseDateFlexible(s.checkIn);
      if (d) ySet.add(d.getFullYear());
    });

    const currentYear = new Date().getFullYear();
    ySet.add(currentYear);
    ySet.add(currentYear - 1);

    return Array.from(ySet).sort((a, b) => b - a);
  }, [spese, ricevute, contratti, soggiorni]);

  const totaleCanoniStandardMensili = useMemo(() => {
    return contrattiAttivi.reduce((sum, c) => sum + (c.canoneMensile || 0), 0);
  }, [contrattiAttivi]);

  const totaleRicaviSoggiorni = useMemo(() => {
    return soggiorni.reduce((sum, s) => sum + (s.canoneTotale || 0), 0);
  }, [soggiorni]);

  // ==========================================
  // 2. DETTAGLIO ANALITICO SPESE & RIPARTIZIONE PER [ANDAMENTO]
  // Filtrato dinamicamente per trendYearFilter (01/01 - 31/12) e trendImmobileFilter
  // Distinzione Quota Inquilini e Quota Proprietà per Luce, Gas, Acqua, TARI, Manutenzione
  // ==========================================
  const andamentoExpenseData = useMemo(() => {
    const isAllYears = trendYearFilter === 'TUTTI';
    const isAllImm = trendImmobileFilter === 'TUTTI';
    const selYearNum = !isAllYears ? parseInt(trendYearFilter, 10) : null;

    const matchImm = (code?: string) => {
      if (isAllImm || !code) return true;
      return matchesImmobile(code, trendImmobileFilter);
    };

    const targetSpese = spese.filter(s => {
      if (!matchImm(s.immobile)) return false;
      if (selYearNum !== null) {
        const d = parseDateFlexible(s.periodoA || s.dataEmissione || s.emessa);
        if (!d || d.getFullYear() !== selYearNum) return false;
      }
      return true;
    });

    const targetManut = manutenzioni.filter(m => {
      if (!matchImm(m.immobile)) return false;
      if (selYearNum !== null) {
        const d = parseDateFlexible(m.data);
        if (!d || d.getFullYear() !== selYearNum) return false;
      }
      return true;
    });

    const calcFor = (tipo: TipoUtenza) => {
      const sp = targetSpese.filter(s => s.tipoUtenza === tipo);
      const ripList = sp.map(s => calcolaRipartizioneBolletta(s, immobili, inquilini, contratti));
      const tot = sp.reduce((acc, s) => acc + s.importoTotale, 0);
      const inq = ripList.reduce((acc, c) => acc + c.importoInquilino, 0);
      const prop = ripList.reduce((acc, c) => acc + c.importoProprietario, 0);
      return { tot, inq, prop, count: sp.length };
    };

    const luce = calcFor('LUCE');
    const gas = calcFor('GAS');
    const acqua = calcFor('ACQUA');
    const tari = calcFor('TARI');

    const manutBollette = targetSpese.filter(s => s.tipoUtenza === 'MANUTENZIONE');
    const ripManutBollette = manutBollette.map(s => calcolaRipartizioneBolletta(s, immobili, inquilini, contratti));
    const inqManutBollette = ripManutBollette.reduce((acc, c) => acc + c.importoInquilino, 0);
    const propManutBollette = ripManutBollette.reduce((acc, c) => acc + c.importoProprietario, 0);

    const totManut = targetManut.reduce((acc, m) => acc + m.importo, 0) + manutBollette.reduce((acc, s) => acc + s.importoTotale, 0);
    const countManut = targetManut.length + manutBollette.length;
    const inqManut = inqManutBollette;
    const propManut = targetManut.reduce((acc, m) => acc + m.importo, 0) + propManutBollette;

    const altro = calcFor('ALTRE SPESE');
    const condominio = calcFor('CONDOMINIO');
    const totAltro = altro.tot + condominio.tot;
    const countAltro = altro.count + condominio.count;
    const inqAltro = altro.inq + condominio.inq;
    const propAltro = altro.prop + condominio.prop;

    const totalVal = luce.tot + gas.tot + acqua.tot + tari.tot + totManut + totAltro;
    const totalInq = luce.inq + gas.inq + acqua.inq + tari.inq + inqManut + inqAltro;
    const totalProp = luce.prop + gas.prop + acqua.prop + tari.prop + propManut + propAltro;

    const slices: ExpenseSlice[] = [
      {
        key: 'luce',
        label: '⚡ Energia / Luce',
        value: luce.tot,
        color: '#06b6d4',
        count: luce.count,
        quotaInquilini: luce.inq,
        quotaProprietario: luce.prop,
      },
      {
        key: 'gas',
        label: '🔥 Gas Metano',
        value: gas.tot,
        color: '#f59e0b',
        count: gas.count,
        quotaInquilini: gas.inq,
        quotaProprietario: gas.prop,
      },
      {
        key: 'acqua',
        label: '💧 Acqua & Fognatura',
        value: acqua.tot,
        color: '#3b82f6',
        count: acqua.count,
        quotaInquilini: acqua.inq,
        quotaProprietario: acqua.prop,
      },
      {
        key: 'tari',
        label: '🗑️ TARI (Rifiuti)',
        value: tari.tot,
        color: '#10b981',
        count: tari.count,
        quotaInquilini: tari.inq,
        quotaProprietario: tari.prop,
      },
      {
        key: 'manutenzione',
        label: '🛠️ Manutenzione',
        value: totManut,
        color: '#ec4899',
        count: countManut,
        quotaInquilini: inqManut,
        quotaProprietario: propManut,
      },
      ...(totAltro > 0 ? [{
        key: 'altro',
        label: '📑 Condominio / Altre Spese',
        value: totAltro,
        color: '#8b5cf6',
        count: countAltro,
        quotaInquilini: inqAltro,
        quotaProprietario: propAltro,
      }] : []),
    ];

    return { 
      slices, 
      totalVal, 
      totalInq, 
      totalProp,
      categories: {
        luce,
        gas,
        acqua,
        tari,
        manutenzione: { tot: totManut, inq: inqManut, prop: propManut, count: countManut },
        altro: { tot: totAltro, inq: inqAltro, prop: propAltro, count: countAltro }
      }
    };
  }, [spese, manutenzioni, trendYearFilter, trendImmobileFilter, immobili, inquilini, contratti]);

  // ==========================================
  // 4. POSIZIONI APERTE, SCADUTI & INSOLUTI (Sezione 3)
  // ==========================================
  const bolletteNonPagate = useMemo(() => {
    return spese.filter(s => !s.pagata).map(s => {
      const rip = calcolaRipartizioneBolletta(s, immobili, inquilini, contratti);
      const dScad = parseDateFlexible(s.dataScadenza || s.periodoA);
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      let giorniRitardo = 0;
      let isScaduta = false;
      if (dScad) {
        dScad.setHours(0, 0, 0, 0);
        const diffMs = today.getTime() - dScad.getTime();
        giorniRitardo = Math.floor(diffMs / (1000 * 60 * 60 * 24));
        isScaduta = giorniRitardo > 0;
      }

      return {
        spesa: s,
        ripartizione: rip,
        dataScadenzaStr: s.dataScadenza || s.periodoA || 'Non indicata',
        giorniRitardo,
        isScaduta,
      };
    });
  }, [spese, immobili, inquilini, contratti]);

  const canoniInsoluti = useMemo(() => {
    const list: {
      id: string;
      contratto: ContrattoFitto;
      inquilinoNome: string;
      immobile: string;
      meseRiferimento: string;
      anno: number;
      meseNumero: number;
      dataScadenzaStr: string;
      importoDovuto: number;
      giorniRitardo: number;
      ricevutaEsistente?: RicevutaFitto;
      statoPagamento: 'non_emessa' | 'emessa_non_pagata';
    }[] = [];

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const currentYear = today.getFullYear();
    const currentMonth = today.getMonth() + 1; // 1-12

    // Controlla tutti i contratti (attivi e storici) che hanno avuto mensilità scadute
    contratti.forEach(c => {
      const canone = c.canoneMensile;
      if (!canone || canone <= 0) return;

      const dInizio = parseDateFlexible(c.dataInizio);
      const dFine = parseDateFlexible(c.dataFineEffettiva || c.dataFineIniziale);
      if (!dInizio) return;

      const gScad = c.giornoScadenzaPagamento || 5;

      let y = dInizio.getFullYear();
      let m = dInizio.getMonth() + 1;

      while (y < currentYear || (y === currentYear && m <= currentMonth)) {
        const dMese = new Date(y, m - 1, gScad);
        
        // Se il contratto è cessato prima di questa scadenza, termina ciclo per questo contratto
        if (dFine && dMese > dFine) break;

        // Se la data di scadenza è futura rispetto a oggi, non è ancora insoluta
        if (dMese > today) {
          m++;
          if (m > 12) { m = 1; y++; }
          continue;
        }

        const meseNome = MESI_NOMI_IT[m - 1];
        const meseLabel = `${meseNome} ${y}`;
        const dataScadStr = `${String(gScad).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;

        // Cerca ricevuta collegata a questo contratto e mese/anno
        const ricEsistente = (ricevute || []).find(r => {
          const matchCtr = (r.contrattoId === c.id || r.contract_id === c.id || r.contract_id === c.contract_id || (r.inquilinoNome && c.inquilinoNome && r.inquilinoNome.toLowerCase() === c.inquilinoNome.toLowerCase()));
          const matchMese = r.mese && (
            r.mese.toLowerCase().includes(meseNome.toLowerCase()) &&
            (r.anno === y || r.mese.includes(String(y)))
          );
          return matchCtr && matchMese;
        });

        // Controllo Doppia Condizione (Requisito 3):
        // Una mensilità di fitto NON costituisce insoluto se soddisfa almeno una di queste due condizioni:
        // 1. La ricevuta è stata emessa (haRicevutaEmessa).
        // 2. Il pagamento è stato registrato manualmente (o coperto da cauzione).
        const haRicevutaEmessa = Boolean(ricEsistente);
        const haPagamentoRegistrato = Boolean(ricEsistente && ricEsistente.stato === 'pagata');

        // Controllo Scomputo Deposito Cauzionale a Fine Locazione:
        // I mesi coperti da cauzione risultano saldati e NON generano MAI insoluti
        const hasScomputo = Boolean(c.scomputoCauzioneFineLocazione);
        const mesiScomputo = c.mesiScomputoCauzione || (canone > 0 ? Math.max(1, Math.floor((c.deposito || 0) / canone)) : 0);
        let copertoDaCauzione = false;
        if (hasScomputo && mesiScomputo > 0 && dFine) {
          const diffMonthsFromEnd = (dFine.getFullYear() - y) * 12 + (dFine.getMonth() + 1 - m);
          if (diffMonthsFromEnd >= 0 && diffMonthsFromEnd < mesiScomputo) {
            copertoDaCauzione = true;
          }
        }

        // Se la ricevuta è emessa oppure il pagamento è registrato oppure è coperto da cauzione, NON è insoluto
        if (haRicevutaEmessa || haPagamentoRegistrato || copertoDaCauzione) {
          m++;
          if (m > 12) { m = 1; y++; }
          continue;
        }

        // Se siamo qui, il canone è insoluto:
        // o privo di ricevuta (non emessa) o con ricevuta non ancora incassata (emessa_non_pagata)
        const diffMs = today.getTime() - dMese.getTime();
        const giorni = Math.max(1, Math.floor(diffMs / (1000 * 60 * 60 * 24)));

        list.push({
          id: `ins-${c.id}-${y}-${m}`,
          contratto: c,
          inquilinoNome: c.inquilinoNome || 'Inquilino',
          immobile: c.immobile,
          meseRiferimento: meseLabel,
          anno: y,
          meseNumero: m,
          dataScadenzaStr: dataScadStr,
          importoDovuto: canone,
          giorniRitardo: giorni,
          ricevutaEsistente: ricEsistente,
          statoPagamento: ricEsistente ? 'emessa_non_pagata' : 'non_emessa',
        });

        m++;
        if (m > 12) {
          m = 1;
          y++;
        }
      }
    });

    return list.sort((a, b) => b.giorniRitardo - a.giorniRitardo);
  }, [contratti, ricevute]);

  const handleSegnaCanonePagato = (ins: typeof canoniInsoluti[0]) => {
    if (ins.ricevutaEsistente) {
      const updatedRic: RicevutaFitto = {
        ...ins.ricevutaEsistente,
        stato: 'pagata',
      };
      if (onSaveRicevuta) {
        onSaveRicevuta(updatedRic);
      }
      showToast(`Ricevuta N° ${updatedRic.numeroRicevuta} per ${ins.inquilinoNome} registrata come PAGATA!`, 'success');
    } else {
      const now = new Date();
      const dataStr = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
      const ricNum = `RIC-${ins.anno}-${String(Math.floor(Math.random() * 900) + 100)}`;
      
      const newRic: RicevutaFitto = {
        id: `ric-${ins.anno}-${ins.meseNumero}-${Date.now()}`,
        numeroRicevuta: ricNum,
        anno: ins.anno,
        mese: ins.meseRiferimento,
        periodoDa: `01/${String(ins.meseNumero).padStart(2, '0')}/${ins.anno}`,
        periodoA: `${new Date(ins.anno, ins.meseNumero, 0).getDate()}/${String(ins.meseNumero).padStart(2, '0')}/${ins.anno}`,
        immobile: ins.immobile,
        inquilinoNome: ins.inquilinoNome,
        inquilinoId: ins.contratto.inquilinoId,
        tenant_id: ins.contratto.inquilinoId,
        contrattoId: ins.contratto.id,
        contract_id: ins.contratto.contract_id || ins.contratto.id,
        dataEmissione: dataStr,
        canoneMensile: ins.importoDovuto,
        speseAccessorie: 0,
        totale: ins.importoDovuto,
        tipoDocumento: 'canone_fitto',
        marcaDaBollo: ins.importoDovuto > 77.47,
        metodoPagamento: 'Bonifico Bancario',
        stato: 'pagata',
        note: `Canone di ${ins.meseRiferimento} registrato e incassato direttamente da Cruscotto Insoluti.`,
      };

      if (onSaveRicevuta) {
        onSaveRicevuta(newRic);
      }
      showToast(`Canone di ${ins.meseRiferimento} per ${ins.inquilinoNome} registrato e marcato come PAGATO / INCASSATO!`, 'success');
    }
  };

  const totaleBolletteInsolute = bolletteNonPagate.reduce((sum, b) => sum + b.spesa.importoTotale, 0);
  const totaleCanoniInsoluti = canoniInsoluti.reduce((sum, c) => sum + c.importoDovuto, 0);
  const totaleInsolutiGlobale = totaleBolletteInsolute + totaleCanoniInsoluti;
  const conteggioInsolutiTotali = bolletteNonPagate.length + canoniInsoluti.length;

  const handleCopySollecito = (ins: typeof canoniInsoluti[0]) => {
    const prop = proprietari.find(p => p.immobiliAssegnati.includes(ins.immobile));
    const testo = `Gentile ${ins.inquilinoNome},\nLe ricordiamo che per l'immobile ${ins.immobile} risulta in sospeso il canone di locazione di ${ins.meseRiferimento} per un importo di € ${ins.importoDovuto.toFixed(2)} (scaduto il ${ins.dataScadenzaStr}).\n${prop?.iban ? `Coordinate IBAN per il bonifico: ${prop.iban}` : ''}\nRestiamo a disposizione per qualsiasi chiarimento. Cordiali saluti.`;
    navigator.clipboard.writeText(testo);
    showToast(`Testo di sollecito per ${ins.inquilinoNome} copiato negli appunti!`, 'success');
  };

  // ==========================================
  // 4. SEZIONE 4: [ANDAMENTO] (ANALISI STORICA & TREND)
  // Elaborazione Dati Grafico a Linee e Marker
  // ==========================================

  // Calcolo Punti Trend: o Pluriennale (TUTTI GLI ANNI) o Mensile per l'anno selezionato
  const trendPoints = useMemo<TrendDataPoint[]>(() => {
    const isAllYears = trendYearFilter === 'TUTTI';
    const isAllImm = trendImmobileFilter === 'TUTTI';

    const matchImm = (code?: string) => {
      if (isAllImm || !code) return true;
      return matchesImmobile(code, trendImmobileFilter);
    };

    if (isAllYears) {
      // Vista Pluriennale: un punto per ciascun anno (ordinati cronologicamente da meno recente a più recente)
      const sortedYears = [...availableYears].sort((a, b) => a - b);

      return sortedYears.map(yr => {
        // Canoni Standard dell'anno: dalle ricevute o dai contratti con reale vigenza nell'anno (divieto * 12 fittizio)
        const ricAnno = ricevute.filter(r => r.anno === yr && matchImm(r.immobile));
        let canoniStd = 0;
        if (ricAnno.length > 0) {
          canoniStd = ricAnno.reduce((sum, r) => sum + r.canoneMensile, 0);
        } else {
          // Calcola mese per mese (0..11) i contratti con effettiva vigenza nell'anno
          for (let m = 0; m < 12; m++) {
            const mStart = new Date(yr, m, 1);
            const mEnd = new Date(yr, m + 1, 0, 23, 59, 59);
            contratti.forEach(c => {
              if (!matchImm(c.immobile)) return;
              const dInizio = parseDateFlexible(c.dataInizio);
              if (!dInizio) return;
              const dFine = parseDateFlexible(c.dataFineEffettiva || c.dataFineIniziale);
              if (dInizio <= mEnd && (!dFine || dFine >= mStart)) {
                canoniStd += (c.canoneMensile || 0);
              }
            });
          }
        }

        // Ricavi Soggiorni dell'anno
        const soggAnno = soggiorni.filter(s => {
          if (!matchImm(s.immobileCodice)) return false;
          const d = parseDateFlexible(s.checkIn);
          return d && d.getFullYear() === yr;
        });
        const ricaviSogg = soggAnno.reduce((sum, s) => sum + (s.canoneTotale || 0), 0);

        const entrate = canoniStd + ricaviSogg;

        // Uscite dell'anno: bollette quota proprietario + manutenzioni
        const speseAnno = spese.filter(s => {
          if (!matchImm(s.immobile)) return false;
          const d = parseDateFlexible(s.dataEmissione || s.emessa || s.periodoA);
          return d && d.getFullYear() === yr;
        });
        const calcoliAnno = speseAnno.map(s => calcolaRipartizioneBolletta(s, immobili, inquilini, contratti));
        const usciteBollette = calcoliAnno.reduce((sum, c) => sum + c.importoProprietario, 0);

        const manutAnno = manutenzioni.filter(m => {
          if (!matchImm(m.immobile)) return false;
          const d = parseDateFlexible(m.data);
          return d && d.getFullYear() === yr;
        });
        const usciteManut = manutAnno.reduce((sum, m) => sum + m.importo, 0);

        const uscite = usciteBollette + usciteManut;
        const bilancioNetto = entrate - uscite;

        return {
          key: `yr-${yr}`,
          label: `Anno ${yr}`,
          shortLabel: `${yr}`,
          entrate,
          uscite,
          bilancioNetto,
          canoniStandard: canoniStd,
          ricaviSoggiorni: ricaviSogg,
        };
      });
    } else {
      // Vista Mensile per l'anno selezionato (12 Mesi da Gennaio a Dicembre)
      const selectedYearNum = parseInt(trendYearFilter, 10);

      return Array.from({ length: 12 }, (_, idx) => {
        const monthNum = idx + 1; // 1-12
        const meseNome = MESI_NOMI_IT[idx];
        const meseShort = MESI_SHORT_IT[idx];

        // Ricevute del mese
        const ricMese = ricevute.filter(r => {
          if (!matchImm(r.immobile)) return false;
          if (r.anno !== selectedYearNum) return false;
          return r.mese && r.mese.toLowerCase().includes(meseNome.toLowerCase());
        });

        // Se non ci sono ricevute archiviate, calcola da canone contratti attivi nel mese
        let canoniStd = 0;
        if (ricMese.length > 0) {
          canoniStd = ricMese.reduce((sum, r) => sum + r.canoneMensile, 0);
        } else {
          contratti.forEach(c => {
            if (!matchImm(c.immobile)) return;
            const dStart = parseDateFlexible(c.dataInizio);
            const dEnd = parseDateFlexible(c.dataFineEffettiva || c.dataFineIniziale);
            const dPoint = new Date(selectedYearNum, idx, 15);
            if (dStart && dStart <= dPoint && (!dEnd || dEnd >= dPoint)) {
              canoniStd += (c.canoneMensile || 0);
            }
          });
        }

        // Soggiorni del mese
        const soggMese = soggiorni.filter(s => {
          if (!matchImm(s.immobileCodice)) return false;
          const d = parseDateFlexible(s.checkIn);
          return d && d.getFullYear() === selectedYearNum && (d.getMonth() + 1) === monthNum;
        });
        const ricaviSogg = soggMese.reduce((sum, s) => sum + (s.canoneTotale || 0), 0);

        const entrate = canoniStd + ricaviSogg;

        // Uscite del mese
        const speseMese = spese.filter(s => {
          if (!matchImm(s.immobile)) return false;
          const d = parseDateFlexible(s.dataEmissione || s.emessa || s.periodoA);
          return d && d.getFullYear() === selectedYearNum && (d.getMonth() + 1) === monthNum;
        });
        const calcoliMese = speseMese.map(s => calcolaRipartizioneBolletta(s, immobili, inquilini, contratti));
        const usciteBollette = calcoliMese.reduce((sum, c) => sum + c.importoProprietario, 0);

        const manutMese = manutenzioni.filter(man => {
          if (!matchImm(man.immobile)) return false;
          const d = parseDateFlexible(man.data);
          return d && d.getFullYear() === selectedYearNum && (d.getMonth() + 1) === monthNum;
        });
        const usciteManut = manutMese.reduce((sum, man) => sum + man.importo, 0);

        const uscite = usciteBollette + usciteManut;
        const bilancioNetto = entrate - uscite;

        return {
          key: `m-${selectedYearNum}-${monthNum}`,
          label: `${meseNome} ${selectedYearNum}`,
          shortLabel: meseShort,
          entrate,
          uscite,
          bilancioNetto,
          canoniStandard: canoniStd,
          ricaviSoggiorni: ricaviSogg,
        };
      });
    }
  }, [trendYearFilter, trendImmobileFilter, availableYears, ricevute, contratti, soggiorni, spese, manutenzioni, immobili, inquilini]);

  // Statistiche del trend filtrato
  const trendTotEntrate = useMemo(() => trendPoints.reduce((sum, d) => sum + d.entrate, 0), [trendPoints]);
  const trendTotUscite = useMemo(() => trendPoints.reduce((sum, d) => sum + d.uscite, 0), [trendPoints]);
  const trendTotNetto = useMemo(() => trendPoints.reduce((sum, d) => sum + d.bilancioNetto, 0), [trendPoints]);
  const trendMargine = trendTotEntrate > 0 ? ((trendTotNetto / trendTotEntrate) * 100).toFixed(1) : '0';

  return (
    <div className="space-y-6">
      
      {/* 1. HEADER GENERALE DEL CRUSCOTTO IMMOBILIARE */}
      <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-[#0b1329] border-2 border-slate-300 dark:border-[#334155] shadow-2xl space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="p-2 rounded-xl bg-cyan-500/20 text-cyan-700 dark:text-[#06b6d4]">
                <Building2 className="w-5 h-5" />
              </span>
              <h2 className="text-base sm:text-xl md:text-2xl font-black text-slate-900 dark:text-white">
                Cruscotto Immobiliare, Scadenze & Insoluti
              </h2>
              <span className="px-2.5 py-0.5 rounded-full bg-cyan-50/90 dark:bg-cyan-950/80 text-cyan-700 dark:text-cyan-300 border border-cyan-300 dark:border-cyan-700/60 font-mono text-xs font-black">
                {APP_VERSION}
              </span>
              <InfoButton
                title="Cruscotto Principale Gestione Immobiliare"
                text="Area direzionale a 3 Sezioni: [ANDAMENTO] per controllo finanziario, dettaglio analitico spese per tipologia (Luce, Gas, Acqua, TARI, Manutenzione) e trend con grafico a linee e punti; [SCADENZE & RICEVUTE] con Scadenzario Globale Automatico; [SCADUTI & INSOLUTI] per monitoraggio bollette e canoni scoperti."
              />
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 font-medium">
              Gestione integrata di {totalImmobili} unità immobiliari • {contrattiAttivi.length} contratti attivi • Canoni standard € {totaleCanoniStandardMensili.toLocaleString('it-IT', { minimumFractionDigits: 2 })}/mese • Soggiorni registrati: € {totaleRicaviSoggiorni.toLocaleString('it-IT', { minimumFractionDigits: 2 })}
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => onNavigate('fitto_ripartizioni')}
              className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-750 text-slate-900 dark:text-white font-bold text-xs border border-slate-300 dark:border-slate-700 flex items-center gap-1.5 transition active:scale-95 cursor-pointer shadow-md"
            >
              <span>Fitto & Ripartizioni</span>
              <ArrowUpRight className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
            </button>
            <button
              onClick={() => onNavigate('ricevute')}
              className="px-3.5 py-2 rounded-xl bg-violet-50/90 dark:bg-violet-950/70 hover:bg-violet-100 dark:hover:bg-violet-900 text-violet-800 dark:text-violet-200 font-bold text-xs border border-violet-300 dark:border-violet-700/60 flex items-center gap-1.5 transition active:scale-95 cursor-pointer shadow-md"
            >
              <Receipt className="w-4 h-4 text-violet-600 dark:text-violet-400" />
              <span>Archivio Ricevute</span>
            </button>
          </div>
        </div>

        {/* 2. STRUTTURA GENERALE A 3 SEZIONI (PULIZIA TOTALE ETICHETTE - NESSUNA PAROLA 'TAB') */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-300 dark:border-[#334155]/60">
          
          {/* SEZIONE 1: [ANDAMENTO] (Controllo Finanziario, Trend & Spese) */}
          <button
            type="button"
            onClick={() => setActiveSezione('andamento')}
            className={`p-3.5 rounded-2xl flex items-center justify-between gap-2 border-2 transition cursor-pointer text-left ${
              activeSezione === 'andamento'
                ? 'bg-indigo-50/90 dark:bg-indigo-950/60 border-indigo-500 text-slate-900 dark:text-white shadow-xl shadow-indigo-500/15 dark:shadow-indigo-950/40 ring-1 ring-indigo-500/40'
                : 'bg-white dark:bg-[#0f172a] border-slate-300 dark:border-[#334155] text-slate-700 dark:text-slate-300 hover:border-slate-500'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <div className={`p-2 rounded-xl ${activeSezione === 'andamento' ? 'bg-indigo-500 text-white' : 'bg-slate-100 dark:bg-slate-800 text-indigo-600 dark:text-indigo-400'}`}>
                <LineChartIcon className="w-4 h-4" />
              </div>
              <div>
                <span className="text-xs font-black block text-slate-900 dark:text-white uppercase tracking-wider">
                  [ANDAMENTO]
                </span>
                <span className="text-[10px] text-slate-600 dark:text-slate-400 font-medium">
                  (Controllo Finanziario, Trend & Spese)
                </span>
              </div>
            </div>
            <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-lg bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border border-indigo-300 dark:border-indigo-800/80">
              Trend & Spese
            </span>
          </button>

          {/* SEZIONE 2: [SCADENZE & RICEVUTE] (Scadenzario Canoni di Fitto) */}
          <button
            type="button"
            onClick={() => setActiveSezione('scadenze_ricevute')}
            className={`p-3.5 rounded-2xl flex items-center justify-between gap-2 border-2 transition cursor-pointer text-left ${
              activeSezione === 'scadenze_ricevute'
                ? 'bg-emerald-50/90 dark:bg-emerald-950/60 border-emerald-500 text-slate-900 dark:text-white shadow-xl shadow-emerald-500/15 dark:shadow-emerald-950/40 ring-1 ring-emerald-500/40'
                : 'bg-white dark:bg-[#0f172a] border-slate-300 dark:border-[#334155] text-slate-700 dark:text-slate-300 hover:border-slate-500'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <div className={`p-2 rounded-xl ${activeSezione === 'scadenze_ricevute' ? 'bg-emerald-500 text-black' : 'bg-slate-100 dark:bg-slate-800 text-emerald-600 dark:text-emerald-400'}`}>
                <Calendar className="w-4 h-4" />
              </div>
              <div>
                <span className="text-xs font-black block text-slate-900 dark:text-white uppercase tracking-wider">
                  [SCADENZE & RICEVUTE]
                </span>
                <span className="text-[10px] text-slate-600 dark:text-slate-400 font-medium">
                  (Scadenzario Canoni Fitto)
                </span>
              </div>
            </div>
            <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800/80">
              {contrattiAttivi.length} Contratti
            </span>
          </button>

          {/* SEZIONE 3: [SCADUTI & INSOLUTI] (Bollette & Canoni Scoperti) */}
          <button
            type="button"
            onClick={() => setActiveSezione('scaduti_insoluti')}
            className={`p-3.5 rounded-2xl flex items-center justify-between gap-2 border-2 transition cursor-pointer text-left ${
              activeSezione === 'scaduti_insoluti'
                ? 'bg-rose-50/90 dark:bg-rose-950/60 border-rose-500 text-slate-900 dark:text-white shadow-xl shadow-rose-500/15 dark:shadow-rose-950/40 ring-1 ring-rose-500/40'
                : 'bg-white dark:bg-[#0f172a] border-slate-300 dark:border-[#334155] text-slate-700 dark:text-slate-300 hover:border-slate-500'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <div className={`p-2 rounded-xl ${activeSezione === 'scaduti_insoluti' ? 'bg-rose-500 text-white' : 'bg-slate-100 dark:bg-slate-800 text-rose-600 dark:text-rose-400'}`}>
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div>
                <span className="text-xs font-black block text-slate-900 dark:text-white uppercase tracking-wider">
                  [SCADUTI & INSOLUTI]
                </span>
                <span className="text-[10px] text-slate-600 dark:text-slate-400 font-medium">
                  (Bollette & Canoni Scoperti)
                </span>
              </div>
            </div>
            <span className={`text-xs font-mono font-bold px-2 py-0.5 rounded-lg border ${
              conteggioInsolutiTotali > 0
                ? 'bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-800/80 animate-pulse'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-300 dark:border-slate-700'
            }`}>
              {conteggioInsolutiTotali} Posizioni
            </span>
          </button>
        </div>
      </div>


      {/* ============================================================== */}
      {/* SEZIONE 2: [SCADENZE & RICEVUTE] (Scadenzario Globale Automatico) */}
      {/* ============================================================== */}
      {activeSezione === 'scadenze_ricevute' && (
        <ScadenzarioGlobale
          contratti={contratti}
          immobili={immobili}
          inquilini={inquilini}
          spese={spese}
          ricevute={ricevute || []}
          onSaveRicevuta={(ric) => {
            if (onSaveRicevuta) onSaveRicevuta(ric);
          }}
          onSaveMultipleRicevute={(rics) => {
            if (onSaveMultipleRicevute) onSaveMultipleRicevute(rics);
          }}
          onMarkSpeseQuietanziate={onMarkSpeseQuietanziate}
          onNavigateToArchivio={() => onNavigate('ricevute')}
        />
      )}

      {/* ============================================================== */}
      {/* SEZIONE 3: [SCADUTI & INSOLUTI] (Bollette & Canoni Scoperti) */}
      {/* ============================================================== */}
      {activeSezione === 'scaduti_insoluti' && (
        <div className="space-y-6">
          
          {/* Header & KPI Card Posizioni Aperte */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            
            {/* Totale Debito / Insoluti Complessivo */}
            <div className="p-4 rounded-2xl bg-white dark:bg-[#0b1329] border-2 border-rose-500/70 shadow-lg shadow-rose-500/15 dark:shadow-rose-950/30">
              <div className="flex items-center justify-between text-slate-900 dark:text-white text-xs font-bold">
                <span>Totale Posizioni Aperte</span>
                <div className="p-2 rounded-xl bg-rose-500/20 text-rose-600 dark:text-rose-400">
                  <AlertTriangle className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2 text-2xl font-black font-mono text-rose-600 dark:text-rose-400">
                € {totaleInsolutiGlobale.toLocaleString('it-IT', { minimumFractionDigits: 2 })}
              </div>
              <span className="text-[11px] text-slate-600 dark:text-slate-400 flex items-center gap-1 mt-1 font-medium">
                {conteggioInsolutiTotali} partite in sospeso da saldare
              </span>
            </div>

            {/* Bollette Fornitori Non Pagate */}
            <div className="p-4 rounded-2xl bg-white dark:bg-[#0b1329] border-2 border-slate-300 dark:border-[#334155] shadow-lg">
              <div className="flex items-center justify-between text-slate-900 dark:text-white text-xs font-bold">
                <span>Bollette Utenze Non Pagate</span>
                <div className="p-2 rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-400">
                  <Zap className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2 text-2xl font-black font-mono text-amber-600 dark:text-amber-400">
                € {totaleBolletteInsolute.toLocaleString('it-IT', { minimumFractionDigits: 2 })}
              </div>
              <span className="text-[11px] text-slate-600 dark:text-slate-400 flex items-center gap-1 mt-1 font-medium">
                {bolletteNonPagate.length} fatture con pagamento in sospeso
              </span>
            </div>

            {/* Canoni di Locazione Non Incassati */}
            <div className="p-4 rounded-2xl bg-white dark:bg-[#0b1329] border-2 border-slate-300 dark:border-[#334155] shadow-lg">
              <div className="flex items-center justify-between text-slate-900 dark:text-white text-xs font-bold">
                <span>Canoni di Fitto Non Incassati</span>
                <div className="p-2 rounded-xl bg-orange-500/20 text-orange-600 dark:text-orange-400">
                  <Users className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2 text-2xl font-black font-mono text-orange-600 dark:text-orange-400">
                € {totaleCanoniInsoluti.toLocaleString('it-IT', { minimumFractionDigits: 2 })}
              </div>
              <span className="text-[11px] text-slate-600 dark:text-slate-400 flex items-center gap-1 mt-1 font-medium">
                {canoniInsoluti.length} mensilità non saldate dagli inquilini
              </span>
            </div>

            {/* Indice di Regolarità */}
            <div className="p-4 rounded-2xl bg-white dark:bg-[#0b1329] border-2 border-slate-300 dark:border-[#334155] shadow-lg">
              <div className="flex items-center justify-between text-slate-900 dark:text-white text-xs font-bold">
                <span>Regolarità Contabile</span>
                <div className="p-2 rounded-xl bg-cyan-500/20 text-cyan-600 dark:text-cyan-400">
                  <ShieldCheck className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2 text-2xl font-black font-mono text-cyan-700 dark:text-cyan-300">
                {conteggioInsolutiTotali === 0 ? '100%' : `${Math.max(10, 100 - conteggioInsolutiTotali * 5)}%`}
              </div>
              <span className="text-[11px] text-slate-600 dark:text-slate-400 flex items-center gap-1 mt-1 font-medium">
                {conteggioInsolutiTotali === 0 ? 'Tutte le posizioni in regola' : 'Attenzione: ritardi attivi'}
              </span>
            </div>
          </div>

          {/* Barra Filtri Tipo Insoluto */}
          <div className="flex items-center gap-2 p-2 rounded-2xl bg-white dark:bg-[#0b1329] border-2 border-slate-300 dark:border-[#334155] flex-wrap">
            <span className="text-xs font-black text-slate-900 dark:text-white px-2">Visualizza:</span>
            <button
              type="button"
              onClick={() => setFiltroInsolutiTipo('TUTTI')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                filtroInsolutiTipo === 'TUTTI'
                  ? 'bg-rose-600 text-white shadow-md'
                  : 'bg-white dark:bg-[#0f172a] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              Tutte le Posizioni ({conteggioInsolutiTotali})
            </button>
            <button
              type="button"
              onClick={() => setFiltroInsolutiTipo('CANONI')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                filtroInsolutiTipo === 'CANONI'
                  ? 'bg-orange-600 text-white shadow-md'
                  : 'bg-white dark:bg-[#0f172a] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              Canoni Non Pagati ({canoniInsoluti.length})
            </button>
            <button
              type="button"
              onClick={() => setFiltroInsolutiTipo('BOLLETTE')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                filtroInsolutiTipo === 'BOLLETTE'
                  ? 'bg-amber-600 text-white shadow-md'
                  : 'bg-white dark:bg-[#0f172a] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              Bollette Fornitori Non Pagate ({bolletteNonPagate.length})
            </button>
          </div>

          {/* SOTTO-SEZIONE 1: CANONI NON PAGATI / INSOLUTI CONDUTTORI */}
          {(filtroInsolutiTipo === 'TUTTI' || filtroInsolutiTipo === 'CANONI') && (
            <div className="p-5 rounded-3xl bg-white dark:bg-[#0b1329] border-2 border-slate-300 dark:border-[#334155] shadow-xl space-y-4">
              <div className="flex items-center justify-between border-b border-slate-300 dark:border-[#334155]/60 pb-3">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-xl bg-orange-500/20 text-orange-600 dark:text-orange-400">
                    <Users className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-slate-900 dark:text-white">
                      Canoni di Locazione Non Saldati / Ritardi Conduttori
                    </h3>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 font-medium">
                      Mesi di locazione scaduti senza registrazione di incasso o ricevuta quietanziata
                    </p>
                  </div>
                </div>
                <span className="text-xs font-mono font-black text-orange-600 dark:text-orange-400">
                  {canoniInsoluti.length} Mesi Insoluti
                </span>
              </div>

              {canoniInsoluti.length === 0 ? (
                <div className="py-8 text-center text-slate-600 dark:text-slate-400 font-medium space-y-2">
                  <CheckCircle2 className="w-8 h-8 text-emerald-600 dark:text-emerald-400 mx-auto" />
                  <p className="text-sm text-emerald-700 dark:text-emerald-300 font-bold">Nessun canone in ritardo o insoluto!</p>
                  <p className="text-xs text-slate-500">Tutti i pagamenti dei conduttori risultano in regola.</p>
                </div>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-[#334155]/50">
                  {canoniInsoluti.map((ins) => (
                    <div key={ins.id} className="py-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-slate-900 dark:text-white text-xs">{ins.inquilinoNome}</span>
                          <span className="font-mono text-[10px] text-cyan-700 dark:text-cyan-300 bg-cyan-50 dark:bg-cyan-950 px-2 py-0.5 rounded border border-cyan-300 dark:border-cyan-800/60">
                            {ins.immobile}
                          </span>
                          <span className="text-xs text-amber-700 dark:text-amber-300 font-bold">
                            Mese: {ins.meseRiferimento}
                          </span>
                          <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-800">
                            In ritardo di {ins.giorniRitardo} gg
                          </span>
                          {ins.statoPagamento === 'emessa_non_pagata' ? (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50/90 dark:bg-amber-950/80 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
                              📄 Ricevuta {ins.ricevutaEsistente?.numeroRicevuta} (Non Incassata)
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-50/90 dark:bg-rose-950/80 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-800">
                              ⏳ Da Emettere / In Sospeso
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400">
                          Scadenza prevista: {ins.dataScadenzaStr} • Contratto: {ins.contratto.contract_id || ins.contratto.id} ({ins.contratto.tipologia})
                        </p>
                      </div>

                      <div className="flex items-center gap-3 justify-between md:justify-end flex-wrap">
                        <span className="text-base font-black font-mono text-orange-600 dark:text-orange-400">
                          € {ins.importoDovuto.toFixed(2)}
                        </span>
                        
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {/* Pulsante Segna come Pagato / Incassato */}
                          <button
                            type="button"
                            onClick={() => handleSegnaCanonePagato(ins)}
                            className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black transition cursor-pointer flex items-center gap-1 shadow-md shadow-emerald-500/15 dark:shadow-emerald-950/40 active:scale-95"
                            title="Registra incasso e imposta lo stato del canone su Pagato"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Segna come Pagato / Incassato</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleCopySollecito(ins)}
                            className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-300 dark:border-slate-600 text-xs font-bold transition cursor-pointer flex items-center gap-1"
                            title="Copia testo sollecito formale negli appunti"
                          >
                            <Copy className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                            <span>Sollecito</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setActiveSezione('scadenze_ricevute');
                              onSelectImmobile(ins.immobile);
                            }}
                            className="px-2.5 py-1.5 rounded-xl bg-indigo-100/80 dark:bg-indigo-900/80 hover:bg-indigo-200 dark:hover:bg-indigo-800 text-indigo-800 dark:text-indigo-200 hover:text-white border border-indigo-300 dark:border-indigo-700/60 text-xs font-bold transition cursor-pointer flex items-center gap-1 shadow-sm"
                            title="Vai alla schermata di emissione ricevute"
                          >
                            <Receipt className="w-3.5 h-3.5" />
                            <span>Scadenzario</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* SOTTO-SEZIONE 2: BOLLETTE UTENZE NON PAGATE / SCADUTE FORNITORI */}
          {(filtroInsolutiTipo === 'TUTTI' || filtroInsolutiTipo === 'BOLLETTE') && (
            <div className="p-5 rounded-3xl bg-white dark:bg-[#0b1329] border-2 border-slate-300 dark:border-[#334155] shadow-xl space-y-4">
              <div className="flex items-center justify-between border-b border-slate-300 dark:border-[#334155]/60 pb-3">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-400">
                    <Zap className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-slate-900 dark:text-white">
                      Bollette & Fatture Utenze Non Pagate
                    </h3>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 font-medium">
                      Fatture fornitori registrate con stato "Non Pagata" o scadenza superata
                    </p>
                  </div>
                </div>
                <span className="text-xs font-mono font-black text-amber-600 dark:text-amber-400">
                  {bolletteNonPagate.length} Bollette Pendenti
                </span>
              </div>

              {bolletteNonPagate.length === 0 ? (
                <div className="py-8 text-center text-slate-600 dark:text-slate-400 font-medium space-y-2">
                  <CheckCircle2 className="w-8 h-8 text-emerald-600 dark:text-emerald-400 mx-auto" />
                  <p className="text-sm text-emerald-700 dark:text-emerald-300 font-bold">Nessuna bolletta insoluta!</p>
                  <p className="text-xs text-slate-500">Tutte le fatture di luce, gas, acqua e TARI risultano pagate.</p>
                </div>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-[#334155]/50">
                  {bolletteNonPagate.map(({ spesa, ripartizione, dataScadenzaStr, giorniRitardo, isScaduta }) => (
                    <div key={spesa.id} className="py-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-xs font-black text-slate-900 dark:text-white">N° {spesa.numeroBolletta}</span>
                          <span className="font-bold text-amber-700 dark:text-amber-300 text-xs">{spesa.tipoUtenza}</span>
                          <span className="text-slate-600 dark:text-slate-400 text-xs">({spesa.fornitore})</span>
                          <span className="font-mono text-[10px] text-cyan-700 dark:text-cyan-300 bg-cyan-50 dark:bg-cyan-950 px-2 py-0.5 rounded border border-cyan-300 dark:border-cyan-800/60">
                            {spesa.immobile}
                          </span>
                          {isScaduta ? (
                            <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-800">
                              Scaduta da {giorniRitardo} gg
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-amber-50 dark:bg-amber-950 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
                              In scadenza ({dataScadenzaStr})
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400">
                          Periodo: {spesa.periodoDa || '—'} - {spesa.periodoA || '—'} • Quota Inquilino: € {ripartizione.importoInquilino.toFixed(2)} • Quota Proprietà: € {ripartizione.importoProprietario.toFixed(2)}
                        </p>
                      </div>

                      <div className="flex items-center gap-3 justify-between md:justify-end">
                        <span className="text-base font-black font-mono text-amber-600 dark:text-amber-400">
                          € {spesa.importoTotale.toFixed(2)}
                        </span>

                        <div className="flex items-center gap-1.5">
                          {onTogglePayment && (
                            <button
                              type="button"
                              onClick={() => {
                                onTogglePayment(spesa.id);
                                showToast(`Bolletta N° ${spesa.numeroBolletta} segnata come pagata!`, 'success');
                              }}
                              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black transition cursor-pointer flex items-center gap-1 shadow-md shadow-emerald-500/15 dark:shadow-emerald-950/40"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Segna Pagata</span>
                            </button>
                          )}

                          {onEditExpense && (
                            <button
                              type="button"
                              onClick={() => onEditExpense(spesa)}
                              className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-300 dark:border-slate-600 text-xs font-bold transition cursor-pointer"
                            >
                              Modifica
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

        </div>
      )}

      {/* ============================================================== */}
      {/* SEZIONE 4: [ANDAMENTO] (Analisi Storica e Trend) */}
      {/* ============================================================== */}
      {activeSezione === 'andamento' && (
        <div className="space-y-6">
          
          {/* Barra Filtri: Anno e Immobile (Ottimizzata per Smartphone) */}
          <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#0b1329] border-2 border-slate-300 dark:border-[#334155] shadow-xl space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <LineChartIcon className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                  Analisi Storica e Trend Finanziario
                </h3>
              </div>
              <span className="text-xs font-mono text-slate-600 dark:text-slate-400 font-bold">
                Monitoraggio Pluriennale & Mensile
              </span>
            </div>

            {/* Controlli Filtro Responsive Fluido */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-slate-300 dark:border-[#334155]/60">
              
              {/* Filtro Anno */}
              <div className="space-y-1">
                <label className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                  <span>Periodo / Anno:</span>
                </label>
                <select
                  value={trendYearFilter}
                  onChange={(e) => setTrendYearFilter(e.target.value)}
                  className="w-full bg-white dark:bg-[#0f172a] border-2 border-slate-300 dark:border-[#334155] focus:border-indigo-500 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white font-bold cursor-pointer"
                >
                  <option value="TUTTI">Tutti gli Anni (Trend Pluriennale)</option>
                  {availableYears.map(yr => (
                    <option key={yr} value={String(yr)}>
                      Anno {yr} (Dettaglio 12 Mesi)
                    </option>
                  ))}
                </select>
              </div>

              {/* Filtro Immobile */}
              <div className="space-y-1">
                <label className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Home className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Unità Immobiliare:</span>
                </label>
                <select
                  value={trendImmobileFilter}
                  onChange={(e) => setTrendImmobileFilter(e.target.value)}
                  className="w-full bg-white dark:bg-[#0f172a] border-2 border-slate-300 dark:border-[#334155] focus:border-indigo-500 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white font-bold cursor-pointer"
                >
                  <option value="TUTTI">Tutti gli Immobili (Patrimonio Complessivo)</option>
                  {immobili.map(imm => (
                    <option key={imm.id} value={imm.codice}>
                      {imm.codice} - {imm.nome}
                    </option>
                  ))}
                </select>
              </div>

            </div>
          </div>

          {/* KPI Riassuntivi del Periodo Filtrato */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            
            {/* Entrate Totali del Periodo */}
            <div className="p-4 rounded-2xl bg-white dark:bg-[#0b1329] border-2 border-slate-300 dark:border-[#334155] shadow-lg">
              <div className="flex items-center justify-between text-slate-900 dark:text-white text-xs font-bold">
                <span>Entrate Totali Periodo</span>
                <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-600 dark:text-emerald-400">
                  <TrendingUp className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2 text-xl sm:text-2xl font-black font-mono text-emerald-600 dark:text-emerald-400">
                € {trendTotEntrate.toLocaleString('it-IT', { minimumFractionDigits: 2 })}
              </div>
              <span className="text-[11px] text-slate-600 dark:text-slate-400 flex items-center gap-1 mt-1 font-medium">
                Canoni standard + affitti brevi
              </span>
            </div>

            {/* Uscite Proprietà del Periodo */}
            <div className="p-4 rounded-2xl bg-white dark:bg-[#0b1329] border-2 border-slate-300 dark:border-[#334155] shadow-lg">
              <div className="flex items-center justify-between text-slate-900 dark:text-white text-xs font-bold">
                <span>Uscite a Carico Proprietà</span>
                <div className="p-2 rounded-xl bg-rose-500/20 text-rose-600 dark:text-rose-400">
                  <Wrench className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2 text-xl sm:text-2xl font-black font-mono text-rose-600 dark:text-rose-400">
                € {trendTotUscite.toLocaleString('it-IT', { minimumFractionDigits: 2 })}
              </div>
              <span className="text-[11px] text-slate-600 dark:text-slate-400 flex items-center gap-1 mt-1 font-medium">
                Bollette scoperte + manutenzioni
              </span>
            </div>

            {/* Bilancio Netto Operativo */}
            <div className="p-4 rounded-2xl bg-white dark:bg-[#0b1329] border-2 border-slate-300 dark:border-[#334155] shadow-lg">
              <div className="flex items-center justify-between text-slate-900 dark:text-white text-xs font-bold">
                <span>Bilancio Netto Operativo</span>
                <div className={`p-2 rounded-xl ${trendTotNetto >= 0 ? 'bg-cyan-500/20 text-cyan-600 dark:text-cyan-400' : 'bg-rose-500/20 text-rose-600 dark:text-rose-400'}`}>
                  <ShieldCheck className="w-4 h-4" />
                </div>
              </div>
              <div className={`mt-2 text-xl sm:text-2xl font-black font-mono ${trendTotNetto >= 0 ? 'text-cyan-700 dark:text-cyan-300' : 'text-rose-600 dark:text-rose-400'}`}>
                € {trendTotNetto.toLocaleString('it-IT', { minimumFractionDigits: 2 })}
              </div>
              <span className="text-[11px] text-slate-600 dark:text-slate-400 flex items-center gap-1 mt-1 font-medium">
                Entrate - Uscite Complessive
              </span>
            </div>

            {/* Margine Redditività */}
            <div className="p-4 rounded-2xl bg-white dark:bg-[#0b1329] border-2 border-slate-300 dark:border-[#334155] shadow-lg">
              <div className="flex items-center justify-between text-slate-900 dark:text-white text-xs font-bold">
                <span>Margine Netto Rilevato</span>
                <div className="p-2 rounded-xl bg-indigo-500/20 text-indigo-600 dark:text-indigo-400">
                  <Activity className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2 text-xl sm:text-2xl font-black font-mono text-indigo-700 dark:text-indigo-300">
                {trendMargine}%
              </div>
              <span className="text-[11px] text-slate-600 dark:text-slate-400 flex items-center gap-1 mt-1 font-medium">
                Percentuale utile netto su entrate
              </span>
            </div>

          </div>

          {/* DETTAGLIO ANALITICO SPESE PER TIPOLOGIA & RIPARTIZIONE QUOTE (01/01 - 31/12) */}
          <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#0b1329] border-2 border-slate-300 dark:border-[#334155] shadow-xl space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-300 dark:border-[#334155]/60 pb-3">
              <div className="flex items-center gap-2">
                <PieChartIcon className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
                <div>
                  <h4 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                    Dettaglio Analitico Spese per Tipologia & Ripartizione Quote
                  </h4>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 font-medium">
                    Energia/Luce, Gas Metano, Acqua, TARI e Manutenzione • Periodo: {trendYearFilter === 'TUTTI' ? 'Tutti gli Anni' : `01/01/${trendYearFilter} – 31/12/${trendYearFilter}`} • {trendImmobileFilter === 'TUTTI' ? 'Tutti gli Immobili' : `Immobile ${trendImmobileFilter}`}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 font-mono text-xs flex-wrap">
                <span className="px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700">
                  Totale: <strong className="text-slate-900 dark:text-white">€ {andamentoExpenseData.totalVal.toLocaleString('it-IT', { minimumFractionDigits: 2 })}</strong>
                </span>
                <span className="px-2.5 py-1 rounded-xl bg-cyan-50 dark:bg-cyan-950 text-cyan-700 dark:text-cyan-300 border border-cyan-300 dark:border-cyan-800">
                  Inq: <strong>€ {andamentoExpenseData.totalInq.toLocaleString('it-IT', { minimumFractionDigits: 2 })}</strong>
                </span>
                <span className="px-2.5 py-1 rounded-xl bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-800">
                  Prop: <strong>€ {andamentoExpenseData.totalProp.toLocaleString('it-IT', { minimumFractionDigits: 2 })}</strong>
                </span>
              </div>
            </div>

            {/* 5 Card Analitiche Categorie */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              
              {/* 1. Luce */}
              <div className="p-3 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-300 dark:border-[#334155] space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
                  <span className="flex items-center gap-1.5">
                    <Zap className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                    <span>Energia / Luce</span>
                  </span>
                  <span className="font-mono text-[10px] text-slate-600 dark:text-slate-400">({andamentoExpenseData.categories.luce.count})</span>
                </div>
                <div className="text-lg font-black font-mono text-cyan-600 dark:text-cyan-400">
                  € {andamentoExpenseData.categories.luce.tot.toLocaleString('it-IT', { minimumFractionDigits: 2 })}
                </div>
                <div className="pt-1 border-t border-slate-300 dark:border-[#334155]/60 flex items-center justify-between text-[10px] text-slate-600 dark:text-slate-400 font-mono">
                  <span>Inq: € {andamentoExpenseData.categories.luce.inq.toFixed(0)}</span>
                  <span>Prop: € {andamentoExpenseData.categories.luce.prop.toFixed(0)}</span>
                </div>
              </div>

              {/* 2. Gas */}
              <div className="p-3 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-300 dark:border-[#334155] space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
                  <span className="flex items-center gap-1.5">
                    <Flame className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>Gas Metano</span>
                  </span>
                  <span className="font-mono text-[10px] text-slate-600 dark:text-slate-400">({andamentoExpenseData.categories.gas.count})</span>
                </div>
                <div className="text-lg font-black font-mono text-amber-600 dark:text-amber-400">
                  € {andamentoExpenseData.categories.gas.tot.toLocaleString('it-IT', { minimumFractionDigits: 2 })}
                </div>
                <div className="pt-1 border-t border-slate-300 dark:border-[#334155]/60 flex items-center justify-between text-[10px] text-slate-600 dark:text-slate-400 font-mono">
                  <span>Inq: € {andamentoExpenseData.categories.gas.inq.toFixed(0)}</span>
                  <span>Prop: € {andamentoExpenseData.categories.gas.prop.toFixed(0)}</span>
                </div>
              </div>

              {/* 3. Acqua */}
              <div className="p-3 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-300 dark:border-[#334155] space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
                  <span className="flex items-center gap-1.5">
                    <Droplets className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <span>Acqua</span>
                  </span>
                  <span className="font-mono text-[10px] text-slate-600 dark:text-slate-400">({andamentoExpenseData.categories.acqua.count})</span>
                </div>
                <div className="text-lg font-black font-mono text-blue-600 dark:text-blue-400">
                  € {andamentoExpenseData.categories.acqua.tot.toLocaleString('it-IT', { minimumFractionDigits: 2 })}
                </div>
                <div className="pt-1 border-t border-slate-300 dark:border-[#334155]/60 flex items-center justify-between text-[10px] text-slate-600 dark:text-slate-400 font-mono">
                  <span>Inq: € {andamentoExpenseData.categories.acqua.inq.toFixed(0)}</span>
                  <span>Prop: € {andamentoExpenseData.categories.acqua.prop.toFixed(0)}</span>
                </div>
              </div>

              {/* 4. TARI */}
              <div className="p-3 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-300 dark:border-[#334155] space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
                  <span className="flex items-center gap-1.5">
                    <Trash2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span>TARI (Rifiuti)</span>
                  </span>
                  <span className="font-mono text-[10px] text-slate-600 dark:text-slate-400">({andamentoExpenseData.categories.tari.count})</span>
                </div>
                <div className="text-lg font-black font-mono text-emerald-600 dark:text-emerald-400">
                  € {andamentoExpenseData.categories.tari.tot.toLocaleString('it-IT', { minimumFractionDigits: 2 })}
                </div>
                <div className="pt-1 border-t border-slate-300 dark:border-[#334155]/60 flex items-center justify-between text-[10px] text-slate-600 dark:text-slate-400 font-mono">
                  <span>Inq: € {andamentoExpenseData.categories.tari.inq.toFixed(0)}</span>
                  <span>Prop: € {andamentoExpenseData.categories.tari.prop.toFixed(0)}</span>
                </div>
              </div>

              {/* 5. Manutenzione */}
              <div className="p-3 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-300 dark:border-[#334155] space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
                  <span className="flex items-center gap-1.5">
                    <Wrench className="w-4 h-4 text-pink-600 dark:text-pink-400" />
                    <span>Manutenzione</span>
                  </span>
                  <span className="font-mono text-[10px] text-slate-600 dark:text-slate-400">({andamentoExpenseData.categories.manutenzione.count})</span>
                </div>
                <div className="text-lg font-black font-mono text-pink-600 dark:text-pink-400">
                  € {andamentoExpenseData.categories.manutenzione.tot.toLocaleString('it-IT', { minimumFractionDigits: 2 })}
                </div>
                <div className="pt-1 border-t border-slate-300 dark:border-[#334155]/60 flex items-center justify-between text-[10px] text-slate-600 dark:text-slate-400 font-mono">
                  <span>Inq: € {andamentoExpenseData.categories.manutenzione.inq.toFixed(0)}</span>
                  <span>Prop: € {andamentoExpenseData.categories.manutenzione.prop.toFixed(0)}</span>
                </div>
              </div>

            </div>

            {/* Grafico a Torta & Percentuali Incidenza Spese */}
            <PieChartExpenses
              slices={andamentoExpenseData.slices}
              totalValue={andamentoExpenseData.totalVal}
              title={`Incidenza Spese per Categoria ${trendYearFilter === 'TUTTI' ? '(Tutti gli Anni)' : `(Anno ${trendYearFilter})`} - ${trendImmobileFilter === 'TUTTI' ? 'Tutti gli Immobili' : trendImmobileFilter}`}
              subtitle="Ripartizione analitica per Energia, Gas, Acqua, TARI e Manutenzione con incidenza percentuale e quote"
            />
          </div>

          {/* Grafico a Linee e Punti Marker Reattivo */}
          <TrendLineChart
            data={trendPoints}
            title={
              trendYearFilter === 'TUTTI'
                ? `Andamento Pluriennale Storico (${trendImmobileFilter === 'TUTTI' ? 'Patrimonio Complessivo' : trendImmobileFilter})`
                : `Andamento Mensile Anno ${trendYearFilter} (${trendImmobileFilter === 'TUTTI' ? 'Patrimonio Complessivo' : trendImmobileFilter})`
            }
            subtitle="Confronto dinamico con punti marker: Entrate Totali, Uscite Proprietà e Bilancio Netto"
          />

          {/* Tabella Dettagliata Storico & Margini (Mobile Friendly) */}
          <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#0b1329] border-2 border-slate-300 dark:border-[#334155] shadow-xl space-y-3">
            <div className="flex items-center justify-between border-b border-slate-300 dark:border-[#334155]/60 pb-3">
              <div className="flex items-center gap-2">
                <Euro className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                <h4 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
                  Riepilogo Tabellare Dati Finanziari
                </h4>
              </div>
              <span className="text-[11px] font-mono text-slate-600 dark:text-slate-400">
                {trendPoints.length} periodi analizzati
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-slate-300 dark:border-[#334155] text-slate-600 dark:text-slate-400 text-[10px] font-black uppercase tracking-wider">
                    <th className="py-2.5 px-3">Periodo</th>
                    <th className="py-2.5 px-2 text-right">Canoni Standard</th>
                    <th className="py-2.5 px-2 text-right">Affitti Brevi</th>
                    <th className="py-2.5 px-2 text-right text-emerald-600 dark:text-emerald-400">Entrate Totali</th>
                    <th className="py-2.5 px-2 text-right text-rose-600 dark:text-rose-400">Uscite Proprietà</th>
                    <th className="py-2.5 px-3 text-right">Bilancio Netto</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-[#334155]/40 font-mono">
                  {trendPoints.map((pt) => {
                    const isNetPositive = pt.bilancioNetto >= 0;

                    return (
                      <tr key={pt.key} className="hover:bg-slate-100 dark:hover:bg-[#0f172a] transition">
                        <td className="py-2.5 px-3 font-sans font-black text-slate-900 dark:text-white">
                          {pt.label}
                        </td>
                        <td className="py-2.5 px-2 text-right text-slate-700 dark:text-slate-300">
                          € {(pt.canoniStandard || 0).toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                        <td className="py-2.5 px-2 text-right text-fuchsia-700 dark:text-fuchsia-300">
                          € {(pt.ricaviSoggiorni || 0).toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                        <td className="py-2.5 px-2 text-right font-black text-emerald-600 dark:text-emerald-400">
                          € {pt.entrate.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                        <td className="py-2.5 px-2 text-right font-black text-rose-600 dark:text-rose-400">
                          € {pt.uscite.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <span className={`px-2 py-0.5 rounded-lg font-black border ${
                            isNetPositive 
                              ? 'bg-cyan-50/90 dark:bg-cyan-950/80 text-cyan-700 dark:text-cyan-300 border-cyan-300 dark:border-cyan-700/60'
                              : 'bg-rose-50/90 dark:bg-rose-950/80 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-700/60'
                          }`}>
                            € {pt.bilancioNetto.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

        </div>
      )}

    </div>
  );
};
