/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect } from 'react';
import { 
  Receipt, 
  FileCheck2, 
  Check, 
  Calendar, 
  Euro, 
  Zap, 
  Droplets, 
  Flame, 
  Trash2, 
  Users, 
  Sparkles, 
  ExternalLink, 
  CheckCircle2, 
  Info,
  Clock,
  Lock,
  CalendarCheck,
  AlertCircle,
  FileSpreadsheet,
  Building,
  RotateCcw,
  Flame as FireIcon,
  Plus,
  HelpCircle,
  FolderDown,
  UserCheck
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
import { matchesImmobile, parseDateDDMMYYYY, parseDateFlexible } from '../../utils/dateCalculations';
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
  id: string; // es. "2023-10" o "post-xxx"
  anno: number;
  meseNumero: number; // 1-12
  meseNome: string;
  dataEmissioneStr: string;
  periodoDaStr: string;
  periodoAStr: string;
  periodoAnticipatoStr: string;
  canoneDefault: number;
  giaEmessa: boolean;
  isCopertoDaCauzione?: boolean;
  isPostCessazione?: boolean;
  ricevutaEsistente?: RicevutaFitto;
  bolletteCompetenza: SpesaMeseItem[];
}

interface SubTabRicevuteContestualiProps {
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

export const SubTabRicevuteContestuali: React.FC<SubTabRicevuteContestualiProps> = ({
  selectedImmobile,
  immobili,
  inquilini,
  contratti,
  spese,
  proprietari = [],
  ricevute,
  selectedTargetKey,
  onSaveRicevuta,
  onSaveMultipleRicevute,
  onMarkSpeseQuietanziate,
  onNavigateToArchivioRicevute,
}) => {
  const isAll = selectedImmobile === 'TUTTI';

  // 1. ELENCO TARGET DISPONIBILI (CONTRATTI / CONDUTTORI)
  const availableTargets = useMemo(() => {
    const contrattiImm = isAll
      ? contratti
      : contratti.filter(c => matchesImmobile(c.immobile, selectedImmobile));

    return contrattiImm.map(c => {
      const baseInq = inquilini.find(i => 
        (c.inquilinoId && i.id === c.inquilinoId) ||
        (i.nome && c.inquilinoNome && i.nome.trim().toLowerCase() === c.inquilinoNome.trim().toLowerCase())
      );
      const inqNome = c.inquilinoNome || baseInq?.nome || 'Inquilino';
      const cId = c.contract_id || c.id;
      const endStr = (c.dataFineEffettiva && c.dataFineEffettiva.trim()) || 
                     (c.dataFineIniziale && c.dataFineIniziale.trim()) || 
                     baseInq?.dataUscita || 'In corso';
      const startStr = c.dataInizio || baseInq?.dataEntrata || '01/01/2023';
      const statoStr = (c.stato || (c.dataFineEffettiva ? 'cessato' : 'attivo')).toUpperCase();

      return {
        key: `contract:${c.id}`,
        contratto: c,
        inquilino: baseInq,
        id: c.id,
        contract_id: cId,
        inquilinoNome: inqNome,
        inquilinoId: c.inquilinoId || baseInq?.id || c.id,
        immobile: c.immobile,
        canoneMensile: c.canoneMensile || baseInq?.canoneMensile || 0,
        dataInizio: startStr,
        dataFine: endStr,
        stato: statoStr,
        tipoContratto: c.tipologia || 'Transitorio',
        giornoScadenza: c.giornoScadenzaPagamento || 1,
        scomputoCauzioneFineLocazione: c.scomputoCauzioneFineLocazione,
        mesiScomputoCauzione: c.mesiScomputoCauzione,
        deposito: c.deposito || baseInq?.depositoCauzionale || 0,
        label: `${inqNome} • ${statoStr} (${endStr})`,
      };
    });
  }, [contratti, inquilini, selectedImmobile, isAll]);

  // Target Selezionato: eredita direttamente da selectedTargetKey, oppure attivo per l'immobile
  const [activeTargetKey, setActiveTargetKey] = useState<string>('');

  useEffect(() => {
    if (availableTargets.length > 0) {
      if (selectedTargetKey && selectedTargetKey !== 'TUTTI_INQUILINI') {
        const found = availableTargets.find(t => 
          t.key === selectedTargetKey || 
          t.id === selectedTargetKey || 
          t.contract_id === selectedTargetKey ||
          t.inquilinoId === selectedTargetKey ||
          t.inquilinoNome.trim().toLowerCase() === selectedTargetKey.trim().toLowerCase()
        );
        if (found) {
          setActiveTargetKey(found.key);
          return;
        }
      }
      const activeOne = availableTargets.find(t => t.stato === 'ATTIVO' || t.stato === 'RINNOVATO');
      setActiveTargetKey(activeOne ? activeOne.key : availableTargets[0].key);
    } else {
      setActiveTargetKey('');
    }
  }, [availableTargets, selectedTargetKey]);

  const currentTarget = useMemo(() => {
    return availableTargets.find(t => t.key === activeTargetKey) || availableTargets[0] || null;
  }, [availableTargets, activeTargetKey]);

  // Risoluzione Strutturale del Proprietario dell'Immobile (Anagrafica Fissa di Sola Lettura)
  const immobileCorrente = isAll
    ? (immobili.length === 1 ? immobili[0] : (currentTarget ? immobili.find(i => matchesImmobile(i.codice, currentTarget.immobile)) : null))
    : immobili.find(i => matchesImmobile(i.codice, selectedImmobile));

  const proprietarioCorrente = immobileCorrente
    ? proprietari.find(p => 
        (immobileCorrente.proprietarioId && p.id === immobileCorrente.proprietarioId) ||
        (p.nome && (immobileCorrente as any).proprietarioNome && p.nome.trim().toLowerCase() === (immobileCorrente as any).proprietarioNome.trim().toLowerCase())
      )
    : (proprietari.length === 1 ? proprietari[0] : null);

  const proprietarioNomeFisso = proprietarioCorrente?.nome 
    || (immobileCorrente as any)?.proprietarioNome 
    || ((currentTarget?.contratto as any)?.proprietarioNome || (currentTarget?.contratto as any)?.proprietario)
    || (proprietari.length > 0 ? proprietari[0].nome : 'Trapasso Orlando');

  // Vista Rapida e Isolamento Scadenze: 'SOLO_NON_EMESSI' (nasconde i mesi già emessi passati), 'TUTTI', 'STORICO_EMESSI'
  const [filtroMesiView, setFiltroMesiView] = useState<'SOLO_NON_EMESSI' | 'TUTTI' | 'STORICO_EMESSI'>('SOLO_NON_EMESSI');

  // 2. STATO FORM EDITABILE (CANONE, DATE INIZIO/FINE, FINO A MESE/ANNO, N° PARTENZA, METODO)
  const [canoneInput, setCanoneInput] = useState<number>(250);
  const [dataInizioInput, setDataInizioInput] = useState<string>('01/01/2023');
  const [dataCessazioneInput, setDataCessazioneInput] = useState<string>('31/12/2023');
  
  const [finoAMese, setFinoAMese] = useState<string>('Gennaio');
  const [finoAAnno, setFinoAAnno] = useState<number>(2024);
  const [numeroPartenza, setNumeroPartenza] = useState<number>(1);
  const [metodoPagamento, setMetodoPagamento] = useState<string>('Bonifico Bancario');

  // Toggle Imputazione Bollette: 'stesso_mese' (In quel Mese) vs 'mese_successivo' (Nel Mese Successivo)
  const [imputazioneMode, setImputazioneMode] = useState<'stesso_mese' | 'mese_successivo'>('stesso_mese');

  // Bollette post-cessazione aggiunte manualmente alla griglia
  const [spesePostCessazioneAggiunte, setSpesePostCessazioneAggiunte] = useState<string[]>([]);

  // Sincronizza i campi input quando cambia il target del contratto
  useEffect(() => {
    if (currentTarget) {
      setCanoneInput(currentTarget.canoneMensile || 0);
      setDataInizioInput(currentTarget.dataInizio || '01/01/2023');
      setDataCessazioneInput(currentTarget.dataFine || '31/12/2023');

      // Calcola mese e anno di termine predefiniti dalla data fine
      const endD = parseDateFlexible(currentTarget.dataFine);
      if (endD && !isNaN(endD.getTime())) {
        setFinoAMese(MESI_ITALIANI[endD.getMonth()]);
        setFinoAAnno(endD.getFullYear());
      } else {
        const now = new Date();
        setFinoAMese(MESI_ITALIANI[now.getMonth()]);
        setFinoAAnno(now.getFullYear());
      }
    }
  }, [currentTarget]);

  // 3. MAPPA SPESE GIÀ EMESSE / QUIETANZIATE
  const speseGiaQuietanziateMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const ric of ricevute) {
      if (ric.speseCollegateIds && ric.speseCollegateIds.length > 0) {
        for (const sId of ric.speseCollegateIds) {
          if (!map.has(sId)) {
            map.set(sId, ric.numeroRicevuta);
          }
        }
      }
    }
    for (const s of spese) {
      if (s.quietanziata && !map.has(s.id)) {
        map.set(s.id, 'QUIETANZATA');
      }
    }
    return map;
  }, [ricevute, spese]);

  // 4. IDENTIFICAZIONE DELLE SPESE POST-CESSAZIONE / CONGUAGLI RILEVATI
  // - Criterio LUCE e GAS: filtro rigido sul periodo di competenza (date "da - a" dei consumi) 
  //   che deve ricadere durante la permanenza dell'inquilino uscente.
  // 4. CALCOLO INTEGRALE E SINCRONIZZATO QUOTE SPESE CONDUTTORE (v5.22)
  // Ripartizione pro-rata su più contratti: ogni contratto riceve solo i giorni di sua precisa pertinenza.
  // Blocco rigido: bollette di anni/periodi successivi alla cessazione (es. 2025) vengono tassativamente escluse.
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

        // BLOCCO RIGIDO SPESE LOCAZIONI SUCCESSIVE (es. 2025 per contratto cessato nel 2024):
        // Se la competenza della bolletta inizia dopo la cessazione del contratto corrente, è categoricamente esclusa!
        if (endContractDate && dCompDa > endContractDate) {
          return null;
        }

        // Calcolo overlap giorni fitto per questo specifico contratto
        const overlapStart = new Date(Math.max(dCompDa.getTime(), startContractDate.getTime()));
        const effectiveEnd = endContractDate ? new Date(endContractDate.getTime()) : new Date(2099, 11, 31);
        const overlapEnd = new Date(Math.min(dCompA.getTime(), effectiveEnd.getTime()));

        const ggOverlap = overlapStart.getTime() <= overlapEnd.getTime()
          ? Math.max(0, Math.round((overlapEnd.getTime() - overlapStart.getTime()) / (1000 * 60 * 60 * 24)) + 1)
          : 0;

        // Se non c'è alcun giorno di sovrapposizione tra la bolletta e questo contratto
        if (ggOverlap <= 0) {
          const isExplicitThisContract = Boolean(
            (currentTarget.contract_id && s.contract_id && s.contract_id === currentTarget.contract_id) ||
            (currentTarget.id && s.contrattoId && s.contrattoId === currentTarget.id)
          );
          if (!isExplicitThisContract) {
            return null; // Tassativamente esclusa!
          }
        }

        const rip = calcolaRipartizioneBolletta(s, immobili, inquilini, contratti);
        
        // Priorità al dettaglio specifico per contract_id del contratto corrente
        let inqDetail = rip.dettagliInquilini.find(d => 
          (currentTarget.contract_id && d.contract_id && d.contract_id === currentTarget.contract_id) ||
          (currentTarget.id && d.contrattoId && d.contrattoId === currentTarget.id)
        );

        // Se non trovato per contract_id (es. bolletta registrata senza id contratto), cerca per conduttore ma solo con ggOverlap > 0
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

        // RIPARTIZIONE PRO-RATA MULTI-CONTRATTO:
        // Ogni contratto riceve esclusivamente la quota pro-rata dei giorni di sua precisa permanenza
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

      // Bolletta senza periodoDa / periodoA esplicito: controlla data emissione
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

  // 5. CALCOLO GRIGLIA "MESI CALCOLATI CON ABBINAMENTO UTENZE" (ARRESTO RIGIDO ALLA CESSAZIONE)
  const cicliProspetto = useMemo<CicloMeseProspetto[]>(() => {
    if (!currentTarget) return [];

    const startD = parseDateFlexible(dataInizioInput) || new Date(2023, 0, 1);
    const contractEndDate = parseDateFlexible(dataCessazioneInput) || parseDateFlexible(currentTarget.dataFine);
    const endContractTime = contractEndDate && !isNaN(contractEndDate.getTime())
      ? new Date(contractEndDate.getFullYear(), contractEndDate.getMonth(), contractEndDate.getDate(), 0, 0, 0, 0).getTime()
      : null;

    // Mese e Anno di termine presi dal selettore "Fino a (Mese & Anno)"
    const finoAMeseIdx = MESI_ITALIANI.indexOf(finoAMese);
    const endMonth = finoAMeseIdx >= 0 ? finoAMeseIdx + 1 : 12;
    const endYear = finoAAnno || 2024;

    const startYear = startD.getFullYear();
    const startMonth = startD.getMonth() + 1; // 1-12
    const cycleDay = currentTarget.giornoScadenza || 1;

    const list: CicloMeseProspetto[] = [];
    let curY = startYear;
    let curM = startMonth;

    // Monitora le bollette assegnate ai mesi ordinari
    const bolletteAssegnateIds = new Set<string>();

    while (curY < endYear || (curY === endYear && curM <= endMonth)) {
      const daysInCurMonth = new Date(curY, curM, 0).getDate();
      const validStartDay = Math.min(cycleDay, daysInCurMonth);
      const cycleStartDate = new Date(curY, curM - 1, validStartDay, 0, 0, 0, 0);

      // BLOCCO RIGIDO DI FINE CONTRATTO / ARRESTO ALLA CESSAZIONE:
      // Il ciclo delle mensilità di canone DEVE TASSATIVAMENTE ARRESTARSI alla data di cessazione/scadenza del contratto.
      // Se il contratto cessa il 05/02/2025, è VIETATO creare il ciclo successivo 05/02/2025 - 05/03/2025!
      if (endContractTime !== null && cycleStartDate.getTime() >= endContractTime) {
        break;
      }

      const meseNome = MESI_ITALIANI[curM - 1];
      const cicloId = `${curY}-${String(curM).padStart(2, '0')}`;
      const dataEmStr = `${String(validStartDay).padStart(2, '0')}/${String(curM).padStart(2, '0')}/${curY}`;

      // Regola canone anticipato: intervallo fino allo stesso giorno del mese successivo
      const nextM = curM === 12 ? 1 : curM + 1;
      const nextY = curM === 12 ? curY + 1 : curY;
      const daysInNextMonth = new Date(nextY, nextM, 0).getDate();
      const validNextDay = Math.min(cycleDay, daysInNextMonth);
      const nextCycleStartDate = new Date(nextY, nextM - 1, validNextDay, 0, 0, 0, 0);

      let dataNextStr = `${String(validNextDay).padStart(2, '0')}/${String(nextM).padStart(2, '0')}/${nextY}`;

      // Se il periodo mensile anticipato raggiunge o oltrepassa la cessazione, si arresta alla cessazione
      if (endContractTime !== null && nextCycleStartDate.getTime() >= endContractTime && contractEndDate) {
        dataNextStr = dataCessazioneInput;
      }

      const periodoAnticipatoStr = `${dataEmStr} - ${dataNextStr}`;

      // Verifica esistenza ricevuta emessa
      const cleanName = currentTarget.inquilinoNome.trim().toLowerCase();
      const existingRic = ricevute.find(r => {
        const matchContratto = 
          (currentTarget.id && r.contrattoId === currentTarget.id) ||
          (currentTarget.contract_id && r.contract_id === currentTarget.contract_id) ||
          (currentTarget.inquilinoId && r.inquilinoId === currentTarget.inquilinoId) ||
          (r.inquilinoNome && r.inquilinoNome.trim().toLowerCase() === cleanName);
        
        if (!matchContratto) return false;
        const meseMatches = r.mese && r.mese.toLowerCase().includes(meseNome.toLowerCase());
        const annoMatches = r.anno === curY || (r.mese && r.mese.includes(String(curY)));
        return Boolean(meseMatches && annoMatches);
      });

      const isGiaEmessa = Boolean(existingRic);

      // Abbinamento bollette in base alla modalità di imputazione
      const bolletteMese: SpesaMeseItem[] = [];

      for (const item of speseConduttoreConQuota) {
        const s = item.spesa;
        let matched = false;

        if (existingRic && existingRic.speseCollegateIds?.includes(s.id)) {
          matched = true;
        } else if (item.dataEm) {
          let targetY = item.dataEm.getFullYear();
          let targetM = item.dataEm.getMonth() + 1;

          // Se l'imputazione è "Nel Mese Successivo", sposta in avanti di 1 mese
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
          bolletteAssegnateIds.add(s.id);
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

      // Controllo Scomputo Deposito Cauzionale a Fine Locazione
      const hasScomputoCauzione = Boolean(currentTarget.scomputoCauzioneFineLocazione);
      const mesiScomputo = currentTarget.mesiScomputoCauzione || (canoneInput > 0 ? Math.max(1, Math.floor((currentTarget.deposito || 0) / canoneInput)) : 1);
      let isCopertoDaCauzione = false;
      if (hasScomputoCauzione && mesiScomputo > 0 && contractEndDate) {
        const diffMonthsFromEnd = (contractEndDate.getFullYear() - curY) * 12 + (contractEndDate.getMonth() + 1 - curM);
        if (diffMonthsFromEnd >= 0 && diffMonthsFromEnd < mesiScomputo) {
          isCopertoDaCauzione = true;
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
        canoneDefault: isCopertoDaCauzione ? 0 : canoneInput,
        giaEmessa: isGiaEmessa,
        isCopertoDaCauzione,
        ricevutaEsistente: existingRic,
        bolletteCompetenza: [], // Ricevute di Fitto: Canoni Puri
      });

      if (curM === 12) {
        curM = 1;
        curY++;
      } else {
        curM++;
      }
    }

    return list;
  }, [
    currentTarget,
    dataInizioInput,
    dataCessazioneInput,
    finoAMese,
    finoAAnno,
    canoneInput,
    ricevute
  ]);

  // 6. SPESE POST-CESSAZIONE TARI & ACQUA CONGIUNTE (BOX GIALLO / AMBER)
  // Raccoglie tutte le spese del conduttore che non sono state abbinate alle mensilità ordinarie
  // o la cui emissione / competenza cade dopo l'ultima mensilità o cessazione
  // Tassativamente escluse le bollette relative ad anni/periodi successivi (es. 2025 su contratto 2024)
  const spesePostCessazione = useMemo(() => {
    if (!currentTarget) return [];

    const endContractDate = parseDateFlexible(dataCessazioneInput) || parseDateFlexible(currentTarget.dataFine);
    if (endContractDate) endContractDate.setHours(0, 0, 0, 0);

    // Raccoglie gli ID di tutte le bollette già abbinate a una mensilità ordinaria nella griglia
    const bolletteInMesiOrdinarie = new Set<string>();
    cicliProspetto.forEach(c => {
      if (!c.isPostCessazione) {
        c.bolletteCompetenza.forEach(b => {
          bolletteInMesiOrdinarie.add(b.spesa.id);
        });
      }
    });

    return speseConduttoreConQuota.filter(item => {
      // Se è già inserita in un mese ordinario, non è post-cessazione
      if (bolletteInMesiOrdinarie.has(item.spesa.id)) {
        return false;
      }
      if (item.quota <= 0) return false;

      // BLOCCO RIGIDO SPESE LOCAZIONI SUCCESSIVE:
      // Se la competenza inizia dopo la data di cessazione, è categoricamente esclusa!
      if (endContractDate && item.spesa.periodoDa) {
        const dDa = parseDateFlexible(item.spesa.periodoDa);
        if (dDa) {
          dDa.setHours(0, 0, 0, 0);
          if (dDa > endContractDate) {
            return false;
          }
        }
      }

      // Deve avere giorni di overlap con il periodo di locazione di questo contratto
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

  // Controllo Logico Oneri & Conguagli (Requisito 6): Se tutte le bollette post-cessazione sono già emesse (RIC-XXX)
  const tutteBollettePostCessazioneGiaEmesse = useMemo(() => {
    return (
      spesePostCessazione.length > 0 &&
      spesePostCessazione.every(item => Boolean(speseGiaQuietanziateMap.get(item.spesa.id)))
    );
  }, [spesePostCessazione, speseGiaQuietanziateMap]);

  // 6. STATI EDITABILI DELLE RIGHE (CHECKBOX SELEZIONE, DATA EMISSIONE, CANONE MANUALE)
  const [selectedMesi, setSelectedMesi] = useState<Record<string, boolean>>({});
  const [canoniMese, setCanoniMese] = useState<Record<string, number>>({});
  const [dateEmissioneMese, setDateEmissioneMese] = useState<Record<string, string>>({});

  // Inizializza tutte le checkbox a TRUE per i mesi non emessi (esclusi quelli coperti da cauzione)
  useEffect(() => {
    const selInit: Record<string, boolean> = {};
    const canInit: Record<string, number> = {};
    const datInit: Record<string, string> = {};

    cicliProspetto.forEach(c => {
      if (!c.giaEmessa && !c.isCopertoDaCauzione) {
        selInit[c.id] = true;
      }
      canInit[c.id] = c.isCopertoDaCauzione ? 0 : c.canoneDefault;
      datInit[c.id] = c.dataEmissioneStr;
    });

    setSelectedMesi(selInit);
    setCanoniMese(canInit);
    setDateEmissioneMese(datInit);
  }, [cicliProspetto]);

  // Filtraggio dinamico righe tabella in base alla vista rapida
  const cicliProspettoFiltrati = useMemo(() => {
    if (filtroMesiView === 'SOLO_NON_EMESSI') {
      return cicliProspetto.filter(c => !c.giaEmessa && !c.isCopertoDaCauzione);
    }
    if (filtroMesiView === 'STORICO_EMESSI') {
      return cicliProspetto.filter(c => c.giaEmessa || c.isCopertoDaCauzione);
    }
    return cicliProspetto;
  }, [cicliProspetto, filtroMesiView]);

  const conteggioNonEmessi = useMemo(() => cicliProspetto.filter(c => !c.giaEmessa && !c.isCopertoDaCauzione).length, [cicliProspetto]);
  const conteggioGiaEmessi = useMemo(() => cicliProspetto.filter(c => c.giaEmessa || c.isCopertoDaCauzione).length, [cicliProspetto]);

  const toggleSelectMese = (id: string) => {
    setSelectedMesi(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const handleSelectAll = () => {
    const next: Record<string, boolean> = {};
    cicliProspetto.forEach(c => {
      if (!c.giaEmessa && !c.isCopertoDaCauzione) next[c.id] = true;
    });
    setSelectedMesi(next);
  };

  const handleSelectOnlyUnemitted = () => {
    setFiltroMesiView('SOLO_NON_EMESSI');
    const next: Record<string, boolean> = {};
    cicliProspetto.forEach(c => {
      if (!c.giaEmessa && !c.isCopertoDaCauzione) next[c.id] = true;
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

  // Aggiunta Oneri e Conguagli a Saldo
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

  // 7. EMISSIONE GENERALE DELLE RICEVUTE SELEZIONATE
  const handleGeneraRicevuteSelezionate = () => {
    if (!currentTarget) return;

    const daEmettere = cicliProspetto.filter(c => !c.giaEmessa && !c.isCopertoDaCauzione && selectedMesi[c.id]);
    if (daEmettere.length === 0) {
      showToast('Nessuna mensilità valida selezionata per la generazione.', 'warning');
      return;
    }

    const nuoveRicevute: RicevutaFitto[] = [];
    let curNumero = numeroPartenza;

    daEmettere.forEach((ciclo, idx) => {
      const ricNum = `RIC-${ciclo.anno}-${String(curNumero).padStart(3, '0')}`;
      curNumero++;

      const canoneVal = canoniMese[ciclo.id] ?? ciclo.canoneDefault;
      const totaleRic = canoneVal;

      const newRicevuta: RicevutaFitto = {
        id: `ric-${ciclo.anno}-${ciclo.meseNumero}-${Date.now()}-${idx}`,
        numeroRicevuta: ricNum,
        anno: ciclo.anno,
        mese: `${ciclo.meseNome} ${ciclo.anno}`,
        periodoDa: ciclo.periodoDaStr,
        periodoA: ciclo.periodoAStr,
        immobile: currentTarget.immobile,
        inquilinoNome: currentTarget.inquilinoNome,
        inquilinoId: currentTarget.inquilinoId,
        tenant_id: currentTarget.inquilinoId,
        contrattoId: currentTarget.id,
        contract_id: currentTarget.contract_id,
        dataEmissione: dateEmissioneMese[ciclo.id] || ciclo.dataEmissioneStr,
        canoneMensile: parseFloat(canoneVal.toFixed(2)),
        speseAccessorie: 0,
        totale: parseFloat(totaleRic.toFixed(2)),
        tipoDocumento: 'canone_fitto',
        marcaDaBollo: totaleRic > 77.47,
        metodoPagamento: metodoPagamento as any,
        stato: 'emessa',
        note: `Ricevuta canone di locazione ${ciclo.meseNome} ${ciclo.anno} (${ciclo.periodoAnticipatoStr}). Canone puro: € ${canoneVal.toFixed(2)}.`,
      };

      nuoveRicevute.push(newRicevuta);
    });

    if (onSaveMultipleRicevute && nuoveRicevute.length > 0) {
      onSaveMultipleRicevute(nuoveRicevute);
    } else {
      nuoveRicevute.forEach(r => onSaveRicevuta(r));
    }

    showToast(`Generazione completata! ${nuoveRicevute.length} ricevute di canone puro create e salvate in archivio.`, 'success');
  };

  // Emissione singola da riga della tabella
  const handleGeneraSingolaDaRiga = (ciclo: CicloMeseProspetto) => {
    if (!currentTarget) return;

    const canoneVal = canoniMese[ciclo.id] ?? ciclo.canoneDefault;
    const totaleRic = canoneVal;
    const ricNum = `RIC-${ciclo.anno}-${String(numeroPartenza).padStart(3, '0')}`;

    const newRicevuta: RicevutaFitto = {
      id: `ric-${ciclo.anno}-${ciclo.meseNumero}-${Date.now()}`,
      numeroRicevuta: ricNum,
      anno: ciclo.anno,
      mese: `${ciclo.meseNome} ${ciclo.anno}`,
      periodoDa: ciclo.periodoDaStr,
      periodoA: ciclo.periodoAStr,
      immobile: currentTarget.immobile,
      inquilinoNome: currentTarget.inquilinoNome,
      inquilinoId: currentTarget.inquilinoId,
      tenant_id: currentTarget.inquilinoId,
      contrattoId: currentTarget.id,
      contract_id: currentTarget.contract_id,
      dataEmissione: dateEmissioneMese[ciclo.id] || ciclo.dataEmissioneStr,
      canoneMensile: parseFloat(canoneVal.toFixed(2)),
      speseAccessorie: 0,
      totale: parseFloat(totaleRic.toFixed(2)),
      tipoDocumento: 'canone_fitto',
      marcaDaBollo: totaleRic > 77.47,
      metodoPagamento: metodoPagamento as any,
      stato: 'emessa',
      note: `Ricevuta canone di locazione ${ciclo.meseNome} ${ciclo.anno} (${ciclo.periodoAnticipatoStr}). Canone puro: € ${canoneVal.toFixed(2)}.`,
    };

    onSaveRicevuta(newRicevuta);
    showToast(`Ricevuta ${ricNum} generata per ${ciclo.meseNome} ${ciclo.anno}!`, 'success');
  };

  // Segna singola mensilità come Pagata / Incassata da riga della tabella
  const handleSegnaPagatoRiga = (ciclo: CicloMeseProspetto) => {
    if (!currentTarget) return;

    if (ciclo.giaEmessa && ciclo.ricevutaEsistente) {
      const updatedRic: RicevutaFitto = {
        ...ciclo.ricevutaEsistente,
        stato: 'pagata',
      };
      onSaveRicevuta(updatedRic);
      showToast(`Ricevuta N° ${updatedRic.numeroRicevuta} segnata come PAGATA / INCASSATA!`, 'success');
    } else {
      const canoneVal = canoniMese[ciclo.id] ?? ciclo.canoneDefault;
      const ricNum = `RIC-${ciclo.anno}-${String(numeroPartenza).padStart(3, '0')}`;

      const newRicevuta: RicevutaFitto = {
        id: `ric-${ciclo.anno}-${ciclo.meseNumero}-${Date.now()}`,
        numeroRicevuta: ricNum,
        anno: ciclo.anno,
        mese: `${ciclo.meseNome} ${ciclo.anno}`,
        periodoDa: ciclo.periodoDaStr,
        periodoA: ciclo.periodoAStr,
        immobile: currentTarget.immobile,
        inquilinoNome: currentTarget.inquilinoNome,
        inquilinoId: currentTarget.inquilinoId,
        tenant_id: currentTarget.inquilinoId,
        contrattoId: currentTarget.id,
        contract_id: currentTarget.contract_id,
        dataEmissione: dateEmissioneMese[ciclo.id] || ciclo.dataEmissioneStr,
        canoneMensile: parseFloat(canoneVal.toFixed(2)),
        speseAccessorie: 0,
        totale: parseFloat(canoneVal.toFixed(2)),
        tipoDocumento: 'canone_fitto',
        marcaDaBollo: canoneVal > 77.47,
        metodoPagamento: metodoPagamento as any,
        stato: 'pagata',
        note: `Canone di locazione ${ciclo.meseNome} ${ciclo.anno} registrato e incassato direttamente.`,
      };

      onSaveRicevuta(newRicevuta);
      showToast(`Canone ${ciclo.meseNome} ${ciclo.anno} segnato come PAGATO / INCASSATO (Ricevuta N° ${ricNum})!`, 'success');
    }
  };

  // Segna tutte le mensilità selezionate come Pagate / Incassate in blocco
  const handleSegnaSelezionatiPagati = () => {
    if (!currentTarget) return;
    const daTrattare = cicliProspetto.filter(c => !c.isCopertoDaCauzione && selectedMesi[c.id]);
    if (daTrattare.length === 0) {
      showToast('Nessuna mensilità valida selezionata per la registrazione pagamento.', 'warning');
      return;
    }

    const nuove: RicevutaFitto[] = [];
    let curNumero = numeroPartenza;

    daTrattare.forEach((ciclo, idx) => {
      if (ciclo.giaEmessa && ciclo.ricevutaEsistente) {
        nuove.push({
          ...ciclo.ricevutaEsistente,
          stato: 'pagata',
        });
      } else {
        const ricNum = `RIC-${ciclo.anno}-${String(curNumero).padStart(3, '0')}`;
        curNumero++;
        const canoneVal = canoniMese[ciclo.id] ?? ciclo.canoneDefault;

        nuove.push({
          id: `ric-${ciclo.anno}-${ciclo.meseNumero}-${Date.now()}-${idx}`,
          numeroRicevuta: ricNum,
          anno: ciclo.anno,
          mese: `${ciclo.meseNome} ${ciclo.anno}`,
          periodoDa: ciclo.periodoDaStr,
          periodoA: ciclo.periodoAStr,
          immobile: currentTarget.immobile,
          inquilinoNome: currentTarget.inquilinoNome,
          inquilinoId: currentTarget.inquilinoId,
          tenant_id: currentTarget.inquilinoId,
          contrattoId: currentTarget.id,
          contract_id: currentTarget.contract_id,
          dataEmissione: dateEmissioneMese[ciclo.id] || ciclo.dataEmissioneStr,
          canoneMensile: parseFloat(canoneVal.toFixed(2)),
          speseAccessorie: 0,
          totale: parseFloat(canoneVal.toFixed(2)),
          tipoDocumento: 'canone_fitto',
          marcaDaBollo: canoneVal > 77.47,
          metodoPagamento: metodoPagamento as any,
          stato: 'pagata',
          note: `Canone di locazione registrato e saldato in blocco (${ciclo.meseNome} ${ciclo.anno}).`,
        });
      }
    });

    if (onSaveMultipleRicevute && nuove.length > 0) {
      onSaveMultipleRicevute(nuove);
    } else {
      nuove.forEach(r => onSaveRicevuta(r));
    }

    showToast(`${nuove.length} mensilità registrate e marcate come PAGATE / INCASSATE!`, 'success');
  };

  // Se nessun target disponibile
  if (!currentTarget) {
    return (
      <div className="p-8 rounded-3xl bg-white dark:bg-[#0f172a] border-2 border-slate-300 dark:border-[#334155] text-center space-y-4 shadow-xl">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-500/10 border-2 border-amber-500/30 flex items-center justify-center text-amber-600 dark:text-amber-400">
          <AlertCircle className="w-8 h-8" />
        </div>
        <h3 className="text-base font-black text-slate-900 dark:text-white">
          Nessun Contratto di Locazione Trovato per "{selectedImmobile}"
        </h3>
        <p className="text-xs text-slate-700 dark:text-slate-300 max-w-lg mx-auto">
          Per visualizzare e calcolare il prospetto delle ricevute, seleziona un'unità locata o registra un contratto nella scheda Inquilini & Contratti.
        </p>
      </div>
    );
  }

  // Totali selezionati (Canoni Puri)
  const mesiSelezionatiList = cicliProspetto.filter(c => !c.giaEmessa && !c.isCopertoDaCauzione && selectedMesi[c.id]);
  const totaleCalcolatoSelezionato = mesiSelezionatiList.reduce((sum, c) => {
    const can = canoniMese[c.id] ?? c.canoneDefault;
    return sum + can;
  }, 0);

  return (
    <div className="space-y-6 w-full max-w-full overflow-x-hidden font-sans text-slate-900 dark:text-white">
      
      {/* 1. SEZIONE SUPERIORE: HEADER ORIGINALE EREDITATO CON 3 PILLS (DALLA FOTO REALE) */}
      <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#0b1329] border-2 border-slate-300 dark:border-[#334155] shadow-2xl space-y-4">
        
        {/* Riga Superiore a 4 Blocchi: [Conduttore ▾] [Immobile] [Proprietario (Fisso)] [Contratto • Canone • Stato] */}
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          
          {/* Indicatore Conduttore / Contratto (Sola Lettura - Guidato dal Filtro Globale Superiore) */}
          <div className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0a0f1d] border-2 border-slate-300 dark:border-[#334155] text-xs text-slate-900 dark:text-white font-black truncate shadow-inner flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#06b6d4] flex-shrink-0 animate-pulse"></span>
            <span className="text-slate-600 dark:text-slate-400 font-semibold flex-shrink-0">Conduttore Selezionato:</span>
            <span className="text-cyan-700 dark:text-cyan-300 font-bold truncate">
              {currentTarget ? `${currentTarget.inquilinoNome} • ${currentTarget.stato} (${currentTarget.dataFine})` : 'Tutti i Conduttori'}
            </span>
          </div>

          {/* Nome Immobile */}
          <div className="px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0a0f1d] border-2 border-slate-300 dark:border-[#334155] text-xs font-black text-slate-900 dark:text-white text-center flex-shrink-0 shadow-inner flex items-center justify-center gap-2">
            <Building className="w-4 h-4 text-cyan-700 dark:text-[#06b6d4]" />
            <span>{currentTarget.immobile}</span>
          </div>

          {/* Blocco Proprietario (Sola Lettura) */}
          <div className="px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0a0f1d] border-2 border-slate-300 dark:border-[#334155] text-xs font-black text-slate-900 dark:text-white text-center flex-shrink-0 shadow-inner flex items-center justify-center gap-2">
            <UserCheck className="w-4 h-4 text-sky-600 dark:text-sky-400" />
            <span className="text-slate-600 dark:text-slate-400 font-normal">Proprietario:</span>
            <span className="text-sky-700 dark:text-sky-300 font-bold">{proprietarioNomeFisso}</span>
          </div>

          {/* Pill / Scheda Contratto e Canone (Mobile Responsive Card) */}
          <div className="p-3 sm:px-4 sm:py-2.5 rounded-2xl bg-slate-50 dark:bg-[#0a0f1d] border-2 border-slate-300 dark:border-[#334155] text-xs font-black text-slate-900 dark:text-white shadow-inner flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 flex-1 min-w-0">
            {/* Sinistra: ID Contratto e Tipologia con Date */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-cyan-700 dark:text-cyan-300 bg-cyan-50/90 dark:bg-cyan-950/60 px-2 py-0.5 rounded-lg border border-cyan-300 dark:border-cyan-800/60 text-[11px] sm:text-xs">
                [{currentTarget.contract_id}]
              </span>
              <span className="text-amber-700 dark:text-amber-300 flex items-center gap-1 text-[11px] sm:text-xs font-bold flex-wrap">
                <span>📜 {currentTarget.tipoContratto}</span>
                <span className="text-slate-600 dark:text-slate-400 font-mono font-normal">({currentTarget.dataInizio} - {currentTarget.dataFine})</span>
              </span>
            </div>

            {/* Destra: Importo Canone e Badge Stato */}
            <div className="flex items-center justify-between sm:justify-end gap-2.5 pt-1.5 sm:pt-0 border-t sm:border-t-0 border-slate-300 dark:border-[#334155]/50 flex-shrink-0">
              <span className="text-emerald-600 dark:text-emerald-400 font-mono font-black text-xs sm:text-sm bg-emerald-50/90 dark:bg-emerald-950/40 px-2.5 py-1 rounded-lg border border-emerald-300 dark:border-emerald-800/50">
                € {currentTarget.canoneMensile.toFixed(2)}
              </span>
              <span className={`px-2.5 py-1 rounded-lg text-[10px] sm:text-[11px] font-black uppercase tracking-wider border shadow-sm ${
                currentTarget.stato?.toLowerCase().includes('attivo')
                  ? 'bg-emerald-50/90 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border-emerald-600/60'
                  : 'bg-rose-50/90 dark:bg-rose-950/80 text-rose-700 dark:text-rose-300 border-rose-600/60'
              }`}>
                {currentTarget.stato}
              </span>
            </div>
          </div>
        </div>

        {/* RIGA 1 INPUT: [Canone Mensile (€)] [Data Inizio (DD/MM/YYYY)] [Data Cessazione (DD/MM/YYYY)] */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 pt-1">
          
          {/* Canone Mensile */}
          <div className="space-y-1">
            <label className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
              <span>€ Canone Mensile (€) *</span>
            </label>
            <input
              type="number"
              value={canoneInput}
              onChange={(e) => setCanoneInput(parseFloat(e.target.value) || 0)}
              className="w-full bg-slate-50 dark:bg-[#0a0f1d] border-2 border-slate-300 dark:border-[#334155] focus:border-[#06b6d4] rounded-xl px-3.5 py-2 text-sm text-slate-900 dark:text-white font-black font-mono shadow-inner"
            />
            <span className="text-[10px] text-slate-600 dark:text-slate-400 font-bold block">
              Fonte: Contratto "{currentTarget.tipoContratto}" (€ {currentTarget.canoneMensile.toFixed(2)})
            </span>
          </div>

          {/* Data Inizio */}
          <div className="space-y-1">
            <label className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-cyan-700 dark:text-[#06b6d4]" />
              <span>Data Inizio (DD/MM/YYYY) *</span>
            </label>
            <input
              type="text"
              value={dataInizioInput}
              onChange={(e) => setDataInizioInput(e.target.value)}
              placeholder="DD/MM/YYYY"
              className="w-full bg-slate-50 dark:bg-[#0a0f1d] border-2 border-slate-300 dark:border-[#334155] focus:border-[#06b6d4] rounded-xl px-3.5 py-2 text-sm text-slate-900 dark:text-white font-black font-mono shadow-inner"
            />
            <span className="text-[10px] text-slate-600 dark:text-slate-400 font-bold block">
              Decorrenza locazione
            </span>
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
              className="w-full bg-slate-50 dark:bg-[#0a0f1d] border-2 border-slate-300 dark:border-[#334155] focus:border-[#06b6d4] rounded-xl px-3.5 py-2 text-sm text-slate-900 dark:text-white font-black font-mono shadow-inner"
            />
            <span className="text-[10px] text-slate-600 dark:text-slate-400 font-bold block">
              Scadenza Contratto: {currentTarget.dataFine}
            </span>
          </div>
        </div>

        {/* RIGA 2: [Fino a (Mese & Anno)] | [N° Partenza] | [Metodo Pagamento] - Layout Fluido al 100% */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2 border-t border-slate-300 dark:border-[#334155]/60 items-end">
          
          {/* Fino a (Mese & Anno) - Responsive Month & Year Grid */}
          <div className="space-y-1">
            <label className="text-xs font-black text-slate-900 dark:text-white block">
              Fino a (Mese & Anno):
            </label>
            <div className="grid grid-cols-5 gap-1.5 w-full">
              <select
                value={finoAMese}
                onChange={(e) => setFinoAMese(e.target.value)}
                className="col-span-3 w-full bg-slate-50 dark:bg-[#0a0f1d] border-2 border-slate-300 dark:border-[#334155] hover:border-[#06b6d4] focus:border-[#06b6d4] rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white font-black cursor-pointer shadow-inner"
              >
                {MESI_ITALIANI.map(m => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
              <input
                type="number"
                value={finoAAnno}
                onChange={(e) => setFinoAAnno(parseInt(e.target.value, 10) || 2024)}
                className="col-span-2 w-full bg-slate-50 dark:bg-[#0a0f1d] border-2 border-slate-300 dark:border-[#334155] focus:border-[#06b6d4] rounded-xl px-2 py-2 text-xs text-slate-900 dark:text-white font-black font-mono text-center shadow-inner"
              />
            </div>
          </div>

          {/* N° Partenza */}
          <div className="space-y-1">
            <label className="text-xs font-black text-slate-900 dark:text-white block">
              N° Partenza:
            </label>
            <input
              type="number"
              min="1"
              value={numeroPartenza}
              onChange={(e) => setNumeroPartenza(parseInt(e.target.value, 10) || 1)}
              className="w-full bg-slate-50 dark:bg-[#0a0f1d] border-2 border-slate-300 dark:border-[#334155] focus:border-[#06b6d4] rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white font-black font-mono text-center shadow-inner"
            />
          </div>

          {/* Metodo Pagamento */}
          <div className="space-y-1 sm:col-span-2 lg:col-span-1">
            <label className="text-xs font-black text-slate-900 dark:text-white block">
              Metodo Pagamento:
            </label>
            <select
              value={metodoPagamento}
              onChange={(e) => setMetodoPagamento(e.target.value)}
              className="w-full bg-slate-50 dark:bg-[#0a0f1d] border-2 border-slate-300 dark:border-[#334155] hover:border-[#06b6d4] focus:border-[#06b6d4] rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white font-black cursor-pointer shadow-inner"
            >
              <option value="Bonifico Bancario">Bonifico Bancario</option>
              <option value="Contanti">Contanti</option>
              <option value="Assegno">Assegno</option>
              <option value="Altro">Altro</option>
            </select>
          </div>
        </div>

        {/* RIGA 3: SUGGERIMENTO DATA CESSAZIONE & TERMINE RICEVUTE (BOTTONI RAPIDI) */}
        <div className="pt-2 border-t border-slate-300 dark:border-[#334155]/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[11px] font-black text-amber-700 dark:text-amber-300 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>Suggerimento Data di Cessazione & Termine Ricevute:</span>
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
              📅 Fine Anno 2023
            </button>

            <button
              type="button"
              onClick={applySuggerimentoAdOggi}
              className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-300 dark:border-slate-700 text-[10px] font-black transition cursor-pointer"
            >
              📅 Ad Oggi (Ottobre 2026)
            </button>

            <button
              type="button"
              onClick={() => applySuggerimentoPiuMesi(6)}
              className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-300 dark:border-slate-700 text-[10px] font-black transition cursor-pointer"
            >
              +6 Mesi
            </button>

            <button
              type="button"
              onClick={() => applySuggerimentoPiuMesi(12)}
              className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-300 dark:border-slate-700 text-[10px] font-black transition cursor-pointer"
            >
              +12 Mesi
            </button>
          </div>

          <span className="text-[10px] text-slate-600 dark:text-slate-400 italic">
            1-Click per applicare le date esatte del contratto selezionato
          </span>
        </div>

      </div>



      {/* 3. SEZIONE PRINCIPALE: "MESI CALCOLATI CON ABBINAMENTO UTENZE" (DALLA FOTO REALE) */}
      <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#0b1329] border-2 border-slate-300 dark:border-[#334155] shadow-2xl space-y-4">
        
        {/* Intestazione Sezione & Tasti Rapidi */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b-2 border-slate-300 dark:border-[#334155]">
          <div className="flex items-center gap-2 flex-wrap">
            <CalendarCheck className="w-5 h-5 text-cyan-700 dark:text-[#06b6d4]" />
            <h3 className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white">
              Scadenzario Canoni di Locazione Puri (Solo Canone):
            </h3>
            <span className="text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-[#06b6d4]/20 text-cyan-700 dark:text-[#06b6d4] border border-[#06b6d4]/40">
              {cicliProspettoFiltrati.length} {filtroMesiView === 'SOLO_NON_EMESSI' ? 'Scadenze da Emettere' : (filtroMesiView === 'STORICO_EMESSI' ? 'Già Emesse' : 'Mesi Totali')}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Selettore Filtro Rapido Isola Vista (Punto 2) */}
            <div className="inline-flex rounded-xl p-1 bg-slate-50 dark:bg-[#0a0f1d] border border-slate-300 dark:border-[#334155] text-xs font-bold">
              <button
                type="button"
                onClick={() => {
                  setFiltroMesiView('SOLO_NON_EMESSI');
                  const next: Record<string, boolean> = {};
                  cicliProspetto.forEach(c => { if (!c.giaEmessa) next[c.id] = true; });
                  setSelectedMesi(next);
                }}
                className={`px-3 py-1 rounded-lg transition cursor-pointer flex items-center gap-1.5 ${
                  filtroMesiView === 'SOLO_NON_EMESSI'
                    ? 'bg-emerald-600 text-white shadow-md shadow-emerald-500/15 dark:shadow-emerald-950/40'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
                title="Isola la vista nascondendo le ricevute già emesse in passato e mostrando solo le nuove scadenze pendenti"
              >
                <Clock className={`w-3.5 h-3.5 ${filtroMesiView === 'SOLO_NON_EMESSI' ? '' : 'text-emerald-700 dark:text-emerald-300'}`} />
                <span>Solo Non Emessi ({conteggioNonEmessi})</span>
              </button>

              <button
                type="button"
                onClick={() => setFiltroMesiView('TUTTI')}
                className={`px-3 py-1 rounded-lg transition cursor-pointer flex items-center gap-1.5 ${
                  filtroMesiView === 'TUTTI'
                    ? 'bg-cyan-600 text-white shadow-md shadow-cyan-500/15 dark:shadow-cyan-950/40'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
                title="Mostra tutti i mesi del periodo contrattuale"
              >
                <span>Tutti ({cicliProspetto.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setFiltroMesiView('STORICO_EMESSI')}
                className={`px-3 py-1 rounded-lg transition cursor-pointer flex items-center gap-1.5 ${
                  filtroMesiView === 'STORICO_EMESSI'
                    ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/15 dark:shadow-indigo-950/40'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
                title="Visualizza solo lo storico delle ricevute già emesse con numero progressivo"
              >
                <Lock className={`w-3.5 h-3.5 ${filtroMesiView === 'STORICO_EMESSI' ? '' : 'text-indigo-700 dark:text-indigo-300'}`} />
                <span>Storico Emessi ({conteggioGiaEmessi})</span>
              </button>
            </div>

            <span className="text-slate-600 hidden sm:inline">|</span>

            {/* Checkbox Rapide */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSelectAll}
                className="text-xs font-black text-cyan-600 dark:text-cyan-400 hover:text-cyan-800 dark:hover:text-cyan-300 underline cursor-pointer"
              >
                Seleziona Tutti
              </button>
              <span className="text-slate-600">|</span>
              <button
                type="button"
                onClick={handleDeselectAll}
                className="text-xs font-black text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white underline cursor-pointer"
              >
                Deseleziona
              </button>
            </div>
          </div>
        </div>

        {/* Tabella Mesi Calcolati con Abbinamento Utenze */}
        <div className="overflow-x-auto rounded-2xl border-2 border-slate-300 dark:border-[#334155] bg-slate-50 dark:bg-[#0a0f1d]">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b-2 border-slate-300 dark:border-[#334155] text-[10px] font-black uppercase text-slate-700 dark:text-slate-300 bg-white dark:bg-[#0f172a]">
                <th className="py-3 px-3.5 text-center w-12">Sel.</th>
                <th className="py-3 px-3.5 min-w-[140px]">Mese / Periodo</th>
                <th className="py-3 px-3.5 min-w-[140px]">📅 Data Emissione</th>
                <th className="py-3 px-3.5 text-center min-w-[130px]">Canone Mese (€)</th>
                <th className="py-3 px-3.5 text-right min-w-[120px]">Totale Ricevuta (€)</th>
                <th className="py-3 px-3.5 text-center min-w-[130px]">Stato / Azione</th>
              </tr>
            </thead>
            <tbody className="divide-y-2 divide-slate-200 dark:divide-[#1e293b] font-mono">
              {cicliProspettoFiltrati.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-600 dark:text-slate-400 font-sans">
                    {filtroMesiView === 'SOLO_NON_EMESSI' ? (
                      <div className="space-y-1">
                        <CheckCircle2 className="w-7 h-7 text-emerald-600 dark:text-emerald-400 mx-auto" />
                        <p className="font-bold text-slate-900 dark:text-white text-sm">Tutte le mensilità sono già state emesse o saldate!</p>
                        <p className="text-xs text-slate-600 dark:text-slate-400">Non ci sono nuovi canoni di locazione pendenti. Seleziona "Tutti" o "Storico Emessi" per consultare le ricevute generate.</p>
                      </div>
                    ) : (
                      <p>Nessun mese trovato per la vista selezionata.</p>
                    )}
                  </td>
                </tr>
              ) : (
                cicliProspettoFiltrati.map((ciclo) => {
                const isEmessa = ciclo.giaEmessa;
                const ricEsistente = ciclo.ricevutaEsistente;
                const isCopertoCauzione = Boolean(ciclo.isCopertoDaCauzione);
                const isSelected = Boolean(selectedMesi[ciclo.id]);
                const canoneCorrente = isEmessa 
                  ? (ricEsistente?.canoneMensile || 0)
                  : (canoniMese[ciclo.id] ?? ciclo.canoneDefault);
                
                const totaleRiga = isEmessa
                  ? (ricEsistente?.totale || 0)
                  : isCopertoCauzione
                  ? 0
                  : canoneCorrente;

                return (
                  <tr 
                    key={ciclo.id}
                    className={`transition ${
                      isCopertoCauzione
                        ? 'bg-emerald-50/90 dark:bg-emerald-950/20 text-emerald-800 dark:text-emerald-200 border-l-4 border-l-emerald-500'
                        : isEmessa
                        ? 'bg-slate-50/50 dark:bg-[#0f172a]/50 text-slate-600 dark:text-slate-400'
                        : isSelected
                        ? 'bg-white dark:bg-[#0f172a] hover:bg-slate-100/80 dark:hover:bg-slate-850/80 text-slate-900 dark:text-white'
                        : 'bg-slate-50 dark:bg-[#0a0f1d] hover:bg-slate-100 dark:hover:bg-slate-900 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {/* Checkbox di Selezione */}
                    <td className="py-3 px-3.5 text-center">
                      {isCopertoCauzione ? (
                        <span title="Canone coperto da scomputo deposito cauzionale a fine locazione" className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/40 text-xs">
                          🛡️
                        </span>
                      ) : (
                        <input
                          type="checkbox"
                          disabled={isEmessa}
                          checked={isEmessa ? false : isSelected}
                          onChange={() => toggleSelectMese(ciclo.id)}
                          className={`w-4 h-4 rounded border-2 transition ${
                            isEmessa 
                              ? 'cursor-not-allowed opacity-30 accent-slate-600' 
                              : 'cursor-pointer accent-[#06b6d4]'
                          }`}
                        />
                      )}
                    </td>

                    {/* Mese / Periodo */}
                    <td className="py-3 px-3.5 font-sans">
                      <div className="font-black text-slate-900 dark:text-white text-xs flex items-center gap-1.5">
                        {ciclo.meseNome} {ciclo.anno}
                        {isCopertoCauzione && (
                          <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/30">
                            Cauzione
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-slate-600 dark:text-slate-400 font-mono block">
                        {ciclo.periodoAnticipatoStr}
                      </span>
                    </td>

                    {/* Data Emissione */}
                    <td className="py-3 px-3.5">
                      {isEmessa ? (
                        <span className="text-slate-900 dark:text-white font-bold text-xs">{ricEsistente?.dataEmissione}</span>
                      ) : isCopertoCauzione ? (
                        <span className="text-emerald-700 dark:text-emerald-300 font-mono text-xs font-bold">{ciclo.dataEmissioneStr}</span>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={dateEmissioneMese[ciclo.id] || ciclo.dataEmissioneStr}
                            onChange={(e) => setDateEmissioneMese(prev => ({ ...prev, [ciclo.id]: e.target.value }))}
                            className="w-28 bg-slate-50 dark:bg-[#0a0f1d] border border-slate-300 dark:border-[#334155] focus:border-[#06b6d4] rounded-lg px-2 py-1 text-xs text-slate-900 dark:text-white font-mono text-center font-bold"
                          />
                          <Calendar className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400" />
                        </div>
                      )}
                    </td>

                    {/* Canone Mese (€) */}
                    <td className="py-3 px-3.5 text-center">
                      {isEmessa ? (
                        <span className="text-slate-900 dark:text-white font-bold text-xs">€ {canoneCorrente.toFixed(2)}</span>
                      ) : isCopertoCauzione ? (
                        <div className="flex flex-col items-center">
                          <span className="px-2 py-0.5 rounded-lg bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40 text-[11px] font-bold">
                            🛡️ Saldato con Scomputo Cauzione
                          </span>
                          <span className="text-[10px] text-slate-600 dark:text-slate-400 font-mono mt-0.5">
                            (Valore canone: € {ciclo.canoneDefault.toFixed(2)})
                          </span>
                        </div>
                      ) : (
                        <input
                          type="number"
                          value={canoniMese[ciclo.id] ?? ciclo.canoneDefault}
                          onChange={(e) => setCanoniMese(prev => ({ ...prev, [ciclo.id]: parseFloat(e.target.value) || 0 }))}
                          className="w-24 bg-slate-50 dark:bg-[#0a0f1d] border border-slate-300 dark:border-[#334155] focus:border-[#06b6d4] rounded-lg px-2 py-1 text-xs text-slate-900 dark:text-white font-mono text-center font-bold"
                        />
                      )}
                    </td>

                    {/* Totale Ricevuta (€) */}
                    <td className="py-3 px-3.5 text-right font-black text-sm">
                      {isCopertoCauzione ? (
                        <div>
                          <span className="text-emerald-600 dark:text-emerald-400 font-bold">€ 0.00</span>
                          <span className="block text-[9px] text-emerald-600 dark:text-emerald-400/80 font-sans font-medium">(Coperto Cauzione)</span>
                        </div>
                      ) : (
                        <span className="text-emerald-700 dark:text-[#10b981]">€ {totaleRiga.toFixed(2)}</span>
                      )}
                    </td>

                    {/* Stato / Azione */}
                    <td className="py-3 px-3.5 text-center">
                      {isEmessa ? (
                        <div className="flex items-center justify-center gap-1.5 flex-wrap">
                          <span className={`px-2.5 py-1 rounded-lg text-[10px] font-black border ${
                            ricEsistente?.stato === 'pagata'
                              ? 'bg-emerald-50/90 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700'
                              : 'bg-indigo-50/90 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 border-indigo-300 dark:border-indigo-700'
                          }`}>
                            🔒 {ricEsistente?.numeroRicevuta || 'Emessa'} {ricEsistente?.stato === 'pagata' ? '• PAGATA' : ''}
                          </span>
                          {ricEsistente?.stato !== 'pagata' && (
                            <button
                              type="button"
                              onClick={() => handleSegnaPagatoRiga(ciclo)}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-black shadow-md shadow-emerald-500/15 dark:shadow-emerald-950/40 transition active:scale-95 cursor-pointer flex items-center gap-1"
                              title="Registra incasso di questa ricevuta già emessa"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Segna Pagato</span>
                            </button>
                          )}
                        </div>
                      ) : isCopertoCauzione ? (
                        <span className="px-2.5 py-1 rounded-lg bg-emerald-50/90 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 text-[10px] font-black inline-flex items-center gap-1">
                          🛡️ Saldato Cauzione
                        </span>
                      ) : (
                        <div className="flex items-center justify-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => handleGeneraSingolaDaRiga(ciclo)}
                            className="px-2.5 py-1 rounded-xl bg-indigo-100/80 dark:bg-indigo-900/80 hover:bg-indigo-200 dark:hover:bg-indigo-800 text-indigo-800 dark:text-indigo-200 hover:text-white border border-indigo-300 dark:border-indigo-700/60 text-xs font-bold transition shadow-sm cursor-pointer active:scale-95"
                            title="Genera ricevuta standard da incassare"
                          >
                            Da Emettere
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSegnaPagatoRiga(ciclo)}
                            className="px-2.5 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black transition shadow-md shadow-emerald-500/15 dark:shadow-emerald-950/30 cursor-pointer active:scale-95 flex items-center gap-1"
                            title="Registra e segna direttamente come Pagato / Incassato"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Segna Pagato</span>
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              }))}
            </tbody>
          </table>
        </div>

        {/* Barra di Azione Bottom: Totale Selezionato & Bottoni di Azione */}
        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#0a0f1d] border-2 border-slate-300 dark:border-[#334155] flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="text-xs font-black uppercase text-slate-700 dark:text-slate-300">
              Riepilogo Selezione:
            </span>
            <span className="text-sm font-bold text-slate-900 dark:text-white">
              <strong className="text-cyan-700 dark:text-[#06b6d4] font-mono">{mesiSelezionatiList.length}</strong> Ricevute Selezionate
            </span>
            <span className="text-slate-600">•</span>
            <span className="text-sm font-bold text-slate-900 dark:text-white">
              Totale Complessivo: <strong className="text-emerald-700 dark:text-[#10b981] font-mono text-base">€ {totaleCalcolatoSelezionato.toFixed(2)}</strong>
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={onNavigateToArchivioRicevute}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white dark:bg-[#0f172a] hover:bg-slate-200 dark:hover:bg-[#1e293b] text-slate-900 dark:text-white text-xs font-bold border-2 border-slate-300 dark:border-[#334155] transition cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5 text-cyan-700 dark:text-[#06b6d4]" />
              <span>↗ Archivio Ricevute</span>
            </button>

            <button
              type="button"
              onClick={handleSegnaSelezionatiPagati}
              disabled={mesiSelezionatiList.length === 0 || totaleCalcolatoSelezionato <= 0}
              className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black transition shadow-lg cursor-pointer ${
                mesiSelezionatiList.length > 0 && totaleCalcolatoSelezionato > 0
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white border-2 border-emerald-400 shadow-emerald-500/15 dark:shadow-emerald-950/40 active:scale-95'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-500 border-2 border-slate-300 dark:border-slate-700 cursor-not-allowed opacity-60'
              }`}
              title="Registra incasso e imposta lo stato su Pagato per tutti i canoni selezionati"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>✓ SEGNA COME PAGATO / INCASSATO</span>
            </button>

            <button
              type="button"
              onClick={handleGeneraRicevuteSelezionate}
              disabled={mesiSelezionatiList.length === 0 || totaleCalcolatoSelezionato <= 0}
              className={`inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-black transition shadow-lg cursor-pointer ${
                mesiSelezionatiList.length > 0 && totaleCalcolatoSelezionato > 0
                  ? 'bg-[#06b6d4] hover:bg-[#0891b2] text-black border-2 border-[#06b6d4] shadow-[#06b6d4]/30 active:scale-95'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-500 border-2 border-slate-300 dark:border-slate-700 cursor-not-allowed opacity-60'
              }`}
              title="Genera le ricevute standard da incassare"
            >
              <Receipt className="w-4 h-4 text-black" />
              <span>⚡ GENERA RICEVUTE (€ {totaleCalcolatoSelezionato.toFixed(2)})</span>
            </button>
          </div>
        </div>

      </div>

    </div>
  );
};
