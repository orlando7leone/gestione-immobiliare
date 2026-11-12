/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect } from 'react';
import { 
  Zap, 
  Receipt, 
  Check, 
  Calendar, 
  Droplets, 
  Flame, 
  Trash2, 
  Users, 
  Sparkles, 
  CheckCircle2, 
  Clock, 
  Lock, 
  CalendarCheck, 
  AlertTriangle, 
  FileSpreadsheet, 
  RotateCcw, 
  Flame as FireIcon, 
  Plus, 
  FileCheck2, 
  ExternalLink,
  ShieldCheck,
  Building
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
} from '../../types';
import { matchesImmobile, parseDateFlexible } from '../../utils/dateCalculations';
import { calcolaRipartizioneBolletta } from '../../utils/ripartizione';
import { showToast } from '../ToastNotification';
import { APP_VERSION } from '../../constants/version';

const MESI_ITALIANI = [
  'Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno',
  'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'
];

interface SpesaMeseItem {
  spesa: SpesaBolletta;
  quotaInquilino: number;
  tipoUtenza: TipoUtenza;
  giaEmessa: boolean;
  ricevutaNumero?: string;
  isPostCessazione?: boolean;
}

interface CicloMeseProspetto {
  id: string;
  anno: number;
  meseNumero: number;
  meseNome: string;
  dataEmissioneStr: string;
  periodoDaStr: string;
  periodoAStr: string;
  periodoAnticipatoStr: string;
  canoneDefault: number; // Tassativamente 0.00
  giaEmessa: boolean;
  isPostCessazione?: boolean;
  ricevutaEsistente?: RicevutaFitto;
  bolletteCompetenza: SpesaMeseItem[];
}

interface SubTabBolletteOneriProps {
  selectedImmobile: string;
  immobili: Immobile[];
  inquilini: Inquilino[];
  contratti: ContrattoFitto[];
  spese: SpesaBolletta[];
  proprietari?: Proprietario[];
  manutenzioni?: SpesaManutenzione[];
  ricevute: RicevutaFitto[];
  selectedTargetKey?: string;
  onSaveRicevuta: (ric: RicevutaFitto) => void;
  onSaveMultipleRicevute?: (rics: RicevutaFitto[]) => void;
  onMarkSpeseQuietanziate?: (speseIds: string[], inqId: string, inqNome: string) => void;
  onNavigateToArchivioRicevute: () => void;
}

export const SubTabBolletteOneri: React.FC<SubTabBolletteOneriProps> = ({
  selectedImmobile,
  immobili,
  inquilini,
  contratti,
  spese,
  proprietari = [],
  manutenzioni = [],
  ricevute,
  selectedTargetKey,
  onSaveRicevuta,
  onSaveMultipleRicevute,
  onMarkSpeseQuietanziate,
  onNavigateToArchivioRicevute,
}) => {
  // 1. ELENCO TARGET DISPONIBILI (CONTRATTI REALI)
  const availableTargets = useMemo(() => {
    const list: {
      key: string;
      id: string;
      contract_id?: string;
      inquilinoId: string;
      inquilinoNome: string;
      immobile: string;
      dataInizio: string;
      dataFine: string;
      canoneMensile: number;
      deposito: number;
      giornoScadenza: number;
      stato: string;
      isCessato: boolean;
      scomputoCauzioneFineLocazione?: boolean;
      mesiScomputoCauzione?: number;
    }[] = [];

    contratti.forEach((c) => {
      const immMatches = matchesImmobile(c.immobile, selectedImmobile);
      if (immMatches) {
        const inq = inquilini.find(i => i.id === c.inquilinoId || (c.inquilinoNome && i.nome.toLowerCase() === c.inquilinoNome.toLowerCase()));
        const nome = c.inquilinoNome || inq?.nome || 'Inquilino';
        const dFineEff = c.dataFineEffettiva || c.dataFineIniziale || '31/12/2099';
        const isCess = Boolean(c.stato === 'cessato' || (c.dataFineEffettiva && c.dataFineEffettiva.trim() !== ''));

        list.push({
          key: `ctr-${c.id}`,
          id: c.id,
          contract_id: c.contract_id || c.id,
          inquilinoId: c.inquilinoId || inq?.id || 'inquilino-standard',
          inquilinoNome: nome,
          immobile: c.immobile,
          dataInizio: c.dataInizio || '01/01/2023',
          dataFine: dFineEff,
          canoneMensile: c.canoneMensile || 0,
          deposito: c.deposito || 0,
          giornoScadenza: c.giornoScadenzaPagamento || 1,
          stato: c.stato,
          isCessato: isCess,
          scomputoCauzioneFineLocazione: Boolean(c.scomputoCauzioneFineLocazione),
          mesiScomputoCauzione: c.mesiScomputoCauzione,
        });
      }
    });

    return list;
  }, [contratti, inquilini, selectedImmobile]);

  const [currentTargetKey, setCurrentTargetKey] = useState<string>('');

  useEffect(() => {
    if (selectedTargetKey) {
      const match = availableTargets.find(t => 
        t.key === selectedTargetKey || 
        t.id === selectedTargetKey || 
        t.contract_id === selectedTargetKey || 
        t.inquilinoId === selectedTargetKey ||
        (selectedTargetKey.startsWith('contract:') && selectedTargetKey.slice(9) === t.id) ||
        (selectedTargetKey.startsWith('ctr-') && selectedTargetKey.slice(4) === t.id) ||
        t.inquilinoNome.trim().toLowerCase() === selectedTargetKey.trim().toLowerCase()
      );
      if (match) {
        setCurrentTargetKey(match.key);
        return;
      }
    }
    if (availableTargets.length > 0) {
      const active = availableTargets.find(t => !t.isCessato);
      setCurrentTargetKey(active ? active.key : availableTargets[0].key);
    } else {
      setCurrentTargetKey('');
    }
  }, [availableTargets, selectedTargetKey]);

  const currentTarget = useMemo(() => {
    return availableTargets.find(t => t.key === currentTargetKey) || availableTargets[0] || null;
  }, [availableTargets, currentTargetKey]);

  // 2. STATI CONTROLLO DATE & OPZIONI DI EMISSIONE
  const [dataInizioInput, setDataInizioInput] = useState<string>('');
  const [dataCessazioneInput, setDataCessazioneInput] = useState<string>('');
  const [finoAMese, setFinoAMese] = useState<string>('Marzo');
  const [finoAAnno, setFinoAAnno] = useState<number>(2024);
  const [numeroPartenza, setNumeroPartenza] = useState<number>(1);
  const [metodoPagamento, setMetodoPagamento] = useState<string>('Bonifico Bancario');

  // Switcher imputazione bollette: 'mese_emissione' o 'mese_successivo'
  const [imputazioneMode, setImputazioneMode] = useState<'mese_emissione' | 'mese_successivo'>('mese_emissione');

  // Oneri post-cessazione aggiunti manualmente
  const [spesePostCessazioneAggiunte, setSpesePostCessazioneAggiunte] = useState<string[]>([]);

  // Filtro rapido vista tabella: 'SOLO_NON_EMESSI' | 'TUTTI' | 'STORICO_EMESSI'
  const [filtroMesiView, setFiltroMesiView] = useState<'SOLO_NON_EMESSI' | 'TUTTI' | 'STORICO_EMESSI'>('SOLO_NON_EMESSI');

  // Aggiorna date all'aggiornamento del target
  useEffect(() => {
    if (currentTarget) {
      setDataInizioInput(currentTarget.dataInizio);
      setDataCessazioneInput(currentTarget.dataFine);

      const dEnd = parseDateFlexible(currentTarget.dataFine);
      if (dEnd && !isNaN(dEnd.getTime())) {
        setFinoAMese(MESI_ITALIANI[dEnd.getMonth()]);
        setFinoAAnno(dEnd.getFullYear());
      } else {
        const dStart = parseDateFlexible(currentTarget.dataInizio);
        if (dStart && !isNaN(dStart.getTime())) {
          setFinoAMese(MESI_ITALIANI[dStart.getMonth()]);
          setFinoAAnno(dStart.getFullYear());
        }
      }
    }
  }, [currentTarget]);

  // Mappa spese già quietanziate
  const speseGiaQuietanziateMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of ricevute) {
      if (r.speseCollegateIds && Array.isArray(r.speseCollegateIds)) {
        for (const sId of r.speseCollegateIds) {
          map.set(sId, r.numeroRicevuta);
        }
      }
    }
    for (const s of spese) {
      if (s.quietanziata || (s as any).quietanzata) {
        map.set(s.id, 'QUIETANZATA');
      }
    }
    return map;
  }, [ricevute, spese]);

  // 3. SPESE CONDUTTORE CON QUOTA (PRO-RATA REALE)
  const speseConduttoreConQuota = useMemo(() => {
    if (!currentTarget) return [];

    const startContractDateStr = dataInizioInput || currentTarget.dataInizio;
    const endContractDateStr = dataCessazioneInput || currentTarget.dataFine;
    const startContractDate = parseDateFlexible(startContractDateStr) || new Date(2020, 0, 1);
    startContractDate.setHours(0, 0, 0, 0);
    const endContractDate = parseDateFlexible(endContractDateStr);
    if (endContractDate) endContractDate.setHours(0, 0, 0, 0);

    const speseImm = spese.filter(s => matchesImmobile(s.immobile, currentTarget.immobile));
    const cleanName = currentTarget.inquilinoNome.trim().toLowerCase();
    const cleanNameSimple = cleanName.replace(/\s*\([^)]*\)/g, '').trim();

    return speseImm.map(s => {
      const dCompDa = parseDateFlexible(s.periodoDa);
      const dCompA = parseDateFlexible(s.periodoA);

      if (dCompDa && dCompA) {
        dCompDa.setHours(0, 0, 0, 0);
        dCompA.setHours(0, 0, 0, 0);

        if (endContractDate && dCompDa > endContractDate) {
          return null;
        }

        const overlapStart = new Date(Math.max(dCompDa.getTime(), startContractDate.getTime()));
        const effectiveEnd = endContractDate ? new Date(endContractDate.getTime()) : new Date(2099, 11, 31);
        const overlapEnd = new Date(Math.min(dCompA.getTime(), effectiveEnd.getTime()));

        const ggOverlap = overlapStart.getTime() <= overlapEnd.getTime()
          ? Math.max(0, Math.round((overlapEnd.getTime() - overlapStart.getTime()) / (1000 * 60 * 60 * 24)) + 1)
          : 0;

        if (ggOverlap <= 0) {
          const isExplicitThisContract = Boolean(
            (currentTarget.contract_id && s.contract_id && s.contract_id === currentTarget.contract_id) ||
            (currentTarget.id && s.contrattoId && s.contrattoId === currentTarget.id)
          );
          if (!isExplicitThisContract) return null;
        }

        const rip = calcolaRipartizioneBolletta(s, immobili, inquilini, contratti);
        let inqDetail = rip.dettagliInquilini.find(d => 
          (currentTarget.contract_id && d.contract_id && d.contract_id === currentTarget.contract_id) ||
          (currentTarget.id && d.contrattoId && d.contrattoId === currentTarget.id)
        );

        if (!inqDetail && ggOverlap > 0) {
          inqDetail = rip.dettagliInquilini.find(d => 
            (currentTarget.inquilinoId && d.inquilinoId === currentTarget.inquilinoId) ||
            d.inquilinoNome.trim().toLowerCase() === cleanName ||
            d.inquilinoNome.trim().toLowerCase() === cleanNameSimple ||
            d.inquilinoNome.replace(/\s*\([^)]*\)/g, '').trim().toLowerCase() === cleanNameSimple
          );
        }

        const isEscluso = Boolean(
          inqDetail?.esclusoDaEstrattoConto ||
          (currentTarget.contract_id && s.overrideQuoteInquilini?.[currentTarget.contract_id]?.esclusoDaEstrattoConto) ||
          (currentTarget.inquilinoId && s.overrideQuoteInquilini?.[currentTarget.inquilinoId]?.esclusoDaEstrattoConto) ||
          s.overrideQuoteInquilini?.[cleanName]?.esclusoDaEstrattoConto ||
          s.overrideQuoteInquilini?.[cleanNameSimple]?.esclusoDaEstrattoConto
        );

        const ggTotaliBolletta = Math.max(1, Math.round((dCompA.getTime() - dCompDa.getTime()) / (1000 * 60 * 60 * 24)) + 1);

        let quota = 0;
        if (!isEscluso) {
          if (inqDetail && inqDetail.quotaInquilino > 0 && (!inqDetail.ggFitto || inqDetail.ggFitto === ggOverlap)) {
            quota = inqDetail.quotaInquilino;
          } else if (ggOverlap > 0) {
            quota = parseFloat(((s.importoTotale / ggTotaliBolletta) * ggOverlap).toFixed(2));
          }
        }

        if (quota <= 0 && !speseGiaQuietanziateMap.has(s.id)) {
          return null;
        }

        const dEm = parseDateFlexible(s.dataEmissione || s.emessa) || parseDateFlexible(s.periodoA);

        return {
          spesa: s,
          quota,
          dataEm: dEm,
          dataEmissioneStr: s.dataEmissione || s.emessa || s.periodoA || '-',
          periodoCompetenzaStr: `${s.periodoDa || '-'} - ${s.periodoA || '-'}`,
          ggOverlap,
          ggTotali: ggTotaliBolletta,
        };
      }

      const dEmFallback = parseDateFlexible(s.dataEmissione || s.emessa);
      if (dEmFallback) {
        dEmFallback.setHours(0, 0, 0, 0);
        if (endContractDate && dEmFallback > endContractDate) {
          const isExplicitThisContract = Boolean(
            (currentTarget.contract_id && s.contract_id && s.contract_id === currentTarget.contract_id) ||
            (currentTarget.id && s.contrattoId && s.contrattoId === currentTarget.id)
          );
          if (!isExplicitThisContract) return null;
        }
      }

      const ripFallback = calcolaRipartizioneBolletta(s, immobili, inquilini, contratti);
      const inqDetailFallback = ripFallback.dettagliInquilini.find(d => 
        (currentTarget.contract_id && d.contract_id && d.contract_id === currentTarget.contract_id) ||
        (currentTarget.id && d.contrattoId && d.contrattoId === currentTarget.id)
      );

      const quotaFallback = inqDetailFallback?.quotaInquilino || 0;
      if (quotaFallback <= 0 && !speseGiaQuietanziateMap.has(s.id)) {
        return null;
      }

      return {
        spesa: s,
        quota: quotaFallback,
        dataEm: dEmFallback,
        dataEmissioneStr: s.dataEmissione || s.emessa || '-',
        periodoCompetenzaStr: `${s.periodoDa || '-'} - ${s.periodoA || '-'}`,
        ggOverlap: inqDetailFallback?.ggFitto || 0,
        ggTotali: ripFallback.ggTotali,
      };
    }).filter((item): item is NonNullable<typeof item> => item !== null && (item.quota > 0 || speseGiaQuietanziateMap.has(item.spesa.id)));
  }, [currentTarget, dataInizioInput, dataCessazioneInput, spese, immobili, inquilini, contratti, speseGiaQuietanziateMap]);

  // 4. CICLI PROSPETTO PER BOLLETTE E ONERI (CANONE TASSATIVAMENTE A ZERO)
  const cicliProspetto = useMemo<CicloMeseProspetto[]>(() => {
    if (!currentTarget) return [];

    const startD = parseDateFlexible(dataInizioInput) || new Date(2023, 0, 1);
    const contractEndDate = parseDateFlexible(dataCessazioneInput) || parseDateFlexible(currentTarget.dataFine);
    const endContractTime = contractEndDate && !isNaN(contractEndDate.getTime())
      ? new Date(contractEndDate.getFullYear(), contractEndDate.getMonth(), contractEndDate.getDate(), 0, 0, 0, 0).getTime()
      : null;

    const finoAMeseIdx = MESI_ITALIANI.indexOf(finoAMese);
    const endMonth = finoAMeseIdx >= 0 ? finoAMeseIdx + 1 : 12;
    const endYear = finoAAnno || 2024;

    const startYear = startD.getFullYear();
    const startMonth = startD.getMonth() + 1;
    const cycleDay = currentTarget.giornoScadenza || 1;

    const list: CicloMeseProspetto[] = [];
    let curY = startYear;
    let curM = startMonth;

    while (curY < endYear || (curY === endYear && curM <= endMonth)) {
      const daysInCurMonth = new Date(curY, curM, 0).getDate();
      const validStartDay = Math.min(cycleDay, daysInCurMonth);
      const cycleStartDate = new Date(curY, curM - 1, validStartDay, 0, 0, 0, 0);

      if (endContractTime !== null && cycleStartDate.getTime() >= endContractTime) {
        break;
      }

      const meseNome = MESI_ITALIANI[curM - 1];
      const cicloId = `oneri-${curY}-${String(curM).padStart(2, '0')}`;
      const dataEmStr = `${String(validStartDay).padStart(2, '0')}/${String(curM).padStart(2, '0')}/${curY}`;

      const nextM = curM === 12 ? 1 : curM + 1;
      const nextY = curM === 12 ? curY + 1 : curY;
      const daysInNextMonth = new Date(nextY, nextM, 0).getDate();
      const validNextDay = Math.min(cycleDay, daysInNextMonth);
      const nextCycleStartDate = new Date(nextY, nextM - 1, validNextDay, 0, 0, 0, 0);

      let dataNextStr = `${String(validNextDay).padStart(2, '0')}/${String(nextM).padStart(2, '0')}/${nextY}`;
      if (endContractTime !== null && nextCycleStartDate.getTime() >= endContractTime && contractEndDate) {
        dataNextStr = dataCessazioneInput;
      }

      const periodoAnticipatoStr = `${dataEmStr} - ${dataNextStr}`;

      // Verifica esistenza quietanza utenze emessa per questo mese
      const cleanName = currentTarget.inquilinoNome.trim().toLowerCase();
      const existingRic = ricevute.find(r => {
        const matchContratto = 
          (currentTarget.id && r.contrattoId === currentTarget.id) ||
          (currentTarget.contract_id && r.contract_id === currentTarget.contract_id) ||
          (currentTarget.inquilinoId && r.inquilinoId === currentTarget.inquilinoId) ||
          (r.inquilinoNome && r.inquilinoNome.trim().toLowerCase() === cleanName);
        
        if (!matchContratto) return false;
        const isQuietUtenze = r.tipoDocumento === 'quietanza_utenze' || r.canoneMensile === 0;
        const meseMatches = r.mese && r.mese.toLowerCase().includes(meseNome.toLowerCase());
        const annoMatches = r.anno === curY || (r.mese && r.mese.includes(String(curY)));
        return Boolean(isQuietUtenze && meseMatches && annoMatches);
      });

      const isGiaEmessa = Boolean(existingRic);

      // Abbinamento bollette del mese
      const bolletteMese: SpesaMeseItem[] = [];

      for (const item of speseConduttoreConQuota) {
        const s = item.spesa;
        let matched = false;

        if (existingRic && existingRic.speseCollegateIds?.includes(s.id)) {
          matched = true;
        } else if (item.dataEm) {
          let targetY = item.dataEm.getFullYear();
          let targetM = item.dataEm.getMonth() + 1;

          if (imputazioneMode === 'mese_successivo') {
            if (targetM === 12) {
              targetM = 1;
              targetY++;
            } else {
              targetM++;
            }
          }

          if (targetY === curY && targetM === curM) {
            matched = true;
          }
        }

        if (matched) {
          const alreadyRic = speseGiaQuietanziateMap.get(s.id);
          bolletteMese.push({
            spesa: s,
            quotaInquilino: item.quota,
            tipoUtenza: s.tipoUtenza,
            giaEmessa: Boolean(alreadyRic || isGiaEmessa),
            ricevutaNumero: alreadyRic || existingRic?.numeroRicevuta,
          });
        }
      }

      list.push({
        id: cicloId,
        anno: curY,
        meseNumero: curM,
        meseNome,
        dataEmissioneStr: dataEmStr,
        periodoDaStr: dataEmStr,
        periodoAStr: dataNextStr,
        periodoAnticipatoStr,
        canoneDefault: 0.00, // CANONE TASSATIVO A ZERO
        giaEmessa: isGiaEmessa,
        ricevutaEsistente: existingRic,
        bolletteCompetenza: bolletteMese,
      });

      if (curM === 12) {
        curM = 1;
        curY++;
      } else {
        curM++;
      }
    }

    // Aggiungi eventuali righe speciali per spese post-cessazione aggiunte manualmente
    for (const sId of spesePostCessazioneAggiunte) {
      const spesaItem = speseConduttoreConQuota.find(p => p.spesa.id === sId);
      if (spesaItem) {
        const spesaPost = spesaItem.spesa;
        const alreadyRic = speseGiaQuietanziateMap.get(spesaPost.id);

        list.push({
          id: `post-${spesaPost.id}`,
          anno: endYear,
          meseNumero: 12,
          meseNome: `Oneri e Conguagli a Saldo (${spesaPost.tipoUtenza} n° ${spesaPost.numeroBolletta})`,
          dataEmissioneStr: spesaPost.dataEmissione || spesaPost.emessa || dataCessazioneInput,
          periodoDaStr: spesaPost.periodoDa || dataCessazioneInput,
          periodoAStr: spesaPost.periodoA || dataCessazioneInput,
          periodoAnticipatoStr: 'Oneri e Conguagli a Saldo (Canone € 0.00 Tassativo)',
          canoneDefault: 0.00,
          giaEmessa: Boolean(alreadyRic),
          isPostCessazione: true,
          bolletteCompetenza: [{
            spesa: spesaPost,
            quotaInquilino: spesaItem.quota,
            tipoUtenza: spesaPost.tipoUtenza,
            giaEmessa: Boolean(alreadyRic),
            ricevutaNumero: alreadyRic,
            isPostCessazione: true,
          }],
        });
      }
    }

    return list;
  }, [
    currentTarget,
    dataInizioInput,
    dataCessazioneInput,
    finoAMese,
    finoAAnno,
    speseConduttoreConQuota,
    imputazioneMode,
    ricevute,
    speseGiaQuietanziateMap,
    spesePostCessazioneAggiunte
  ]);

  // 5. SPESE POST-CESSAZIONE TARI & ACQUA CONGIUNTE (CONGUAGLI POST-TERMINE)
  const spesePostCessazione = useMemo(() => {
    if (!currentTarget) return [];

    const endContractDate = parseDateFlexible(dataCessazioneInput) || parseDateFlexible(currentTarget.dataFine);
    if (endContractDate) endContractDate.setHours(0, 0, 0, 0);

    const bolletteInMesiOrdinarie = new Set<string>();
    cicliProspetto.forEach(c => {
      if (!c.isPostCessazione) {
        c.bolletteCompetenza.forEach(b => {
          bolletteInMesiOrdinarie.add(b.spesa.id);
        });
      }
    });

    return speseConduttoreConQuota.filter(item => {
      if (bolletteInMesiOrdinarie.has(item.spesa.id)) {
        return false;
      }
      if (item.quota <= 0) return false;

      if (endContractDate && item.spesa.periodoDa) {
        const dDa = parseDateFlexible(item.spesa.periodoDa);
        if (dDa) {
          dDa.setHours(0, 0, 0, 0);
          if (dDa > endContractDate) return false;
        }
      }

      if (item.ggOverlap !== undefined && item.ggOverlap <= 0) {
        return false;
      }

      return true;
    }).map(item => ({
      spesa: item.spesa,
      quota: item.quota,
      dataEmissione: item.dataEmissioneStr,
      periodoCompetenza: item.periodoCompetenzaStr,
      isPostCessazione: true,
    }));
  }, [currentTarget, speseConduttoreConQuota, cicliProspetto, dataCessazioneInput]);

  const tutteBollettePostCessazioneGiaEmesse = useMemo(() => {
    return (
      spesePostCessazione.length > 0 &&
      spesePostCessazione.every(item => Boolean(speseGiaQuietanziateMap.get(item.spesa.id)))
    );
  }, [spesePostCessazione, speseGiaQuietanziateMap]);

  // 6. STATI EDITABILI DELLE RIGHE (CHECKBOX SELEZIONE, DATA EMISSIONE)
  const [selectedMesi, setSelectedMesi] = useState<Record<string, boolean>>({});
  const [dateEmissioneMese, setDateEmissioneMese] = useState<Record<string, string>>({});

  useEffect(() => {
    const selInit: Record<string, boolean> = {};
    const datInit: Record<string, string> = {};

    cicliProspetto.forEach(c => {
      const haBolletteNonEmesse = c.bolletteCompetenza.some(b => !b.giaEmessa);
      if (!c.giaEmessa && (haBolletteNonEmesse || c.isPostCessazione)) {
        selInit[c.id] = true;
      }
      datInit[c.id] = c.dataEmissioneStr;
    });

    setSelectedMesi(selInit);
    setDateEmissioneMese(datInit);
  }, [cicliProspetto]);

  // Filtraggio rapido
  const cicliProspettoFiltrati = useMemo(() => {
    if (filtroMesiView === 'SOLO_NON_EMESSI') {
      return cicliProspetto.filter(c => !c.giaEmessa && c.bolletteCompetenza.some(b => !b.giaEmessa));
    }
    if (filtroMesiView === 'STORICO_EMESSI') {
      return cicliProspetto.filter(c => c.giaEmessa);
    }
    return cicliProspetto;
  }, [cicliProspetto, filtroMesiView]);

  const conteggioNonEmessi = useMemo(() => {
    return cicliProspetto.filter(c => !c.giaEmessa && c.bolletteCompetenza.some(b => !b.giaEmessa)).length;
  }, [cicliProspetto]);

  const conteggioGiaEmessi = useMemo(() => {
    return cicliProspetto.filter(c => c.giaEmessa).length;
  }, [cicliProspetto]);

  const toggleSelectMese = (id: string) => {
    setSelectedMesi(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const handleSelectAll = () => {
    const next: Record<string, boolean> = {};
    cicliProspetto.forEach(c => {
      if (!c.giaEmessa && c.bolletteCompetenza.length > 0) next[c.id] = true;
    });
    setSelectedMesi(next);
  };

  const handleDeselectAll = () => {
    setSelectedMesi({});
  };

  // Funzioni Suggerimento Rapido Date
  const applySuggerimentoScadenza = () => {
    const d = parseDateFlexible(dataCessazioneInput) || parseDateFlexible(currentTarget?.dataFine);
    if (d && !isNaN(d.getTime())) {
      setFinoAMese(MESI_ITALIANI[d.getMonth()]);
      setFinoAAnno(d.getFullYear());
      showToast(`Impostato termine a scadenza contratto: ${MESI_ITALIANI[d.getMonth()]} ${d.getFullYear()}`, 'info');
    }
  };

  const applySuggerimentoFineAnno = () => {
    const startD = parseDateFlexible(dataInizioInput);
    const yr = startD ? startD.getFullYear() : new Date().getFullYear();
    setFinoAMese('Dicembre');
    setFinoAAnno(yr);
    showToast(`Impostato termine a Fine Anno ${yr}`, 'info');
  };

  const applySuggerimentoAdOggi = () => {
    const now = new Date();
    setFinoAMese(MESI_ITALIANI[now.getMonth()]);
    setFinoAAnno(now.getFullYear());
    showToast(`Impostato termine ad Oggi: ${MESI_ITALIANI[now.getMonth()]} ${now.getFullYear()}`, 'info');
  };

  const applySuggerimentoPiuMesi = (mesiDaAggiungere: number) => {
    const curIdx = MESI_ITALIANI.indexOf(finoAMese);
    let newM = (curIdx >= 0 ? curIdx : 0) + mesiDaAggiungere;
    let newY = finoAAnno;
    while (newM >= 12) {
      newM -= 12;
      newY += 1;
    }
    setFinoAMese(MESI_ITALIANI[newM]);
    setFinoAAnno(newY);
    showToast(`Aggiunti +${mesiDaAggiungere} mesi: ${MESI_ITALIANI[newM]} ${newY}`, 'info');
  };

  const handleAggiungiSpesaPostCessazione = (spesaId: string) => {
    if (!spesePostCessazioneAggiunte.includes(spesaId)) {
      setSpesePostCessazioneAggiunte(prev => [...prev, spesaId]);
      showToast('Onere e Conguaglio a Saldo aggiunto in griglia con canone € 0.00!', 'success');
    }
  };

  const handleAggiungiTuttePostCessazione = () => {
    const ids = spesePostCessazione.map(s => s.spesa.id);
    setSpesePostCessazioneAggiunte(Array.from(new Set([...spesePostCessazioneAggiunte, ...ids])));
    showToast(`${ids.length} Oneri e Conguagli a Saldo aggiunti in griglia con Canone € 0.00!`, 'success');
  };

  // 7. EMISSIONE GENERALE QUIETANZE SEPARATE SOLE UTENZE & ONERI (CANONE TASSATIVO € 0.00)
  const handleGeneraQuietanzeSelezionate = () => {
    if (!currentTarget) return;

    const daEmettere = cicliProspetto.filter(c => !c.giaEmessa && selectedMesi[c.id]);
    if (daEmettere.length === 0) {
      showToast('Nessuna mensilità valida selezionata per la generazione delle quietanze.', 'warning');
      return;
    }

    const nuoveQuietanze: RicevutaFitto[] = [];
    const speseDaQuietanzareIds: string[] = [];
    let curNumero = numeroPartenza;

    daEmettere.forEach((ciclo, idx) => {
      const totaleSpese = ciclo.bolletteCompetenza.reduce((sum, b) => sum + b.quotaInquilino, 0);
      if (totaleSpese <= 0 && !ciclo.isPostCessazione) {
        return; // Salta mesi senza quote utenze
      }

      const ricNum = `QU-UT-${ciclo.anno}-${String(curNumero).padStart(3, '0')}`;
      curNumero++;

      let quotaLuce = 0, rifLuce = '';
      let quotaAcqua = 0, rifAcqua = '';
      let quotaGas = 0, rifGas = '';
      let quotaTari = 0, rifTari = '';

      ciclo.bolletteCompetenza.forEach(bItem => {
        const b = bItem.spesa;
        if (b.tipoUtenza === 'LUCE') {
          quotaLuce += bItem.quotaInquilino;
          rifLuce = rifLuce ? `${rifLuce}, ${b.numeroBolletta}` : b.numeroBolletta;
        } else if (b.tipoUtenza === 'ACQUA') {
          quotaAcqua += bItem.quotaInquilino;
          rifAcqua = rifAcqua ? `${rifAcqua}, ${b.numeroBolletta}` : b.numeroBolletta;
        } else if (b.tipoUtenza === 'GAS') {
          quotaGas += bItem.quotaInquilino;
          rifGas = rifGas ? `${rifGas}, ${b.numeroBolletta}` : b.numeroBolletta;
        } else if (b.tipoUtenza === 'TARI') {
          quotaTari += bItem.quotaInquilino;
          rifTari = rifTari ? `${rifTari}, ${b.numeroBolletta}` : b.numeroBolletta;
        }
        speseDaQuietanzareIds.push(b.id);
      });

      const newQuietanza: RicevutaFitto = {
        id: `quietanza-ut-${ciclo.anno}-${ciclo.meseNumero}-${Date.now()}-${idx}`,
        numeroRicevuta: ricNum,
        anno: ciclo.anno,
        mese: ciclo.isPostCessazione ? ciclo.meseNome : `Quietanza Utenze ${ciclo.meseNome} ${ciclo.anno}`,
        periodoDa: ciclo.periodoDaStr,
        periodoA: ciclo.periodoAStr,
        immobile: currentTarget.immobile,
        inquilinoNome: currentTarget.inquilinoNome,
        inquilinoId: currentTarget.inquilinoId,
        tenant_id: currentTarget.inquilinoId,
        contrattoId: currentTarget.id,
        contract_id: currentTarget.contract_id,
        dataEmissione: dateEmissioneMese[ciclo.id] || ciclo.dataEmissioneStr,
        canoneMensile: 0.00, // CANONE TASSATIVO A ZERO
        speseAccessorie: parseFloat(totaleSpese.toFixed(2)),
        totale: parseFloat(totaleSpese.toFixed(2)),
        tipoDocumento: 'quietanza_utenze',
        marcaDaBollo: totaleSpese > 77.47,
        metodoPagamento: metodoPagamento as any,
        stato: 'emessa',
        speseCollegateIds: ciclo.bolletteCompetenza.map(b => b.spesa.id),
        quotaLuce: quotaLuce > 0 ? parseFloat(quotaLuce.toFixed(2)) : undefined,
        riferimentiLuce: rifLuce || undefined,
        quotaAcqua: quotaAcqua > 0 ? parseFloat(quotaAcqua.toFixed(2)) : undefined,
        riferimentiAcqua: rifAcqua || undefined,
        quotaGas: quotaGas > 0 ? parseFloat(quotaGas.toFixed(2)) : undefined,
        riferimentiGas: rifGas || undefined,
        quotaTari: quotaTari > 0 ? parseFloat(quotaTari.toFixed(2)) : undefined,
        riferimentiTari: rifTari || undefined,
        note: `Quietanza Separata Utenze & Oneri per ${ciclo.bolletteCompetenza.length} bollette. Canone locativo tassativamente escluso (€ 0.00).`,
      };

      nuoveQuietanze.push(newQuietanza);
    });

    if (nuoveQuietanze.length === 0) {
      showToast('Nessuna quota utenza da quietanzare nei mesi selezionati.', 'warning');
      return;
    }

    if (onSaveMultipleRicevute) {
      onSaveMultipleRicevute(nuoveQuietanze);
    } else {
      nuoveQuietanze.forEach(r => onSaveRicevuta(r));
    }

    if (onMarkSpeseQuietanziate && speseDaQuietanzareIds.length > 0) {
      onMarkSpeseQuietanziate(speseDaQuietanzareIds, currentTarget.inquilinoId, currentTarget.inquilinoNome);
    }

    showToast(`Generate con successo ${nuoveQuietanze.length} Quietanze Utenze (Canone € 0.00)!`, 'success');
  };

  // Segna singola mensilità come Pagata / Saldata da riga della tabella
  const handleSegnaPagatoRiga = (ciclo: CicloMeseProspetto) => {
    if (!currentTarget) return;

    if (ciclo.giaEmessa && ciclo.ricevutaEsistente) {
      const updatedRic: RicevutaFitto = {
        ...ciclo.ricevutaEsistente,
        stato: 'pagata',
      };
      onSaveRicevuta(updatedRic);
      showToast(`Quietanza N° ${updatedRic.numeroRicevuta} segnata come PAGATA / SALDATA!`, 'success');
    } else {
      const ricNum = `RIC-UT-${ciclo.anno}-${String(numeroPartenza).padStart(3, '0')}`;
      const totaleSpese = ciclo.bolletteCompetenza.reduce((sum, b) => sum + b.quotaInquilino, 0);

      let quotaLuce = 0, rifLuce = '';
      let quotaAcqua = 0, rifAcqua = '';
      let quotaGas = 0, rifGas = '';
      let quotaTari = 0, rifTari = '';
      const speseIds: string[] = [];

      ciclo.bolletteCompetenza.forEach(bItem => {
        const b = bItem.spesa;
        if (b.tipoUtenza === 'LUCE') {
          quotaLuce += bItem.quotaInquilino;
          rifLuce = rifLuce ? `${rifLuce}, ${b.numeroBolletta}` : b.numeroBolletta;
        } else if (b.tipoUtenza === 'ACQUA') {
          quotaAcqua += bItem.quotaInquilino;
          rifAcqua = rifAcqua ? `${rifAcqua}, ${b.numeroBolletta}` : b.numeroBolletta;
        } else if (b.tipoUtenza === 'GAS') {
          quotaGas += bItem.quotaInquilino;
          rifGas = rifGas ? `${rifGas}, ${b.numeroBolletta}` : b.numeroBolletta;
        } else if (b.tipoUtenza === 'TARI') {
          quotaTari += bItem.quotaInquilino;
          rifTari = rifTari ? `${rifTari}, ${b.numeroBolletta}` : b.numeroBolletta;
        }
        speseIds.push(b.id);
      });

      const newQuietanza: RicevutaFitto = {
        id: `quietanza-ut-${ciclo.anno}-${ciclo.meseNumero}-${Date.now()}`,
        numeroRicevuta: ricNum,
        anno: ciclo.anno,
        mese: ciclo.isPostCessazione ? ciclo.meseNome : `Quietanza Utenze ${ciclo.meseNome} ${ciclo.anno}`,
        periodoDa: ciclo.periodoDaStr,
        periodoA: ciclo.periodoAStr,
        immobile: currentTarget.immobile,
        inquilinoNome: currentTarget.inquilinoNome,
        inquilinoId: currentTarget.inquilinoId,
        tenant_id: currentTarget.inquilinoId,
        contrattoId: currentTarget.id,
        contract_id: currentTarget.contract_id,
        dataEmissione: dateEmissioneMese[ciclo.id] || ciclo.dataEmissioneStr,
        canoneMensile: 0.00,
        speseAccessorie: parseFloat(totaleSpese.toFixed(2)),
        totale: parseFloat(totaleSpese.toFixed(2)),
        tipoDocumento: 'quietanza_utenze',
        marcaDaBollo: totaleSpese > 77.47,
        metodoPagamento: metodoPagamento as any,
        stato: 'pagata',
        speseCollegateIds: speseIds,
        quotaLuce: quotaLuce > 0 ? parseFloat(quotaLuce.toFixed(2)) : undefined,
        riferimentiLuce: rifLuce || undefined,
        quotaAcqua: quotaAcqua > 0 ? parseFloat(quotaAcqua.toFixed(2)) : undefined,
        riferimentiAcqua: rifAcqua || undefined,
        quotaGas: quotaGas > 0 ? parseFloat(quotaGas.toFixed(2)) : undefined,
        riferimentiGas: rifGas || undefined,
        quotaTari: quotaTari > 0 ? parseFloat(quotaTari.toFixed(2)) : undefined,
        riferimentiTari: rifTari || undefined,
        note: `Quietanza Utenze & Oneri ${ciclo.meseNome} ${ciclo.anno} registrata come SALDATA / PAGATA. Canone: € 0.00.`,
      };

      onSaveRicevuta(newQuietanza);
      if (onMarkSpeseQuietanziate && speseIds.length > 0) {
        onMarkSpeseQuietanziate(speseIds, currentTarget.inquilinoId, currentTarget.inquilinoNome);
      }
      showToast(`Oneri utenze ${ciclo.meseNome} ${ciclo.anno} segnati come PAGATI / SALDATI!`, 'success');
    }
  };

  // Segna in blocco tutte le mensilità selezionate come Pagate
  const handleSegnaSelezionatiPagati = () => {
    if (!currentTarget) return;
    const daTrattare = cicliProspetto.filter(c => selectedMesi[c.id]);
    if (daTrattare.length === 0) {
      showToast('Nessuna riga valida selezionata.', 'warning');
      return;
    }

    const nuoveQuietanze: RicevutaFitto[] = [];
    const allSpeseIds: string[] = [];
    let curNumero = numeroPartenza;

    daTrattare.forEach((ciclo, idx) => {
      if (ciclo.giaEmessa && ciclo.ricevutaEsistente) {
        nuoveQuietanze.push({
          ...ciclo.ricevutaEsistente,
          stato: 'pagata',
        });
      } else {
        const ricNum = `RIC-UT-${ciclo.anno}-${String(curNumero).padStart(3, '0')}`;
        curNumero++;
        const totaleSpese = ciclo.bolletteCompetenza.reduce((sum, b) => sum + b.quotaInquilino, 0);

        let quotaLuce = 0, rifLuce = '';
        let quotaAcqua = 0, rifAcqua = '';
        let quotaGas = 0, rifGas = '';
        let quotaTari = 0, rifTari = '';

        ciclo.bolletteCompetenza.forEach(bItem => {
          const b = bItem.spesa;
          if (b.tipoUtenza === 'LUCE') {
            quotaLuce += bItem.quotaInquilino;
            rifLuce = rifLuce ? `${rifLuce}, ${b.numeroBolletta}` : b.numeroBolletta;
          } else if (b.tipoUtenza === 'ACQUA') {
            quotaAcqua += bItem.quotaInquilino;
            rifAcqua = rifAcqua ? `${rifAcqua}, ${b.numeroBolletta}` : b.numeroBolletta;
          } else if (b.tipoUtenza === 'GAS') {
            quotaGas += bItem.quotaInquilino;
            rifGas = rifGas ? `${rifGas}, ${b.numeroBolletta}` : b.numeroBolletta;
          } else if (b.tipoUtenza === 'TARI') {
            quotaTari += bItem.quotaInquilino;
            rifTari = rifTari ? `${rifTari}, ${b.numeroBolletta}` : b.numeroBolletta;
          }
          allSpeseIds.push(b.id);
        });

        nuoveQuietanze.push({
          id: `quietanza-ut-${ciclo.anno}-${ciclo.meseNumero}-${Date.now()}-${idx}`,
          numeroRicevuta: ricNum,
          anno: ciclo.anno,
          mese: ciclo.isPostCessazione ? ciclo.meseNome : `Quietanza Utenze ${ciclo.meseNome} ${ciclo.anno}`,
          periodoDa: ciclo.periodoDaStr,
          periodoA: ciclo.periodoAStr,
          immobile: currentTarget.immobile,
          inquilinoNome: currentTarget.inquilinoNome,
          inquilinoId: currentTarget.inquilinoId,
          tenant_id: currentTarget.inquilinoId,
          contrattoId: currentTarget.id,
          contract_id: currentTarget.contract_id,
          dataEmissione: dateEmissioneMese[ciclo.id] || ciclo.dataEmissioneStr,
          canoneMensile: 0.00,
          speseAccessorie: parseFloat(totaleSpese.toFixed(2)),
          totale: parseFloat(totaleSpese.toFixed(2)),
          tipoDocumento: 'quietanza_utenze',
          marcaDaBollo: totaleSpese > 77.47,
          metodoPagamento: metodoPagamento as any,
          stato: 'pagata',
          speseCollegateIds: ciclo.bolletteCompetenza.map(b => b.spesa.id),
          quotaLuce: quotaLuce > 0 ? parseFloat(quotaLuce.toFixed(2)) : undefined,
          riferimentiLuce: rifLuce || undefined,
          quotaAcqua: quotaAcqua > 0 ? parseFloat(quotaAcqua.toFixed(2)) : undefined,
          riferimentiAcqua: rifAcqua || undefined,
          quotaGas: quotaGas > 0 ? parseFloat(quotaGas.toFixed(2)) : undefined,
          riferimentiGas: rifGas || undefined,
          quotaTari: quotaTari > 0 ? parseFloat(quotaTari.toFixed(2)) : undefined,
          riferimentiTari: rifTari || undefined,
          note: `Quietanza Utenze & Oneri registrata come PAGATA. Canone € 0.00.`,
        });
      }
    });

    if (onSaveMultipleRicevute && nuoveQuietanze.length > 0) {
      onSaveMultipleRicevute(nuoveQuietanze);
    } else {
      nuoveQuietanze.forEach(r => onSaveRicevuta(r));
    }

    if (onMarkSpeseQuietanziate && allSpeseIds.length > 0) {
      onMarkSpeseQuietanziate(allSpeseIds, currentTarget.inquilinoId, currentTarget.inquilinoNome);
    }

    showToast(`${nuoveQuietanze.length} posizioni bollette/oneri segnate come PAGATE / SALDATE!`, 'success');
  };

  // Calcolo Totali Selezionati
  const cicliSelezionatiPerEmissione = useMemo(() => {
    return cicliProspetto.filter(c => !c.giaEmessa && selectedMesi[c.id]);
  }, [cicliProspetto, selectedMesi]);

  const totaleQuoteUtenzeSelezionate = useMemo(() => {
    return cicliSelezionatiPerEmissione.reduce((sum, c) => {
      const totBollette = c.bolletteCompetenza.reduce((bSum, b) => bSum + b.quotaInquilino, 0);
      return sum + totBollette;
    }, 0);
  }, [cicliSelezionatiPerEmissione]);

  if (!currentTarget) {
    return (
      <div className="p-8 rounded-3xl bg-white dark:bg-[#0b1329] border-2 border-slate-300 dark:border-[#334155] text-center space-y-3">
        <AlertTriangle className="w-10 h-10 text-amber-600 dark:text-amber-400 mx-auto" />
        <h3 className="text-base font-black text-slate-900 dark:text-white">Nessun Contratto Associato all'Immobile</h3>
        <p className="text-xs text-slate-600 dark:text-slate-400">
          Seleziona un'altra unità immobiliare o crea un contratto valido per visualizzare la gestione di bollette e oneri.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      
      {/* 1. SELETTORE CONTRATTO / INQUILINO CON RESPONSIVE SUMMARY CARD */}
      <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#0b1329] border-2 border-slate-300 dark:border-[#334155] shadow-xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-300 dark:border-[#334155]/60 pb-3">
          <div className="flex items-center gap-2">
            <Zap className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
              Gestione Utenze, Conguagli & Quietanza Separata
            </h3>
            <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/40 text-[10px] font-black uppercase">
              Canone € 0.00 Tassativo
            </span>
          </div>

          <button
            type="button"
            onClick={onNavigateToArchivioRicevute}
            className="px-3.5 py-1.5 rounded-xl bg-violet-50/90 dark:bg-violet-950/70 hover:bg-violet-100 dark:hover:bg-violet-900 text-violet-800 dark:text-violet-200 border border-violet-300 dark:border-violet-700/60 text-xs font-bold transition flex items-center gap-1.5 self-start sm:self-auto cursor-pointer shadow-md"
          >
            <Receipt className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
            <span>Archivio Quietanze</span>
          </button>
        </div>

        {/* Indicatore Contratto / Inquilino (Sola Lettura - Guidato dal Filtro Globale Superiore) */}
        <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0a0f1d] border border-slate-300 dark:border-[#334155] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-amber-400 flex-shrink-0 animate-pulse"></span>
            <span className="text-slate-600 dark:text-slate-400 font-medium">Contratto / Inquilino Selezionato:</span>
            <span className="text-amber-700 dark:text-amber-300 font-bold">
              {currentTarget ? `${currentTarget.contract_id || currentTarget.id} • ${currentTarget.inquilinoNome} (${currentTarget.dataInizio} - ${currentTarget.dataFine})` : 'Tutti i Contratti'}
            </span>
          </div>
          <span className="text-[11px] text-cyan-600 dark:text-cyan-400 font-mono">
            Immobile: {selectedImmobile}
          </span>
        </div>

        {/* Responsive Summary Card del Contratto Selezionato (Ottimizzata Mobile) */}
        <div className="p-3.5 rounded-2xl bg-slate-100 dark:bg-[#070b14] border border-amber-500/40 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-400 flex-shrink-0">
              <Zap className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-xs font-bold text-cyan-700 dark:text-cyan-300">[{currentTarget.contract_id || currentTarget.id}]</span>
                <span className="font-black text-slate-900 dark:text-white text-sm">{currentTarget.inquilinoNome}</span>
                {currentTarget.isCessato ? (
                  <span className="px-2 py-0.5 rounded-lg bg-rose-50/90 dark:bg-rose-950/80 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-800 text-[10px] font-bold">
                    CESSATO
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-lg bg-emerald-50/90 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 text-[10px] font-bold">
                    ATTIVO
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 font-mono">
                Periodo: {currentTarget.dataInizio} - {currentTarget.dataFine} • Canone puro escluso dalla quietanza
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap md:self-auto self-end">
            <div className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-right">
              <span className="text-[9px] text-slate-600 dark:text-slate-400 block uppercase font-bold">Regola Contabile</span>
              <span className="text-xs font-black text-amber-700 dark:text-amber-300 font-mono">Canone: € 0.00</span>
            </div>
          </div>
        </div>
      </div>

      {/* 2. PARAMETRI DI CALCOLO DATE E IMPUTAZIONE */}
      <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#0b1329] border-2 border-slate-300 dark:border-[#334155] shadow-xl space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Data Inizio */}
          <div className="space-y-1">
            <label className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
              <span>Data Inizio (DD/MM/YYYY) *</span>
            </label>
            <input
              type="text"
              value={dataInizioInput}
              onChange={(e) => setDataInizioInput(e.target.value)}
              placeholder="DD/MM/YYYY"
              className="w-full bg-slate-50 dark:bg-[#0a0f1d] border-2 border-slate-300 dark:border-[#334155] focus:border-amber-500 rounded-xl px-3.5 py-2 text-sm text-slate-900 dark:text-white font-black font-mono shadow-inner"
            />
          </div>

          {/* Data Cessazione */}
          <div className="space-y-1">
            <label className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
              <span>Data Cessazione (DD/MM/YYYY) *</span>
            </label>
            <input
              type="text"
              value={dataCessazioneInput}
              onChange={(e) => setDataCessazioneInput(e.target.value)}
              placeholder="DD/MM/YYYY"
              className="w-full bg-slate-50 dark:bg-[#0a0f1d] border-2 border-slate-300 dark:border-[#334155] focus:border-amber-500 rounded-xl px-3.5 py-2 text-sm text-slate-900 dark:text-white font-black font-mono shadow-inner"
            />
          </div>

          {/* Fino a Mese & Anno */}
          <div className="space-y-1">
            <label className="text-xs font-black text-slate-900 dark:text-white block">
              Fino a (Mese & Anno):
            </label>
            <div className="grid grid-cols-5 gap-1.5 w-full">
              <select
                value={finoAMese}
                onChange={(e) => setFinoAMese(e.target.value)}
                className="col-span-3 w-full bg-slate-50 dark:bg-[#0a0f1d] border-2 border-slate-300 dark:border-[#334155] hover:border-amber-500 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white font-black cursor-pointer shadow-inner"
              >
                {MESI_ITALIANI.map(m => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
              <input
                type="number"
                value={finoAAnno}
                onChange={(e) => setFinoAAnno(parseInt(e.target.value, 10) || 2024)}
                className="col-span-2 w-full bg-slate-50 dark:bg-[#0a0f1d] border-2 border-slate-300 dark:border-[#334155] focus:border-amber-500 rounded-xl px-2 py-2 text-xs text-slate-900 dark:text-white font-black font-mono text-center shadow-inner"
              />
            </div>
          </div>

          {/* Metodo Pagamento */}
          <div className="space-y-1">
            <label className="text-xs font-black text-slate-900 dark:text-white block">
              Metodo Pagamento:
            </label>
            <select
              value={metodoPagamento}
              onChange={(e) => setMetodoPagamento(e.target.value)}
              className="w-full bg-slate-50 dark:bg-[#0a0f1d] border-2 border-slate-300 dark:border-[#334155] hover:border-amber-500 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white font-black cursor-pointer shadow-inner"
            >
              <option value="Bonifico Bancario">Bonifico Bancario</option>
              <option value="Contanti">Contanti</option>
              <option value="Assegno">Assegno</option>
              <option value="Altro">Altro</option>
            </select>
          </div>
        </div>

        {/* Suggerimenti Rapidi Date */}
        <div className="pt-2 border-t border-slate-300 dark:border-[#334155]/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[11px] font-black text-amber-700 dark:text-amber-300 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>Suggerimento Termine Utenze:</span>
            </span>

            <button
              type="button"
              onClick={applySuggerimentoScadenza}
              className="px-2.5 py-1 rounded-lg bg-indigo-50/90 dark:bg-indigo-950/70 hover:bg-indigo-100 dark:hover:bg-indigo-900 text-indigo-700 dark:text-indigo-300 hover:text-slate-900 dark:hover:text-white border border-indigo-300 dark:border-indigo-700/60 text-[10px] font-black transition cursor-pointer"
            >
              📄 Scadenza Contratto: {currentTarget.dataFine}
            </button>

            <button
              type="button"
              onClick={applySuggerimentoFineAnno}
              className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-300 dark:border-slate-700 text-[10px] font-black transition cursor-pointer"
            >
              📅 Fine Anno
            </button>

            <button
              type="button"
              onClick={applySuggerimentoAdOggi}
              className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-300 dark:border-slate-700 text-[10px] font-black transition cursor-pointer"
            >
              📅 Ad Oggi
            </button>

            <button
              type="button"
              onClick={() => applySuggerimentoPiuMesi(6)}
              className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-300 dark:border-slate-700 text-[10px] font-black transition cursor-pointer"
            >
              +6 Mesi
            </button>
          </div>
        </div>

        {/* Switcher Imputazione Bollette per Data Emissione */}
        <div className="pt-2 border-t border-slate-300 dark:border-[#334155]/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="text-xs font-black text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
              <FireIcon className="w-4 h-4 text-orange-600 dark:text-[#f97316]" />
              <span>Imputazione Bollette per Data Emissione:</span>
            </span>

            <div className="inline-flex rounded-xl p-1 bg-slate-50 dark:bg-[#0a0f1d] border border-slate-300 dark:border-[#334155] text-xs font-bold">
              <button
                type="button"
                onClick={() => setImputazioneMode('mese_emissione')}
                className={`px-3 py-1 rounded-lg transition cursor-pointer ${
                  imputazioneMode === 'mese_emissione'
                    ? 'bg-[#f97316] text-white shadow-md'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Nel Mese di Emissione
              </button>
              <button
                type="button"
                onClick={() => setImputazioneMode('mese_successivo')}
                className={`px-3 py-1 rounded-lg transition cursor-pointer ${
                  imputazioneMode === 'mese_successivo'
                    ? 'bg-[#06b6d4] text-white shadow-md'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Nel Mese Successivo (+1 Mese)
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 3. ONERI E CONGUAGLI A SALDO (CONGUAGLI POST-TERMINE RILEVATI) */}
      {spesePostCessazione.length > 0 && (
        <div className="p-4 sm:p-5 rounded-3xl bg-amber-50/90 dark:bg-amber-950/40 border-2 border-amber-500/70 shadow-xl space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                <h4 className="text-sm font-black text-amber-700 dark:text-amber-300">
                  ONERI E CONGUAGLI A SALDO (CONGUAGLI POST-TERMINE RILEVATI)
                </h4>
                <span className="px-2 py-0.5 rounded-lg bg-amber-500 text-black font-mono text-xs font-bold">
                  {spesePostCessazione.length} spese rilevate
                </span>
              </div>
              <p className="text-[11px] text-amber-800 dark:text-amber-200/80 mt-0.5">
                Bollette di competenza del contratto emesse dopo la data di cessazione ({dataCessazioneInput}). Aggiungile alla quietanza separata con Canone Tassativo a € 0.00.
              </p>
            </div>

            {tutteBollettePostCessazioneGiaEmesse ? (
              <button
                type="button"
                disabled
                className="px-3.5 py-2 rounded-xl text-xs font-black bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-2 border-slate-300 dark:border-slate-700 shadow-md flex items-center gap-1.5 cursor-not-allowed opacity-80 flex-shrink-0"
              >
                <Lock className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                <span>🔒 Tutte Già Emesse</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleAggiungiTuttePostCessazione}
                className="px-3.5 py-2 rounded-xl text-xs font-black bg-[#ea580c] hover:bg-[#c2410c] text-white border border-[#ea580c] shadow-md transition flex items-center gap-1.5 cursor-pointer flex-shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>+ Aggiungi Tutte in Griglia</span>
              </button>
            )}
          </div>

          <div className="overflow-x-auto rounded-2xl border border-amber-300 dark:border-amber-700/40 bg-slate-50/80 dark:bg-[#0a0f1d]/80">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-amber-300 dark:border-amber-700/40 text-[10px] font-black uppercase text-amber-700 dark:text-amber-300 bg-amber-50/90 dark:bg-amber-950/40">
                  <th className="py-2.5 px-3">CATEGORIA & FORNITORE</th>
                  <th className="py-2.5 px-3">DATA EMISSIONE</th>
                  <th className="py-2.5 px-3">PERIODO DI COMPETENZA</th>
                  <th className="py-2.5 px-3 text-right">QUOTA CONDUTTORE</th>
                  <th className="py-2.5 px-3 text-center">CANONE APPLICATO</th>
                  <th className="py-2.5 px-3 text-center w-36">AZIONE</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-amber-200 dark:divide-amber-800/30 font-mono">
                {spesePostCessazione.map((item) => {
                  const s = item.spesa;
                  const isAdded = spesePostCessazioneAggiunte.includes(s.id);
                  const isAlreadyRic = speseGiaQuietanziateMap.get(s.id);

                  return (
                    <tr key={s.id} className="hover:bg-amber-100 dark:hover:bg-amber-900/10 transition">
                      <td className="py-2.5 px-3 font-sans">
                        <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                          {s.tipoUtenza === 'TARI' && <Trash2 className="w-3.5 h-3.5 text-emerald-700 dark:text-[#10b981]" />}
                          {s.tipoUtenza === 'LUCE' && <Zap className="w-3.5 h-3.5 text-amber-600 dark:text-[#eab308]" />}
                          {s.tipoUtenza === 'ACQUA' && <Droplets className="w-3.5 h-3.5 text-cyan-700 dark:text-[#06b6d4]" />}
                          {s.tipoUtenza === 'GAS' && <Flame className="w-3.5 h-3.5 text-orange-600 dark:text-[#f97316]" />}
                          <span>{s.tipoUtenza} n° {s.numeroBolletta}</span>
                        </div>
                        <span className="text-[10px] text-slate-600 dark:text-slate-400 font-sans block">{s.fornitore || 'Comune / Gestore'}</span>
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="text-slate-900 dark:text-white">{item.dataEmissione}</span>
                        <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/40 ml-1.5">
                          Post-Uscita
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">
                        {item.periodoCompetenza}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-emerald-600 dark:text-emerald-400">
                        € {item.quota.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span className="px-2 py-0.5 rounded bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-[10px] font-bold">
                          🔒 € 0.00 (Zero Tassativo)
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        {isAlreadyRic ? (
                          <span className="text-[10px] text-slate-600 dark:text-slate-400 font-bold">
                            🔒 Già Emessa ({isAlreadyRic})
                          </span>
                        ) : isAdded ? (
                          <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold flex items-center justify-center gap-1">
                            <Check className="w-3.5 h-3.5" />
                            <span>In Griglia</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleAggiungiSpesaPostCessazione(s.id)}
                            className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-bold shadow transition cursor-pointer"
                          >
                            + Aggiungi a Quietanza
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 4. GRIGLIA PRINCIPALE: SCADENZE UTENZE & ABBINAMENTO BOLLETTE */}
      <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#0b1329] border-2 border-slate-300 dark:border-[#334155] shadow-2xl space-y-4">
        
        {/* Intestazione Sezione & Filtri Rapidi */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b-2 border-slate-300 dark:border-[#334155]">
          <div className="flex items-center gap-2 flex-wrap">
            <CalendarCheck className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            <h3 className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white">
              Mesi Calcolati con Abbinamento Utenze & Oneri:
            </h3>
            <span className="text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/40">
              {cicliProspettoFiltrati.length} {filtroMesiView === 'SOLO_NON_EMESSI' ? 'Scadenze da Quietanzare' : (filtroMesiView === 'STORICO_EMESSI' ? 'Già Quietanzate' : 'Mesi Totali')}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex rounded-xl p-1 bg-slate-50 dark:bg-[#0a0f1d] border border-slate-300 dark:border-[#334155] text-xs font-bold">
              <button
                type="button"
                onClick={() => setFiltroMesiView('SOLO_NON_EMESSI')}
                className={`px-3 py-1 rounded-lg transition cursor-pointer flex items-center gap-1.5 ${
                  filtroMesiView === 'SOLO_NON_EMESSI'
                    ? 'bg-amber-600 text-white shadow-md'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Clock className={`w-3.5 h-3.5 ${filtroMesiView === 'SOLO_NON_EMESSI' ? '' : 'text-amber-700 dark:text-amber-300'}`} />
                <span>Solo Non Emessi ({conteggioNonEmessi})</span>
              </button>

              <button
                type="button"
                onClick={() => setFiltroMesiView('TUTTI')}
                className={`px-3 py-1 rounded-lg transition cursor-pointer flex items-center gap-1.5 ${
                  filtroMesiView === 'TUTTI'
                    ? 'bg-cyan-600 text-white shadow-md'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span>Tutti ({cicliProspetto.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setFiltroMesiView('STORICO_EMESSI')}
                className={`px-3 py-1 rounded-lg transition cursor-pointer flex items-center gap-1.5 ${
                  filtroMesiView === 'STORICO_EMESSI'
                    ? 'bg-violet-600 text-white shadow-md'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <CheckCircle2 className={`w-3.5 h-3.5 ${filtroMesiView === 'STORICO_EMESSI' ? '' : 'text-violet-700 dark:text-violet-300'}`} />
                <span>Storico Emessi ({conteggioGiaEmessi})</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5 border-l border-slate-300 dark:border-[#334155] pl-2">
              <button
                type="button"
                onClick={handleSelectAll}
                className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 text-xs font-bold transition cursor-pointer"
              >
                Sel. Tutti
              </button>
              <button
                type="button"
                onClick={handleDeselectAll}
                className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-300 dark:border-slate-700 text-xs font-bold transition cursor-pointer"
              >
                Deseleziona
              </button>
            </div>
          </div>
        </div>

        {/* Tabella Utenze & Bollette Abbinate */}
        <div className="overflow-x-auto rounded-2xl border-2 border-slate-300 dark:border-[#334155] bg-slate-50 dark:bg-[#0a0f1d]">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b-2 border-slate-300 dark:border-[#334155] text-[10px] font-black uppercase text-slate-700 dark:text-slate-300 bg-white dark:bg-[#0f172a]">
                <th className="py-3 px-3.5 text-center w-12">Sel.</th>
                <th className="py-3 px-3.5 min-w-[130px]">Mese / Periodo</th>
                <th className="py-3 px-3.5 min-w-[130px]">📅 Data Emissione</th>
                <th className="py-3 px-3.5 text-right min-w-[110px]">Spese Utenze (€)</th>
                <th className="py-3 px-3.5 min-w-[220px]">🏷 Bollette Abbinate</th>
                <th className="py-3 px-3.5 text-right min-w-[120px]">Totale Quietanza (€)</th>
                <th className="py-3 px-3.5 text-center min-w-[120px]">Stato / Azione</th>
              </tr>
            </thead>
            <tbody className="divide-y-2 divide-slate-200 dark:divide-[#1e293b] font-mono">
              {cicliProspettoFiltrati.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-600 dark:text-slate-400 font-sans">
                    <div className="space-y-1">
                      <CheckCircle2 className="w-7 h-7 text-emerald-600 dark:text-emerald-400 mx-auto" />
                      <p className="font-bold text-slate-900 dark:text-white text-sm">Nessuna spesa utenze pendente per questa vista</p>
                      <p className="text-xs text-slate-600 dark:text-slate-400">Tutte le bollette di competenza risultano quietanziate o non ci sono voci abbinate.</p>
                    </div>
                  </td>
                </tr>
              ) : (
                cicliProspettoFiltrati.map((ciclo) => {
                  const isEmessa = ciclo.giaEmessa;
                  const ricEsistente = ciclo.ricevutaEsistente;
                  const isSelected = Boolean(selectedMesi[ciclo.id]);
                  const totaleBolletteMese = isEmessa
                    ? (ricEsistente?.speseAccessorie || 0)
                    : ciclo.bolletteCompetenza.reduce((sum, b) => sum + b.quotaInquilino, 0);

                  const totaleRiga = totaleBolletteMese;

                  return (
                    <tr
                      key={ciclo.id}
                      className={`transition ${
                        isEmessa
                          ? 'bg-slate-50/50 dark:bg-[#0f172a]/50 text-slate-600 dark:text-slate-400'
                          : isSelected
                          ? 'bg-white dark:bg-[#0f172a] hover:bg-slate-100/80 dark:hover:bg-slate-850/80 text-slate-900 dark:text-white'
                          : 'bg-slate-50 dark:bg-[#0a0f1d] hover:bg-slate-100 dark:hover:bg-slate-900 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {/* Checkbox di Selezione */}
                      <td className="py-3 px-3.5 text-center">
                        <input
                          type="checkbox"
                          disabled={isEmessa || totaleBolletteMese <= 0}
                          checked={isEmessa ? false : isSelected}
                          onChange={() => toggleSelectMese(ciclo.id)}
                          className={`w-4 h-4 rounded border-2 transition ${
                            isEmessa || totaleBolletteMese <= 0
                              ? 'cursor-not-allowed opacity-30 accent-slate-600'
                              : 'cursor-pointer accent-amber-500'
                          }`}
                        />
                      </td>

                      {/* Mese / Periodo */}
                      <td className="py-3 px-3.5 font-sans">
                        <div className="font-black text-slate-900 dark:text-white text-xs">
                          {ciclo.meseNome} {ciclo.anno}
                        </div>
                        <span className="text-[10px] text-slate-600 dark:text-slate-400 font-mono block">
                          {ciclo.periodoAnticipatoStr}
                        </span>
                      </td>

                      {/* Data Emissione */}
                      <td className="py-3 px-3.5">
                        {isEmessa ? (
                          <span className="text-slate-900 dark:text-white font-bold text-xs">{ricEsistente?.dataEmissione}</span>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={dateEmissioneMese[ciclo.id] || ciclo.dataEmissioneStr}
                              onChange={(e) => setDateEmissioneMese(prev => ({ ...prev, [ciclo.id]: e.target.value }))}
                              className="w-28 bg-slate-50 dark:bg-[#0a0f1d] border border-slate-300 dark:border-[#334155] focus:border-amber-500 rounded-lg px-2 py-1 text-xs text-slate-900 dark:text-white font-mono text-center font-bold"
                            />
                            <Calendar className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400" />
                          </div>
                        )}
                      </td>

                      {/* Spese Utenze (€) */}
                      <td className="py-3 px-3.5 text-right font-bold text-slate-900 dark:text-white">
                        € {totaleBolletteMese.toFixed(2)}
                      </td>

                      {/* Bollette Abbinate */}
                      <td className="py-3 px-3.5">
                        {ciclo.bolletteCompetenza.length > 0 ? (
                          <div className="space-y-1">
                            {ciclo.bolletteCompetenza.map(bItem => (
                              <div key={bItem.spesa.id} className="text-[11px] text-slate-900 dark:text-white flex items-center gap-1 font-sans">
                                {bItem.tipoUtenza === 'LUCE' && <Zap className="w-3 h-3 text-amber-600 dark:text-[#eab308]" />}
                                {bItem.tipoUtenza === 'ACQUA' && <Droplets className="w-3 h-3 text-cyan-700 dark:text-[#06b6d4]" />}
                                {bItem.tipoUtenza === 'GAS' && <Flame className="w-3 h-3 text-orange-600 dark:text-[#f97316]" />}
                                {bItem.tipoUtenza === 'TARI' && <Trash2 className="w-3 h-3 text-emerald-700 dark:text-[#10b981]" />}
                                <span>Bolletta n° {bItem.spesa.numeroBolletta} ({bItem.tipoUtenza}) - <strong className="font-mono text-amber-700 dark:text-amber-300">€ {bItem.quotaInquilino.toFixed(2)}</strong></span>
                              </div>
                            ))}
                            <span className="text-[10px] text-amber-600 dark:text-amber-400 font-sans font-bold block">
                              📋 Dettaglio {ciclo.bolletteCompetenza.length} {ciclo.bolletteCompetenza.length === 1 ? 'bolletta' : 'bollette'}
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-500 italic text-xs">Nessuna bolletta nel periodo</span>
                        )}
                      </td>

                      {/* Totale Quietanza (€) */}
                      <td className="py-3 px-3.5 text-right font-black text-sm text-amber-600 dark:text-amber-400">
                        € {totaleRiga.toFixed(2)}
                      </td>

                      {/* Stato / Azione */}
                      <td className="py-3 px-3.5 text-center">
                        {isEmessa ? (
                          <div className="flex items-center justify-center gap-1.5 flex-wrap">
                            <span className="px-2 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700/60 font-bold text-[10px] flex items-center justify-center gap-1">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                              <span>Quietanza {ricEsistente?.numeroRicevuta}</span>
                            </span>
                            {ricEsistente?.stato !== 'pagata' && (
                              <button
                                type="button"
                                onClick={() => handleSegnaPagatoRiga(ciclo)}
                                className="px-2 py-0.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-black transition cursor-pointer shadow-sm active:scale-95"
                                title="Segna come saldata / pagata"
                              >
                                Pagato
                              </button>
                            )}
                          </div>
                        ) : totaleBolletteMese > 0 ? (
                          <div className="flex items-center justify-center gap-1.5 flex-wrap">
                            <button
                              type="button"
                              onClick={() => handleSegnaPagatoRiga(ciclo)}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs shadow-md shadow-emerald-500/15 dark:shadow-emerald-950/40 transition active:scale-95 cursor-pointer flex items-center gap-1"
                              title="Segna subito questa posizione come Pagata / Saldata"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Pagato</span>
                            </button>
                          </div>
                        ) : (
                          <span className="text-slate-500 text-[10px] italic">
                            Nessun onere
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 5. ACTION BAR INFERIORE: EMISSIONE QUIETANZE SELEZIONATE & TASTO PAGATO */}
      <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#0b1329] border-2 border-amber-500/70 shadow-2xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase">
              Riepilogo Emissione Quietanze Utenze:
            </span>
            <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300 font-mono text-xs font-bold">
              {cicliSelezionatiPerEmissione.length} Mensilità Selezionate
            </span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Canone locativo fisso a <strong className="text-slate-900 dark:text-white">€ 0.00</strong> • Totale Quote Utenze da riscuotere: <strong className="text-amber-700 dark:text-amber-300 font-mono text-sm">€ {totaleQuoteUtenzeSelezionate.toFixed(2)}</strong>
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          {/* Tasto Alternativo: SEGNA COME PAGATO */}
          <button
            type="button"
            disabled={cicliSelezionatiPerEmissione.length === 0 || totaleQuoteUtenzeSelezionate <= 0}
            onClick={handleSegnaSelezionatiPagati}
            className={`px-5 py-3 rounded-2xl text-xs font-black shadow-xl transition flex items-center gap-2 cursor-pointer ${
              cicliSelezionatiPerEmissione.length > 0 && totaleQuoteUtenzeSelezionate > 0
                ? 'bg-emerald-600 hover:bg-emerald-500 text-white border-2 border-emerald-400 shadow-emerald-500/15 dark:shadow-emerald-950/50 active:scale-95'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-300 dark:border-slate-700 opacity-60'
            }`}
            title="Registra subito le quote utenze selezionate come Pagate / Saldate"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>✓ SEGNA COME PAGATO ({cicliSelezionatiPerEmissione.length} Mesi • € {totaleQuoteUtenzeSelezionate.toFixed(2)})</span>
          </button>

          {/* Generazione Ordinaria Quietanze */}
          <button
            type="button"
            disabled={cicliSelezionatiPerEmissione.length === 0 || totaleQuoteUtenzeSelezionate <= 0}
            onClick={handleGeneraQuietanzeSelezionate}
            className={`px-5 py-3 rounded-2xl text-xs font-black shadow-xl transition flex items-center gap-2 ${
              cicliSelezionatiPerEmissione.length > 0 && totaleQuoteUtenzeSelezionate > 0
                ? 'bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-black shadow-amber-500/15 dark:shadow-amber-950/50 cursor-pointer active:scale-95'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-300 dark:border-slate-700'
            }`}
            title="Genera le quietanze separate da riscuotere (Canone € 0.00)"
          >
            <Zap className="w-4 h-4" />
            <span>
              ⚡ Genera Quietanze Utenze
            </span>
          </button>
        </div>
      </div>

    </div>
  );
};
