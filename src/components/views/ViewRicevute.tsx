/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { 
  FileText, 
  Plus, 
  Printer, 
  Check, 
  X, 
  Euro, 
  Trash2, 
  Calendar, 
  ShieldCheck, 
  Download, 
  Sparkles, 
  Building2, 
  User, 
  Info,
  Clock,
  Layers,
  CheckSquare,
  Square,
  AlertCircle,
  Receipt,
  Search,
  Filter,
  CheckCircle2,
  CalendarCheck,
  RotateCcw,
  Flame,
  FileSpreadsheet,
  Tag,
  Lock,
  Zap,
  Droplets,
  ArrowRight,
  ExternalLink,
  FileCheck2,
  ChevronDown,
  ChevronUp,
  Folder,
  FolderOpen
} from 'lucide-react';
import { ContrattoFitto, Immobile, Inquilino, Proprietario, RicevutaFitto, SpesaBolletta, SpesaManutenzione } from '../../types';
import { exportStoricoRicevuteExcel } from '../../utils/exportImport';
import { calculateOverlap, fromInputDateFormat, matchesImmobile, parseDateDDMMYYYY, parseDateFlexible, toInputDateFormat } from '../../utils/dateCalculations';
import { calcolaRipartizioneBolletta, round2 } from '../../utils/ripartizione';
import { InfoButton } from '../InfoButton';
import { MenuNuoveAzioni, NuovaAzioneItem } from '../MenuNuoveAzioni';

export const MESI_ITALIANI = [
  'Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno',
  'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'
];

export interface SpesaTardivaItem {
  id: string;
  sourceType: 'bolletta' | 'manutenzione';
  tipoUtenza: 'LUCE' | 'ACQUA' | 'GAS' | 'TARI' | 'MANUTENZIONE' | string;
  numeroDocumento: string;
  fornitore: string;
  dataEmissione: string;
  periodoStr: string;
  periodoDa?: string;
  periodoA?: string;
  quotaInquilino: number;
  importoTotaleSpesa: number;
  noteSpesa?: string;
  immobile: string;
  inquilinoNome: string;
  giaEmessa: boolean;
  ricevutaEsistenteNumero?: string;
  rawSpesa?: SpesaBolletta;
  rawManutenzione?: SpesaManutenzione;
  analytic: {
    quotaLuce: number;
    riferimentiLuce: string;
    quotaAcqua: number;
    riferimentiAcqua: string;
    quotaTari: number;
    riferimentiTari: string;
    quotaGas: number;
    riferimentiGas: string;
    quotaManutenzioni: number;
    riferimentiManutenzioni: string;
  };
}

interface ViewRicevuteProps {
  ricevute: RicevutaFitto[];
  immobili: Immobile[];
  inquilini: Inquilino[];
  contratti: ContrattoFitto[];
  proprietari?: Proprietario[];
  spese?: SpesaBolletta[];
  manutenzioni?: SpesaManutenzione[];
  onSaveRicevuta: (ric: RicevutaFitto) => void;
  onSaveMultipleRicevute?: (rics: RicevutaFitto[]) => void;
  onDeleteRicevuta: (id: string) => void;
  onDeleteMultipleRicevute?: (ids: string[]) => void;
  onMarkSpeseQuietanziate?: (speseIds: string[], inqId: string, inqNome: string) => void;
  onNavigateToFitto?: () => void;
}

export interface BollettaAbbinataDettaglio {
  id: string;
  tipoUtenza: string;
  fornitore: string;
  numeroBolletta: string;
  periodoDa: string;
  periodoA: string;
  dataEmissione: string;
  importoTotale: number;
  quotaInquilino: number;
}

interface BatchMeseItem {
  id: string;
  selected: boolean;
  meseNome: string;
  meseNumero: number;
  anno: number;
  periodoStr: string;
  dataEmissione: string;
  canone: number;
  speseUtenze: number;
  bolletteAbbinateCount: number;
  bolletteList?: BollettaAbbinataDettaglio[];
  dettaglioBolletteStr: string;
  totale: number;
  marcaDaBollo: boolean;
  giaEmessa: boolean;
  numeroRicevutaEsistente?: string;
  analytic?: {
    quotaLuce: number;
    riferimentiLuce: string;
    quotaAcqua: number;
    riferimentiAcqua: string;
    quotaTari: number;
    riferimentiTari: string;
    quotaGas: number;
    riferimentiGas: string;
    quotaManutenzioni: number;
    riferimentiManutenzioni: string;
  };
  isPostCessazione?: boolean;
  tardiveExpenseId?: string;
}

export const ViewRicevute: React.FC<ViewRicevuteProps> = ({
  ricevute,
  immobili,
  inquilini,
  contratti,
  proprietari = [],
  spese = [],
  manutenzioni = [],
  onSaveRicevuta,
  onSaveMultipleRicevute,
  onDeleteRicevuta,
  onDeleteMultipleRicevute,
  onMarkSpeseQuietanziate,
  onNavigateToFitto,
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'singola' | 'batch'>('batch');
  const [selectedRicevutePerStampa, setSelectedRicevutePerStampa] = useState<RicevutaFitto[] | null>(null);

  // Selezione Multipla Ricevute & Cancellazione in Blocco (v4.10.1)
  const [selectedReceiptIds, setSelectedReceiptIds] = useState<Set<string>>(new Set());
  const [isDeleteBatchModalOpen, setIsDeleteBatchModalOpen] = useState(false);

  // Stato Contenitori / Cartelle per Inquilino & Contratto (v5.31)
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const toggleCollapseGroup = (key: string) => {
    setCollapsedGroups(prev => ({ ...prev, [key]: !prev[key] }));
  };

  // Stato Espansione Dettagli Schede Ricevute (v5.71)
  const [expandedReceiptIds, setExpandedReceiptIds] = useState<Set<string>>(new Set());
  const toggleExpandReceipt = (id: string) => {
    setExpandedReceiptIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Modale Dettaglio Bollette Abbinate Mobile-Friendly (v4.08)
  const [viewingBolletteModalItem, setViewingBolletteModalItem] = useState<{
    item: BatchMeseItem;
    inquilinoNome: string;
    immobile: string;
  } | null>(null);

  // Filtro inquilino primario e immobile
  const [filtroInquilino, setFiltroInquilino] = useState<string>('TUTTI_INQUILINI');
  const [filtroImmobile, setFiltroImmobile] = useState('TUTTI');
  const [filtroRicerca, setFiltroRicerca] = useState('');
  const [selectedContractFilter, setSelectedContractFilter] = useState<string>('ALL');
  const [selectedBatchContractId, setSelectedBatchContractId] = useState<string>('TUTTI');

  // Stato Filtro Spese Post-Cessazione / Conguagli Tardivi (v3.50)
  const [selectedTardiveIds, setSelectedTardiveIds] = useState<string[]>([]);
  const [isCanoneLockedToZero, setIsCanoneLockedToZero] = useState<boolean>(false);
  const [tardiveSuccessMessage, setTardiveSuccessMessage] = useState<string | null>(null);

  // Campi Modale Ricevuta Singola (Flusso a Cascata 3 Livelli: Inquilino -> Immobile -> Contratto)
  const [selectedInquilinoId, setSelectedInquilinoId] = useState<string>('');
  const [immobile, setImmobile] = useState(immobili[0]?.codice || 'CASA MIA-PT');
  const [selectedSingleContractId, setSelectedSingleContractId] = useState<string>('');
  const [inquilinoNome, setInquilinoNome] = useState('');
  const [selectedMeseNome, setSelectedMeseNome] = useState('Ottobre');
  const [selectedAnno, setSelectedAnno] = useState<number>(new Date().getFullYear());
  const [dataEmissione, setDataEmissione] = useState(new Date().toLocaleDateString('it-IT'));
  const [canoneMensile, setCanoneMensile] = useState<number>(500);
  const [speseAccessorie, setSpeseAccessorie] = useState<number>(0);
  const [metodoPagamento, setMetodoPagamento] = useState<'Bonifico Bancario' | 'Contanti' | 'Assegno' | 'Altro'>('Bonifico Bancario');
  const [stato, setStato] = useState<'emessa' | 'pagata'>('pagata');
  const [note, setNote] = useState('');

  // Info visuali di debug e spiegazione del suggerimento
  const [smartSuggestionInfo, setSmartSuggestionInfo] = useState<{
    contrattoTrovato: boolean;
    nomeContratto: string;
    immobileRiferimento: string;
    canoneContratto: number;
    speseMeseSelezionato: number;
    bolletteAbbinateCount: number;
    dettaglioBolletteStr: string;
    dataCessazioneRilevata?: string;
    isPostCheckout?: boolean;
    conguaglioDicitura?: string;
  } | null>(null);

  // Campi Modale Generazione Batch (Flusso a Cascata 3 Livelli: Inquilino -> Immobile -> Contratto)
  const [batchInquilinoId, setBatchInquilinoId] = useState<string>('');
  const [batchImmobile, setBatchImmobile] = useState<string>(immobili[0]?.codice || 'CASA MIA-PT');
  const [batchCanoneBase, setBatchCanoneBase] = useState<number>(500);
  const [batchCanoneOriginale, setBatchCanoneOriginale] = useState<number>(500);
  const [batchCanoneFonte, setBatchCanoneFonte] = useState<string>('');
  const [batchDataInizio, setBatchDataInizio] = useState<string>('01/01/2024');
  const [batchDataCessazione, setBatchDataCessazione] = useState<string>('');
  const [batchSuggestedReason, setBatchSuggestedReason] = useState<string>('');
  const [batchAnnoFine, setBatchAnnoFine] = useState<number>(2024);
  const [batchMeseFineIndex, setBatchMeseFineIndex] = useState<number>(11);
  const [batchMetodoPagamento, setBatchMetodoPagamento] = useState<'Bonifico Bancario' | 'Contanti' | 'Assegno' | 'Altro'>('Bonifico Bancario');
  const [modalitaImputazione, setModalitaImputazione] = useState<'mese_emissione' | 'mese_successivo'>('mese_emissione');
  const [batchItems, setBatchItems] = useState<BatchMeseItem[]>([]);
  const [batchFilterMode, setBatchFilterMode] = useState<'TUTTE' | 'DA_EMETTERE' | 'STORICO'>('TUTTE');
  const [isGeneratingBatch, setIsGeneratingBatch] = useState(false);
  const [batchNotification, setBatchNotification] = useState<string | null>(null);
  const [selectedTardiveBatchIds, setSelectedTardiveBatchIds] = useState<string[]>([]);
  const [batchNumeroPartenza, setBatchNumeroPartenza] = useState<number>(ricevute.length + 1);

  // Helper per verificare se una data cade in un determinato mese e anno
  const matchesMonthAndYear = (dateStr: string | undefined, m: number, y: number) => {
    if (!dateStr) return false;
    const parts = dateStr.split(/[\/-]/);
    if (parts.length === 3) {
      const itemMonth = parseInt(parts[1], 10);
      const itemYear = parseInt(parts[2], 10);
      return itemMonth === m && itemYear === y;
    }
    return false;
  };

  /**
   * DETERMINAZIONE RIGOROSA DEL MESE DI IMPUTAZIONE (RISOLUZIONE CRITICA PARTE_1):
   * Legge prioritariamente la Data di Emissione della bolletta (s.emessa o s.dataEmissione),
   * presente fedelmente sul foglio Excel ("emessa") e nella scheda/modal di creazione bolletta.
   * Utilizza parseDateDDMMYYYY per gestire in modo affidabile sia 'DD/MM/YYYY' sia 'YYYY-MM-DD'.
   * Se la data di emissione è assente, usa come fallback s.periodoA o s.periodoDa.
   */
  const getBollettaReferenceMonthYear = (s: SpesaBolletta): { m: number; y: number } | null => {
    const rawDate = (s.emessa && s.emessa.trim()) || 
                    (s.dataEmissione && s.dataEmissione.trim()) || 
                    (s.periodoDa && s.periodoDa.trim()) || 
                    (s.periodoA && s.periodoA.trim());
    if (!rawDate) return null;

    const d = parseDateFlexible(rawDate) || parseDateDDMMYYYY(rawDate);
    if (!d || isNaN(d.getTime())) return null;

    return {
      m: d.getMonth() + 1, // 1 - 12
      y: d.getFullYear(),
    };
  };

  /**
   * Verifica se una bolletta deve essere abbinata al mese 'm' e anno 'y'.
   * RISOLVE IL PROBLEMA DEL DOPPIO CARICAMENTO (PARTE_1):
   * Dalla data di emissione la si può caricare:
   * - O in quel mese (modalita 'mese_emissione')
   * - O nel mese successivo (modalita 'mese_successivo')
   * COMUNQUE SEMPRE E RIGOROSAMENTE UNA SOLA VOLTA!
   */
  const isBollettaMatchedToMonth = (
    s: SpesaBolletta, 
    m: number, 
    y: number, 
    offsetMode: 'mese_emissione' | 'mese_successivo' = modalitaImputazione,
    contractRange?: { startM: number; startY: number; endM: number; endY: number; dueDay?: number; contractId?: string }
  ): boolean => {
    const ref = getBollettaReferenceMonthYear(s);
    if (!ref) return false;

    let targetM = ref.m;
    let targetY = ref.y;

    if (offsetMode === 'mese_successivo') {
      if (targetM === 12) {
        targetM = 1;
        targetY = targetY + 1;
      } else {
        targetM = targetM + 1;
      }
    }

    if (contractRange) {
      const curVal = y * 12 + m;
      const startVal = contractRange.startY * 12 + contractRange.startM;
      const endVal = contractRange.endY * 12 + contractRange.endM;
      const targetVal = targetY * 12 + targetM;

      // Se la bolletta è stata emessa prima dell'inizio del contratto, associala al primo mese SOLO SE interseca il contratto
      if (targetVal < startVal && curVal === startVal) {
        if (contractRange.contractId && contractRange.contractId !== 'TUTTI' && contractRange.contractId !== 'ALL') {
          const cObj = contratti.find(c => c.id === contractRange.contractId || c.contract_id === contractRange.contractId);
          if (cObj) {
            const hasExplicit = Boolean(
              (s.contract_id && (s.contract_id === cObj.contract_id || s.contract_id === cObj.id)) ||
              (s.contrattoId && (s.contrattoId === cObj.id || s.contrattoId === cObj.contract_id))
            );
            const overlap = calculateOverlap(s.periodoDa, s.periodoA, cObj.dataInizio, cObj.dataFineEffettiva || cObj.dataFineIniziale);
            if (!hasExplicit && overlap.ggFitto <= 0) {
              return false;
            }
          }
        }
        return true;
      }
      // Se la bolletta è stata emessa dopo i mesi visualizzati (ma entro la cessazione), associala all'ultimo mese
      if (targetVal > endVal && curVal === endVal) {
        return true;
      }
    }

    return targetM === m && targetY === y;
  };

  /**
   * Rileva la Data di Cessazione / Rilascio Immobile del conduttore
   */
  /**
   * Rileva la Data di Cessazione / Rilascio Immobile del conduttore
   * Sincronizzata rigorosamente con il contratto selezionato (v5.01)
   */
  const getTenantCessationDate = (
    targetInq: Inquilino | undefined | null,
    contractId?: string
  ): { dateStr: string; dateObj: Date } | null => {
    if (!targetInq) return null;

    if (contractId && contractId !== 'TUTTI' && contractId !== 'ALL') {
      const c = contratti.find(x => x.id === contractId || x.contract_id === contractId);
      if (c) {
        const endStr = (c.dataFineEffettiva && c.dataFineEffettiva.trim()) || 
                       (c.dataFineIniziale && c.dataFineIniziale.trim()) || '';
        if (endStr) {
          const d = parseDateDDMMYYYY(endStr) || parseDateFlexible(endStr);
          if (d && !isNaN(d.getTime())) {
            return { dateStr: endStr, dateObj: d };
          }
        }
      }
    }

    if (targetInq.dataUscita && targetInq.dataUscita.trim()) {
      const d = parseDateDDMMYYYY(targetInq.dataUscita.trim()) || parseDateFlexible(targetInq.dataUscita.trim());
      if (d && !isNaN(d.getTime())) {
        return { dateStr: targetInq.dataUscita.trim(), dateObj: d };
      }
    }

    const tenantContracts = contratti.filter(c => 
      (c.inquilinoId && c.inquilinoId === targetInq.id) ||
      (c.inquilinoNome && c.inquilinoNome.trim().toLowerCase() === targetInq.nome.trim().toLowerCase())
    );

    const closed = tenantContracts.find(c => c.stato === 'cessato');
    if (closed && (closed.dataFineEffettiva || closed.dataFineIniziale)) {
      const endStr = (closed.dataFineEffettiva || closed.dataFineIniziale)!.trim();
      const d = parseDateDDMMYYYY(endStr) || parseDateFlexible(endStr);
      if (d && !isNaN(d.getTime())) {
        return { dateStr: endStr, dateObj: d };
      }
    }

    if (!targetInq.attivo) {
      for (const c of tenantContracts) {
        const endStr = (c.dataFineEffettiva || c.dataFineIniziale)?.trim();
        if (endStr) {
          const d = parseDateDDMMYYYY(endStr) || parseDateFlexible(endStr);
          if (d && !isNaN(d.getTime())) {
            return { dateStr: endStr, dateObj: d };
          }
        }
      }
    }

    return null;
  };

  /**
   * RILEVAMENTO AUTOMATICO SPESE TARDIVE POST-CESSAZIONE (v5.01):
   * Scandaglia le 5 categorie (⚡ Luce, 💧 Acqua, 🔥 Gas, 🗑️ TARI, 🛠️ Manutenzioni & Accessorie).
   * FILTRAGGIO UNIVOCO: Mostra ESCLUSIVAMENTE le bollette/utenze abbinate al contract_id e all'immobile selezionato.
   * PREVENZIONE DUPLICAZIONI: Esclude totalmente spese già quietanziate o già presenti in ricevute emesse.
   */
  const getTardiveExpensesForTenant = (
    targetInq: Inquilino | undefined | null,
    targetContractId?: string,
    targetPropertyCode?: string
  ): SpesaTardivaItem[] => {
    if (!targetInq) return [];

    const selectedContract = targetContractId && targetContractId !== 'TUTTI' && targetContractId !== 'ALL'
      ? contratti.find(c => c.id === targetContractId || c.contract_id === targetContractId)
      : null;

    const effectiveImm = selectedContract?.immobile || targetPropertyCode || targetInq.immobile;
    const cessation = getTenantCessationDate(targetInq, targetContractId);
    const cessationTime = cessation ? cessation.dateObj.getTime() : 0;
    const items: SpesaTardivaItem[] = [];

    // Bollette Utenze: ESCLUSIVAMENTE LUCE, ACQUA, TARI (v5.01)
    spese.forEach((s) => {
      // FILTRO RIGIDO CATEGORIE UTENZE: SOLTANTO LUCE, ACQUA, TARI
      const tipo = (s.tipoUtenza || '').toUpperCase();
      if (tipo !== 'LUCE' && tipo !== 'ACQUA' && tipo !== 'TARI') return;

      // 1. ISOLAMENTO IMMOBILE
      if (effectiveImm && !matchesImmobile(s.immobile, effectiveImm)) return;

      // 2. ISOLAMENTO RIGIDO PER CONTRACT_ID E MATCHING PRO-QUOTA MULTI-CONTRATTO (v5.01)
      if (selectedContract) {
        let matchContract = Boolean(
          (s.contract_id && (s.contract_id === selectedContract.contract_id || s.contract_id === selectedContract.id)) ||
          (s.contrattoId && (s.contrattoId === selectedContract.id || s.contrattoId === selectedContract.contract_id))
        );

        // Se non c'è match diretto su contract_id, verifica l'intersezione temporale con il contratto selezionato
        if (!matchContract && matchesImmobile(s.immobile, selectedContract.immobile)) {
          const overlap = calculateOverlap(
            s.periodoDa,
            s.periodoA,
            selectedContract.dataInizio,
            selectedContract.dataFineEffettiva || selectedContract.dataFineIniziale
          );
          if (overlap.ggFitto > 0) {
            matchContract = true;
          }
        }

        if (!matchContract) return;

        // Data di cessazione/fine del contratto selezionato
        const contractEndStr = (selectedContract.dataFineEffettiva && selectedContract.dataFineEffettiva.trim()) ||
                               (selectedContract.dataFineIniziale && selectedContract.dataFineIniziale.trim());
        if (!contractEndStr) return;

        const cEnd = parseDateFlexible(contractEndStr) || parseDateDDMMYYYY(contractEndStr);
        if (!cEnd || isNaN(cEnd.getTime())) return;

        // Data di emissione bolletta
        const rawDateEm = (s.emessa && s.emessa.trim()) || 
                          (s.dataEmissione && s.dataEmissione.trim()) || '';
        if (!rawDateEm) return;

        const dEm = parseDateFlexible(rawDateEm) || parseDateDDMMYYYY(rawDateEm);
        if (!dEm || isNaN(dEm.getTime())) return;

        // Condizione Tassativa: Data di Emissione SUCCESSIVA alla data di cessazione/uscita di quel contratto
        if (dEm.getTime() <= cEnd.getTime()) return;
      } else {
        // Se targetContractId non è specificato (es. 'ALL' o 'TUTTI'), controlla unicamente i contratti cessati di questo inquilino
        const tenantContracts = contratti.filter(c => 
          matchesImmobile(c.immobile, effectiveImm) &&
          ((c.inquilinoId && c.inquilinoId === targetInq.id) ||
           (c.inquilinoNome && c.inquilinoNome.trim().toLowerCase() === targetInq.nome.trim().toLowerCase()))
        );
        const matchingClosedContract = tenantContracts.find(c => {
          if (c.stato !== 'cessato' && !c.dataFineEffettiva) return false;
          const hasExplicit = Boolean(s.contract_id || s.contrattoId);
          if (hasExplicit) {
            return (
              (s.contract_id && (s.contract_id === c.contract_id || s.contract_id === c.id)) ||
              (s.contrattoId && (s.contrattoId === c.id || s.contrattoId === c.contract_id))
            );
          }
          const dStart = parseDateFlexible(s.periodoDa) || parseDateDDMMYYYY(s.periodoDa);
          const dEnd = parseDateFlexible(s.periodoA) || parseDateDDMMYYYY(s.periodoA);
          const cStart = parseDateFlexible(c.dataInizio) || parseDateDDMMYYYY(c.dataInizio);
          const cEnd = (c.dataFineEffettiva || c.dataFineIniziale)
            ? (parseDateFlexible(c.dataFineEffettiva || c.dataFineIniziale) || parseDateDDMMYYYY(c.dataFineEffettiva || c.dataFineIniziale))
            : null;
          if (dStart && dEnd && cStart) {
            return (!cEnd || dStart.getTime() <= cEnd.getTime()) && (dEnd.getTime() >= cStart.getTime());
          }
          return false;
        });

        if (!matchingClosedContract) return; // Niente associazione cieca

        const contractEndStr = (matchingClosedContract.dataFineEffettiva && matchingClosedContract.dataFineEffettiva.trim()) ||
                               (matchingClosedContract.dataFineIniziale && matchingClosedContract.dataFineIniziale.trim());
        if (!contractEndStr) return;

        const cEnd = parseDateFlexible(contractEndStr) || parseDateDDMMYYYY(contractEndStr);
        if (!cEnd || isNaN(cEnd.getTime())) return;

        const rawDateEm = (s.emessa && s.emessa.trim()) || 
                          (s.dataEmissione && s.dataEmissione.trim()) || '';
        if (!rawDateEm) return;

        const dEm = parseDateFlexible(rawDateEm) || parseDateDDMMYYYY(rawDateEm);
        if (!dEm || isNaN(dEm.getTime())) return;

        if (dEm.getTime() <= cEnd.getTime()) return;
      }

      // 3. PREVENZIONE DUPLICAZIONI (v5.01)
      // A. Già quietanzata per questo inquilino
      const isAlreadyQuietanziataForTenant = Boolean(
        s.quietanziata && (
          !s.quietanzataInquilini || 
          s.quietanzataInquilini.length === 0 || 
          s.quietanzataInquilini.includes(targetInq.id) ||
          s.quietanzataInquilini.some(x => x.toLowerCase() === targetInq.nome.trim().toLowerCase())
        )
      );
      if (isAlreadyQuietanziataForTenant) return;

      const rawDateEm = (s.emessa && s.emessa.trim()) || 
                        (s.dataEmissione && s.dataEmissione.trim()) || '';
      const numDoc = s.numeroBolletta || s.id;

      // B. Già presente in una ricevuta emessa per questo inquilino (prevenzione rigida)
      const isAlreadyInReceipts = ricevute.some(r => 
        (r.speseCollegateIds && (r.speseCollegateIds.includes(s.id) || r.speseCollegateIds.includes(`tardiva-bolletta-${s.id}`))) ||
        (
          ((r.inquilinoId && r.inquilinoId === targetInq.id) || r.inquilinoNome.trim().toLowerCase() === targetInq.nome.trim().toLowerCase()) &&
          matchesImmobile(r.immobile, s.immobile) && (
            (r.note && (r.note.includes(numDoc) || (rawDateEm && r.note.includes(rawDateEm)))) ||
            (tipo === 'LUCE' && r.quotaLuce && r.quotaLuce > 0 && r.riferimentiLuce && r.riferimentiLuce.includes(numDoc)) ||
            (tipo === 'ACQUA' && r.quotaAcqua && r.quotaAcqua > 0 && r.riferimentiAcqua && r.riferimentiAcqua.includes(numDoc)) ||
            (tipo === 'TARI' && r.quotaTari && r.quotaTari > 0 && r.riferimentiTari && r.riferimentiTari.includes(numDoc))
          )
        )
      );
      if (isAlreadyInReceipts) return;

      // 5. Ripartizione Specifica del Conduttore
      const isIdMatch = Boolean(
        (s.inquilinoId && targetInq.id && (s.inquilinoId === targetInq.id || s.tenant_id === targetInq.id)) ||
        (s.contract_id && selectedContract?.contract_id && s.contract_id === selectedContract.contract_id)
      );
      const isNameMatch = Boolean(s.inquilinoNome && s.inquilinoNome.trim().toLowerCase() === targetInq.nome.trim().toLowerCase());

      const rip = calcolaRipartizioneBolletta(s, immobili, inquilini, contratti);
      const inqDetail = selectedContract
        ? rip.dettagliInquilini.find(d => 
            (d.contract_id && (d.contract_id === selectedContract.contract_id || d.contract_id === selectedContract.id)) ||
            (d.contrattoId && (d.contrattoId === selectedContract.id || d.contrattoId === selectedContract.contract_id))
          )
        : rip.dettagliInquilini.find(d =>
            (targetInq.id && (d.inquilinoId === targetInq.id || d.tenant_id === targetInq.id)) ||
            isIdMatch ||
            d.inquilinoNome.trim().toLowerCase() === targetInq.nome.trim().toLowerCase()
          );

      let q = 0;
      if (selectedContract) {
        if (inqDetail && inqDetail.quotaInquilino > 0) {
          q = inqDetail.quotaInquilino;
        } else {
          const ov = (selectedContract.contract_id && s.overrideQuoteInquilini?.[selectedContract.contract_id]) || 
                     s.overrideQuoteInquilini?.[selectedContract.id];
          if (ov && ov.quotaInquilino !== undefined) {
            q = ov.quotaInquilino;
          } else {
            const overlap = calculateOverlap(s.periodoDa, s.periodoA, selectedContract.dataInizio, selectedContract.dataFineEffettiva || selectedContract.dataFineIniziale);
            if (overlap.ggFitto > 0) {
              if (((tipo as string) === 'ACQUA' || (tipo as string) === 'GAS') && s.metodoRipartizione === 'consumi') {
                const diffLettura = Math.max(0, (s.letturaFinale ?? 0) - (s.letturaIniziale ?? 0));
                const consumo = s.consumoCalcolato ?? (diffLettura > 0 ? diffLettura : (Number(s.consumoAcquaLuce) || 0));
                const costoUnit = s.costoUnitario || ((tipo as string) === 'ACQUA' ? 2.20 : 1.05);
                q = Math.min(s.importoTotale, round2(consumo * costoUnit));
              } else {
                const base = tipo === 'TARI' ? (s.quotaTariFissa || targetInq.quotaTariFissa || s.importoTotale) : s.importoTotale;
                q = round2((base * overlap.ggFitto) / (rip.ggTotali || 1));
              }
            } else {
              q = 0;
            }
          }
        }
      } else {
        if (inqDetail && inqDetail.quotaInquilino > 0) {
          q = inqDetail.quotaInquilino;
        } else if (s.overrideQuoteInquilini?.[targetInq.id]?.quotaInquilino !== undefined) {
          q = s.overrideQuoteInquilini[targetInq.id].quotaInquilino;
        } else if (s.quotaInquilino !== undefined && s.quotaInquilino > 0 && rip.dettagliInquilini.length <= 1) {
          q = s.quotaInquilino;
        } else {
          q = rip.importoInquilino > 0 ? rip.importoInquilino : 0;
        }
      }
      q = Number(q.toFixed(2));

      if (q > 0) {
        const refStr = `Bolletta n° ${numDoc} (${tipo}) - € ${q.toFixed(2)}`;

        const analytic = {
          quotaLuce: tipo === 'LUCE' ? q : 0,
          riferimentiLuce: tipo === 'LUCE' ? refStr : '',
          quotaAcqua: tipo === 'ACQUA' ? q : 0,
          riferimentiAcqua: tipo === 'ACQUA' ? refStr : '',
          quotaTari: tipo === 'TARI' ? q : 0,
          riferimentiTari: tipo === 'TARI' ? refStr : '',
          quotaGas: 0,
          riferimentiGas: '',
          quotaManutenzioni: 0,
          riferimentiManutenzioni: '',
        };

        items.push({
          id: `tardiva-bolletta-${s.id}`,
          sourceType: 'bolletta',
          tipoUtenza: tipo,
          numeroDocumento: numDoc,
          fornitore: s.fornitore,
          dataEmissione: rawDateEm,
          periodoStr: `${s.periodoDa || ''} - ${s.periodoA || ''}`,
          periodoDa: s.periodoDa,
          periodoA: s.periodoA,
          quotaInquilino: Number(q.toFixed(2)),
          importoTotaleSpesa: s.importoTotale,
          noteSpesa: s.note,
          immobile: s.immobile,
          inquilinoNome: targetInq.nome,
          giaEmessa: false,
          rawSpesa: s,
          analytic,
        });
      }
    });

    return items;
  };

  /**
   * Calcolo QUOTA SPESE UTENZE per un inquilino e per un preciso Mese/Anno
   * Ogni bolletta è letta dalla Data di Emissione ed imputata rigorosamente UNA SOLA VOLTA!
   */
  const computeTenantQuotaExpenses = (
    targetInq: Inquilino, 
    targetImm: string, 
    m: number, 
    y: number, 
    offsetMode: 'mese_emissione' | 'mese_successivo' = modalitaImputazione,
    contractFilterId?: string,
    contractRange?: { startM: number; startY: number; endM: number; endY: number; dueDay?: number }
  ): { 
    total: number; 
    count: number; 
    detailStr: string; 
    matchedList: any[];
    analytic: {
      quotaLuce: number;
      riferimentiLuce: string;
      quotaAcqua: number;
      riferimentiAcqua: string;
      quotaTari: number;
      riferimentiTari: string;
      quotaGas: number;
      riferimentiGas: string;
      quotaManutenzioni: number;
      riferimentiManutenzioni: string;
    }
  } => {
    let total = 0;
    const matchedList: any[] = [];
    let quotaLuce = 0;
    const refLuce: string[] = [];
    let quotaAcqua = 0;
    const refAcqua: string[] = [];
    let quotaTari = 0;
    const refTari: string[] = [];
    let quotaGas = 0;
    const refGas: string[] = [];
    let quotaManutenzioni = 0;
    const refManutenzioni: string[] = [];

    const targetContract = (contractFilterId && contractFilterId !== 'TUTTI' && contractFilterId !== 'ALL')
      ? contratti.find(c => c.id === contractFilterId || c.contract_id === contractFilterId)
      : null;

    // Ordina in automatico l'array spese in ordine cronologico crescente per data inizio (periodoDa) o emissione (Punto 3 - v3.14)
    const sortedSpese = [...spese].sort((a, b) => {
      const rawA = a.periodoDa || a.emessa || a.dataEmissione || '01/01/2000';
      const rawB = b.periodoDa || b.emessa || b.dataEmissione || '01/01/2000';
      const timeA = parseDateFlexible(rawA)?.getTime() ?? 0;
      const timeB = parseDateFlexible(rawB)?.getTime() ?? 0;
      return timeA - timeB;
    });

    sortedSpese.forEach((s) => {
      // Priorità assoluta al matching per ID univoco (Single Source of Truth)
      const isIdMatch = Boolean(
        targetInq.id && (
          (s.inquilinoId && s.inquilinoId === targetInq.id) ||
          (s.tenant_id && s.tenant_id === targetInq.id)
        )
      );
      const isNameMatch = Boolean(
        s.inquilinoNome && targetInq.nome &&
        s.inquilinoNome.trim().toLowerCase() === targetInq.nome.trim().toLowerCase()
      );

      // Se non corrisponde per ID o per Nome all'inquilino corrente, e la bolletta non è sull'immobile, salta
      if (!isIdMatch && !isNameMatch && !matchesImmobile(s.immobile, targetImm)) return;

      // Filtro Rigido per Contratto Selezionato (v5.01)
      if (contractFilterId && contractFilterId !== 'TUTTI' && contractFilterId !== 'ALL') {
        const targetContractCode = targetContract?.contract_id;
        const targetContractInternalId = targetContract?.id || contractFilterId;

        let matchContract = Boolean(
          (s.contract_id && (s.contract_id === targetContractCode || s.contract_id === targetContractInternalId || s.contract_id === contractFilterId)) ||
          (s.contrattoId && (s.contrattoId === targetContractInternalId || s.contrattoId === targetContractCode || s.contrattoId === contractFilterId))
        );

        // Se non c'è match diretto su contract_id, verifica l'intersezione temporale con il contratto selezionato
        if (!matchContract && targetContract && matchesImmobile(s.immobile, targetContract.immobile)) {
          const overlap = calculateOverlap(
            s.periodoDa,
            s.periodoA,
            targetContract.dataInizio,
            targetContract.dataFineEffettiva || targetContract.dataFineIniziale
          );
          if (overlap.ggFitto > 0) {
            matchContract = true;
          }
        }

        if (!matchContract) return;

        // 3. CONSERVAZIONE ISOLAMENTO POST-CESSAZIONE:
        // Se la bolletta ha Data di Emissione successiva alla data di cessazione/fine del contratto,
        // appartiene tassativamente al box "Spese Post-Cessazione / Conguagli Rilevati" (canone € 0,00)
        // e NON deve essere caricata nei mesi ordinari del contratto.
        if (targetContract) {
          const contractEndStr = (targetContract.dataFineEffettiva && targetContract.dataFineEffettiva.trim()) ||
                                 (targetContract.dataFineIniziale && targetContract.dataFineIniziale.trim());
          if (contractEndStr) {
            const cEndDate = parseDateFlexible(contractEndStr) || parseDateDDMMYYYY(contractEndStr);
            const rawDateEm = (s.emessa && s.emessa.trim()) || (s.dataEmissione && s.dataEmissione.trim()) || '';
            if (cEndDate && !isNaN(cEndDate.getTime()) && rawDateEm) {
              const dEm = parseDateFlexible(rawDateEm) || parseDateDDMMYYYY(rawDateEm);
              if (dEm && !isNaN(dEm.getTime()) && dEm.getTime() > cEndDate.getTime()) {
                return; // Esclude rigorosamente dalle ricevute ordinarie
              }
            }
          }
        }
      }

      // Prevenzione spese già quietanziate per questo conduttore (v4.08)
      const isAlreadyQuietanziataForTenant = Boolean(
        s.quietanziata && (
          !s.quietanzataInquilini || 
          s.quietanzataInquilini.length === 0 || 
          s.quietanzataInquilini.includes(targetInq.id) ||
          s.quietanzataInquilini.some(x => x.toLowerCase() === targetInq.nome.trim().toLowerCase())
        )
      );
      if (isAlreadyQuietanziataForTenant) return;

      // FILTRO RIGIDO CATEGORIE UTENZE: SOLTANTO LUCE, ACQUA, TARI (v5.01)
      const tipoUpper = (s.tipoUtenza || '').toUpperCase();
      if (tipoUpper !== 'LUCE' && tipoUpper !== 'ACQUA' && tipoUpper !== 'TARI') {
        return;
      }

      // Verifica se corrisponde alla data di emissione (caricata sempre e solo una volta)
      const inMonth = isBollettaMatchedToMonth(s, m, y, offsetMode, contractRange);

      if (inMonth) {
        const rip = calcolaRipartizioneBolletta(s, immobili, inquilini, contratti);
        const inqDetail = targetContract
          ? rip.dettagliInquilini.find(d => 
              (d.contract_id && (d.contract_id === targetContract.contract_id || d.contract_id === targetContract.id)) ||
              (d.contrattoId && (d.contrattoId === targetContract.id || d.contrattoId === targetContract.contract_id))
            )
          : rip.dettagliInquilini.find(d =>
              (targetInq.id && (d.inquilinoId === targetInq.id || d.tenant_id === targetInq.id)) ||
              (s.inquilinoId && targetInq.id && (s.inquilinoId === targetInq.id || s.tenant_id === targetInq.id)) ||
              d.inquilinoNome.trim().toLowerCase() === targetInq.nome.trim().toLowerCase()
            );

        const dataEm = s.emessa || s.dataEmissione || '';
        let q = 0;
        if (targetContract) {
          if (inqDetail && inqDetail.quotaInquilino > 0) {
            q = inqDetail.quotaInquilino;
          } else {
            const ov = (targetContract.contract_id && s.overrideQuoteInquilini?.[targetContract.contract_id]) ||
                       s.overrideQuoteInquilini?.[targetContract.id];
            if (ov && ov.quotaInquilino !== undefined) {
              q = ov.quotaInquilino;
            } else {
              const overlap = calculateOverlap(s.periodoDa, s.periodoA, targetContract.dataInizio, targetContract.dataFineEffettiva || targetContract.dataFineIniziale);
              if (overlap.ggFitto > 0) {
                if (((tipoUpper as string) === 'ACQUA' || (tipoUpper as string) === 'GAS') && s.metodoRipartizione === 'consumi') {
                  const diffLettura = Math.max(0, (s.letturaFinale ?? 0) - (s.letturaIniziale ?? 0));
                  const consumo = s.consumoCalcolato ?? (diffLettura > 0 ? diffLettura : (Number(s.consumoAcquaLuce) || 0));
                  const costoUnit = s.costoUnitario || ((tipoUpper as string) === 'ACQUA' ? 2.20 : 1.05);
                  q = Math.min(s.importoTotale, round2(consumo * costoUnit));
                } else {
                  const base = tipoUpper === 'TARI' ? (s.quotaTariFissa || targetInq.quotaTariFissa || s.importoTotale) : s.importoTotale;
                  q = round2((base * overlap.ggFitto) / (rip.ggTotali || 1));
                }
              } else {
                q = 0;
              }
            }
          }
        } else {
          if (inqDetail && inqDetail.quotaInquilino > 0) {
            q = inqDetail.quotaInquilino;
          } else if (s.overrideQuoteInquilini?.[targetInq.id]?.quotaInquilino !== undefined) {
            q = s.overrideQuoteInquilini[targetInq.id].quotaInquilino;
          } else if (s.quotaInquilino !== undefined && s.quotaInquilino > 0 && rip.dettagliInquilini.length <= 1) {
            q = s.quotaInquilino;
          } else {
            q = rip.importoInquilino > 0 ? rip.importoInquilino : 0;
          }
        }
        q = Number(q.toFixed(2));

        if (q > 0) {
          total += q;
          matchedList.push({ 
            id: s.id,
            numeroBolletta: s.numeroBolletta || s.id,
            fornitore: s.fornitore || 'Fornitore', 
            tipo: s.tipoUtenza, 
            tipoUtenza: s.tipoUtenza,
            periodoDa: s.periodoDa || '',
            periodoA: s.periodoA || '',
            importoTotale: s.importoTotale,
            quota: q, 
            quotaInquilino: q,
            dataEmissione: dataEm 
          });

          const catUpper = (s.tipoUtenza || '').toUpperCase();
          const refStr = `Bolletta n° ${s.numeroBolletta || s.id} (${catUpper}) - € ${q.toFixed(2)}`;
          if (catUpper === 'LUCE') {
            quotaLuce += q;
            refLuce.push(refStr);
          } else if (catUpper === 'ACQUA') {
            quotaAcqua += q;
            refAcqua.push(refStr);
          } else if (catUpper === 'TARI') {
            quotaTari += q;
            refTari.push(refStr);
          }
        }
      }
    });

    return {
      total: Number(total.toFixed(2)),
      count: matchedList.length,
      matchedList,
      detailStr: matchedList.map(item => `Bolletta n° ${item.numeroBolletta} (${(item.tipoUtenza || item.tipo || '').toUpperCase()}) - € ${item.quota.toFixed(2)}`).join(' | '),
      analytic: {
        quotaLuce: Number(quotaLuce.toFixed(2)),
        riferimentiLuce: refLuce.join(' • '),
        quotaAcqua: Number(quotaAcqua.toFixed(2)),
        riferimentiAcqua: refAcqua.join(' • '),
        quotaTari: Number(quotaTari.toFixed(2)),
        riferimentiTari: refTari.join(' • '),
        quotaGas: Number(quotaGas.toFixed(2)),
        riferimentiGas: refGas.join(' • '),
        quotaManutenzioni: Number(quotaManutenzioni.toFixed(2)),
        riferimentiManutenzioni: refManutenzioni.join(' • '),
      }
    };
  };

  /**
   * Trova il canone e i dati contrattuali RIGOROSI del conduttore selezionato.
   * RISOLVE PARTE_2: Priorità al Contratto di Locazione registrato per questo inquilino,
   * seguito dalla scheda anagrafica dell'inquilino.
   * NON prende MAI il canone o il contratto di un altro inquilino dello stesso immobile!
   */
  const getTenantExactContractAndRent = (targetInq: Inquilino): {
    canone: number;
    fonte: 'contratto' | 'scheda' | 'default';
    contratto?: ContrattoFitto;
    dataCessazioneSuggerita?: string;
    descrizioneFonte: string;
  } => {
    // 1. Cerca prioritariamente il contratto ATTIVO associato a questo specifico inquilino
    const activeContract = contratti.find((c) => 
      ((c.inquilinoId && c.inquilinoId === targetInq.id) ||
       (c.inquilinoNome && c.inquilinoNome.trim().toLowerCase() === targetInq.nome.trim().toLowerCase())) &&
      (c.stato === 'attivo' || c.stato === 'rinnovato')
    );

    if (activeContract && activeContract.canoneMensile > 0) {
      return {
        canone: activeContract.canoneMensile,
        fonte: 'contratto',
        contratto: activeContract,
        dataCessazioneSuggerita: targetInq.dataUscita || activeContract.dataFineIniziale || undefined,
        descrizioneFonte: `Contratto Attivo "${activeContract.tipologia}" (${activeContract.canoneMensile.toFixed(2)} €)`,
      };
    }

    // 2. Se non ha un contratto attivo con canone, controlla la scheda del conduttore
    if (targetInq.canoneMensile !== undefined && targetInq.canoneMensile > 0) {
      return {
        canone: targetInq.canoneMensile,
        fonte: 'scheda',
        contratto: activeContract,
        dataCessazioneSuggerita: targetInq.dataUscita || activeContract?.dataFineIniziale || undefined,
        descrizioneFonte: `Scheda Conduttore (${targetInq.canoneMensile.toFixed(2)} €)`,
      };
    }

    // 3. Fallback sul contratto generico (se presente)
    const directContract = activeContract || contratti.find((c) => 
      (c.inquilinoId && c.inquilinoId === targetInq.id) ||
      (c.inquilinoNome && c.inquilinoNome.trim().toLowerCase() === targetInq.nome.trim().toLowerCase())
    );

    if (directContract && directContract.canoneMensile > 0) {
      return {
        canone: directContract.canoneMensile,
        fonte: 'contratto',
        contratto: directContract,
        dataCessazioneSuggerita: targetInq.dataUscita || directContract.dataFineIniziale || undefined,
        descrizioneFonte: `Contratto Registrato "${directContract.tipologia}" (${directContract.canoneMensile.toFixed(2)} €)`,
      };
    }

    // 4. Se nessun canone è registrato per questo inquilino, azzera a 0 (nessun valore pregresso arbitrario)
    return {
      canone: 0,
      fonte: 'default',
      contratto: directContract,
      dataCessazioneSuggerita: targetInq.dataUscita || directContract?.dataFineIniziale || undefined,
      descrizioneFonte: 'Nessun canone attivo specificato (0.00 €)',
    };
  };

  const getTenantExactRent = (targetInq: Inquilino): number => {
    return getTenantExactContractAndRent(targetInq).canone;
  };

  /**
   * Recupera TUTTI i contratti (attivi, rinnovati, cessati) appartenenti a questo conduttore.
   * Rimuove il limitatore single-contract per inquilini unificati (es. Delvin Falsetta) - v4.12
   */
  const getTenantAllContracts = (targetInq?: Inquilino | null): ContrattoFitto[] => {
    if (!targetInq) return [];
    return contratti.filter((c) => 
      ((c.inquilinoId && c.inquilinoId === targetInq.id) ||
       (c.inquilinoNome && c.inquilinoNome.trim().toLowerCase() === targetInq.nome.trim().toLowerCase()))
    );
  };

  /**
   * Recupera tutti gli immobili associati al conduttore (dal profilo e dai suoi contratti) - v5.01
   */
  const getPropertiesForTenant = (targetInq?: Inquilino | null): Immobile[] => {
    if (!targetInq) return immobili;
    const tenantContracts = getTenantAllContracts(targetInq);
    const codes = new Set<string>();
    if (targetInq.immobile && targetInq.immobile.trim()) {
      codes.add(targetInq.immobile.trim());
    }
    tenantContracts.forEach(c => {
      if (c.immobile && c.immobile.trim()) {
        codes.add(c.immobile.trim());
      }
    });
    const matched = immobili.filter(imm => 
      Array.from(codes).some(code => matchesImmobile(imm.codice, code) || matchesImmobile(imm.nome, code))
    );
    return matched.length > 0 ? matched : immobili;
  };

  /**
   * Recupera TUTTI i contratti dell'inquilino per lo specifico immobile selezionato (Flusso a Cascata 3 Livelli - v5.01)
   */
  const getTenantContractsForProperty = (targetInq?: Inquilino | null, propertyCode?: string): ContrattoFitto[] => {
    if (!targetInq) return [];
    const allForTenant = getTenantAllContracts(targetInq);
    if (!propertyCode || propertyCode === 'TUTTI') return allForTenant;
    return allForTenant.filter(c => matchesImmobile(c.immobile, propertyCode));
  };

  /**
   * Determina in modo dinamico e reattivo il canone applicabile ad un determinato mese e anno (curM, curY)
   * scandagliando tutti i contratti dell'inquilino.
   * Evita il reset del canone a 0 dopo 2 mesi per contratti plurimi consecutivi o rinnovati - v4.12
   */
  const getTenantRentForMonth = (
    targetInq: Inquilino,
    curM: number,
    curY: number,
    fallbackBaseRent?: number,
    specificContractId?: string
  ): { canone: number; isCovered: boolean; contratto?: ContrattoFitto } => {
    let allC = getTenantAllContracts(targetInq);
    if (specificContractId && specificContractId !== 'TUTTI' && specificContractId !== 'ALL') {
      const match = allC.filter(c => c.id === specificContractId || c.contract_id === specificContractId);
      if (match.length > 0) {
        allC = match;
      }
    }
    if (allC.length === 0) {
      const raw = (fallbackBaseRent !== undefined && fallbackBaseRent > 0) ? fallbackBaseRent : (targetInq.canoneMensile || 0);
      return { canone: raw, isCovered: true };
    }

    const curVal = curY * 12 + (curM - 1);

    for (const c of allC) {
      const dStart = parseDateFlexible(c.dataInizio) || parseDateDDMMYYYY(c.dataInizio);
      const endStr = (c.dataFineEffettiva && c.dataFineEffettiva.trim()) || 
                     (c.dataFineIniziale && c.dataFineIniziale.trim());
      const dEnd = endStr ? (parseDateFlexible(endStr) || parseDateDDMMYYYY(endStr)) : null;
      if (dStart) {
        const startVal = dStart.getFullYear() * 12 + dStart.getMonth();
        let endYear = dEnd ? dEnd.getFullYear() : 9999;
        let endMonth = dEnd ? dEnd.getMonth() : 11;
        // Pagamento canone anticipato: se il giorno di scadenza/uscita è <= al giorno di decorrenza (es. 05/10 - 05/11),
        // il canone anticipato copre il mese di decorrenza (Ottobre 2023) e non è dovuta alcuna ricevuta di canone per il mese di uscita (Novembre 2023).
        if (dEnd && dEnd.getDate() <= dStart.getDate()) {
          endMonth--;
          if (endMonth < 0) {
            endMonth = 11;
            endYear--;
          }
        }
        const endVal = dEnd ? (endYear * 12 + endMonth) : 999999;
        if (curVal >= startVal && curVal <= endVal) {
          const effCanone = c.canoneMensile > 0 
            ? c.canoneMensile 
            : ((fallbackBaseRent !== undefined && fallbackBaseRent > 0) ? fallbackBaseRent : (targetInq.canoneMensile || 0));
          return { canone: effCanone, isCovered: true, contratto: c };
        }
      }
    }

    // Se non cade esattamente dentro le date di un contratto con data fine, controlla contratti attivi
    const active = allC.find(c => c.stato === 'attivo' || c.stato === 'rinnovato');
    if (active && active.canoneMensile > 0) {
      return { canone: active.canoneMensile, isCovered: true, contratto: active };
    }

    // Fallback
    const baseToUse = (fallbackBaseRent !== undefined && fallbackBaseRent > 0) ? fallbackBaseRent : (targetInq.canoneMensile || allC[0]?.canoneMensile || 0);
    return {
      canone: baseToUse,
      isCovered: false,
      contratto: allC[0],
    };
  };

  /**
   * Logica Suggerimento Intelligente Canone e Spese per Ricevuta Singola
   * RISOLUZIONE CRITICA PARTE_1:
   * Legge la Data di Emissione della bolletta ed imputa la spesa o nel mese di emissione
   * o nel mese successivo. La spesa viene caricata SEMPRE E RIGOROSAMENTE UNA SOLA VOLTA!
   */
  const computeSmartSuggestion = (
    inqIdOrName: string, 
    immCode: string, 
    meseNome: string, 
    annoNum: number,
    mode: 'mese_emissione' | 'mese_successivo' = modalitaImputazione,
    contractFilterId?: string
  ) => {
    const targetInq = 
      inquilini.find(i => i.id === inqIdOrName) ||
      inquilini.find(i => i.nome.trim().toLowerCase() === inqIdOrName.trim().toLowerCase()) ||
      inquilini[0];

    if (!targetInq) return;

    // Se fornito contractFilterId specifico, individua il contratto
    const specificContract = contractFilterId && contractFilterId !== 'TUTTI' && contractFilterId !== 'ALL'
      ? contratti.find(c => c.id === contractFilterId || c.contract_id === contractFilterId)
      : null;

    // Immobile effettivo dell'inquilino o del contratto
    const effectiveImm = specificContract?.immobile || immCode || targetInq.immobile || (immobili[0]?.codice || 'CASA MIA-PT');

    // Canone rigoroso del contratto selezionato o del conduttore
    const canone = specificContract && specificContract.canoneMensile > 0
      ? specificContract.canoneMensile
      : getTenantExactRent(targetInq);

    // Mese selezionato
    const monthIndex = MESI_ITALIANI.findIndex(m => m.toLowerCase() === meseNome.toLowerCase());
    const monthNumber = monthIndex >= 0 ? monthIndex + 1 : 10;

    const contractRange = specificContract ? {
      startM: parseInt((specificContract.dataInizio || '').split('/')[1], 10) || 1,
      startY: parseInt((specificContract.dataInizio || '').split('/')[2], 10) || 2024,
      endM: 12,
      endY: 2099,
      dueDay: specificContract.giornoScadenzaPagamento || 5,
      contractId: specificContract.id,
    } : undefined;

    const { total: speseCurMonth, count: bolletteCount, detailStr } = computeTenantQuotaExpenses(
      targetInq, 
      effectiveImm, 
      monthNumber, 
      annoNum, 
      mode,
      specificContract?.id || contractFilterId,
      contractRange
    );

    // Spese accessorie = esattamente la quota bollette imputate a questo mese (NESSUN raddoppio)
    const totalSpese = speseCurMonth;

    // Rileva se il periodo è posteriore alla data di uscita o di scadenza del contratto (Post Check-Out)
    let isPostCheckoutPeriod = false;
    const cessation = getTenantCessationDate(targetInq, specificContract?.id);
    if (cessation) {
      const partsOut = cessation.dateStr.split(/[\/-]/);
      if (partsOut.length === 3) {
        let mOut = parseInt(partsOut[1], 10);
        let yOut = parseInt(partsOut[2], 10);
        const startStr = specificContract?.dataInizio || targetInq.dataEntrata;
        const dS = startStr ? (parseDateFlexible(startStr) || parseDateDDMMYYYY(startStr)) : null;
        const dE = parseDateFlexible(cessation.dateStr) || parseDateDDMMYYYY(cessation.dateStr);
        if (dS && dE && dE.getDate() <= dS.getDate()) {
          mOut--;
          if (mOut < 1) {
            mOut = 12;
            yOut--;
          }
        }
        if (annoNum > yOut || (annoNum === yOut && monthNumber > mOut)) {
          isPostCheckoutPeriod = true;
        }
      }
    }

    const effectiveCanone = isPostCheckoutPeriod ? 0 : canone;
    const { matchedList } = computeTenantQuotaExpenses(
      targetInq, 
      effectiveImm, 
      monthNumber, 
      annoNum, 
      mode,
      specificContract?.id || contractFilterId,
      contractRange
    );
    const refDate = matchedList[0]?.dataEmissione || new Date().toLocaleDateString('it-IT');
    const conguaglioText = isPostCheckoutPeriod && cessation
      ? `Conguaglio utenze relative al periodo di locazione (scaduto il ${cessation.dateStr}) - Rif. Bolletta del ${refDate}`
      : '';

    // Data di emissione calcolata dal giorno di scadenza previsto nel contratto
    const rentDueDay = specificContract?.giornoScadenzaPagamento || 5;
    const daysInMonth = new Date(annoNum, monthNumber, 0).getDate();
    const validDay = Math.min(rentDueDay, daysInMonth);
    const defaultDataEm = `${String(validDay).padStart(2, '0')}/${String(monthNumber).padStart(2, '0')}/${annoNum}`;
    setDataEmissione(defaultDataEm);

    // Aggiorna stati
    setCanoneMensile(effectiveCanone);
    setSpeseAccessorie(totalSpese);
    setIsCanoneLockedToZero(isPostCheckoutPeriod);
    if (isPostCheckoutPeriod && conguaglioText) {
      setNote(conguaglioText);
    }

    setSmartSuggestionInfo({
      contrattoTrovato: true,
      nomeContratto: specificContract 
        ? `Contratto ${specificContract.tipologia} (${effectiveImm})`
        : `Conduttore ${targetInq.nome} (${effectiveImm})`,
      immobileRiferimento: effectiveImm,
      canoneContratto: effectiveCanone,
      speseMeseSelezionato: speseCurMonth,
      bolletteAbbinateCount: bolletteCount,
      dettaglioBolletteStr: detailStr,
      dataCessazioneRilevata: cessation?.dateStr,
      isPostCheckout: isPostCheckoutPeriod,
      conguaglioDicitura: conguaglioText,
    });
  };

  /**
   * Apertura Modale Ricevuta Singola da Spesa Tardiva (v3.50):
   * Forzatura Canone Zero Tassativo (€ 0.00) e precompilazione analitica
   */
  const handleOpenSingleWithTardiveExpense = (targetInq: Inquilino, item: SpesaTardivaItem) => {
    setSelectedInquilinoId(targetInq.id);
    setInquilinoNome(targetInq.nome);
    setImmobile(item.immobile || targetInq.immobile || (immobili[0]?.codice || 'CASA MIA-PT'));

    const parts = (item.dataEmissione || '').split(/[\/-]/);
    let mNum = new Date().getMonth() + 1;
    let yNum = new Date().getFullYear();
    if (parts.length === 3) {
      mNum = parseInt(parts[1], 10) || mNum;
      yNum = parseInt(parts[2], 10) || yNum;
    }
    const meseNome = MESI_ITALIANI[mNum - 1] || 'Gennaio';
    setSelectedMeseNome(meseNome);
    setSelectedAnno(yNum);
    setDataEmissione(item.dataEmissione || new Date().toLocaleDateString('it-IT'));

    // CANONE ZERO TASSATIVO (v5.01)
    setCanoneMensile(0);
    setIsCanoneLockedToZero(true);
    setSpeseAccessorie(item.quotaInquilino);
    setSelectedTardiveIds([item.id]);

    const itemContractId = item.rawSpesa?.contrattoId || item.rawSpesa?.contract_id || '';
    if (itemContractId) {
      setSelectedSingleContractId(itemContractId);
    }

    const dataUscitaStr = targetInq.dataUscita || 'termine locazione';
    setNote(`Conguaglio utenze post-cessazione (locazione cessata il ${dataUscitaStr}) - Rif. ${item.tipoUtenza} n° ${item.numeroDocumento} del ${item.dataEmissione}`);

    setSmartSuggestionInfo({
      contrattoTrovato: true,
      nomeContratto: `Conduttore ${targetInq.nome} (${item.immobile})`,
      immobileRiferimento: item.immobile,
      canoneContratto: 0,
      speseMeseSelezionato: item.quotaInquilino,
      bolletteAbbinateCount: 1,
      dettaglioBolletteStr: `${item.tipoUtenza} n° ${item.numeroDocumento} - Quota conduttore: € ${item.quotaInquilino.toFixed(2)}`,
      dataCessazioneRilevata: targetInq.dataUscita || undefined,
      isPostCheckout: true,
      conguaglioDicitura: `Conguaglio utenze post-cessazione (locazione cessata il ${dataUscitaStr}) - Rif. ${item.tipoUtenza} n° ${item.numeroDocumento} del ${item.dataEmissione}`,
    });

    setModalMode('singola');
    setIsModalOpen(true);
  };

  /**
   * Generazione ed Emissione Rapida Ricevute Conguaglio Tardivo (v3.50):
   * Canone Tassativo € 0.00, abbinamento spese selezionate e salvataggio automatico.
   */
  const handleEmettiRicevuteTardive = (targetInq: Inquilino, itemsToEmit: SpesaTardivaItem[]) => {
    if (itemsToEmit.length === 0) return;

    const dataUscitaStr = targetInq.dataUscita || 'termine locazione';
    const emittedList: RicevutaFitto[] = [];
    const baseCount = ricevute.length;

    itemsToEmit.forEach((item, idx) => {
      const progressivo = baseCount + idx + 1;
      const parts = (item.dataEmissione || '').split(/[\/-]/);
      const yNum = parts.length === 3 ? (parseInt(parts[2], 10) || new Date().getFullYear()) : new Date().getFullYear();
      const numRicevuta = `RIC-${yNum}-${String(progressivo).padStart(3, '0')}`;
      const tot = item.quotaInquilino;

      const ric: RicevutaFitto = {
        id: `ric-tardiva-${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 5)}`,
        numeroRicevuta: numRicevuta,
        anno: yNum,
        mese: `Conguaglio ${item.tipoUtenza} (${item.periodoStr || item.dataEmissione})`,
        immobile: item.immobile || targetInq.immobile || (immobili[0]?.codice || 'CASA MIA-PT'),
        inquilinoNome: targetInq.nome,
        dataEmissione: item.dataEmissione || new Date().toLocaleDateString('it-IT'),
        canoneMensile: 0, // CANONE ZERO TASSATIVO (v3.50)
        speseAccessorie: tot,
        totale: tot,
        marcaDaBollo: tot > 77.47,
        metodoPagamento: 'Bonifico Bancario',
        stato: 'pagata',
        note: `Conguaglio utenze post-cessazione (locazione cessata il ${dataUscitaStr}) - Rif. ${item.tipoUtenza} n° ${item.numeroDocumento} del ${item.dataEmissione}`,
        quotaLuce: item.analytic.quotaLuce,
        riferimentiLuce: item.analytic.riferimentiLuce,
        quotaAcqua: item.analytic.quotaAcqua,
        riferimentiAcqua: item.analytic.riferimentiAcqua,
        quotaTari: item.analytic.quotaTari,
        riferimentiTari: item.analytic.riferimentiTari,
        quotaGas: item.analytic.quotaGas,
        riferimentiGas: item.analytic.riferimentiGas,
        quotaManutenzioni: item.analytic.quotaManutenzioni,
        riferimentiManutenzioni: item.analytic.riferimentiManutenzioni,
      };

      emittedList.push(ric);
    });

    if (onSaveMultipleRicevute && emittedList.length > 1) {
      onSaveMultipleRicevute(emittedList);
    } else {
      emittedList.forEach(ric => onSaveRicevuta(ric));
    }

    setSelectedTardiveIds([]);
    setTardiveSuccessMessage(`Emesse con successo ${emittedList.length} ricevute di conguaglio post-cessazione con Canone Tassativo € 0,00!`);
    setTimeout(() => setTardiveSuccessMessage(null), 5000);
  };

  /**
   * SELEZIONE MANUALE SPESE POST-CESSAZIONE NEL MODAL BATCH (v3.51):
   * Aggiunge o rimuove singole spese tardive nella tabella dei mesi batch
   * Forzando tassativamente Canone Mese = € 0.00 (Zero Tassativo)
   */
  const handleToggleTardiveInBatch = (t: SpesaTardivaItem) => {
    setSelectedTardiveBatchIds(prev => {
      const isAlready = prev.includes(t.id);
      return isAlready ? prev.filter(id => id !== t.id) : [...prev, t.id];
    });
  };

  const handleAddAllTardiveToBatch = (tList: SpesaTardivaItem[]) => {
    const ids = tList.map(t => t.id);
    setSelectedTardiveBatchIds(ids);
  };

  const handleRemoveAllTardiveFromBatch = () => {
    setSelectedTardiveBatchIds([]);
  };

  const handleRemoveSingleTardiveFromBatch = (tardiveId: string) => {
    setSelectedTardiveBatchIds(prev => prev.filter(id => id !== tardiveId));
  };

  const handleModalitaImputazioneChange = (newMode: 'mese_emissione' | 'mese_successivo') => {
    setModalitaImputazione(newMode);
    computeSmartSuggestion(selectedInquilinoId || inquilinoNome, immobile, selectedMeseNome, selectedAnno, newMode);
    if (batchInquilinoId) {
      generateBatchMonthsList(batchInquilinoId, batchDataInizio, batchMeseFineIndex, batchAnnoFine, batchCanoneBase, newMode, selectedTardiveBatchIds);
    }
  };

  /**
   * Configura i parametri di default all'apertura del modale (v5.01)
   */
  const handleOpenAdd = () => {
    setIsCanoneLockedToZero(false);
    setSelectedTardiveBatchIds([]);
    const firstInq = inquilini.find(i => i.attivo) || inquilini[0];
    const initialInqId = firstInq?.id || '';
    const initialInqNome = firstInq?.nome || '';
    const initialProps = getPropertiesForTenant(firstInq);
    const initialImm = firstInq?.immobile && initialProps.some(p => matchesImmobile(p.codice, firstInq.immobile))
      ? firstInq.immobile
      : (initialProps[0]?.codice || (immobili[0]?.codice || 'CASA MIA-PT'));

    setSelectedInquilinoId(initialInqId);
    setInquilinoNome(initialInqNome);
    setImmobile(initialImm);
    setBatchImmobile(initialImm);

    const initialContracts = getTenantContractsForProperty(firstInq, initialImm);
    const initialContractId = initialContracts[0]?.id || '';
    setSelectedSingleContractId(initialContractId);
    setSelectedBatchContractId(initialContractId || 'TUTTI');

    const now = new Date();
    const curMonthName = MESI_ITALIANI[now.getMonth()];
    const curYear = now.getFullYear();

    setSelectedMeseNome(curMonthName);
    setSelectedAnno(curYear);
    setDataEmissione(now.toLocaleDateString('it-IT'));
    setMetodoPagamento('Bonifico Bancario');
    setStato('pagata');
    setNote('');
    setBatchItems([]);
    setCanoneMensile(initialContracts[0]?.canoneMensile || 0);
    setSpeseAccessorie(0);

    // Prepara i parametri Batch con il contratto associato
    setupBatchParametersForTenantAndContract(firstInq, initialImm, initialContractId || 'TUTTI');

    computeSmartSuggestion(initialInqId, initialImm, curMonthName, curYear, modalitaImputazione, initialContractId);
    setIsModalOpen(true);
  };

  /**
   * HANDLER FLUSSO A CASCATA (3 LIVELLI) - RICEVUTA SINGOLA (v5.01)
   */
  const handleInquilinoChange = (inqId: string) => {
    setSelectedInquilinoId(inqId);
    setIsCanoneLockedToZero(false);
    const targetInq = inquilini.find(i => i.id === inqId);
    if (!targetInq) {
      setInquilinoNome('');
      setSelectedSingleContractId('');
      return;
    }
    setInquilinoNome(targetInq.nome);
    const props = getPropertiesForTenant(targetInq);
    const newImm = targetInq.immobile && props.some(p => matchesImmobile(p.codice, targetInq.immobile))
      ? targetInq.immobile
      : (props[0]?.codice || (immobili[0]?.codice || 'CASA MIA-PT'));
    setImmobile(newImm);

    const availableContracts = getTenantContractsForProperty(targetInq, newImm);
    const newContractId = availableContracts[0]?.id || '';
    setSelectedSingleContractId(newContractId);

    if (availableContracts[0]?.canoneMensile > 0) {
      setCanoneMensile(availableContracts[0].canoneMensile);
    }
    computeSmartSuggestion(targetInq.id, newImm, selectedMeseNome, selectedAnno, modalitaImputazione, newContractId);
  };

  const handleImmobileChange = (newImm: string) => {
    setImmobile(newImm);
    const targetInq = inquilini.find(i => i.id === selectedInquilinoId || i.nome.trim().toLowerCase() === inquilinoNome.trim().toLowerCase());
    const availableContracts = getTenantContractsForProperty(targetInq, newImm);
    const newContractId = availableContracts[0]?.id || '';
    setSelectedSingleContractId(newContractId);

    if (availableContracts[0]?.canoneMensile > 0) {
      setCanoneMensile(availableContracts[0].canoneMensile);
    }
    if (targetInq) {
      computeSmartSuggestion(targetInq.id, newImm, selectedMeseNome, selectedAnno, modalitaImputazione, newContractId);
    }
  };

  const handleSingleContractChange = (contractId: string) => {
    setSelectedSingleContractId(contractId);
    const chosenC = contratti.find(c => c.id === contractId);
    if (chosenC) {
      if (chosenC.canoneMensile > 0) {
        setCanoneMensile(chosenC.canoneMensile);
      }
      if (chosenC.immobile && !matchesImmobile(chosenC.immobile, immobile)) {
        setImmobile(chosenC.immobile);
      }
    }
    const targetInq = inquilini.find(i => i.id === selectedInquilinoId || i.nome.trim().toLowerCase() === inquilinoNome.trim().toLowerCase());
    if (targetInq) {
      computeSmartSuggestion(targetInq.id, chosenC?.immobile || immobile, selectedMeseNome, selectedAnno, modalitaImputazione, contractId);
    }
  };

  /**
   * HANDLER FLUSSO A CASCATA (3 LIVELLI) - GENERAZIONE IN BLOCCO BATCH (v5.01)
   */
  const handleBatchTenantSelect = (inqId: string) => {
    const targetInq = inquilini.find(i => i.id === inqId);
    if (!targetInq) return;

    setBatchInquilinoId(targetInq.id);
    setSelectedInquilinoId(targetInq.id);
    setInquilinoNome(targetInq.nome);
    setNote('');
    setBatchItems([]);
    setSelectedTardiveBatchIds([]);

    const userProps = getPropertiesForTenant(targetInq);
    const newImm = targetInq.immobile && userProps.some(p => matchesImmobile(p.codice, targetInq.immobile))
      ? targetInq.immobile
      : (userProps[0]?.codice || (immobili[0]?.codice || 'CASA MIA-PT'));
    setBatchImmobile(newImm);
    setImmobile(newImm);

    const availableContracts = getTenantContractsForProperty(targetInq, newImm);
    const newContractId = availableContracts[0]?.id || 'TUTTI';
    setSelectedBatchContractId(newContractId);

    setupBatchParametersForTenantAndContract(targetInq, newImm, newContractId);
    computeSmartSuggestion(targetInq.id, newImm, selectedMeseNome, selectedAnno, modalitaImputazione, newContractId);
  };

  const handleBatchPropertySelect = (newImm: string) => {
    setBatchImmobile(newImm);
    setImmobile(newImm);
    setBatchItems([]);
    setSelectedTardiveBatchIds([]);

    const targetInq = inquilini.find(i => i.id === batchInquilinoId);
    const availableContracts = getTenantContractsForProperty(targetInq, newImm);
    const newContractId = availableContracts[0]?.id || 'TUTTI';
    setSelectedBatchContractId(newContractId);

    setupBatchParametersForTenantAndContract(targetInq, newImm, newContractId);
  };

  const handleBatchContractSelect = (contractId: string) => {
    setSelectedBatchContractId(contractId);
    setBatchItems([]);
    setSelectedTardiveBatchIds([]);

    const targetInq = inquilini.find(i => i.id === batchInquilinoId);
    setupBatchParametersForTenantAndContract(targetInq, batchImmobile, contractId);
  };

  /**
   * Configura rigorosamente i parametri Batch collegati al contratto e all'immobile selezionato (v5.01)
   */
  const setupBatchParametersForTenantAndContract = (
    targetInq?: Inquilino | null,
    propertyCode: string = batchImmobile,
    contractId: string = selectedBatchContractId
  ) => {
    if (!targetInq) return;

    setBatchInquilinoId(targetInq.id);
    setSelectedTardiveBatchIds([]);

    const contractsForProp = getTenantContractsForProperty(targetInq, propertyCode);
    const chosenContract = contractId && contractId !== 'TUTTI'
      ? contratti.find(c => c.id === contractId || c.contract_id === contractId)
      : (contractsForProp.find(c => c.stato === 'attivo' || c.stato === 'rinnovato') || contractsForProp[0]);

    if (chosenContract) {
      const start = chosenContract.dataInizio || '01/01/2024';
      setBatchDataInizio(start);

      const rent = chosenContract.canoneMensile > 0 ? chosenContract.canoneMensile : (targetInq.canoneMensile || 500);
      setBatchCanoneBase(rent);
      setBatchCanoneOriginale(rent);
      setBatchCanoneFonte(`Contratto "${chosenContract.tipologia}" (€ ${rent.toFixed(2)})`);

      const end = (chosenContract.dataFineEffettiva && chosenContract.dataFineEffettiva.trim()) ||
                  (chosenContract.dataFineIniziale && chosenContract.dataFineIniziale.trim()) ||
                  '';
      const reason = chosenContract.dataFineEffettiva 
        ? `Termine Effettivo Contratto: ${chosenContract.dataFineEffettiva}`
        : `Scadenza Contratto: ${chosenContract.dataFineIniziale || 'N/D'}`;

      let suggestedEnd = end;
      if (!suggestedEnd) {
        const parts = start.split('/');
        const startYear = parts.length === 3 ? parseInt(parts[2], 10) : 2024;
        suggestedEnd = `31/12/${startYear || 2024}`;
      }

      setBatchDataCessazione(suggestedEnd);
      setBatchSuggestedReason(reason);

      const parts = suggestedEnd.split(/[\/-]/);
      let endMonth = 11;
      let endYear = 2024;
      if (parts.length === 3) {
        let mOut = parseInt(parts[1], 10);
        let yOut = parseInt(parts[2], 10);
        const dS = parseDateFlexible(start) || parseDateDDMMYYYY(start);
        const dE = parseDateFlexible(suggestedEnd) || parseDateDDMMYYYY(suggestedEnd);
        if (dS && dE && dE.getDate() <= dS.getDate()) {
          mOut--;
          if (mOut < 1) {
            mOut = 12;
            yOut--;
          }
        }
        if (!isNaN(mOut) && mOut >= 1 && mOut <= 12) {
          setBatchMeseFineIndex(mOut - 1);
          endMonth = mOut - 1;
        }
        if (!isNaN(yOut) && yOut >= 2000) {
          setBatchAnnoFine(yOut);
          endYear = yOut;
        }
      }

      generateBatchMonthsList(targetInq.id, start, endMonth, endYear, rent, modalitaImputazione, [], chosenContract.id, true);
    } else {
      const rentInfo = getTenantExactContractAndRent(targetInq);
      const start = targetInq.dataEntrata || '01/01/2024';
      setBatchDataInizio(start);
      setBatchCanoneBase(rentInfo.canone);
      setBatchCanoneOriginale(rentInfo.canone);
      setBatchCanoneFonte(rentInfo.descrizioneFonte);

      const end = targetInq.dataUscita || `31/12/${start.split('/')[2] || 2024}`;
      setBatchDataCessazione(end);
      setBatchSuggestedReason(targetInq.dataUscita ? `Cessazione Inquilino: ${targetInq.dataUscita}` : `Fine Anno di Decorrenza (${end})`);

      const parts = end.split(/[\/-]/);
      let endMonth = 11;
      let endYear = 2024;
      if (parts.length === 3) {
        let mOut = parseInt(parts[1], 10);
        let yOut = parseInt(parts[2], 10);
        const dS = parseDateFlexible(start) || parseDateDDMMYYYY(start);
        const dE = parseDateFlexible(end) || parseDateDDMMYYYY(end);
        if (dS && dE && dE.getDate() <= dS.getDate()) {
          mOut--;
          if (mOut < 1) {
            mOut = 12;
            yOut--;
          }
        }
        if (!isNaN(mOut) && mOut >= 1 && mOut <= 12) setBatchMeseFineIndex(mOut - 1);
        if (!isNaN(yOut) && yOut >= 2000) setBatchAnnoFine(yOut);
        endMonth = mOut - 1;
        endYear = yOut;
      }

      generateBatchMonthsList(targetInq.id, start, endMonth, endYear, rentInfo.canone, modalitaImputazione, [], 'TUTTI', true);
    }
  };

  /**
   * Gestione sincronizzata dei cambi data nel batch
   */
  const handleBatchDataCessazioneChange = (dateStr: string) => {
    setBatchDataCessazione(dateStr);
    const parts = dateStr.trim().split(/[\/-]/);
    if (parts.length === 3) {
      let mOut = parseInt(parts[1], 10);
      let yOut = parseInt(parts[2], 10);
      const dS = parseDateFlexible(batchDataInizio) || parseDateDDMMYYYY(batchDataInizio);
      const dE = parseDateFlexible(dateStr) || parseDateDDMMYYYY(dateStr);
      if (dS && dE && dE.getDate() <= dS.getDate()) {
        mOut--;
        if (mOut < 1) {
          mOut = 12;
          yOut--;
        }
      }
      if (!isNaN(mOut) && mOut >= 1 && mOut <= 12) {
        setBatchMeseFineIndex(mOut - 1);
      }
      if (!isNaN(yOut) && yOut >= 2000) {
        setBatchAnnoFine(yOut);
      }
    }
  };

  const handleBatchMeseAnnoFineChange = (newMeseIdx: number, newAnno: number) => {
    setBatchMeseFineIndex(newMeseIdx);
    setBatchAnnoFine(newAnno);
    const lastDay = new Date(newAnno, newMeseIdx + 1, 0).getDate();
    const str = `${String(lastDay).padStart(2, '0')}/${String(newMeseIdx + 1).padStart(2, '0')}/${newAnno}`;
    setBatchDataCessazione(str);
  };

  const handleBatchCanoneBaseChange = (newVal: number) => {
    setBatchCanoneBase(newVal);
    setBatchItems(prev => prev.map(item => {
      const effCanone = item.isPostCessazione ? 0 : newVal;
      const newTot = Number((effCanone + item.speseUtenze).toFixed(2));
      return {
        ...item,
        canone: effCanone,
        totale: newTot,
        marcaDaBollo: newTot > 77.47,
      };
    }));
  };

  const handleApplyPresetEndDate = (dateStr: string, reasonText?: string) => {
    handleBatchDataCessazioneChange(dateStr);
    if (reasonText) {
      setBatchSuggestedReason(reasonText);
    }
  };

  /**
   * ONCHANGE MESE O ANNO
   */
  const handleMonthOrYearChange = (newMese: string, newAnno: number) => {
    setSelectedMeseNome(newMese);
    setSelectedAnno(newAnno);
    computeSmartSuggestion(selectedInquilinoId || inquilinoNome, immobile, newMese, newAnno, modalitaImputazione, selectedSingleContractId);
  };

  /**
   * Genera la lista dei mesi per la schermata Batch
   * RISOLVE PARTE_2: rispetta tassativamente la data fine/cessazione senza sforare a caso
   */
  const generateBatchMonthsList = (
    inqId: string, 
    startDateStr: string, 
    endMeseIdx: number, 
    endAnno: number,
    baseRent: number,
    mode: 'mese_emissione' | 'mese_successivo' = modalitaImputazione,
    tardiveIds: string[] = selectedTardiveBatchIds,
    contractFilterId: string = selectedBatchContractId,
    forceFresh: boolean = false
  ) => {
    const targetInq = inquilini.find(i => i.id === inqId);
    if (!targetInq) return;

    const targetImm = targetInq.immobile || contratti.find(c => c.inquilinoId === targetInq.id || (c.inquilinoNome && c.inquilinoNome.trim().toLowerCase() === targetInq.nome.trim().toLowerCase()))?.immobile || (immobili[0]?.codice || '');

    // Parsa data inizio (DD/MM/YYYY)
    let startMonth = 1;
    let startYear = 2024;
    const parts = startDateStr.split('/');
    if (parts.length === 3) {
      startMonth = parseInt(parts[1], 10) || 1;
      startYear = parseInt(parts[2], 10) || 2024;
    }

    const inqContract = contratti.find(c => 
      (c.inquilinoId && c.inquilinoId === targetInq.id) || 
      (c.inquilinoNome && c.inquilinoNome.trim().toLowerCase() === targetInq.nome.trim().toLowerCase())
    );

    const targetContract = (contractFilterId && contractFilterId !== 'TUTTI' && contractFilterId !== 'ALL')
      ? contratti.find(c => c.id === contractFilterId || c.contract_id === contractFilterId)
      : inqContract;

    // Determina il giorno di decorrenza ed emissione dal contratto o data inizio (es. 5 da 05/10/2023)
    let cycleDay = 5;
    const startParts = startDateStr.split(/[\/-]/);
    if (startParts.length === 3) {
      cycleDay = parseInt(startParts[0], 10) || 5;
    } else if (targetContract?.giornoScadenzaPagamento) {
      cycleDay = targetContract.giornoScadenzaPagamento;
    }
    const rentDueDay = cycleDay;
    const contractRent = targetContract && targetContract.canoneMensile > 0 ? targetContract.canoneMensile : baseRent;

    const endMonth = endMeseIdx + 1; // 1-12
    const contractRange = { 
      startM: startMonth, 
      startY: startYear, 
      endM: endMonth, 
      endY: endAnno, 
      dueDay: rentDueDay, 
      contractId: targetContract?.id || contractFilterId 
    };
    const items: BatchMeseItem[] = [];

    let curY = startYear;
    let curM = startMonth;

    while (curY < endAnno || (curY === endAnno && curM <= endMonth)) {
      const meseNome = MESI_ITALIANI[curM - 1];

      // Calcolo Data Emissione: sequenza cronologica esatta basata sul giorno di emissione/decorrenza (es. il giorno 5 di ogni mese)
      const daysInCurMonth = new Date(curY, curM, 0).getDate();
      const validStartDay = Math.min(cycleDay, daysInCurMonth);
      const defaultDataEm = `${String(validStartDay).padStart(2, '0')}/${String(curM).padStart(2, '0')}/${curY}`;

      // Calcolo Data Fine del Ciclo Mensile: stessa data nel mese successivo (es. 05/11/2023 per inizio 05/10/2023)
      const nextM = curM === 12 ? 1 : curM + 1;
      const nextY = curM === 12 ? curY + 1 : curY;
      const daysInNextMonth = new Date(nextY, nextM, 0).getDate();
      const validEndDay = Math.min(cycleDay, daysInNextMonth);
      let cycleEndStr = `${String(validEndDay).padStart(2, '0')}/${String(nextM).padStart(2, '0')}/${nextY}`;

      // Se la data di cessazione/termine effettivo cade prima del termine naturale del ciclo mensile, tronca alla cessazione effettiva
      if (batchDataCessazione && batchDataCessazione.trim()) {
        const dEndCess = parseDateFlexible(batchDataCessazione) || parseDateDDMMYYYY(batchDataCessazione);
        const dEndNatural = parseDateFlexible(cycleEndStr);
        if (dEndCess && dEndNatural && dEndCess.getTime() < dEndNatural.getTime()) {
          cycleEndStr = batchDataCessazione.trim();
        }
      }

      // Periodo rigoroso del canone anticipato: Da Data Emissione a Stessa Data del Mese Successivo (es. 05/10/2023 - 05/11/2023)
      const periodoStr = `${defaultDataEm} - ${cycleEndStr}`;

      // Calcolo dinamico del canone per il mese corrente (gestione multi-contratto unificato v4.12)
      const rentData = getTenantRentForMonth(targetInq, curM, curY, contractRent, targetContract?.id || contractFilterId);

      // Stop Canone solo se il ciclo oltrepassa la cessazione/scadenza del contratto
      let isPostCessazione = !rentData.isCovered;
      if (!isPostCessazione) {
        const dStartCycle = parseDateFlexible(defaultDataEm);
        if (batchDataCessazione && batchDataCessazione.trim()) {
          const dCess = parseDateFlexible(batchDataCessazione) || parseDateDDMMYYYY(batchDataCessazione);
          if (dStartCycle && dCess && dStartCycle.getTime() >= dCess.getTime()) {
            isPostCessazione = true;
          }
        } else if (targetInq.dataUscita && targetInq.dataUscita.trim()) {
          const dUscita = parseDateFlexible(targetInq.dataUscita) || parseDateDDMMYYYY(targetInq.dataUscita);
          if (dStartCycle && dUscita && dStartCycle.getTime() >= dUscita.getTime()) {
            isPostCessazione = true;
          }
        }
      }

      // Spese Utenze - imputate rigorosamente UNA SOLA VOLTA per bolletta (ESCLUSIVAMENTE Luce, Acqua, TARI)
      const { total: speseUtenze, count: bolletteCount, detailStr, analytic, matchedList } = computeTenantQuotaExpenses(
        targetInq, 
        targetImm, 
        curM, 
        curY, 
        mode, 
        contractFilterId,
        contractRange
      );

      // Se il periodo è post-cessazione e non ci sono spese imputate all'inquilino, saltiamo il mese (nessuna ricevuta fantasma post-cessazione a 0€)
      if (isPostCessazione && speseUtenze === 0) {
        if (curM === 12) {
          curM = 1;
          curY++;
        } else {
          curM++;
        }
        continue;
      }

      // Canone Contratto: se il mese è coperto da contratto usa il canone effettivo del contratto, se post-cessazione canone = 0.00
      const canone = isPostCessazione ? 0 : contractRent;

      const totMese = Number((canone + speseUtenze).toFixed(2));
      const marca = totMese > 77.47;

      // Verifica se già emessa
      const existing = ricevute.find((r) => 
        ((r.inquilinoId && r.inquilinoId === targetInq.id) || r.inquilinoNome.trim().toLowerCase() === targetInq.nome.trim().toLowerCase()) &&
        matchesImmobile(r.immobile, targetImm) &&
        (
          r.mese.toLowerCase() === periodoStr.toLowerCase() ||
          r.mese.toLowerCase().includes(periodoStr.toLowerCase()) ||
          r.dataEmissione === defaultDataEm ||
          (r.mese.toLowerCase().includes(meseNome.toLowerCase()) && (r.anno === curY || r.mese.includes(String(curY))))
        )
      );

      items.push({
        id: `batch-${contractFilterId || 'all'}-${targetInq.id}-${curY}-${curM}`,
        selected: !existing, // Deseleziona di default se già emessa
        meseNome,
        meseNumero: curM,
        anno: curY,
        periodoStr,
        dataEmissione: defaultDataEm,
        canone,
        speseUtenze,
        bolletteAbbinateCount: bolletteCount,
        bolletteList: (matchedList || []).map(b => ({
          id: b.id,
          tipoUtenza: b.tipoUtenza || b.tipo,
          fornitore: b.fornitore,
          numeroBolletta: b.numeroBolletta,
          periodoDa: b.periodoDa,
          periodoA: b.periodoA,
          dataEmissione: b.dataEmissione,
          importoTotale: b.importoTotale,
          quotaInquilino: b.quotaInquilino || b.quota,
        })),
        dettaglioBolletteStr: detailStr,
        totale: totMese,
        marcaDaBollo: marca,
        giaEmessa: !!existing,
        numeroRicevutaEsistente: existing?.numeroRicevuta,
        analytic,
      });

      // Incrementa mese
      if (curM === 12) {
        curM = 1;
        curY++;
      } else {
        curM++;
      }
    }

    // Aggiunta spese tardive selezionate dall'utente con Canone Zero Tassativo (€ 0.00)
    if (tardiveIds && tardiveIds.length > 0) {
      const tardiveList = getTardiveExpensesForTenant(targetInq, contractFilterId, targetImm);
      tardiveIds.forEach((tId) => {
        const t = tardiveList.find(x => x.id === tId);
        if (t) {
          const pStr = `Conguaglio ${t.tipoUtenza}${t.numeroDocumento ? ` n° ${t.numeroDocumento}` : ''} (${t.dataEmissione})`;
          const annoT = parseInt((t.dataEmissione || '').split(/[\/-]/)[2], 10) || endAnno;
          items.push({
            id: `batch-tardiva-${t.id}`,
            tardiveExpenseId: t.id,
            selected: !t.giaEmessa,
            meseNome: 'Conguaglio Post-Cessazione',
            meseNumero: 0,
            anno: annoT,
            periodoStr: pStr,
            dataEmissione: t.dataEmissione || new Date().toLocaleDateString('it-IT'),
            canone: 0, // CANONE ZERO TASSATIVO (€ 0.00)
            speseUtenze: t.quotaInquilino,
            bolletteAbbinateCount: 1,
            bolletteList: [{
              id: t.id.replace('tardiva-bolletta-', ''),
              tipoUtenza: t.tipoUtenza,
              fornitore: t.fornitore,
              numeroBolletta: t.numeroDocumento,
              periodoDa: t.periodoDa || '',
              periodoA: t.periodoA || '',
              dataEmissione: t.dataEmissione,
              importoTotale: t.importoTotaleSpesa,
              quotaInquilino: t.quotaInquilino,
            }],
            dettaglioBolletteStr: `${t.tipoUtenza} n° ${t.numeroDocumento} ${t.fornitore} (Em. ${t.dataEmissione}): € ${t.quotaInquilino.toFixed(2)}`,
            totale: t.quotaInquilino,
            marcaDaBollo: t.quotaInquilino > 77.47,
            giaEmessa: t.giaEmessa,
            numeroRicevutaEsistente: t.ricevutaEsistenteNumero,
            isPostCessazione: true,
            analytic: t.analytic,
          });
        }
      });
    }

    // Preserva eventuali modifiche manuali dell'utente se presenti (inclusa la data di emissione editata)
    setBatchItems(prevItems => {
      if (prevItems.length === 0 || forceFresh) return items;
      const prevMap = new Map(prevItems.map(p => [p.id, p]));
      return items.map(item => {
        const prev = prevMap.get(item.id);
        if (!prev) return item;
        return {
          ...item,
          selected: prev.selected,
          dataEmissione: prev.dataEmissione || item.dataEmissione,
          canone: item.isPostCessazione ? 0 : (prev.canone !== undefined ? prev.canone : item.canone),
          totale: item.isPostCessazione ? item.speseUtenze : Number(((prev.canone !== undefined ? prev.canone : item.canone) + item.speseUtenze).toFixed(2)),
          marcaDaBollo: (item.isPostCessazione ? item.speseUtenze : ((prev.canone !== undefined ? prev.canone : item.canone) + item.speseUtenze)) > 77.47,
        };
      });
    });
  };

  // Rigenera batch quando cambiano i parametri
  useEffect(() => {
    if (modalMode === 'batch' && batchInquilinoId) {
      generateBatchMonthsList(
        batchInquilinoId, 
        batchDataInizio, 
        batchMeseFineIndex, 
        batchAnnoFine, 
        batchCanoneBase, 
        modalitaImputazione,
        selectedTardiveBatchIds,
        selectedBatchContractId
      );
    }
  }, [modalMode, batchInquilinoId, batchDataInizio, batchDataCessazione, batchMeseFineIndex, batchAnnoFine, batchCanoneBase, modalitaImputazione, selectedTardiveBatchIds, selectedBatchContractId, ricevute, spese, manutenzioni]);

  // Invio Form Ricevuta Singola
  const handleSubmitSingle = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inquilinoNome || !immobile) return;

    const tot = canoneMensile + speseAccessorie;
    const isMarcaDovuta = tot > 77.47;
    const mIdx = MESI_ITALIANI.findIndex(m => m.toLowerCase() === selectedMeseNome.toLowerCase());
    const mNum = mIdx >= 0 ? mIdx + 1 : 1;
    const targetInq = inquilini.find(i => i.id === selectedInquilinoId || i.nome.trim().toLowerCase() === inquilinoNome.trim().toLowerCase());

    let currentPeriodoString = `${selectedMeseNome} ${selectedAnno}`;
    if (isCanoneLockedToZero) {
      currentPeriodoString = `Conguaglio Post-Cessazione (${dataEmissione})`;
    } else {
      const dParts = dataEmissione.split(/[\/-]/);
      if (dParts.length === 3) {
        const d = parseInt(dParts[0], 10) || 5;
        const m = parseInt(dParts[1], 10) || mNum;
        const y = parseInt(dParts[2], 10) || selectedAnno;
        const nextM = m === 12 ? 1 : m + 1;
        const nextY = m === 12 ? y + 1 : y;
        const daysInNextM = new Date(nextY, nextM, 0).getDate();
        const endD = Math.min(d, daysInNextM);
        const cycleEndStr = `${String(endD).padStart(2, '0')}/${String(nextM).padStart(2, '0')}/${nextY}`;
        currentPeriodoString = `${dataEmissione} - ${cycleEndStr}`;
      }
    }

    let singleAnalytic: any = undefined;
    const connectedBillIds: string[] = [];
    if (targetInq) {
      const expRes = computeTenantQuotaExpenses(targetInq, immobile, mNum, selectedAnno, modalitaImputazione, selectedSingleContractId);
      singleAnalytic = expRes.analytic;
      if (expRes.matchedList) {
        expRes.matchedList.forEach(b => {
          if (b.id) connectedBillIds.push(b.id);
        });
      }
      if (selectedTardiveIds && selectedTardiveIds.length > 0) {
        selectedTardiveIds.forEach(tId => connectedBillIds.push(tId.replace('tardiva-bolletta-', '').replace('tardiva-manut-', '')));
      }
      if (connectedBillIds.length > 0 && onMarkSpeseQuietanziate) {
        onMarkSpeseQuietanziate(Array.from(new Set(connectedBillIds)), targetInq.id, targetInq.nome);
      }
    }

    const effCanone = isCanoneLockedToZero ? 0 : Number(canoneMensile);
    const effTot = isCanoneLockedToZero ? Number(speseAccessorie) : Number(tot);

    const payload: RicevutaFitto = {
      id: `ric-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      numeroRicevuta: `RIC-${selectedAnno}-${String(ricevute.length + 1).padStart(3, '0')}`,
      anno: selectedAnno,
      mese: currentPeriodoString,
      immobile,
      inquilinoNome,
      inquilinoId: selectedInquilinoId || targetInq?.id,
      tenant_id: selectedInquilinoId || targetInq?.id,
      contrattoId: selectedSingleContractId || undefined,
      contract_id: selectedSingleContractId || undefined,
      dataEmissione,
      canoneMensile: effCanone,
      speseAccessorie: Number(speseAccessorie),
      totale: effTot,
      marcaDaBollo: effTot > 77.47,
      metodoPagamento,
      stato,
      note,
      speseCollegateIds: Array.from(new Set(connectedBillIds)),
      ...(singleAnalytic || {}),
    };

    onSaveRicevuta(payload);
    setIsModalOpen(false);
  };

  // Invio Emissione in Blocco (Batch)
  const handleExecuteBatchEmission = () => {
    const selectedItems = batchItems.filter(b => b.selected);
    if (selectedItems.length === 0) {
      alert('Seleziona almeno un mese con la spunta [X] per procedere all\'emissione.');
      return;
    }

    const targetInq = inquilini.find(i => i.id === batchInquilinoId);
    if (!targetInq) return;

    const targetImm = batchImmobile || targetInq.immobile || contratti.find(c => c.inquilinoId === targetInq.id || (c.inquilinoNome && c.inquilinoNome.trim().toLowerCase() === targetInq.nome.trim().toLowerCase()))?.immobile || (immobili[0]?.codice || '');

    setIsGeneratingBatch(true);

    const emittedList: RicevutaFitto[] = [];
    const baseCount = batchNumeroPartenza > 0 ? batchNumeroPartenza : (ricevute.length + 1);
    const allInvolvedSpeseIds: string[] = [];

    selectedItems.forEach((item, idx) => {
      const tot = item.canone + item.speseUtenze;
      const progressivo = baseCount + idx;
      const numRicevuta = `RIC-${item.anno}-${String(progressivo).padStart(3, '0')}`;
      const itemSpeseIds: string[] = [];

      if (item.bolletteList && item.bolletteList.length > 0) {
        item.bolletteList.forEach(b => {
          if (b.id) {
            itemSpeseIds.push(b.id);
            allInvolvedSpeseIds.push(b.id);
          }
        });
      }
      if (item.tardiveExpenseId) {
        const rawTId = item.tardiveExpenseId.replace('tardiva-bolletta-', '');
        itemSpeseIds.push(rawTId);
        allInvolvedSpeseIds.push(rawTId);
      }

      const ric: RicevutaFitto = {
        id: `ric-batch-${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 5)}`,
        numeroRicevuta: numRicevuta,
        anno: item.anno,
        mese: item.periodoStr,
        immobile: targetImm,
        inquilinoNome: targetInq.nome,
        inquilinoId: targetInq.id,
        tenant_id: targetInq.id,
        contrattoId: selectedBatchContractId !== 'TUTTI' ? selectedBatchContractId : undefined,
        contract_id: selectedBatchContractId !== 'TUTTI' ? selectedBatchContractId : undefined,
        dataEmissione: item.dataEmissione || new Date().toLocaleDateString('it-IT'),
        canoneMensile: item.canone,
        speseAccessorie: item.speseUtenze,
        totale: tot,
        marcaDaBollo: tot > 77.47,
        metodoPagamento: batchMetodoPagamento,
        stato: 'pagata',
        speseCollegateIds: Array.from(new Set(itemSpeseIds)),
        note: (item.canone === 0)
          ? `Conguaglio utenze relative al periodo di locazione (scaduto il ${batchDataCessazione || targetInq.dataUscita || 'termine'}) - Rif. Bollette: ${item.dettaglioBolletteStr || 'Utenze periodo'}`
          : `Generata in blocco - Abbinamento Utenze: ${item.bolletteAbbinateCount} bollette (${item.dettaglioBolletteStr || 'Nessuna spesa associata'})`,
        ...(item.analytic || {}),
      };

      emittedList.push(ric);
    });

    if (allInvolvedSpeseIds.length > 0 && onMarkSpeseQuietanziate) {
      onMarkSpeseQuietanziate(Array.from(new Set(allInvolvedSpeseIds)), targetInq.id, targetInq.nome);
    }

    if (onSaveMultipleRicevute) {
      onSaveMultipleRicevute(emittedList);
    } else {
      emittedList.forEach(r => onSaveRicevuta(r));
    }

    setSelectedTardiveBatchIds([]);
    setIsGeneratingBatch(false);
    setIsModalOpen(false);
    setBatchNotification(`Emesse con successo ${emittedList.length} ricevute di fitto per ${targetInq.nome}!`);
    setTimeout(() => setBatchNotification(null), 5000);
  };

  // Ordinamento cronologico rigoroso per data emissione, mese e anno (dal più vecchio al più recente)
  const getReceiptSortKey = (ric: RicevutaFitto): number => {
    if (ric.dataEmissione) {
      const p = ric.dataEmissione.split(/[\/-]/);
      if (p.length === 3) {
        const d = parseInt(p[0], 10) || 1;
        const m = parseInt(p[1], 10) || 1;
        const y = parseInt(p[2], 10) || ric.anno || 2024;
        return y * 10000 + m * 100 + d;
      }
    }
    const anno = ric.anno || 2024;
    const lower = (ric.mese || '').toLowerCase();
    const idx = MESI_ITALIANI.findIndex(m => lower.includes(m.toLowerCase()));
    return anno * 10000 + (idx >= 0 ? (idx + 1) * 100 : 100);
  };

  // Helper analitico: estrae e calcola analiticamente Luce, Acqua, Tari, Gas, Manutenzioni
  const getAnalyticalBreakdownForReceipt = (ric: RicevutaFitto) => {
    // 1. Se già presenti campi analitici su ric, usali prioritariamente
    if (
      ric.quotaLuce !== undefined || 
      ric.quotaAcqua !== undefined || 
      ric.quotaTari !== undefined || 
      ric.quotaGas !== undefined || 
      ric.quotaManutenzioni !== undefined
    ) {
      let dataBolletta = '';
      if (ric.note) {
        const match = ric.note.match(/(?:Rif\.\s*Bolletta\s*(?:del)?\s*|del\s*)(\d{2}[\/\-]\d{2}[\/\-]\d{4})/i);
        if (match) dataBolletta = match[1];
      }
      if (!dataBolletta) {
        const allRefs = `${ric.riferimentiLuce || ''} ${ric.riferimentiAcqua || ''} ${ric.riferimentiGas || ''} ${ric.riferimentiTari || ''} ${ric.riferimentiManutenzioni || ''}`;
        const matchRef = allRefs.match(/(\d{2}[\/\-]\d{2}[\/\-]\d{4})/);
        if (matchRef) dataBolletta = matchRef[1];
      }

      return {
        quotaLuce: ric.quotaLuce || 0,
        riferimentiLuce: ric.riferimentiLuce || '',
        quotaAcqua: ric.quotaAcqua || 0,
        riferimentiAcqua: ric.riferimentiAcqua || '',
        quotaTari: ric.quotaTari || 0,
        riferimentiTari: ric.riferimentiTari || '',
        quotaGas: ric.quotaGas || 0,
        riferimentiGas: ric.riferimentiGas || '',
        quotaManutenzioni: ric.quotaManutenzioni || 0,
        riferimentiManutenzioni: ric.riferimentiManutenzioni || '',
        totaleSpese: ric.speseAccessorie || 0,
        firstBollettaDataEm: dataBolletta || ric.dataEmissione,
      };
    }

    // 2. Altrimenti calcola dinamicamente dall'archivio spese con l'algoritmo di abbinamento utenze
    const targetInq = inquilini.find(i => i.nome.trim().toLowerCase() === ric.inquilinoNome.trim().toLowerCase());
    let targetM = 1;
    if (ric.dataEmissione) {
      const dParts = ric.dataEmissione.split(/[\/-]/);
      if (dParts.length === 3) {
        const m = parseInt(dParts[1], 10);
        if (!isNaN(m) && m >= 1 && m <= 12) targetM = m;
      }
    } else {
      const lowerMese = (ric.mese || '').toLowerCase();
      const mIdx = MESI_ITALIANI.findIndex(m => lowerMese.includes(m.toLowerCase()));
      if (mIdx !== -1) {
        targetM = mIdx + 1;
      } else {
        const dParts = ric.mese.split(/[\/-]/);
        if (dParts.length >= 2) {
          const m = parseInt(dParts[1], 10);
          if (!isNaN(m) && m >= 1 && m <= 12) targetM = m;
        }
      }
    }
    const targetY = ric.anno || new Date().getFullYear();

    let qLuce = 0;
    const rLuce: string[] = [];
    let qAcqua = 0;
    const rAcqua: string[] = [];
    let qTari = 0;
    const rTari: string[] = [];
    let qGas = 0;
    const rGas: string[] = [];
    let qManut = 0;
    const rManut: string[] = [];
    let firstDataEm = '';

    if (ric.note) {
      const match = ric.note.match(/(?:Rif\.\s*Bolletta\s*(?:del)?\s*|del\s*)(\d{2}[\/\-]\d{2}[\/\-]\d{4})/i);
      if (match) firstDataEm = match[1];
    }

    if (targetInq) {
      const sortedSpese = [...spese].sort((a, b) => {
        const rawA = a.periodoDa || a.emessa || a.dataEmissione || '01/01/2000';
        const rawB = b.periodoDa || b.emessa || b.dataEmissione || '01/01/2000';
        const timeA = parseDateFlexible(rawA)?.getTime() ?? 0;
        const timeB = parseDateFlexible(rawB)?.getTime() ?? 0;
        return timeA - timeB;
      });

      sortedSpese.forEach(s => {
        if (!matchesImmobile(s.immobile, ric.immobile)) return;
        if (!isBollettaMatchedToMonth(s, targetM, targetY, modalitaImputazione)) return;

        const rip = calcolaRipartizioneBolletta(s, immobili, inquilini);
        const inqDetail = rip.dettagliInquilini.find(d =>
          d.inquilinoNome.trim().toLowerCase() === targetInq.nome.trim().toLowerCase() ||
          (targetInq.id && d.inquilinoId === targetInq.id)
        );

        let q = 0;
        if (inqDetail && inqDetail.quotaInquilino > 0) {
          q = inqDetail.quotaInquilino;
        } else if (s.inquilinoNome && s.inquilinoNome.trim().toLowerCase() === targetInq.nome.trim().toLowerCase()) {
          q = rip.importoInquilino > 0 ? rip.importoInquilino : s.importoTotale;
        } else if (rip.dettagliInquilini.length === 1 && rip.dettagliInquilini[0].inquilinoNome.trim().toLowerCase() === targetInq.nome.trim().toLowerCase()) {
          q = rip.importoInquilino;
        }

        if (q > 0 && targetInq.dataUscita && targetInq.dataUscita.trim()) {
          const outD = parseDateFlexible(targetInq.dataUscita.trim()) || parseDateDDMMYYYY(targetInq.dataUscita.trim());
          if (outD && s.periodoDa) {
            const pDa = parseDateFlexible(s.periodoDa) || parseDateDDMMYYYY(s.periodoDa);
            if (pDa && pDa.getTime() > (outD.getTime() + 15 * 86400000)) {
              const isNamed = s.inquilinoNome && s.inquilinoNome.trim().toLowerCase() === targetInq.nome.trim().toLowerCase();
              if (!isNamed) {
                q = 0;
              }
            }
          }
        }

        if (q > 0) {
          const dataEm = s.emessa || s.dataEmissione || s.periodoA || '';
          if (!firstDataEm && dataEm) firstDataEm = dataEm;

          const refStr = `Fatt. n° ${s.numeroBolletta} ${s.fornitore} (${s.periodoDa} - ${s.periodoA})`;
          const tipo = (s.tipoUtenza || '').toUpperCase();
          if (tipo === 'LUCE') {
            qLuce += q;
            rLuce.push(refStr);
          } else if (tipo === 'ACQUA') {
            qAcqua += q;
            rAcqua.push(refStr);
          } else if (tipo === 'TARI') {
            qTari += q;
            rTari.push(refStr);
          } else if (tipo === 'GAS') {
            qGas += q;
            rGas.push(refStr);
          } else {
            qManut += q;
            rManut.push(refStr);
          }
        }
      });

      if (manutenzioni && manutenzioni.length > 0) {
        manutenzioni.forEach(man => {
          if (!matchesImmobile(man.immobile, ric.immobile)) return;
          if (man.aCaricoDi === 'proprietario') return;
          if (matchesMonthAndYear(man.data, targetM, targetY)) {
            const quota = man.aCaricoDi === 'ripartito' ? Number((man.importo / 2).toFixed(2)) : man.importo;
            if (quota > 0) {
              qManut += quota;
              rManut.push(`Manutenzione ${man.tipoIntervento}: ${man.descrizione} (${man.fornitore || 'Fornitore'}) [€ ${quota.toFixed(2)}]`);
              if (!firstDataEm && man.data) firstDataEm = man.data;
            }
          }
        });
      }
    }

    const sumFound = qLuce + qAcqua + qTari + qGas + qManut;
    if (ric.speseAccessorie > 0 && Math.abs(sumFound - ric.speseAccessorie) > 0.01) {
      if (sumFound === 0) {
        qManut = ric.speseAccessorie;
        rManut.push('Oneri accessori e ripartizione spese mese');
      }
    }

    return {
      quotaLuce: Number(qLuce.toFixed(2)),
      riferimentiLuce: rLuce.join(' • '),
      quotaAcqua: Number(qAcqua.toFixed(2)),
      riferimentiAcqua: rAcqua.join(' • '),
      quotaTari: Number(qTari.toFixed(2)),
      riferimentiTari: rTari.join(' • '),
      quotaGas: Number(qGas.toFixed(2)),
      riferimentiGas: rGas.join(' • '),
      quotaManutenzioni: Number(qManut.toFixed(2)),
      riferimentiManutenzioni: rManut.join(' • '),
      totaleSpese: ric.speseAccessorie,
      firstBollettaDataEm: firstDataEm || ric.dataEmissione,
    };
  };

  // Stampa di una singola ricevuta (2 copie su 1 foglio A4 con linea tratteggiata)
  // RISOLUZIONE CRITICA REQUISITO 1: Stampa esattamente 1 pagina A4 senza fogli fantasma
  const handlePrintSingle = (ric: RicevutaFitto) => {
    setSelectedRicevutePerStampa([ric]);
    document.body.classList.remove('print-fascicolo-mode');
    document.body.classList.add('printing-in-progress', 'print-single-mode');

    const cleanup = () => {
      document.body.classList.remove('printing-in-progress', 'print-single-mode');
      window.removeEventListener('afterprint', cleanup);
    };

    window.addEventListener('afterprint', cleanup);
    setTimeout(() => {
      window.print();
    }, 150);
  };

  // Stampa del fascicolo completo di un inquilino (ogni mese ha 1 foglio A4 con doppia matrice)
  const handlePrintFascicolo = (inqNome: string, receiptsList: RicevutaFitto[]) => {
    const sorted = [...receiptsList].sort((a, b) => getReceiptSortKey(a) - getReceiptSortKey(b));
    setSelectedRicevutePerStampa(sorted);
    document.body.classList.remove('print-single-mode');
    document.body.classList.add('printing-in-progress', 'print-fascicolo-mode');

    const cleanup = () => {
      document.body.classList.remove('printing-in-progress', 'print-fascicolo-mode');
      window.removeEventListener('afterprint', cleanup);
    };

    window.addEventListener('afterprint', cleanup);
    setTimeout(() => {
      window.print();
    }, 150);
  };

  // Stampa dinamica delle sole ricevute selezionate con checkbox (Requisito 1)
  const handlePrintSelectedReceipts = () => {
    const selected = filteredRicevute.filter(r => selectedReceiptIds.has(r.id));
    if (selected.length === 0) return;
    const sorted = [...selected].sort((a, b) => getReceiptSortKey(a) - getReceiptSortKey(b));
    setSelectedRicevutePerStampa(sorted);
    document.body.classList.remove('print-single-mode');
    document.body.classList.add('printing-in-progress', 'print-fascicolo-mode');

    const cleanup = () => {
      document.body.classList.remove('printing-in-progress', 'print-fascicolo-mode');
      window.removeEventListener('afterprint', cleanup);
    };

    window.addEventListener('afterprint', cleanup);
    setTimeout(() => {
      window.print();
    }, 150);
  };

  // Helper per selezionare/deselezionare tutte le ricevute di uno specifico gruppo/contratto
  const isGroupAllSelected = (receiptsList: RicevutaFitto[]) => {
    return receiptsList.length > 0 && receiptsList.every(r => selectedReceiptIds.has(r.id));
  };

  const toggleSelectAllGroup = (receiptsList: RicevutaFitto[]) => {
    setSelectedReceiptIds(prev => {
      const next = new Set(prev);
      const allSelected = receiptsList.length > 0 && receiptsList.every(r => next.has(r.id));
      if (allSelected) {
        receiptsList.forEach(r => next.delete(r.id));
      } else {
        receiptsList.forEach(r => next.add(r.id));
      }
      return next;
    });
  };

  // Filtra ricevute nella vista
  const filteredRicevute = ricevute.filter((ric) => {
    const matchImm = filtroImmobile === 'TUTTI' || matchesImmobile(ric.immobile, filtroImmobile);
    const matchInq = filtroInquilino === 'TUTTI_INQUILINI' || (() => {
      const selInq = inquilini.find(i => i.id === filtroInquilino);
      if (!selInq) return true;
      return ric.inquilinoNome.trim().toLowerCase() === selInq.nome.trim().toLowerCase();
    })();
    const matchTxt = 
      ric.inquilinoNome.toLowerCase().includes(filtroRicerca.toLowerCase()) ||
      ric.numeroRicevuta.toLowerCase().includes(filtroRicerca.toLowerCase()) ||
      ric.mese.toLowerCase().includes(filtroRicerca.toLowerCase());
    return matchImm && matchInq && matchTxt;
  }).sort((a, b) => getReceiptSortKey(a) - getReceiptSortKey(b));

  const isFiltroInquilinoAttivo = filtroInquilino !== 'TUTTI_INQUILINI';
  const selectedInqObj = isFiltroInquilinoAttivo ? inquilini.find(i => i.id === filtroInquilino) : null;

  const allTenantContracts = React.useMemo(() => {
    return getTenantAllContracts(selectedInqObj);
  }, [selectedInqObj, contratti]);

  // Ricevute filtrate per l'inquilino selezionato tenendo conto della vista consolidata o del singolo contratto (v5.71)
  const displayedRicevute = React.useMemo(() => {
    if (!isFiltroInquilinoAttivo || selectedContractFilter === 'ALL') {
      return filteredRicevute;
    }
    const chosenC = contratti.find(c => c.id === selectedContractFilter || c.contract_id === selectedContractFilter);
    if (!chosenC) return filteredRicevute;

    const dStart = parseDateFlexible(chosenC.dataInizio) || parseDateDDMMYYYY(chosenC.dataInizio);
    const endStr = (chosenC.dataFineEffettiva && chosenC.dataFineEffettiva.trim()) || 
                   (chosenC.dataFineIniziale && chosenC.dataFineIniziale.trim());
    const dEnd = endStr ? (parseDateFlexible(endStr) || parseDateDDMMYYYY(endStr)) : null;

    const startVal = dStart ? (dStart.getFullYear() * 12 + dStart.getMonth()) : 0;
    const endVal = dEnd ? (dEnd.getFullYear() * 12 + dEnd.getMonth()) : 999999;

    return filteredRicevute.filter(ric => {
      // 1. Corrispondenza Diretta per ID Contratto (priorità assoluta)
      if (
        (ric.contract_id && (ric.contract_id === chosenC.contract_id || ric.contract_id === chosenC.id)) ||
        (ric.contrattoId && (ric.contrattoId === chosenC.id || ric.contrattoId === chosenC.contract_id))
      ) {
        return true;
      }

      // Se la ricevuta punta esplicitamente ad un altro contratto, non includerla qui
      if (ric.contract_id || ric.contrattoId) {
        return false;
      }

      // 2. Corrispondenza Immobile
      if (ric.immobile && chosenC.immobile && !matchesImmobile(ric.immobile, chosenC.immobile)) {
        return false;
      }

      // 3. Verifica per data/periodo di emissione
      let curVal: number | null = null;
      if (ric.dataEmissione) {
        const dParts = ric.dataEmissione.split(/[\/-]/);
        if (dParts.length === 3) {
          const m = parseInt(dParts[1], 10);
          const y = parseInt(dParts[2], 10) || ric.anno;
          if (!isNaN(m) && !isNaN(y)) {
            curVal = y * 12 + (m - 1);
          }
        }
      }
      if (curVal === null) {
        const mIdx = MESI_ITALIANI.findIndex(m => ric.mese.toLowerCase().includes(m.toLowerCase()));
        const y = ric.anno || new Date().getFullYear();
        if (mIdx >= 0) {
          curVal = y * 12 + mIdx;
        } else {
          const dParts = ric.mese.split(/[\/-]/);
          if (dParts.length >= 2) {
            const m = parseInt(dParts[1], 10);
            if (!isNaN(m)) {
              curVal = y * 12 + (m - 1);
            }
          }
        }
      }
      if (curVal !== null && dStart) {
        // Tollera fino a 3 mesi oltre il termine per conguagli post-locazione
        return curVal >= startVal && curVal <= (endVal + 3);
      }
      return true;
    });
  }, [filteredRicevute, isFiltroInquilinoAttivo, selectedContractFilter, contratti]);

  // Storico Utenze & Conguagli da TAB_SPESE per l'inquilino selezionato (v4.12)
  const tenantAllExpenses = React.useMemo(() => {
    if (!selectedInqObj) return [];
    const list: {
      spesa: SpesaBolletta;
      quotaInquilino: number;
      quietanziata: boolean;
      ricevutaCollegata?: RicevutaFitto;
    }[] = [];

    spese.forEach(s => {
      const rip = calcolaRipartizioneBolletta(s, immobili, inquilini, contratti);
      const inqDetail = rip.dettagliInquilini.find(
        d => d.inquilinoNome.trim().toLowerCase() === selectedInqObj.nome.trim().toLowerCase() ||
             (selectedInqObj.id && d.inquilinoId === selectedInqObj.id)
      );

      let quota = 0;
      if (inqDetail && inqDetail.quotaInquilino > 0) {
        quota = inqDetail.quotaInquilino;
      } else if (s.inquilinoNome && s.inquilinoNome.trim().toLowerCase() === selectedInqObj.nome.trim().toLowerCase()) {
        quota = rip.importoInquilino > 0 ? rip.importoInquilino : s.importoTotale;
      } else if (matchesImmobile(s.immobile, selectedInqObj.immobile)) {
        if (rip.dettagliInquilini.length === 1 && rip.dettagliInquilini[0].inquilinoNome.trim().toLowerCase() === selectedInqObj.nome.trim().toLowerCase()) {
          quota = rip.importoInquilino;
        }
      }

      if (quota > 0) {
        const isQuietanziata = Boolean(
          s.quietanziata && (
            !s.quietanzataInquilini ||
            s.quietanzataInquilini.length === 0 ||
            s.quietanzataInquilini.includes(selectedInqObj.id) ||
            s.quietanzataInquilini.some(x => x.toLowerCase() === selectedInqObj.nome.trim().toLowerCase())
          )
        );

        const linkedRic = ricevute.find(r => 
          ((r.inquilinoId && r.inquilinoId === selectedInqObj.id) || r.inquilinoNome.trim().toLowerCase() === selectedInqObj.nome.trim().toLowerCase()) && (
            (r.speseCollegateIds && r.speseCollegateIds.includes(s.id)) ||
            (r.note && r.note.includes(s.numeroBolletta || s.id))
          )
        );

        list.push({
          spesa: s,
          quotaInquilino: Number(quota.toFixed(2)),
          quietanziata: isQuietanziata || Boolean(linkedRic),
          ricevutaCollegata: linkedRic,
        });
      }
    });

    return list;
  }, [spese, selectedInqObj, immobili, inquilini, contratti, ricevute]);

  // Raggruppamento Archivio in Contenitori / Cartelle dedicate per Inquilino & Contratto (Requisito 1 - v5.71)
  // Mostra TUTTI i contratti dell'inquilino (es. Delvin Falsetta con 4 contratti) e mappa le ricevute in modo accurato
  const contractFolderGroups = React.useMemo(() => {
    const groups: { [key: string]: {
      key: string;
      inq?: Inquilino;
      contratto?: ContrattoFitto;
      immobile: string;
      inquilinoNome: string;
      contractIdDisplay: string;
      statoContratto: string;
      periodoLocazione: string;
      receipts: RicevutaFitto[];
      totaleQuietanzato: number;
    } } = {};

    const receiptsToGroup = isFiltroInquilinoAttivo ? displayedRicevute : filteredRicevute;

    // Se un singolo inquilino è selezionato, pre-popola le cartelle per TUTTI i suoi contratti
    if (isFiltroInquilinoAttivo && selectedInqObj) {
      const inqContracts = contratti.filter(c => 
        (c.inquilinoId && c.inquilinoId === selectedInqObj.id) ||
        (c.inquilinoNome && c.inquilinoNome.trim().toLowerCase() === selectedInqObj.nome.trim().toLowerCase())
      );
      inqContracts.forEach(c => {
        if (selectedContractFilter !== 'ALL' && c.id !== selectedContractFilter && c.contract_id !== selectedContractFilter) {
          return;
        }
        const key = `${c.contract_id || c.id}__${selectedInqObj.nome.trim()}`;
        const isTechId = Boolean((c.contract_id && c.contract_id.startsWith('contratto-')) || (c.id && c.id.startsWith('contratto-')));
        const contractIdDisplay = (!isTechId && c.contract_id) ? c.contract_id : `Contratto Locazione (${c.tipologia || 'Standard'})`;
        const statoContrattoStr = (c.stato ? String(c.stato) : (selectedInqObj.attivo === false || selectedInqObj.dataUscita ? 'cessato' : 'attivo')).toUpperCase();
        const dataInizio = c.dataInizio || selectedInqObj.dataEntrata || '—';
        const dataFine = c.dataFineEffettiva || c.dataFineIniziale || selectedInqObj.dataUscita || (statoContrattoStr === 'ATTIVO' ? 'In corso' : 'Terminato');
        groups[key] = {
          key,
          inq: selectedInqObj,
          contratto: c,
          immobile: c.immobile || selectedInqObj.immobile || 'CASA MIA',
          inquilinoNome: selectedInqObj.nome.trim(),
          contractIdDisplay,
          statoContratto: statoContrattoStr,
          periodoLocazione: `${dataInizio} ➔ ${dataFine}`,
          receipts: [],
          totaleQuietanzato: 0,
        };
      });
    }

    receiptsToGroup.forEach(ric => {
      const name = ric.inquilinoNome.trim();
      const inq = inquilini.find(i => 
        (ric.inquilinoId && i.id === ric.inquilinoId) ||
        i.nome.trim().toLowerCase() === name.toLowerCase()
      );

      // Trova il contratto associato alla ricevuta con corrispondenza intelligente
      let contract = contratti.find(c => 
        (ric.contract_id && (c.contract_id === ric.contract_id || c.id === ric.contract_id)) ||
        (ric.contrattoId && (c.id === ric.contrattoId || c.contract_id === ric.contrattoId))
      );

      // Se non c'è ID esplicito sulla ricevuta, cerca tra i contratti dell'inquilino per data
      if (!contract) {
        const candidateContracts = contratti.filter(c => 
          ((c.inquilinoId && ric.inquilinoId && c.inquilinoId === ric.inquilinoId) ||
           (c.inquilinoNome && c.inquilinoNome.trim().toLowerCase() === name.toLowerCase())) &&
          (!ric.immobile || matchesImmobile(c.immobile, ric.immobile))
        );

        if (candidateContracts.length === 1) {
          contract = candidateContracts[0];
        } else if (candidateContracts.length > 1) {
          let ricVal: number | null = null;
          if (ric.dataEmissione) {
            const dParts = ric.dataEmissione.split(/[\/-]/);
            if (dParts.length === 3) {
              const m = parseInt(dParts[1], 10);
              const y = parseInt(dParts[2], 10) || ric.anno;
              if (!isNaN(m) && !isNaN(y)) ricVal = y * 12 + (m - 1);
            }
          }
          if (ricVal === null) {
            const mIdx = MESI_ITALIANI.findIndex(m => ric.mese.toLowerCase().includes(m.toLowerCase()));
            const y = ric.anno || new Date().getFullYear();
            if (mIdx >= 0) ricVal = y * 12 + mIdx;
          }

          if (ricVal !== null) {
            contract = candidateContracts.find(c => {
              const dStart = parseDateFlexible(c.dataInizio) || parseDateDDMMYYYY(c.dataInizio);
              const endStr = (c.dataFineEffettiva && c.dataFineEffettiva.trim()) || 
                             (c.dataFineIniziale && c.dataFineIniziale.trim());
              const dEnd = endStr ? (parseDateFlexible(endStr) || parseDateDDMMYYYY(endStr)) : null;
              if (dStart) {
                const sVal = dStart.getFullYear() * 12 + dStart.getMonth();
                const eVal = dEnd ? (dEnd.getFullYear() * 12 + dEnd.getMonth() + 2) : 999999;
                return ricVal >= sVal && ricVal <= eVal;
              }
              return false;
            });
          }
          if (!contract) {
            contract = candidateContracts[0];
          }
        }
      }

      const contractKey = contract 
        ? `${contract.contract_id || contract.id}__${name}`
        : `${name}__${ric.immobile || 'IMM'}`;

      if (!groups[contractKey]) {
        const isTechId = Boolean((contract?.contract_id && contract.contract_id.startsWith('contratto-')) || (contract?.id && contract.id.startsWith('contratto-')));
        const contractIdDisplay = (!isTechId && contract?.contract_id) 
          ? contract.contract_id 
          : (contract ? `Contratto Locazione (${contract.tipologia || 'Standard'})` : (ric.contract_id || ric.contrattoId || 'CTR-LOCAZIONE'));
        const statoContrattoStr = (contract?.stato ? String(contract.stato) : (inq?.attivo === false || inq?.dataUscita ? 'cessato' : 'attivo')).toUpperCase();
        const dataInizio = contract?.dataInizio || inq?.dataEntrata || '—';
        const dataFine = contract?.dataFineEffettiva || contract?.dataFineIniziale || inq?.dataUscita || (statoContrattoStr === 'ATTIVO' ? 'In corso' : 'Terminato');

        groups[contractKey] = {
          key: contractKey,
          inq,
          contratto: contract,
          immobile: ric.immobile || contract?.immobile || inq?.immobile || 'CASA MIA',
          inquilinoNome: name,
          contractIdDisplay,
          statoContratto: statoContrattoStr,
          periodoLocazione: `${dataInizio} ➔ ${dataFine}`,
          receipts: [],
          totaleQuietanzato: 0,
        };
      }

      groups[contractKey].receipts.push(ric);
      groups[contractKey].totaleQuietanzato += (ric.totale || 0);
    });

    // Ordina le ricevute di ciascun contratto rigorosamente dal più vecchio al più recente
    Object.keys(groups).forEach(k => {
      groups[k].receipts.sort((a, b) => getReceiptSortKey(a) - getReceiptSortKey(b));
    });

    return groups;
  }, [displayedRicevute, filteredRicevute, isFiltroInquilinoAttivo, selectedInqObj, selectedContractFilter, inquilini, contratti]);


  const tenantGroups = contractFolderGroups;

  const activeBatchTenant = inquilini.find(i => i.id === batchInquilinoId);
  const activeBatchContract = selectedBatchContractId && selectedBatchContractId !== 'TUTTI'
    ? (contratti.find(c => c.id === selectedBatchContractId || c.contract_id === selectedBatchContractId) || null)
    : null;

  // Calcolo Spese Tardive Post-Cessazione (v5.01)
  const singleInqTardive = React.useMemo(() => {
    return selectedInqObj ? getTardiveExpensesForTenant(selectedInqObj, selectedContractFilter !== 'ALL' ? selectedContractFilter : undefined, selectedInqObj.immobile) : [];
  }, [selectedInqObj, selectedContractFilter, spese, manutenzioni, ricevute]);

  const allCessatiWithTardive = React.useMemo(() => {
    return inquilini
      .filter(inq => !inq.attivo || inq.dataUscita)
      .map(inq => ({
        inq,
        tardive: getTardiveExpensesForTenant(inq),
      }))
      .filter(item => item.tardive.length > 0);
  }, [inquilini, spese, manutenzioni, ricevute]);

  // Gestione Selezione Multipla & Cancellazione in Blocco (v4.10.1)
  const handleToggleSelectAll = () => {
    if (selectedReceiptIds.size === filteredRicevute.length && filteredRicevute.length > 0) {
      setSelectedReceiptIds(new Set());
    } else {
      setSelectedReceiptIds(new Set(filteredRicevute.map(r => r.id)));
    }
  };

  const handleToggleSelectReceipt = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setSelectedReceiptIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleConfirmBatchDelete = () => {
    const idsToDelete = Array.from(selectedReceiptIds);
    if (idsToDelete.length === 0) return;

    if (onDeleteMultipleRicevute) {
      onDeleteMultipleRicevute(idsToDelete);
    } else {
      idsToDelete.forEach(id => onDeleteRicevuta(id));
    }
    setSelectedReceiptIds(new Set());
    setIsDeleteBatchModalOpen(false);
  };

  const renderContractFolderGroupsList = (groups: typeof contractFolderGroups) => {
    if (Object.keys(groups).length === 0) {
      return (
        <div className="py-12 text-center text-slate-500 rounded-3xl bg-white/40 dark:bg-slate-900/40 border-2 border-dashed border-slate-300 dark:border-[#334155]">
          <Receipt className="w-8 h-8 mx-auto mb-2 opacity-40" />
          Nessuna ricevuta emessa registrata per questo filtro. Clicca su "Emetti Ricevuta" per creare le quietanze.
        </div>
      );
    }

    const groupKeys = Object.keys(groups);
    const hasMultipleGroups = groupKeys.length > 1;

    return (
      <div className="space-y-6">
        {Object.entries(groups).map(([groupKey, grp]) => {
          // Se ci sono più contratti (es. fascicolo multi-contratto), partono chiusi per non affollare la schermata
          const isCollapsed = collapsedGroups[groupKey] !== undefined 
            ? !!collapsedGroups[groupKey] 
            : hasMultipleGroups;
          const isExpanded = !isCollapsed;
          const allGroupSelected = isGroupAllSelected(grp.receipts);

          return (
            <div 
              key={groupKey} 
              className={`rounded-3xl border-2 transition-all flex flex-col justify-between overflow-hidden ${
                isExpanded
                  ? 'bg-white dark:bg-slate-900 border-cyan-500 shadow-xl shadow-cyan-500/15 dark:shadow-cyan-950/40'
                  : grp.statoContratto === 'ATTIVO'
                  ? 'bg-white/90 dark:bg-slate-900/90 border-emerald-500/40 hover:border-emerald-400 shadow-md shadow-emerald-500/15 dark:shadow-emerald-950/20'
                  : 'bg-white/60 dark:bg-slate-900/60 border-slate-200 dark:border-slate-800 hover:border-slate-700 opacity-90'
              }`}
            >
              {/* Header Card Contratto - Cliccabile come nella scheda Soggiorni */}
              <div 
                className="p-4 sm:p-5 cursor-pointer select-none"
                onClick={() => toggleCollapseGroup(groupKey)}
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`font-mono font-black text-xs px-2.5 py-1 rounded-xl border ${
                      isExpanded
                        ? 'bg-cyan-50 dark:bg-cyan-950 text-cyan-700 dark:text-cyan-300 border-cyan-300 dark:border-cyan-700'
                        : 'bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border-indigo-300 dark:border-indigo-800/50'
                    }`}>
                      {grp.contractIdDisplay}
                    </span>

                    <span className="font-mono font-bold text-[10px] text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-lg border border-slate-300 dark:border-slate-700">
                      {grp.immobile}
                    </span>

                    {grp.statoContratto === 'ATTIVO' ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                        Contratto Attivo
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-300 dark:border-slate-700">
                        <Clock className="w-3 h-3 text-slate-600 dark:text-slate-400" />
                        Cessato / Terminato
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300 flex-shrink-0">
                    <span>{grp.receipts.length} Ricevute</span>
                    {isExpanded ? (
                      <ChevronUp className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                    )}
                  </div>
                </div>

                <h4 className="font-extrabold text-base text-slate-900 dark:text-white truncate">{grp.inquilinoNome}</h4>
                <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                  Unità: <strong className="text-slate-700 dark:text-slate-300">{grp.immobile}</strong> • Periodo Locazione: <strong className="text-slate-700 dark:text-slate-300">{grp.periodoLocazione}</strong>
                </p>

                {/* Dati di Sintesi Orizzontale Fluida (Stile Soggiorni) */}
                <div className="mt-3 text-xs text-slate-700 dark:text-slate-300 font-mono flex items-center justify-between gap-2 flex-wrap py-2 px-3 rounded-xl bg-slate-100/80 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span>
                      Periodo: <strong className="text-slate-900 dark:text-white">{grp.periodoLocazione}</strong>
                    </span>
                    <span className="text-slate-600">•</span>
                    <span>
                      Quietanzato Totale: <strong className="text-emerald-600 dark:text-emerald-400 font-bold">€ {grp.totaleQuietanzato.toFixed(2)}</strong>
                    </span>
                    <span className="text-slate-600">•</span>
                    <span>
                      Ricevute Emesse: <strong className="text-cyan-700 dark:text-cyan-300">{grp.receipts.length}</strong>
                    </span>
                  </div>
                </div>
              </div>

              {/* Barra Azioni Card (Stile Soggiorni) */}
              <div className="px-4 py-3 bg-slate-100/90 dark:bg-slate-950/90 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleCollapseGroup(groupKey);
                  }}
                  className="text-xs font-bold text-cyan-600 dark:text-cyan-400 hover:text-cyan-800 dark:hover:text-cyan-300 flex items-center gap-1 cursor-pointer transition select-none"
                >
                  {isExpanded ? (
                    <>
                      <ChevronUp className="w-3.5 h-3.5" />
                      <span>Comprimi Fascicolo</span>
                    </>
                  ) : (
                    <>
                      <ChevronDown className="w-3.5 h-3.5" />
                      <span>Espandi Fascicolo Completo ({grp.receipts.length} Ricevute)</span>
                    </>
                  )}
                </button>

                <div className="flex items-center gap-2 flex-wrap">
                  {/* Seleziona Tutte */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleSelectAllGroup(grp.receipts);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-850 text-slate-900 dark:text-white border border-slate-300 dark:border-[#334155] hover:border-cyan-400 transition cursor-pointer select-none active:scale-95 shadow-sm"
                    title="Seleziona o deseleziona tutte le ricevute di questo contratto"
                  >
                    {allGroupSelected ? (
                      <CheckSquare className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                    ) : (
                      <Square className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400" />
                    )}
                    <span>{allGroupSelected ? 'Tutte Selezionate ✓' : 'Seleziona Tutte'}</span>
                  </button>

                  {/* Stampa Fascicolo */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handlePrintFascicolo(grp.inquilinoNome, grp.receipts);
                    }}
                    className="px-3 py-1.5 bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-md shadow-violet-500/15 dark:shadow-violet-950/40 border border-violet-400/40 cursor-pointer active:scale-95"
                    title={`Stampa fascicolo completo del contratto (${grp.receipts.length} fogli A4)`}
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>🖨️ Stampa Fascicolo ({grp.receipts.length})</span>
                  </button>
                </div>
              </div>

              {/* DETTAGLIO ESPANSO COMPLETO SUL CONTRATTO (Stile Soggiorni) */}
              {isExpanded && (
                <div className="p-4 sm:p-5 bg-slate-100 dark:bg-slate-950 border-t border-cyan-600/40 space-y-4 animate-in fade-in duration-200">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
                    <div>
                      <h5 className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                        <span>📜 Storico Completo Ricevute: {grp.contractIdDisplay}</span>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-cyan-700 dark:text-cyan-300 border border-slate-300 dark:border-slate-700">
                          {grp.receipts.length} quietanze registrate
                        </span>
                      </h5>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400">
                        {grp.inquilinoNome} • {grp.immobile} • Totale Quietanzato: <strong className="text-emerald-600 dark:text-emerald-400 font-mono">€ {grp.totaleQuietanzato.toFixed(2)}</strong>
                      </p>
                    </div>
                  </div>

                  {grp.receipts.length === 0 ? (
                    <div className="py-6 text-center text-slate-500 text-xs">
                      Nessuna ricevuta registrata per questo contratto.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {grp.receipts.map((ric) => {
                        const breakdown = getAnalyticalBreakdownForReceipt(ric);
                        const isCardExpanded = expandedReceiptIds.has(ric.id);
                        return (
                          <div
                            key={ric.id}
                            onClick={() => toggleExpandReceipt(ric.id)}
                            className={`p-4 rounded-2xl bg-white dark:bg-[#0f172a] border-2 flex flex-col justify-between space-y-3 shadow-lg transition cursor-pointer select-none ${
                              isCardExpanded
                                ? 'border-cyan-400 ring-2 ring-cyan-500/30 bg-white/90 dark:bg-slate-900/90'
                                : 'border-slate-300 dark:border-[#334155] hover:border-[#06b6d4]'
                            }`}
                          >
                            {/* RIGA 1: [Icona] + Mese + [Badge Codice] + [Badge Stato QUIETANZATA] + Chevron Toggle */}
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <div className="p-1.5 rounded-xl bg-emerald-50/90 dark:bg-emerald-950/80 text-emerald-600 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-700/50 flex-shrink-0">
                                  <Receipt className="w-4 h-4" />
                                </div>
                                <h4 className="font-black text-sm text-slate-900 dark:text-white truncate" title={ric.mese}>
                                  {ric.mese}
                                </h4>
                              </div>

                              <div className="flex items-center gap-1.5 flex-shrink-0">
                                <span className="font-mono font-black text-xs text-cyan-700 dark:text-cyan-300 bg-cyan-50/90 dark:bg-cyan-950/80 px-2.5 py-0.5 rounded-lg border-2 border-cyan-300 dark:border-cyan-800/50">
                                  {ric.numeroRicevuta}
                                </span>
                                <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-[#10b981] border-2 border-[#10b981]/50 shadow-[0_0_8px_rgba(16,185,129,0.25)]">
                                  QUIETANZATA
                                </span>
                                <div className="p-1 rounded-lg text-slate-600 dark:text-slate-400 hover:text-cyan-800 dark:hover:text-cyan-300">
                                  {isCardExpanded ? <ChevronUp className="w-4 h-4 text-cyan-600 dark:text-cyan-400" /> : <ChevronDown className="w-4 h-4 text-slate-600 dark:text-slate-400" />}
                                </div>
                              </div>
                            </div>

                            {/* RIGA 2 (Dati Economici / Sintesi Orizzontale Fluida Stile Soggiorni) */}
                            <div className="text-xs text-slate-700 dark:text-slate-300 font-mono flex items-center justify-between gap-2 flex-wrap py-2 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span>
                                  Canone: <strong className="text-slate-900 dark:text-white">€ {ric.canoneMensile.toFixed(2)}</strong>
                                </span>
                                {ric.speseAccessorie > 0 && (
                                  <>
                                    <span className="text-slate-600">•</span>
                                    <span>
                                      Oneri: <strong className="text-amber-700 dark:text-amber-300">€ {ric.speseAccessorie.toFixed(2)}</strong>
                                    </span>
                                  </>
                                )}
                                <span className="text-slate-600">•</span>
                                <span>
                                  Quietanzato: <strong className="text-emerald-700 dark:text-[#10b981] font-bold">€ {ric.totale.toFixed(2)}</strong>
                                </span>
                              </div>
                              <div className="text-[10px] text-slate-600 dark:text-slate-400">
                                Emessa: {ric.dataEmissione}
                              </div>
                            </div>

                            {/* Micro-Badge Neon Utenze Abbinate se presenti */}
                            {(breakdown.quotaAcqua > 0 || breakdown.quotaLuce > 0 || breakdown.quotaGas > 0 || breakdown.quotaTari > 0 || breakdown.quotaManutenzioni > 0) && (
                              <div className="flex items-center gap-1.5 flex-wrap px-1">
                                {breakdown.quotaAcqua > 0 && (
                                  <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-700 dark:text-[#06b6d4] border border-[#06b6d4]/40" title={breakdown.riferimentiAcqua}>
                                    💧 Acqua €{breakdown.quotaAcqua.toFixed(2)}
                                  </span>
                                )}
                                {breakdown.quotaLuce > 0 && (
                                  <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-yellow-500/20 text-amber-600 dark:text-[#eab308] border border-[#eab308]/40" title={breakdown.riferimentiLuce}>
                                    ⚡ Luce €{breakdown.quotaLuce.toFixed(2)}
                                  </span>
                                )}
                                {breakdown.quotaGas > 0 && (
                                  <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-orange-500/20 text-orange-600 dark:text-[#f97316] border border-[#f97316]/40" title={breakdown.riferimentiGas}>
                                    🔥 Gas €{breakdown.quotaGas.toFixed(2)}
                                  </span>
                                )}
                                {breakdown.quotaTari > 0 && (
                                  <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-700 dark:text-[#10b981] border border-[#10b981]/40" title={breakdown.riferimentiTari}>
                                    🗑️ Tari €{breakdown.quotaTari.toFixed(2)}
                                  </span>
                                )}
                                {breakdown.quotaManutenzioni > 0 && (
                                  <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-700 dark:text-purple-300 border border-purple-500/40" title={breakdown.riferimentiManutenzioni}>
                                    🛠️ Manut €{breakdown.quotaManutenzioni.toFixed(2)}
                                  </span>
                                )}
                              </div>
                            )}

                            {/* PANNELLO DETTAGLIO ESPANSO */}
                            {isCardExpanded && (
                              <div className="p-3 rounded-xl bg-slate-100/90 dark:bg-slate-950/90 border border-cyan-500/30 space-y-2 text-xs">
                                <div className="font-bold text-cyan-700 dark:text-cyan-300 text-[11px] flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-1.5">
                                  <span>Dettaglio Analitico Quietanza</span>
                                  <span className="font-mono text-slate-600 dark:text-slate-400">Data Em: {ric.dataEmissione || '—'}</span>
                                </div>

                                <div className="space-y-1 text-[11px] font-mono">
                                  <div className="flex justify-between text-slate-700 dark:text-slate-300">
                                    <span>Quota Canone Base:</span>
                                    <strong className="text-slate-900 dark:text-white">€ {ric.canoneMensile.toFixed(2)}</strong>
                                  </div>
                                  {breakdown.quotaLuce > 0 && (
                                    <div className="flex justify-between text-yellow-700 dark:text-yellow-300">
                                      <span className="truncate pr-2">⚡ Luce ({breakdown.riferimentiLuce || 'Quota'}):</span>
                                      <strong>€ {breakdown.quotaLuce.toFixed(2)}</strong>
                                    </div>
                                  )}
                                  {breakdown.quotaAcqua > 0 && (
                                    <div className="flex justify-between text-cyan-700 dark:text-cyan-300">
                                      <span className="truncate pr-2">💧 Acqua ({breakdown.riferimentiAcqua || 'Quota'}):</span>
                                      <strong>€ {breakdown.quotaAcqua.toFixed(2)}</strong>
                                    </div>
                                  )}
                                  {breakdown.quotaGas > 0 && (
                                    <div className="flex justify-between text-orange-700 dark:text-orange-300">
                                      <span className="truncate pr-2">🔥 Gas ({breakdown.riferimentiGas || 'Quota'}):</span>
                                      <strong>€ {breakdown.quotaGas.toFixed(2)}</strong>
                                    </div>
                                  )}
                                  {breakdown.quotaTari > 0 && (
                                    <div className="flex justify-between text-emerald-700 dark:text-emerald-300">
                                      <span className="truncate pr-2">🗑️ TARI ({breakdown.riferimentiTari || 'Quota'}):</span>
                                      <strong>€ {breakdown.quotaTari.toFixed(2)}</strong>
                                    </div>
                                  )}
                                  {breakdown.quotaManutenzioni > 0 && (
                                    <div className="flex justify-between text-purple-700 dark:text-purple-300">
                                      <span className="truncate pr-2">🛠️ Manutenzioni ({breakdown.riferimentiManutenzioni || 'Quota'}):</span>
                                      <strong>€ {breakdown.quotaManutenzioni.toFixed(2)}</strong>
                                    </div>
                                  )}
                                  <div className="flex justify-between text-slate-900 dark:text-white font-bold pt-1 border-t border-slate-200 dark:border-slate-800">
                                    <span>Totale Pagato:</span>
                                    <span className="text-emerald-600 dark:text-emerald-400 font-bold">€ {ric.totale.toFixed(2)}</span>
                                  </div>
                                </div>

                                <div className="pt-1.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-[10px] text-slate-600 dark:text-slate-400">
                                  <span>Metodo: <strong className="text-slate-800 dark:text-slate-200">{ric.metodoPagamento || 'Bonifico Bancario'}</strong></span>
                                  {ric.marcaDaBollo && (
                                    <span className="text-amber-700 dark:text-amber-300 font-bold">✓ Marca da Bollo €2.00</span>
                                  )}
                                </div>

                                {ric.note && (
                                  <div className="pt-1 text-[10px] text-slate-600 dark:text-slate-400 italic bg-white dark:bg-slate-900 p-2 rounded-lg border border-slate-200 dark:border-slate-800">
                                    Note: {ric.note}
                                  </div>
                                )}
                              </div>
                            )}

                            {/* RIGA 3 (Pulsanti d'Azione su unica linea orizzontale) */}
                            <div 
                              className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                                <input
                                  type="checkbox"
                                  checked={selectedReceiptIds.has(ric.id)}
                                  onChange={(e) => handleToggleSelectReceipt(ric.id, e as any)}
                                  className="w-4 h-4 rounded text-cyan-500 focus:ring-0 bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-[#334155] cursor-pointer"
                                />
                                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 font-mono">Seleziona</span>
                              </label>

                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handlePrintSingle(ric);
                                  }}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-850 text-slate-900 dark:text-white font-bold text-xs border-2 border-slate-300 dark:border-[#334155] hover:border-cyan-400 transition cursor-pointer active:scale-95 shadow-sm"
                                  title="Stampa foglio A4 con matrice bimatrice / PDF"
                                >
                                  <Printer className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                                  <span>🖨️ Stampa A4</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onDeleteRicevuta(ric.id);
                                  }}
                                  className="p-1.5 rounded-xl bg-rose-50/90 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 hover:text-slate-900 dark:hover:text-white border-2 border-rose-300 dark:border-rose-900/60 transition cursor-pointer active:scale-95"
                                  title="Elimina ricevuta"
                                >
                                  <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="space-y-6 w-full max-w-full overflow-x-hidden">
      
      {/* Header Sezione: ARCHIVIO GENERALE RICEVUTE & STAMPA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-violet-600 dark:text-violet-400 flex-shrink-0" />
            <h2 className="text-xs sm:text-base md:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2 line-clamp-2 leading-tight">
              <span>Archivio Generale Ricevute & Stampa PDF</span>
              <InfoButton 
                title="Archivio Ricevute & Stampa"
                text="Punto unico per: Consultazione Storica, STAMPA A4 (2 matrici Inquilino/Proprietario), Download PDF e Gestione Stato Pagamenti."
              />
            </h2>
          </div>
        </div>

        {/* Menu Unico a Tre Puntini (⋮) per Nuove Azioni (Requisito 3) */}
        <div>
          <MenuNuoveAzioni
            label="⋮ Nuove Azioni"
            actions={[
              ...(onNavigateToFitto ? [{
                id: 'nuova-emissione-fitto',
                label: '+ Nuova Emissione (Fitto)',
                description: 'Emetti ricevute da scheda Fitto & Ripartizioni',
                icon: <Receipt className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
                onClick: onNavigateToFitto,
              }] : []),
              {
                id: 'nuova-ricevuta-rapida',
                label: '+ Emetti Ricevuta Qui',
                description: 'Apre modulo rapido di emissione ricevuta',
                icon: <Plus className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />,
                onClick: handleOpenAdd,
              },
              {
                isDivider: true,
                label: '',
                onClick: () => {},
              },
              {
                id: 'esporta-excel-ricevute',
                label: '📥 Esporta Excel (.xlsx)',
                description: 'Scarica lo storico quietanze in Excel',
                icon: <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
                onClick: () => exportStoricoRicevuteExcel(ricevute, 'xlsx'),
              },
            ]}
          />
        </div>
      </div>

      {batchNotification && (
        <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
          <span>{batchNotification}</span>
        </div>
      )}

      {tardiveSuccessMessage && (
        <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-amber-600 dark:text-amber-400 flex-shrink-0" />
            <span>{tardiveSuccessMessage}</span>
          </div>
          <button 
            onClick={() => setTardiveSuccessMessage(null)}
            className="text-amber-600 dark:text-amber-400 hover:text-slate-900 dark:hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 4. BARRA FILTRI PRINCIPALE: FILTRO INQUILINO PRIMARIO + IMMOBILE + SELEZIONE MULTIPLA + RICERCA */}
      <div className="p-4 rounded-3xl bg-slate-100 dark:bg-[#1e293b] border-2 border-slate-300 dark:border-[#334155] flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xl">
        <div className="flex flex-wrap items-center gap-3">
          {/* Selettore Primario Dropdown: Filtra Inquilino / Conduttore */}
          <div className="flex items-center gap-2">
            <User className="w-4 h-4 text-cyan-700 dark:text-[#06b6d4] flex-shrink-0" />
            <span className="text-xs text-slate-900 dark:text-white font-black">Filtra Inquilino:</span>
            <select
              value={filtroInquilino}
              onChange={(e) => setFiltroInquilino(e.target.value)}
              className="bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-750 focus:border-indigo-500 rounded-xl px-3 py-1.5 text-xs text-slate-900 dark:text-white font-bold focus:outline-none"
            >
              <option value="TUTTI_INQUILINI">[ TUTTI GLI INQUILINI (Raggruppati per Conduttore) ]</option>
              {inquilini.map(inq => (
                <option key={inq.id} value={inq.id}>
                  {inq.nome.replace(/\s*\([^)]*\)/g, '').trim()} {inq.attivo ? '• Attivo' : '• Cessato'}
                </option>
              ))}
            </select>
          </div>

          {/* Filtro Secondario: Immobile */}
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-slate-600 dark:text-slate-400 flex-shrink-0" />
            <span className="text-xs text-slate-600 dark:text-slate-400">Immobile:</span>
            <select
              value={filtroImmobile}
              onChange={(e) => setFiltroImmobile(e.target.value)}
              className="bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-800 dark:text-slate-200 font-mono focus:outline-none"
            >
              <option value="TUTTI">TUTTI GLI IMMOBILI</option>
              {immobili.map(imm => (
                <option key={imm.id} value={imm.codice}>{imm.codice}</option>
              ))}
            </select>
          </div>

          {/* CONTROLLI SELEZIONE MULTIPLA (v4.10.1) */}
          {filteredRicevute.length > 0 && (
            <div className="flex items-center gap-2 pl-2 border-l border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={handleToggleSelectAll}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-50 dark:bg-slate-850 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-750 transition cursor-pointer"
                title="Seleziona o deseleziona tutte le ricevute filtrate"
              >
                {selectedReceiptIds.size > 0 && selectedReceiptIds.size === filteredRicevute.length ? (
                  <CheckSquare className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                ) : (
                  <Square className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                )}
                <span>
                  {selectedReceiptIds.size === filteredRicevute.length && filteredRicevute.length > 0 
                    ? 'Deseleziona Tutti' 
                    : `Seleziona Tutti (${filteredRicevute.length})`}
                </span>
              </button>

              {selectedReceiptIds.size > 0 && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handlePrintSelectedReceipts}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-cyan-600 hover:bg-cyan-500 text-white shadow-md shadow-cyan-500/15 dark:shadow-cyan-950/50 transition cursor-pointer active:scale-95 border-2 border-cyan-400/40"
                    title={`Stampa tutte le ${selectedReceiptIds.size} ricevute selezionate (${selectedReceiptIds.size} fogli A4 con matrice)`}
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>🖨️ Stampa Selezionate ({selectedReceiptIds.size} Fogli A4)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsDeleteBatchModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white shadow-md shadow-rose-500/15 dark:shadow-rose-950/50 transition cursor-pointer active:scale-95 border-2 border-rose-400/40"
                    title="Elimina in blocco tutte le ricevute selezionate con ripristino automatico quietanze"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Elimina Selezionate ({selectedReceiptIds.size})</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Cerca & Azione Fascicolo Se Singolo Inquilino */}
        <div className="flex items-center gap-2.5">
          {isFiltroInquilinoAttivo && selectedInqObj && filteredRicevute.length > 0 && (
            <button
              onClick={() => handlePrintFascicolo(selectedInqObj.nome, filteredRicevute)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-bold text-xs shadow-md shadow-violet-500/15 dark:shadow-violet-950/50 transition cursor-pointer active:scale-95"
              title="Stampa l'intero fascicolo dell'inquilino selezionato (2 copie A4 per ciascun mese)"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Stampa Fascicolo Inquilino ({filteredRicevute.length} Mesi)</span>
            </button>
          )}

          <div className="relative w-full sm:w-56">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Cerca mese, N°..."
              value={filtroRicerca}
              onChange={(e) => setFiltroRicerca(e.target.value)}
              className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl pl-8 pr-3 py-1.5 text-slate-900 dark:text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 text-xs"
            />
          </div>
        </div>
      </div>

      {/* CASO 1: SINGOLO INQUILINO SELEZIONATO */}
      {isFiltroInquilinoAttivo && selectedInqObj && (
        <div className="space-y-4">
          {/* Scheda Riepilogo Conduttore */}
          <div className="p-4 rounded-3xl bg-gradient-to-r from-white dark:from-slate-900 via-slate-50 dark:via-slate-850 to-indigo-50/80 dark:to-indigo-950/30 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-lg">
            <div>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border border-indigo-300 dark:border-indigo-800/40">
                {selectedInqObj.immobile}
              </span>
              <h3 className="text-base font-bold text-slate-900 dark:text-white mt-1">
                Fascicolo Ricevute: {selectedInqObj.nome}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Elenco cronologico progressivo dal mese più vecchio al più recente • Totale quietanzato: <strong className="text-emerald-600 dark:text-emerald-400 font-mono">€ {displayedRicevute.reduce((sum, r) => sum + r.totale, 0).toFixed(2)}</strong>
              </p>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-700 dark:text-slate-300 font-semibold">
                {displayedRicevute.length} ricevute emesse
              </span>
              <button
                onClick={() => handlePrintFascicolo(selectedInqObj.nome, displayedRicevute)}
                className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Stampa Fascicolo Completo</span>
              </button>
            </div>
          </div>

          {/* 1. SELETTORE PERIODO/CONTRATTO O VISTA CONSOLIDATA TUTTI I CONTRATTI (v4.12) */}
          <div className="p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-md">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <FileCheck2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span>Vista Contratti:</span>
              </span>
              <button
                type="button"
                onClick={() => setSelectedContractFilter('ALL')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                  selectedContractFilter === 'ALL'
                    ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/15 dark:shadow-indigo-900/40 ring-1 ring-indigo-400'
                    : 'bg-slate-100 dark:bg-slate-950 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-800'
                }`}
              >
                <span>🌐 Vista Consolidata (Tutti i Contratti)</span>
                <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono ${
                  selectedContractFilter === 'ALL'
                    ? 'bg-white/20 text-slate-900 dark:text-white border border-white/30'
                    : 'bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border border-indigo-300 dark:border-indigo-800'
                }`}>
                  {allTenantContracts.length}
                </span>
              </button>
              {allTenantContracts.map(c => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedContractFilter(c.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-medium transition cursor-pointer flex items-center gap-1.5 ${
                    selectedContractFilter === c.id
                      ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/15 dark:shadow-indigo-900/40 font-bold ring-1 ring-indigo-400'
                      : 'bg-slate-100 dark:bg-slate-950 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <span>📜 {c.tipologia} ({c.dataInizio} - {c.dataFineIniziale})</span>
                  <span className={`font-mono font-bold text-[11px] ${
                    selectedContractFilter === c.id ? 'text-emerald-800 dark:text-emerald-200' : 'text-emerald-600 dark:text-emerald-400'
                  }`}>€ {c.canoneMensile.toFixed(2)}</span>
                </button>
              ))}
            </div>

            <span className="text-[11px] text-slate-600 dark:text-slate-400">
              {selectedContractFilter === 'ALL' 
                ? `Mostrando tutte le quietanze dello storico completo (${displayedRicevute.length} ricevute)` 
                : `Filtrato per il periodo del contratto selezionato (${displayedRicevute.length} ricevute)`}
            </span>
          </div>

          {/* TABELLA SUPERIORE SPESE POST-CESSAZIONE / CONGUAGLI RILEVATI (v5.01) */}
          {singleInqTardive.length > 0 && (
            <div className="p-4 rounded-3xl bg-gradient-to-r from-amber-50 dark:from-amber-950/40 via-white dark:via-slate-900 to-amber-50/80 dark:to-amber-950/30 border border-amber-600/50 space-y-3 shadow-lg">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-amber-600/30">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 rounded-lg bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                    <Tag className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-amber-700 dark:text-amber-300 flex items-center gap-2">
                      <span>🏷️ Oneri e Conguagli a Saldo</span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-800 dark:text-amber-200 border border-amber-500/30 font-mono font-bold">
                        {singleInqTardive.length} {singleInqTardive.length === 1 ? 'conguaglio' : 'conguagli'}
                      </span>
                    </h4>
                    <p className="text-[11px] text-amber-800 dark:text-amber-200/80">
                      Bollette emesse dopo la data d'uscita per il contratto selezionato ({selectedContractFilter === 'ALL' ? 'Tutti i contratti' : contratti.find(c => c.id === selectedContractFilter)?.tipologia || 'Contratto attivo'}). Canone Tassativo bloccato a € 0,00.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleEmettiRicevuteTardive(selectedInqObj, singleInqTardive)}
                    className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl transition shadow flex items-center gap-1.5 cursor-pointer active:scale-95"
                    title="Emetti quietanza post-cessazione con Canone Tassativo € 0.00"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Emetti Ricevute Conguaglio (Canone € 0.00)</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-56 overflow-y-auto pr-1">
                {singleInqTardive.map((t) => (
                  <div key={t.id} className="p-3 rounded-2xl bg-slate-100 dark:bg-slate-950 border border-amber-600/30 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-slate-900 dark:text-white truncate text-[11px]">
                          {t.tipoUtenza} n° {t.numeroDocumento} • {t.fornitore}
                        </span>
                      </div>
                      <span className="text-[10px] text-amber-700 dark:text-amber-300/90 font-mono block">
                        Emessa il {t.dataEmissione} • Competenza: {t.periodoStr || 'locazione'}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 flex-shrink-0">
                      <div className="text-right">
                        <strong className="font-mono text-xs block text-emerald-600 dark:text-emerald-400">
                          € {t.quotaInquilino.toFixed(2)}
                        </strong>
                        <span className="text-[9px] font-bold text-amber-700 dark:text-amber-300 bg-amber-50/90 dark:bg-amber-950/80 px-1.5 py-0.5 rounded border border-amber-300 dark:border-amber-800 flex items-center gap-0.5">
                          <Lock className="w-2 h-2" /> Canone € 0.00
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleOpenSingleWithTardiveExpense(selectedInqObj, t)}
                        className="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[10px] rounded-lg transition shadow flex-shrink-0 cursor-pointer"
                        title="Apri modale ricevuta con canone bloccato a € 0.00"
                      >
                        Dettaglio
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Griglia Ricevute Conduttore Riorganizzata in Contenitori / Cartelle Contratto */}
          <div className="pt-2">
            <h4 className="text-sm font-bold text-slate-900 dark:text-white mb-3 flex items-center gap-2">
              <FolderOpen className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
              Cartella Fascicolo Ricevute del Conduttore: {selectedInqObj.nome}
            </h4>
            {renderContractFolderGroupsList(contractFolderGroups)}
          </div>
        </div>
      )}

      {/* CASO 2: TUTTI GLI INQUILINI / ARCHIVIO GENERALE A CONTENITORI PER INQUILINO & CONTRATTO (REQUISITO 1 - v5.31) */}
      {!isFiltroInquilinoAttivo && (
        <div className="space-y-6">
          {renderContractFolderGroupsList(contractFolderGroups)}
        </div>
      )}

      {/* MODALE DI EMISSIONE RICEVUTE: SINGOLA O BATCH */}
      {isModalOpen && (
        <div className="modal-overlay-responsive">
          <div className="modal-container-responsive">
            
            {/* Header Modale */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 flex-shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 rounded-2xl bg-violet-500/20 text-violet-600 dark:text-violet-400 border border-violet-500/30">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                    <span>{modalMode === 'singola' ? 'Emetti Ricevuta di Fitto Singola' : 'Generazione Ricevute in Blocco (Batch)'}</span>
                    <InfoButton 
                      title={modalMode === 'singola' ? 'Ricevuta Singola' : 'Generazione Batch'}
                      text={modalMode === 'singola' 
                        ? 'Calcolo intelligente canone da contratto specifico, imputazione quote utenze e marca da bollo.' 
                        : 'Abbinamento automatico spese utenze e canoni mese per mese con arresto alla cessazione del contratto.'}
                    />
                  </h3>
                </div>
              </div>
              <button 
                onClick={() => setIsModalOpen(false)} 
                className="text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white p-1 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* SELETTORE MODALITÀ: SINGOLA VS GENERAZIONE IN BLOCCO */}
            <div className="grid grid-cols-2 p-1 bg-slate-100 dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 text-xs font-semibold flex-shrink-0 mt-3">
              <button
                type="button"
                onClick={() => setModalMode('singola')}
                className={`py-2 px-3 rounded-xl transition flex items-center justify-center gap-2 ${
                  modalMode === 'singola'
                    ? 'bg-indigo-600 text-white shadow-md'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Singola Ricevuta</span>
              </button>

              <button
                type="button"
                onClick={() => setModalMode('batch')}
                className={`py-2 px-3 rounded-xl transition flex items-center justify-center gap-2 ${
                  modalMode === 'batch'
                    ? 'bg-violet-600 text-white shadow-md'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Generazione in Blocco (Batch)</span>
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto mt-4 pr-1 space-y-4">
              
              {/* 1. CONTENUTO MODALE: EMISSIONE SINGOLA */}
              {modalMode === 'singola' && (
                <form onSubmit={handleSubmitSingle} className="space-y-4 text-xs">
                  <div className="grid-responsive-2col">
                    
                    {/* COLONNA 1: CONDUTTORE, PERIODO & SUGGERIMENTO */}
                    <div className="space-y-4">
                      {/* Selettori Flusso a Cascata Obbligatorio (3 Livelli) - v5.01 */}
                      <div className="p-3 rounded-2xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
                        <div className="flex items-center justify-between pb-1 border-b border-slate-200 dark:border-slate-850">
                          <span className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5 uppercase tracking-wide">
                            <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-pulse"></span>
                            Flusso Selezione a Cascata (3 Livelli)
                          </span>
                        </div>

                        {/* 1. Seleziona Inquilino */}
                        <div>
                          <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1 flex items-center gap-1">
                            <User className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                            1. Seleziona Conduttore / Inquilino *
                          </label>
                          <select
                            value={selectedInquilinoId}
                            onChange={(e) => handleInquilinoChange(e.target.value)}
                            className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-semibold focus:outline-none focus:border-indigo-500"
                            required
                          >
                            <option value="">-- Seleziona Inquilino --</option>
                            {inquilini.map(inq => (
                              <option key={inq.id} value={inq.id}>
                                {inq.nome.replace(/\s*\([^)]*\)/g, '').trim()} {inq.attivo ? '• Attivo' : `• Cessato (${inq.dataUscita || ''})`}
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* 2. Seleziona Immobile & 3. Seleziona Contratto */}
                        {(() => {
                          const targetInq = inquilini.find(i => i.id === selectedInquilinoId || i.nome.trim().toLowerCase() === inquilinoNome.trim().toLowerCase());
                          const availableProps = getPropertiesForTenant(targetInq);
                          const availableContracts = getTenantContractsForProperty(targetInq, immobile);

                          return (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div>
                                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1 flex items-center gap-1">
                                  <Building2 className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                                  2. Seleziona Immobile *
                                </label>
                                <select
                                  value={immobile}
                                  onChange={(e) => handleImmobileChange(e.target.value)}
                                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-indigo-700 dark:text-indigo-300 font-mono font-bold focus:outline-none focus:border-indigo-500"
                                  required
                                >
                                  {availableProps.map(imm => (
                                    <option key={imm.id} value={imm.codice}>{imm.codice} - {imm.nome}</option>
                                  ))}
                                </select>
                              </div>

                              <div>
                                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1 flex items-center gap-1">
                                  <FileCheck2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                  3. Seleziona Contratto (contract_id) *
                                </label>
                                <select
                                  value={selectedSingleContractId}
                                  onChange={(e) => handleSingleContractChange(e.target.value)}
                                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-emerald-700 dark:text-emerald-300 font-mono text-xs focus:outline-none focus:border-emerald-500"
                                >
                                  {availableContracts.length === 0 ? (
                                    <option value="">Nessun contratto per questo immobile</option>
                                  ) : (
                                    availableContracts.map(c => (
                                      <option key={c.id} value={c.id}>
                                        [{c.contract_id || c.id}] {c.tipologia} ({c.dataInizio} - {c.dataFineEffettiva || c.dataFineIniziale}) • € {c.canoneMensile.toFixed(2)}{c.stato === 'cessato' ? ' (CESSATO)' : ''}
                                      </option>
                                    ))
                                  )}
                                </select>
                              </div>
                            </div>
                          );
                        })()}
                      </div>

                {/* Mese / Periodo Canone & Data Emissione */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1 flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
                      Mese / Periodo Canone *
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={selectedMeseNome}
                        onChange={(e) => handleMonthOrYearChange(e.target.value, selectedAnno)}
                        className="bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-semibold focus:outline-none focus:border-indigo-500"
                      >
                        {MESI_ITALIANI.map(m => (
                          <option key={m} value={m}>{m}</option>
                        ))}
                      </select>

                      <input
                        type="number"
                        value={selectedAnno}
                        onChange={(e) => handleMonthOrYearChange(selectedMeseNome, parseInt(e.target.value, 10) || selectedAnno)}
                        className="bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-mono font-semibold focus:outline-none focus:border-indigo-500 text-center"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1 flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
                      Data Emissione Ricevuta (DD/MM/YYYY) *
                    </label>
                    <input
                      type="text"
                      value={dataEmissione}
                      onChange={(e) => setDataEmissione(e.target.value)}
                      className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-mono focus:outline-none focus:border-indigo-500"
                      required
                    />
                  </div>
                </div>

                {/* BOX SUGGERIMENTO INTELLIGENTE APPLICATO */}
                {smartSuggestionInfo && (
                  <div className="p-3.5 rounded-2xl bg-gradient-to-r from-violet-50 dark:from-violet-950/40 to-indigo-50/80 dark:to-indigo-950/40 border border-indigo-300 dark:border-indigo-800/40 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5 text-xs">
                        <Sparkles className="w-4 h-4 text-violet-600 dark:text-violet-400" />
                        Suggerimento Intelligente Applicato (Modificabile)
                      </span>
                      <button
                        type="button"
                        onClick={() => computeSmartSuggestion(selectedInquilinoId || inquilinoNome, immobile, selectedMeseNome, selectedAnno, modalitaImputazione)}
                        className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-100/80 dark:bg-indigo-900/60 hover:bg-indigo-200 dark:hover:bg-indigo-800 px-2.5 py-1 rounded-lg border border-indigo-300 dark:border-indigo-700/50 transition cursor-pointer"
                        title="Forza ricalcolo immediato"
                      >
                        Ricalcola
                      </button>
                    </div>

                    <div className="space-y-1.5 text-slate-700 dark:text-slate-300 text-[11px]">
                      <div className="flex justify-between items-center">
                        <span className="text-slate-600 dark:text-slate-400">
                          • Canone da Contratto ({inquilinoNome || 'Conduttore'} su {smartSuggestionInfo.immobileRiferimento}):
                        </span>
                        <strong className="text-slate-900 dark:text-white font-mono">
                          € {smartSuggestionInfo.canoneContratto.toFixed(2)}
                        </strong>
                      </div>

                      <div className="flex justify-between items-center">
                        <span className="text-slate-600 dark:text-slate-400">
                          • Spese & Utenze abbinate ({smartSuggestionInfo.bolletteAbbinateCount} bollette per {selectedMeseNome}):
                        </span>
                        <strong className="text-slate-900 dark:text-white font-mono">
                          € {smartSuggestionInfo.speseMeseSelezionato.toFixed(2)}
                        </strong>
                      </div>

                      {smartSuggestionInfo.dettaglioBolletteStr && (
                        <div className="p-2 rounded-xl bg-slate-100/70 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 text-[10px] text-indigo-700 dark:text-indigo-300 space-y-0.5 font-mono">
                          <span className="text-slate-600 dark:text-slate-400 block font-sans font-semibold">Dettaglio bollette abbinate:</span>
                          <span className="text-indigo-800 dark:text-indigo-200">{smartSuggestionInfo.dettaglioBolletteStr}</span>
                        </div>
                      )}

                      {smartSuggestionInfo.dataCessazioneRilevata && (
                        <div className="pt-1 border-t border-slate-200 dark:border-slate-800/80 text-[10px] text-amber-700 dark:text-amber-300 flex items-center gap-1">
                          <CalendarCheck className="w-3.5 h-3.5" />
                          <span>Data di Cessazione Contratto: <strong>{smartSuggestionInfo.dataCessazioneRilevata}</strong></span>
                        </div>
                      )}

                      {smartSuggestionInfo.isPostCheckout && (
                        <div className="p-2.5 rounded-xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-600/50 text-[11px] text-amber-800 dark:text-amber-200 space-y-1">
                          <div className="flex items-center gap-1.5 font-bold text-amber-700 dark:text-amber-300">
                            <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 flex-shrink-0" />
                            <span>Locazione terminata il {smartSuggestionInfo.dataCessazioneRilevata} (Post Check-Out)</span>
                          </div>
                          <p className="text-[10px] text-amber-800 dark:text-amber-200/90 leading-tight">
                            Canone contrattuale azzerato a € 0,00. La ricevuta registra esclusivamente la quota di conguaglio per le utenze relative al periodo di locazione.
                          </p>
                        </div>
                      )}
                    </div>

                    {/* SELETTORE MODALITÀ IMPUTAZIONE SPESE DA DATA EMISSIONE (PARTE_1) */}
                    <div className="pt-2 border-t border-slate-200 dark:border-slate-800/80 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-amber-700 dark:text-amber-300 font-semibold flex items-center gap-1">
                          <Flame className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                          Imputazione Spese da Data Emissione Bolletta:
                        </span>
                        <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium">Caricata UNA SOLA VOLTA</span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => handleModalitaImputazioneChange('mese_emissione')}
                          className={`py-1.5 px-2 rounded-xl text-[11px] font-bold transition flex flex-col items-center justify-center cursor-pointer ${
                            modalitaImputazione === 'mese_emissione'
                              ? 'bg-amber-500 text-slate-950 shadow-md ring-2 ring-amber-400'
                              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-850'
                          }`}
                        >
                          <span>📌 In quel Mese</span>
                          <span className="text-[9px] opacity-80">(Stesso mese di emissione)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleModalitaImputazioneChange('mese_successivo')}
                          className={`py-1.5 px-2 rounded-xl text-[11px] font-bold transition flex flex-col items-center justify-center cursor-pointer ${
                            modalitaImputazione === 'mese_successivo'
                              ? 'bg-amber-500 text-slate-950 shadow-md ring-2 ring-amber-400'
                              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-850'
                          }`}
                        >
                          <span>⏩ Nel Mese Successivo</span>
                          <span className="text-[9px] opacity-80">(Mese dopo l'emissione)</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                    </div>

                    {/* COLONNA 2: IMPORTO, SPESE, PAGAMENTO & TOTALE */}
                    <div className="space-y-4">
                      {/* Input Manuali Modificabili */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1 flex items-center justify-between">
                            <span className="flex items-center gap-1">
                              {isCanoneLockedToZero ? <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" /> : <Euro className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />}
                              Canone Mensile (€) *
                            </span>
                            {isCanoneLockedToZero && (
                              <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400 flex items-center gap-0.5">
                                <Lock className="w-2.5 h-2.5" /> Zero Tassativo
                              </span>
                            )}
                          </label>
                          {isCanoneLockedToZero ? (
                            <div className="w-full bg-amber-50/90 dark:bg-amber-950/40 border border-amber-600/60 rounded-xl px-3 py-2 flex items-center justify-between text-amber-700 dark:text-amber-300 font-mono font-bold text-sm">
                              <span>€ 0.00</span>
                              <span className="text-[9px] font-sans font-bold text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950 px-2 py-0.5 rounded border border-amber-300 dark:border-amber-800">
                                🔒 Post-Cessazione
                              </span>
                            </div>
                          ) : (
                            <input
                              type="number"
                              step="0.01"
                              value={canoneMensile}
                              onChange={(e) => setCanoneMensile(parseFloat(e.target.value) || 0)}
                              className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-mono font-bold text-sm focus:outline-none focus:border-indigo-500"
                              required
                            />
                          )}
                          <span className="text-[10px] text-slate-500 mt-0.5 block">
                            {isCanoneLockedToZero 
                              ? 'Blocco tassativo: vietato applicare canone di locazione a conduttori cessati' 
                              : 'Prelevato dal canone specifico del conduttore'}
                          </span>
                        </div>

                        <div>
                          <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                            Spese Utenze / Accessorie Totali (€) *
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            value={speseAccessorie}
                            onChange={(e) => setSpeseAccessorie(parseFloat(e.target.value) || 0)}
                            className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-mono font-bold text-sm focus:outline-none focus:border-indigo-500"
                          />
                          <span className="text-[10px] text-slate-500 mt-0.5 block">
                            Include quota spese mese + eventuali arretrati
                          </span>
                        </div>
                      </div>

                      {/* Selettore Rapido Spese Tardive Rilevate per questo Inquilino (v3.51) */}
                      {(() => {
                        const targetInq = inquilini.find(i => i.id === selectedInquilinoId || i.nome.trim().toLowerCase() === inquilinoNome.trim().toLowerCase());
                        const tardiveList = targetInq ? getTardiveExpensesForTenant(targetInq, selectedSingleContractId, immobile) : [];
                        if (tardiveList.length === 0) return null;
                        return (
                          <div className="p-3 rounded-2xl bg-gradient-to-r from-amber-50 dark:from-amber-950/30 to-slate-50 dark:to-slate-900 border border-amber-600/40 space-y-2">
                            <div className="flex items-center justify-between text-xs">
                              <span className="text-amber-700 dark:text-amber-300 font-bold flex items-center gap-1.5">
                                <Tag className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                                <span>🏷️ Oneri e Conguagli a Saldo ({tardiveList.length})</span>
                              </span>
                              <span className="text-[10px] text-amber-600 dark:text-amber-400 font-mono font-bold flex items-center gap-1">
                                <Lock className="w-2.5 h-2.5" /> Canone Tassativo: € 0.00
                              </span>
                            </div>
                            <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                              {tardiveList.map((t) => (
                                <div key={t.id} className="p-2 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-[11px]">
                                  <div className="min-w-0">
                                    <span className="font-bold text-slate-900 dark:text-white block truncate">
                                      {t.tipoUtenza} n° {t.numeroDocumento} • {t.fornitore}
                                    </span>
                                    <span className="text-[10px] text-slate-600 dark:text-slate-400 block font-mono">
                                      Emessa il {t.dataEmissione} • Quota: <strong className="text-emerald-600 dark:text-emerald-400 font-mono">€ {t.quotaInquilino.toFixed(2)}</strong>
                                    </span>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => handleOpenSingleWithTardiveExpense(targetInq!, t)}
                                    className="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[10px] rounded-lg transition shadow flex-shrink-0 cursor-pointer flex items-center gap-1"
                                  >
                                    <Plus className="w-3 h-3" />
                                    <span>Aggiungi a Ricevuta (€ 0.00)</span>
                                  </button>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })()}

                      {/* Metodo di Pagamento */}
                      <div>
                        <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">Metodo di Pagamento</label>
                        <select
                          value={metodoPagamento}
                          onChange={(e) => setMetodoPagamento(e.target.value as any)}
                          className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                        >
                          <option value="Bonifico Bancario">Bonifico Bancario</option>
                          <option value="Contanti">Contanti</option>
                          <option value="Assegno">Assegno</option>
                          <option value="Altro">Altro</option>
                        </select>
                      </div>

                      {/* Tasto Rapido Conguaglio Tardivo Post Check-Out */}
                      {(() => {
                        const targetInq = inquilini.find(i => i.id === selectedInquilinoId || i.nome.trim().toLowerCase() === inquilinoNome.trim().toLowerCase());
                        if (!targetInq?.dataUscita) return null;
                        return (
                          <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <span className="text-[11px] font-bold text-amber-700 dark:text-amber-300 block truncate">
                                ⚡ Conguaglio Spese Post Check-Out
                              </span>
                              <span className="text-[10px] text-amber-800 dark:text-amber-200/80 block">
                                Uscita il {targetInq.dataUscita} • Azzera canone e compila dicitura
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setCanoneMensile(0);
                                setIsCanoneLockedToZero(true);
                                const refDate = smartSuggestionInfo?.dettaglioBolletteStr?.match(/\d{2}[\/\-]\d{2}[\/\-]\d{4}/)?.[0] || dataEmissione;
                                setNote(`Conguaglio utenze relative al periodo di locazione (scaduto il ${targetInq.dataUscita}) - Rif. Bolletta del ${refDate}`);
                              }}
                              className="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[11px] rounded-lg transition shadow flex-shrink-0 cursor-pointer"
                            >
                              Canone € 0,00
                            </button>
                          </div>
                        );
                      })()}

                      {/* Campo Note & Dicitura Ricevuta */}
                      <div>
                        <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1 text-xs">
                          Note / Dicitura Ufficiale in Stampa
                        </label>
                        <textarea
                          rows={2}
                          value={note}
                          onChange={(e) => setNote(e.target.value)}
                          placeholder="Note ricevuta o causale conguaglio utenze..."
                          className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-1.5 text-slate-900 dark:text-white font-mono text-xs focus:outline-none focus:border-indigo-500"
                        />
                        <span className="text-[10px] text-slate-500 block mt-0.5">
                          Per spese tardive: "Conguaglio utenze relative al periodo di locazione (scaduto il [Data]) - Rif. Bolletta del [DataEmissioni]"
                        </span>
                      </div>

                      {/* Riepilogo Totale */}
                      <div className="p-3.5 rounded-2xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-slate-700 dark:text-slate-300 font-semibold">Totale Ricevuta:</span>
                          <strong className="text-emerald-600 dark:text-emerald-400 font-mono text-base">
                            € {(canoneMensile + speseAccessorie).toFixed(2)}
                          </strong>
                        </div>

                        {(canoneMensile + speseAccessorie) > 77.47 && (
                          <div className="flex items-center gap-1.5 text-[11px] text-amber-600 dark:text-amber-400 font-medium pt-1 border-t border-slate-200 dark:border-slate-850">
                            <ShieldCheck className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 flex-shrink-0" />
                            <span>Marca da bollo obbligatoria (€ 2,00 oltre la soglia di € 77,47)</span>
                          </div>
                        )}
                      </div>
                    </div>

                  </div>

                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2 flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => setIsModalOpen(false)}
                      className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl font-medium transition cursor-pointer"
                    >
                      Annulla
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl shadow-md shadow-indigo-600/30 active:scale-95 transition cursor-pointer"
                    >
                      Emetti Ricevuta
                    </button>
                  </div>
                </form>
              )}

            {/* 2. CONTENUTO MODALE: GENERAZIONE IN BLOCCO BATCH (RISOLUZIONE PARTE_2) */}
            {modalMode === 'batch' && (
              <div className="space-y-4 text-xs">
                
                {/* Parametri di Generazione Batch */}
                <div className="p-4 rounded-2xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3.5">
                  {/* FLUSSO A CASCATA OBBLIGATORIO A 3 LIVELLI: INQUILINO -> IMMOBILE -> CONTRATTO (v5.01) */}
                  <div className="p-3.5 rounded-2xl bg-indigo-50/90 dark:bg-indigo-950/30 border border-indigo-300 dark:border-indigo-800/60 space-y-3 shadow-inner">
                    <div className="flex items-center justify-between pb-1 border-b border-indigo-300 dark:border-indigo-800/40">
                      <span className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5 uppercase tracking-wide">
                        <span className="w-2 h-2 rounded-full bg-indigo-500 animate-pulse"></span>
                        Flusso Selezione a Cascata Batch (3 Livelli Obbligatori)
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      {/* Livello 1: Inquilino */}
                      <div>
                        <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1 flex items-center gap-1 text-xs">
                          <User className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                          <span>1. Seleziona Inquilino *</span>
                        </label>
                        <select
                          value={batchInquilinoId}
                          onChange={(e) => handleBatchTenantSelect(e.target.value)}
                          className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-2 text-slate-900 dark:text-white font-semibold focus:outline-none focus:border-indigo-500 text-xs"
                          required
                        >
                          {inquilini.map(inq => (
                            <option key={inq.id} value={inq.id}>
                              {inq.nome.replace(/\s*\([^)]*\)/g, '').trim()} {inq.attivo ? '• Attivo' : `• Cessato (${inq.dataUscita || ''})`}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Livello 2: Immobile */}
                      {(() => {
                        const batchProps = getPropertiesForTenant(activeBatchTenant);
                        return (
                          <div>
                            <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1 flex items-center gap-1 text-xs">
                              <Building2 className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
                              <span>2. Seleziona Immobile *</span>
                            </label>
                            <select
                              value={batchImmobile}
                              onChange={(e) => handleBatchPropertySelect(e.target.value)}
                              className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-2 text-indigo-700 dark:text-indigo-300 font-mono font-bold focus:outline-none focus:border-violet-500 text-xs"
                              required
                            >
                              {batchProps.map(imm => (
                                <option key={imm.id} value={imm.codice}>
                                  {imm.codice} - {imm.nome}
                                </option>
                              ))}
                            </select>
                          </div>
                        );
                      })()}

                      {/* Livello 3: Contratto (contract_id) */}
                      {(() => {
                        const batchContracts = getTenantContractsForProperty(activeBatchTenant, batchImmobile);
                        return (
                          <div>
                            <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1 flex items-center gap-1 text-xs">
                              <FileCheck2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                              <span>3. Seleziona Contratto (contract_id) *</span>
                            </label>
                            <select
                              value={selectedBatchContractId}
                              onChange={(e) => handleBatchContractSelect(e.target.value)}
                              className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-2 text-emerald-700 dark:text-emerald-300 font-mono text-xs focus:outline-none focus:border-emerald-500"
                            >
                              {batchContracts.length === 0 ? (
                                <option value="TUTTI">Nessun contratto specifico trovato</option>
                              ) : (
                                <>
                                  {batchContracts.length > 1 && (
                                    <option value="TUTTI">
                                      🌐 Vista Consolidata ({batchContracts.length} Contratti su {batchImmobile})
                                    </option>
                                  )}
                                  {batchContracts.map(c => (
                                    <option key={c.id} value={c.id}>
                                      [{c.contract_id || c.id}] 📜 {c.tipologia} ({c.dataInizio} - {c.dataFineEffettiva || c.dataFineIniziale}) • € {c.canoneMensile.toFixed(2)}{c.stato === 'cessato' ? ' • CESSATO' : ''}
                                    </option>
                                  ))}
                                </>
                              )}
                            </select>
                          </div>
                        );
                      })()}
                    </div>
                  </div>

                  {/* PARAMETRI CANONE & DATE DEL CONTRATTO SELEZIONATO */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {/* Canone Mensile da Applicare */}
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-slate-700 dark:text-slate-300 font-semibold flex items-center gap-1">
                          <Euro className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                          <span>Canone Mensile (€) *</span>
                        </label>
                        {batchCanoneBase !== batchCanoneOriginale && (
                          <button
                            type="button"
                            onClick={() => handleBatchCanoneBaseChange(batchCanoneOriginale)}
                            className="text-[10px] text-violet-700 dark:text-violet-300 hover:text-slate-900 dark:hover:text-white flex items-center gap-0.5 underline cursor-pointer"
                            title="Ripristina il canone del contratto"
                          >
                            <RotateCcw className="w-2.5 h-2.5" />
                            <span>Ripristina</span>
                          </button>
                        )}
                      </div>
                      <input
                        type="number"
                        step="0.01"
                        value={batchCanoneBase}
                        onChange={(e) => handleBatchCanoneBaseChange(parseFloat(e.target.value) || 0)}
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-2 text-slate-900 dark:text-white font-mono font-bold text-xs focus:outline-none focus:border-violet-500"
                        title="Modifica il canone mensile per tutte le righe del batch"
                      />
                      <span className="text-[10px] text-indigo-700 dark:text-indigo-300/80 mt-1 block truncate">
                        {batchCanoneFonte ? `Fonte: ${batchCanoneFonte}` : 'Canone prelevato da contratto'}
                      </span>
                    </div>

                    {/* Data Inizio con Datepicker */}
                    <div>
                      <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1 flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
                        <span>Data Inizio (DD/MM/YYYY) *</span>
                      </label>
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          placeholder="01/01/2024"
                          value={batchDataInizio}
                          onChange={(e) => setBatchDataInizio(e.target.value)}
                          className="flex-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-2 text-slate-900 dark:text-white font-mono text-xs focus:outline-none focus:border-violet-500"
                        />
                        <input
                          type="date"
                          value={toInputDateFormat(batchDataInizio)}
                          onChange={(e) => setBatchDataInizio(fromInputDateFormat(e.target.value))}
                          className="w-8 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-1 py-1 text-slate-700 dark:text-slate-300 cursor-pointer"
                          title="Seleziona data inizio dal calendario"
                        />
                      </div>
                      <span className="text-[10px] text-slate-500 mt-1 block">
                        Decorrenza locazione
                      </span>
                    </div>

                    {/* Data Cessazione / Scadenza con Datepicker */}
                    <div>
                      <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1 flex items-center gap-1">
                        <CalendarCheck className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                        <span>Data Cessazione (DD/MM/YYYY) *</span>
                      </label>
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          placeholder="31/12/2024"
                          value={batchDataCessazione}
                          onChange={(e) => handleBatchDataCessazioneChange(e.target.value)}
                          className="flex-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-2 text-slate-900 dark:text-white font-mono text-xs focus:outline-none focus:border-violet-500"
                        />
                        <input
                          type="date"
                          value={toInputDateFormat(batchDataCessazione)}
                          onChange={(e) => handleBatchDataCessazioneChange(fromInputDateFormat(e.target.value))}
                          className="w-8 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-1 py-1 text-slate-700 dark:text-slate-300 cursor-pointer"
                          title="Seleziona data cessazione dal calendario"
                        />
                      </div>
                      <span className="text-[10px] text-amber-700 dark:text-amber-300/80 mt-1 block truncate">
                        {batchSuggestedReason || 'Termine calcolo batch'}
                      </span>
                    </div>
                  </div>

                  {/* RIGA 2: Sincronizzazione Mese & Anno Fine + Metodo Pagamento */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-slate-850/70">
                    <div className="flex items-center gap-2">
                      <span className="text-slate-600 dark:text-slate-400 font-semibold whitespace-nowrap text-[11px]">
                        Fino a (Mese & Anno):
                      </span>
                      <div className="grid grid-cols-2 gap-1.5 flex-1">
                        <select
                          value={batchMeseFineIndex}
                          onChange={(e) => handleBatchMeseAnnoFineChange(parseInt(e.target.value, 10), batchAnnoFine)}
                          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-2 py-1.5 text-slate-900 dark:text-white focus:outline-none text-[11px]"
                        >
                          {MESI_ITALIANI.map((m, idx) => (
                            <option key={m} value={idx}>{m}</option>
                          ))}
                        </select>
                        <input
                          type="number"
                          value={batchAnnoFine}
                          onChange={(e) => handleBatchMeseAnnoFineChange(batchMeseFineIndex, parseInt(e.target.value, 10) || 2024)}
                          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-2 py-1.5 text-slate-900 dark:text-white font-mono text-center focus:outline-none text-[11px]"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3 text-[11px]">
                      <div className="flex items-center gap-1.5">
                        <span className="text-slate-700 dark:text-slate-300 font-semibold whitespace-nowrap flex items-center gap-1">
                          <span>🔢 N° Partenza:</span>
                        </span>
                        <input
                          type="number"
                          min={1}
                          value={batchNumeroPartenza}
                          onChange={(e) => setBatchNumeroPartenza(parseInt(e.target.value, 10) || 1)}
                          className="w-20 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-750 focus:border-violet-500 rounded-xl px-2 py-1.5 text-slate-900 dark:text-white font-mono text-center text-[11px] font-bold focus:outline-none"
                          title="Numero di partenza della ricevuta con incremento automatico dei numeri successivi"
                        />
                      </div>

                      <div className="flex items-center gap-1.5">
                        <span className="text-slate-600 dark:text-slate-400 font-semibold whitespace-nowrap">
                          Metodo Pagamento:
                        </span>
                        <select
                          value={batchMetodoPagamento}
                          onChange={(e) => setBatchMetodoPagamento(e.target.value as any)}
                          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-1.5 text-slate-900 dark:text-white text-[11px] focus:outline-none"
                        >
                          <option value="Bonifico Bancario">Bonifico Bancario</option>
                          <option value="Contanti">Contanti</option>
                          <option value="Assegno">Assegno</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* BANNER SUGGERIMENTO DATA DI CESSAZIONE INTERATTIVO (v5.01) */}
                  <div className="p-3 rounded-2xl bg-gradient-to-r from-violet-50 dark:from-violet-950/30 via-white dark:via-slate-900 to-indigo-50/80 dark:to-indigo-950/30 border border-violet-300 dark:border-violet-800/40 space-y-2 text-[11px]">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-violet-700 dark:text-violet-300 font-bold">
                        <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                        <span>Suggerimento Data di Cessazione & Termine Ricevute:</span>
                      </div>
                      <span className="text-[10px] text-slate-600 dark:text-slate-400 hidden sm:inline">
                        1-Click per applicare le date esatte del contratto selezionato
                      </span>
                    </div>

                    {/* Chips con suggerimenti rapidi e reattivi dal contract_id */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {/* 1. Termine Effettivo da Contratto (se presente) */}
                      {activeBatchContract?.dataFineEffettiva && (
                        <button
                          type="button"
                          onClick={() => handleApplyPresetEndDate(activeBatchContract.dataFineEffettiva!.trim(), `Termine Effettivo Contratto (${activeBatchContract.dataFineEffettiva!.trim()})`)}
                          className={`px-2.5 py-1 rounded-lg border font-mono font-bold text-[11px] transition cursor-pointer flex items-center gap-1 ${
                            batchDataCessazione === activeBatchContract.dataFineEffettiva.trim()
                              ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-500 shadow-sm'
                              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-750 hover:bg-slate-200 dark:hover:bg-slate-800'
                          }`}
                        >
                          <span>🎯 Termine Effettivo:</span>
                          <span className="text-slate-900 dark:text-white">{activeBatchContract.dataFineEffettiva}</span>
                        </button>
                      )}

                      {/* 2. Scadenza Contratto Registrata del contract_id */}
                      {activeBatchContract?.dataFineIniziale && (
                        <button
                          type="button"
                          onClick={() => handleApplyPresetEndDate(activeBatchContract.dataFineIniziale.trim(), `Scadenza Contratto (${activeBatchContract.dataFineIniziale.trim()})`)}
                          className={`px-2.5 py-1 rounded-lg border font-mono font-bold text-[11px] transition cursor-pointer flex items-center gap-1 ${
                            batchDataCessazione === activeBatchContract.dataFineIniziale.trim()
                              ? 'bg-violet-500/20 text-violet-700 dark:text-violet-300 border-violet-500 shadow-sm'
                              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-750 hover:bg-slate-200 dark:hover:bg-slate-800'
                          }`}
                        >
                          <span>📜 Scadenza Contratto:</span>
                          <span className="text-slate-900 dark:text-white">{activeBatchContract.dataFineIniziale}</span>
                        </button>
                      )}

                      {/* 3. Data Uscita Inquilino (SOLO se coerente e NON anteriore al contratto selezionato) */}
                      {(() => {
                        if (!activeBatchTenant?.dataUscita) return null;
                        if (activeBatchContract) {
                          if (
                            activeBatchTenant.dataUscita.trim() === activeBatchContract.dataFineEffettiva?.trim() ||
                            activeBatchTenant.dataUscita.trim() === activeBatchContract.dataFineIniziale?.trim()
                          ) {
                            return null;
                          }
                          if (activeBatchContract.dataInizio) {
                            const parseDMY = (dStr: string) => {
                              const p = dStr.trim().split(/[\/-]/);
                              if (p.length === 3) return new Date(parseInt(p[2], 10), parseInt(p[1], 10) - 1, parseInt(p[0], 10)).getTime();
                              return 0;
                            };
                            const exitTime = parseDMY(activeBatchTenant.dataUscita);
                            const startTime = parseDMY(activeBatchContract.dataInizio);
                            if (exitTime > 0 && startTime > 0 && exitTime <= startTime) {
                              return null; // Scarta date obsolete di vecchi contratti precedenti
                            }
                          }
                        }
                        return (
                          <button
                            type="button"
                            onClick={() => handleApplyPresetEndDate(activeBatchTenant.dataUscita!.trim(), `Data di Cessazione Inquilino (${activeBatchTenant.dataUscita!.trim()})`)}
                            className={`px-2.5 py-1 rounded-lg border font-mono font-bold text-[11px] transition cursor-pointer flex items-center gap-1 ${
                              batchDataCessazione === activeBatchTenant.dataUscita.trim()
                                ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-500 shadow-sm'
                                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-750 hover:bg-slate-200 dark:hover:bg-slate-800'
                            }`}
                          >
                            <span>👤 Cessazione Inquilino:</span>
                            <span className="text-slate-900 dark:text-white">{activeBatchTenant.dataUscita}</span>
                          </button>
                        );
                      })()}

                      {/* 4. Fine Anno di Inizio Decorrenza */}
                      {(() => {
                        const parts = (activeBatchContract?.dataInizio || batchDataInizio).split('/');
                        const sYear = parts.length === 3 ? parseInt(parts[2], 10) || 2024 : 2024;
                        const fineAnnoStr = `31/12/${sYear}`;
                        return (
                          <button
                            type="button"
                            onClick={() => handleApplyPresetEndDate(fineAnnoStr, `Fine anno decorrenza (31/12/${sYear})`)}
                            className={`px-2.5 py-1 rounded-lg border font-mono text-[11px] transition cursor-pointer flex items-center gap-1 ${
                              batchDataCessazione === fineAnnoStr
                                ? 'bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border-indigo-500 font-bold'
                                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-300 dark:border-slate-750 hover:bg-slate-200 dark:hover:bg-slate-800'
                            }`}
                          >
                            <span>📅 Fine Anno {sYear}</span>
                          </button>
                        );
                      })()}

                      {/* 5. Mese Corrente */}
                      {(() => {
                        const now = new Date();
                        const curM = now.getMonth();
                        const curY = now.getFullYear();
                        const lastDay = new Date(curY, curM + 1, 0).getDate();
                        const curStr = `${String(lastDay).padStart(2, '0')}/${String(curM + 1).padStart(2, '0')}/${curY}`;
                        return (
                          <button
                            type="button"
                            onClick={() => handleApplyPresetEndDate(curStr, `Mese Corrente (${MESI_ITALIANI[curM]} ${curY})`)}
                            className={`px-2.5 py-1 rounded-lg border font-mono text-[11px] transition cursor-pointer flex items-center gap-1 ${
                              batchDataCessazione === curStr
                                ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500 font-bold'
                                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-300 dark:border-slate-750 hover:bg-slate-200 dark:hover:bg-slate-800'
                            }`}
                          >
                            <span>🗓️ Ad Oggi ({MESI_ITALIANI[curM]} {curY})</span>
                          </button>
                        );
                      })()}

                      {/* 5. Preset 6 Mesi */}
                      {(() => {
                        const parts = batchDataInizio.split('/');
                        if (parts.length === 3) {
                          const sM = parseInt(parts[1], 10) || 1;
                          const sY = parseInt(parts[2], 10) || 2024;
                          const totM = sM - 1 + 6;
                          const tY = sY + Math.floor(totM / 12);
                          const tM = (totM % 12);
                          const lastD = new Date(tY, tM + 1, 0).getDate();
                          const str6 = `${String(lastD).padStart(2, '0')}/${String(tM + 1).padStart(2, '0')}/${tY}`;
                          return (
                            <button
                              type="button"
                              onClick={() => handleApplyPresetEndDate(str6, '+6 Mesi da inizio')}
                              className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white text-[10px]"
                            >
                              +6 Mesi
                            </button>
                          );
                        }
                        return null;
                      })()}

                      {/* 6. Preset 12 Mesi */}
                      {(() => {
                        const parts = batchDataInizio.split('/');
                        if (parts.length === 3) {
                          const sM = parseInt(parts[1], 10) || 1;
                          const sY = parseInt(parts[2], 10) || 2024;
                          const totM = sM - 1 + 12;
                          const tY = sY + Math.floor(totM / 12);
                          const tM = (totM % 12);
                          const lastD = new Date(tY, tM + 1, 0).getDate();
                          const str12 = `${String(lastD).padStart(2, '0')}/${String(tM + 1).padStart(2, '0')}/${tY}`;
                          return (
                            <button
                              type="button"
                              onClick={() => handleApplyPresetEndDate(str12, '+12 Mesi da inizio')}
                              className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white text-[10px]"
                            >
                              +12 Mesi
                            </button>
                          );
                        }
                        return null;
                      })()}
                    </div>
                  </div>
                </div>

                {/* RIGA SELETTORE MODALITÀ IMPUTAZIONE BATCH DA DATA EMISSIONE (PARTE_1) */}
                <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5 text-xs">
                  <div className="flex items-center gap-1.5 text-amber-700 dark:text-amber-300 font-bold">
                    <Flame className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>🔥 Imputazione Bollette per Data Emissione:</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleModalitaImputazioneChange('mese_emissione')}
                      className={`px-3 py-1.5 rounded-xl font-bold transition flex items-center gap-1.5 cursor-pointer text-xs ${
                        modalitaImputazione === 'mese_emissione'
                          ? 'bg-amber-500 text-slate-950 font-black shadow-md ring-2 ring-amber-400'
                          : 'bg-slate-100 dark:bg-slate-950 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <span>📌 In quel Mese (Emissione)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleModalitaImputazioneChange('mese_successivo')}
                      className={`px-3 py-1.5 rounded-xl font-bold transition flex items-center gap-1.5 cursor-pointer text-xs ${
                        modalitaImputazione === 'mese_successivo'
                          ? 'bg-amber-500 text-slate-950 font-black shadow-md ring-2 ring-amber-400'
                          : 'bg-slate-100 dark:bg-slate-950 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <span>⏩ Nel Mese Successivo</span>
                    </button>
                    
                    <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold ml-1 hidden lg:inline">
                      (Sempre e solo 1 volta per bolletta)
                    </span>
                  </div>
                </div>

                {/* 🏷️ SELEZIONE MANUALE SPESE POST-CESSAZIONE NEL MODAL BATCH (v5.01) */}
                {(() => {
                  if (!activeBatchTenant) return null;
                  const cessation = getTenantCessationDate(activeBatchTenant, selectedBatchContractId);
                  const tardiveList = getTardiveExpensesForTenant(activeBatchTenant, selectedBatchContractId, batchImmobile);

                  return (
                    <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-50 dark:from-amber-950/30 via-white dark:via-slate-900 to-amber-50/80 dark:to-amber-950/20 border border-amber-500/50 space-y-3 shadow-lg">
                      {/* Header Sezione */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-amber-600/30">
                        <div className="flex items-center gap-2">
                          <div className="p-1.5 rounded-lg bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                            <Tag className="w-4 h-4" />
                          </div>
                          <div>
                            <h4 className="font-bold text-amber-700 dark:text-amber-300 text-xs flex items-center gap-2">
                              <span>🏷️ Oneri e Conguagli a Saldo</span>
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-800 dark:text-amber-200 border border-amber-500/30 font-mono font-bold">
                                {tardiveList.length} {tardiveList.length === 1 ? 'onere rilevato' : 'oneri rilevati'}
                              </span>
                            </h4>
                            <p className="text-[10px] text-amber-800 dark:text-amber-200/80">
                              {tardiveList.length > 0 
                                ? `Bollette di competenza del contratto emesse dopo la data di cessazione (${cessation?.dateStr || activeBatchTenant.dataUscita || 'cessazione'}). Aggiungile alla ricevuta come Oneri e Conguagli a Saldo con Canone Tassativo € 0,00.`
                                : `Rilevamento automatico attivo per il contratto selezionato [${activeBatchContract?.contract_id || activeBatchContract?.id || selectedBatchContractId}]. Nessun onere o conguaglio a saldo non quietanzato con emissione successiva al termine della locazione (${cessation?.dateStr || activeBatchTenant.dataUscita || 'in corso'}).`
                              }
                            </p>
                          </div>
                        </div>

                        {/* Bottoni Azione Rapida */}
                        {tardiveList.length > 0 && (
                          <div className="flex items-center gap-2 flex-wrap">
                            <button
                              type="button"
                              onClick={() => handleAddAllTardiveToBatch(tardiveList)}
                              className="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[11px] rounded-lg transition shadow flex items-center gap-1 cursor-pointer"
                              title="Aggiungi tutte le spese tardive nella tabella dei mesi batch sottostante con Canone € 0.00"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Aggiungi Tutte in Griglia</span>
                            </button>

                            {selectedTardiveBatchIds.length > 0 && (
                              <button
                                type="button"
                                onClick={handleRemoveAllTardiveFromBatch}
                                className="px-2 py-1 bg-white dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-300 dark:border-slate-700 font-medium text-[10px] rounded-lg transition cursor-pointer"
                              >
                                Rimuovi Tutte
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Tabella di Selezione Interattiva (se presenti) */}
                      {tardiveList.length > 0 ? (
                        <div className="border border-amber-600/30 rounded-xl overflow-hidden max-h-52 overflow-y-auto scrollbar-thin scrollbar-thumb-amber-600/50 bg-slate-100/80 dark:bg-slate-950/80">
                          <table className="w-full text-left text-xs border-collapse">
                            <thead className="bg-amber-50/90 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-b border-amber-300 dark:border-amber-700/30 text-[10px] uppercase font-bold sticky top-0 z-10">
                              <tr>
                                <th className="py-2 px-3 text-center w-10">Sel.</th>
                                <th className="py-2 px-3">Categoria & Fornitore</th>
                                <th className="py-2 px-3">Data Emissione</th>
                                <th className="py-2 px-3">Periodo di Competenza</th>
                                <th className="py-2 px-3 text-right">Quota Conduttore</th>
                                <th className="py-2 px-3 text-center">Canone Applicato</th>
                                <th className="py-2 px-3 text-center">Azione</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200 dark:divide-slate-800/60 text-[11px]">
                              {tardiveList.map((t) => {
                                const isAdded = selectedTardiveBatchIds.includes(t.id);
                                const getCategoryIcon = () => {
                                  const up = (t.tipoUtenza || '').toUpperCase();
                                  if (up === 'LUCE') return '⚡';
                                  if (up === 'ACQUA') return '💧';
                                  if (up === 'GAS') return '🔥';
                                  if (up === 'TARI') return '🗑️';
                                  return '🛠️';
                                };

                                return (
                                  <tr
                                    key={t.id}
                                    className={`transition-colors ${
                                      isAdded 
                                        ? 'bg-amber-50/90 dark:bg-amber-950/30 hover:bg-amber-100 dark:hover:bg-amber-950/40' 
                                        : 'hover:bg-slate-100/50 dark:hover:bg-slate-900/50'
                                    }`}
                                  >
                                    <td className="py-2 px-3 text-center">
                                      <input
                                        type="checkbox"
                                        checked={isAdded}
                                        onChange={() => handleToggleTardiveInBatch(t)}
                                        className="rounded border-amber-600/50 bg-white dark:bg-slate-900 text-amber-500 focus:ring-0 cursor-pointer"
                                      />
                                    </td>
                                    <td className="py-2 px-3 font-semibold text-slate-900 dark:text-white">
                                      <div className="flex items-center gap-1.5">
                                        <span className="text-sm">{getCategoryIcon()}</span>
                                        <div>
                                          <span className="text-slate-900 dark:text-white block font-bold leading-tight">
                                            {t.tipoUtenza} n° {t.numeroDocumento}
                                          </span>
                                          <span className="text-[10px] text-slate-600 dark:text-slate-400 font-normal">
                                            {t.fornitore}
                                          </span>
                                        </div>
                                      </div>
                                    </td>
                                    <td className="py-2 px-3 whitespace-nowrap">
                                      <span className="font-mono text-amber-700 dark:text-amber-300 font-semibold">{t.dataEmissione}</span>
                                      <span className="ml-1 text-[9px] px-1 py-0.2 rounded bg-amber-500/20 text-amber-800 dark:text-amber-200 border border-amber-500/30">
                                        Post-Uscita
                                      </span>
                                    </td>
                                    <td className="py-2 px-3 text-slate-700 dark:text-slate-300 font-mono text-[10px]">
                                      {t.periodoStr || 'Periodo locazione'}
                                    </td>
                                    <td className="py-2 px-3 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                                      € {t.quotaInquilino.toFixed(2)}
                                    </td>
                                    <td className="py-2 px-3 text-center whitespace-nowrap">
                                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-amber-50/90 dark:bg-amber-950/80 text-amber-700 dark:text-amber-300 border border-amber-600/50 font-mono">
                                        <Lock className="w-2.5 h-2.5" />
                                        € 0.00 (Zero Tassativo)
                                      </span>
                                    </td>
                                    <td className="py-2 px-3 text-center whitespace-nowrap">
                                      <button
                                        type="button"
                                        onClick={() => handleToggleTardiveInBatch(t)}
                                        className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition flex items-center gap-1 cursor-pointer mx-auto ${
                                          isAdded
                                            ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm'
                                            : 'bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-sm'
                                        }`}
                                      >
                                        {isAdded ? (
                                          <>
                                            <Check className="w-3 h-3" />
                                            <span>In Griglia</span>
                                          </>
                                        ) : (
                                          <>
                                            <Plus className="w-3 h-3" />
                                            <span>Aggiungi a Ricevuta</span>
                                          </>
                                        )}
                                      </button>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <div className="p-3 bg-slate-100/60 dark:bg-slate-950/60 rounded-xl border border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-400 flex items-center justify-between">
                          <span>Nessun onere o conguaglio a saldo rilevato per questo contratto. Se presenti nel sistema con emissione posteriore alla cessazione, compariranno qui.</span>
                          <span className="text-[10px] font-mono text-amber-600 dark:text-amber-400/80 font-bold hidden sm:inline">Isolamento contract_id attivo</span>
                        </div>
                      )}

                      {/* Badge riepilogo selezione tardive */}
                      {selectedTardiveBatchIds.length > 0 && (
                        <div className="flex items-center justify-between text-[11px] text-amber-700 dark:text-amber-300 px-2.5 py-1.5 rounded-xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-600/30">
                          <span className="flex items-center gap-1.5 font-medium">
                            <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 flex-shrink-0" />
                            <span>
                              <strong>{selectedTardiveBatchIds.length}</strong> {selectedTardiveBatchIds.length === 1 ? 'onere/conguaglio a saldo aggiunto' : 'oneri/conguagli a saldo aggiunti'} alla griglia sottostante con <strong>Canone € 0,00</strong>.
                            </span>
                          </span>
                          <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-mono font-bold">
                            Totale Conguagli: € {tardiveList.filter(t => selectedTardiveBatchIds.includes(t.id)).reduce((s, t) => s + t.quotaInquilino, 0).toFixed(2)}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Tabella dei Mesi con caselle di spunta [X], Data Emissione Editabile, Canone Modificabile e Abbinamento Utenze */}
                {(() => {
                  const displayedBatchItems = batchItems.filter(item => {
                    if (batchFilterMode === 'DA_EMETTERE') return !item.giaEmessa;
                    if (batchFilterMode === 'STORICO') return item.giaEmessa;
                    return true;
                  });

                  return (
                    <div className="space-y-2">
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 text-xs">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                            <Layers className="w-4 h-4 text-violet-600 dark:text-violet-400" />
                            <span>📋 Mesi Calcolati con Abbinamento Utenze:</span>
                          </span>

                          {/* Selettore Filtri Avanzati Ricevute: Tutte, Da Registrare / Emettere, Lo Storico (Punto 4) */}
                          <div className="inline-flex items-center p-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-750 rounded-xl gap-1">
                            <button
                              type="button"
                              onClick={() => setBatchFilterMode('TUTTE')}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer flex items-center gap-1 ${
                                batchFilterMode === 'TUTTE'
                                  ? 'bg-violet-600 text-white shadow-sm'
                                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                              }`}
                            >
                              <span>🌐 Tutte ({batchItems.length})</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setBatchFilterMode('DA_EMETTERE')}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer flex items-center gap-1 ${
                                batchFilterMode === 'DA_EMETTERE'
                                  ? 'bg-amber-500 text-slate-950 font-black shadow-sm'
                                  : 'text-amber-600 dark:text-amber-400/90 hover:text-amber-800 dark:hover:text-amber-300'
                              }`}
                            >
                              <span>⏳ Da Registrare / Emettere ({batchItems.filter(b => !b.giaEmessa).length})</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setBatchFilterMode('STORICO')}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer flex items-center gap-1 ${
                                batchFilterMode === 'STORICO'
                                  ? 'bg-emerald-600 text-white font-bold shadow-sm'
                                  : 'text-emerald-600 dark:text-emerald-400/90 hover:text-emerald-800 dark:hover:text-emerald-300'
                              }`}
                            >
                              <span>📜 Lo Storico ({batchItems.filter(b => b.giaEmessa).length})</span>
                            </button>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              const targetIds = new Set(displayedBatchItems.map(d => d.id));
                              setBatchItems(prev => prev.map(item => targetIds.has(item.id) ? { ...item, selected: true } : item));
                            }}
                            className="text-[10px] text-indigo-700 dark:text-indigo-300 hover:text-slate-900 dark:hover:text-white underline font-semibold"
                          >
                            Seleziona Tutti
                          </button>
                          <span className="text-slate-600">|</span>
                          <button
                            type="button"
                            onClick={() => {
                              const targetIds = new Set(displayedBatchItems.filter(d => !d.giaEmessa).map(d => d.id));
                              setBatchItems(prev => prev.map(item => targetIds.has(item.id) ? { ...item, selected: true } : item));
                            }}
                            className="text-[10px] text-violet-700 dark:text-violet-300 hover:text-slate-900 dark:hover:text-white underline font-semibold"
                          >
                            Solo Non Emessi
                          </button>
                          <span className="text-slate-600">|</span>
                          <button
                            type="button"
                            onClick={() => {
                              const targetIds = new Set(displayedBatchItems.map(d => d.id));
                              setBatchItems(prev => prev.map(item => targetIds.has(item.id) ? { ...item, selected: false } : item));
                            }}
                            className="text-[10px] text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white underline"
                          >
                            Deseleziona
                          </button>
                        </div>
                      </div>

                      <div className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden max-h-64 overflow-y-auto scrollbar-thin scrollbar-thumb-slate-300 dark:scrollbar-thumb-slate-700 bg-slate-100 dark:bg-slate-950">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead className="bg-white dark:bg-slate-900 sticky top-0 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800 text-[11px] z-10">
                            <tr>
                              <th className="py-2.5 px-3 text-center w-8">Sel.</th>
                              <th className="py-2.5 px-3">Mese / Periodo</th>
                              <th className="py-2.5 px-3">📅 Data Emissione</th>
                              <th className="py-2.5 px-3 text-right">Canone Mese (€)</th>
                              <th className="py-2.5 px-3 text-right">Spese Utenze (€)</th>
                              <th className="py-2.5 px-3">🧾 Bollette Abbinate</th>
                              <th className="py-2.5 px-3 text-right text-emerald-600 dark:text-emerald-400">Totale Ricevuta (€)</th>
                              <th className="py-2.5 px-3 text-center">Stato / Azione</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200 dark:divide-slate-850 text-[11px]">
                            {displayedBatchItems.length === 0 ? (
                              <tr>
                                <td colSpan={8} className="py-8 text-center text-slate-500">
                                  {batchItems.length === 0
                                    ? 'Nessun mese generabile con i parametri selezionati. Controlla le date di inizio e fine.'
                                    : `Nessun mese trovato per il filtro "${batchFilterMode === 'DA_EMETTERE' ? 'Da Registrare / Emettere' : 'Lo Storico'}".`}
                                </td>
                              </tr>
                            ) : (
                              displayedBatchItems.map((item) => {
                                const idx = batchItems.findIndex(b => b.id === item.id);
                                return (
                            <tr 
                              key={item.id} 
                              className={`transition-colors ${
                                item.isPostCessazione
                                  ? item.selected
                                    ? 'bg-amber-50/90 dark:bg-amber-950/25 hover:bg-amber-100 dark:hover:bg-amber-950/35 border-l-4 border-amber-500'
                                    : 'bg-amber-50/90 dark:bg-amber-950/10 hover:bg-amber-100 dark:hover:bg-amber-950/20 border-l-4 border-amber-500/40 opacity-70'
                                  : item.selected 
                                    ? 'bg-violet-50/90 dark:bg-violet-950/20 hover:bg-violet-100 dark:hover:bg-violet-950/30' 
                                    : 'hover:bg-slate-100/60 dark:hover:bg-slate-900/60 opacity-60'
                              }`}
                            >
                              <td className="py-2 px-3 text-center">
                                <input
                                  type="checkbox"
                                  checked={item.selected}
                                  onChange={(e) => {
                                    const val = e.target.checked;
                                    setBatchItems(prev => {
                                      const next = [...prev];
                                      next[idx] = { ...next[idx], selected: val };
                                      return next;
                                    });
                                  }}
                                  className="rounded border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-violet-600 focus:ring-0 cursor-pointer"
                                />
                              </td>
                              <td className="py-2 px-3 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                                <span>{item.periodoStr}</span>
                                {item.isPostCessazione && (
                                  <span className="ml-1.5 text-[9px] font-bold px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/40">
                                    Oneri e Conguagli a Saldo
                                  </span>
                                )}
                              </td>

                              {/* Data Emissione Editabile con Default da giornoScadenzaPagamento */}
                              <td className="py-2 px-3 whitespace-nowrap">
                                <div className="flex items-center gap-1">
                                  <input
                                    type="text"
                                    value={item.dataEmissione || ''}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setBatchItems(prev => {
                                        const next = [...prev];
                                        next[idx] = { ...next[idx], dataEmissione: val };
                                        return next;
                                      });
                                    }}
                                    placeholder="DD/MM/YYYY"
                                    className="w-24 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-750 focus:border-violet-500 rounded px-1.5 py-0.5 font-mono text-slate-900 dark:text-white text-[11px]"
                                    title="Data di emissione della ricevuta (default da Giorno Scadenza Mese del contratto)"
                                  />
                                  <input
                                    type="date"
                                    value={toInputDateFormat(item.dataEmissione)}
                                    onChange={(e) => {
                                      const val = fromInputDateFormat(e.target.value);
                                      setBatchItems(prev => {
                                        const next = [...prev];
                                        next[idx] = { ...next[idx], dataEmissione: val };
                                        return next;
                                      });
                                    }}
                                    className="w-6 h-6 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded p-0 text-slate-700 dark:text-slate-300 cursor-pointer"
                                    title="Seleziona data emissione dal calendario"
                                  />
                                </div>
                              </td>

                              {/* Canone Modificabile per singola riga (o Bloccato a € 0.00 se post-cessazione) */}
                              <td className="py-2 px-3 text-right">
                                {item.isPostCessazione ? (
                                  <div className="flex items-center justify-end gap-1 text-amber-600 dark:text-amber-400 font-mono text-[11px] font-bold" title="Canone zero tassativo per Oneri e Conguagli a Saldo">
                                    <Lock className="w-3 h-3" />
                                    <span>€ 0.00</span>
                                  </div>
                                ) : (
                                  <input
                                    type="number"
                                    step="0.01"
                                    value={item.canone}
                                    onChange={(e) => {
                                      const newCan = parseFloat(e.target.value) || 0;
                                      setBatchItems(prev => {
                                        const next = [...prev];
                                        const newTot = Number((newCan + next[idx].speseUtenze).toFixed(2));
                                        next[idx] = { 
                                          ...next[idx], 
                                          canone: newCan, 
                                          totale: newTot, 
                                          marcaDaBollo: newTot > 77.47 
                                        };
                                        return next;
                                      });
                                    }}
                                    className="w-20 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-750 focus:border-violet-500 rounded px-1.5 py-0.5 text-right font-mono text-slate-900 dark:text-white text-[11px]"
                                  />
                                )}
                              </td>

                              <td className="py-2 px-3 text-right font-mono text-slate-700 dark:text-slate-300">
                                € {item.speseUtenze.toFixed(2)}
                              </td>

                              <td className="py-2 px-3 text-slate-700 dark:text-slate-300">
                                {item.bolletteAbbinateCount > 0 ? (
                                  <div className="flex flex-col gap-1 max-w-[320px]">
                                    <div className="flex flex-wrap items-center gap-1">
                                      {(item.bolletteList || []).map((b, bIdx) => (
                                        <span
                                          key={bIdx}
                                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-mono bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sky-700 dark:text-sky-300 shadow-sm"
                                          title={`${b.fornitore} (${b.periodoDa || ''} - ${b.periodoA || ''})`}
                                        >
                                          Bolletta n° {b.numeroBolletta || 'S/N'} ({(b.tipoUtenza || '').toUpperCase()}) - € {b.quotaInquilino.toFixed(2)}
                                        </span>
                                      ))}
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => setViewingBolletteModalItem({
                                        item,
                                        inquilinoNome: activeBatchTenant?.nome || 'Conduttore',
                                        immobile: activeBatchTenant?.immobile || 'Immobile',
                                      })}
                                      className="inline-flex items-center gap-1 text-[10px] text-sky-600 dark:text-sky-400 hover:text-sky-800 dark:hover:text-sky-300 transition cursor-pointer self-start underline underline-offset-2"
                                      title="Apri dettaglio analitico delle bollette incluse"
                                    >
                                      <Receipt className="w-3 h-3 text-sky-600 dark:text-sky-400 flex-shrink-0" />
                                      <span>Dettaglio {item.bolletteAbbinateCount} {item.bolletteAbbinateCount === 1 ? 'bolletta' : 'bollette'}</span>
                                      <ExternalLink className="w-2.5 h-2.5 opacity-70" />
                                    </button>
                                  </div>
                                ) : (
                                  <span className="text-slate-600 text-xs italic">Nessuna</span>
                                )}
                              </td>

                              <td className="py-2 px-3 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">
                                € {item.totale.toFixed(2)}
                              </td>

                              <td className="py-2 px-3 text-center whitespace-nowrap">
                                <div className="flex items-center justify-center gap-1.5">
                                  {item.giaEmessa ? (
                                    <span className="inline-block text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30" title={`Già emessa: ${item.numeroRicevutaEsistente}`}>
                                      Emessa ({item.numeroRicevutaEsistente})
                                    </span>
                                  ) : (
                                    <span className="inline-block text-[9px] font-bold px-1.5 py-0.5 rounded bg-violet-500/20 text-violet-700 dark:text-violet-300 border border-violet-500/30">
                                      Da Emettere
                                    </span>
                                  )}
                                  {item.id.startsWith('batch-tardiva-') && (
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveSingleTardiveFromBatch(item.id.replace('batch-tardiva-', ''))}
                                      className="p-1 hover:text-rose-400 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900 rounded-md transition cursor-pointer"
                                      title="Rimuovi questo conguaglio dalla griglia"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })()}

                {/* Riepilogo Ricevute Selezionate e Gran Totale */}
                {(() => {
                  const sel = batchItems.filter(b => b.selected);
                  const totCanoni = sel.reduce((sum, b) => sum + b.canone, 0);
                  const totSpese = sel.reduce((sum, b) => sum + b.speseUtenze, 0);
                  const granTot = totCanoni + totSpese;

                  return (
                    <div className="p-3.5 rounded-2xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                      <div className="grid grid-cols-3 gap-2 text-center text-xs">
                        <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                          <span className="text-slate-600 dark:text-slate-400 text-[10px] block">Mesi Selezionati</span>
                          <strong className="text-slate-900 dark:text-white text-sm">{sel.length} su {batchItems.length}</strong>
                        </div>
                        <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                          <span className="text-slate-600 dark:text-slate-400 text-[10px] block">Totale Canoni</span>
                          <strong className="text-indigo-700 dark:text-indigo-300 font-mono text-sm">€ {totCanoni.toFixed(2)}</strong>
                        </div>
                        <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                          <span className="text-slate-600 dark:text-slate-400 text-[10px] block">📊 Totale Spese Utenze (€)</span>
                          <strong className="text-amber-700 dark:text-amber-300 font-mono text-sm">€ {totSpese.toFixed(2)}</strong>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-1 border-t border-slate-200 dark:border-slate-850 text-xs">
                        <span className="text-slate-700 dark:text-slate-300 font-semibold">Gran Totale Ricevute Selezionate:</span>
                        <strong className="text-emerald-600 dark:text-emerald-400 font-mono text-base font-bold">
                          € {granTot.toFixed(2)}
                        </strong>
                      </div>
                    </div>
                  );
                })()}

                {/* Pulsanti Azione Batch */}
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl font-medium transition"
                  >
                    Annulla
                  </button>

                  <button
                    type="button"
                    disabled={isGeneratingBatch || batchItems.filter(b => b.selected).length === 0}
                    onClick={handleExecuteBatchEmission}
                    className="px-5 py-2 bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white font-bold rounded-xl shadow-lg shadow-violet-500/15 dark:shadow-violet-950/50 active:scale-95 transition disabled:opacity-50 flex items-center gap-1.5"
                  >
                    <CheckSquare className="w-4 h-4" />
                    <span>
                      {isGeneratingBatch 
                        ? 'Emissione in corso...' 
                        : `Genera ed Emetti Tutte le Ricevute Selezionate (${batchItems.filter(b => b.selected).length})`}
                    </span>
                  </button>
                </div>

              </div>
            )}

            </div>
          </div>
        </div>
      )}

      {/* MODAL DETTAGLIO ANALITICO BOLLETTE ABBINATE (TAP/CLICK MOBILE-FRIENDLY v4.08) */}
      {viewingBolletteModalItem && (
        <div className="modal-overlay-responsive" style={{ zIndex: 9999 }}>
          <div className="modal-container-responsive max-w-2xl">
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 flex-shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 rounded-2xl bg-sky-500/20 text-sky-600 dark:text-sky-400 border border-sky-500/30">
                  <Receipt className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                    <span>Bollette & Utenze Abbinate</span>
                    <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-sky-50 dark:bg-sky-950 text-sky-700 dark:text-sky-300 border border-sky-300 dark:border-sky-800/40">
                      {viewingBolletteModalItem.item.periodoStr}
                    </span>
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    Conduttore: <strong className="text-slate-800 dark:text-slate-200">{viewingBolletteModalItem.inquilinoNome}</strong> • Immobile: <strong className="text-slate-800 dark:text-slate-200">{viewingBolletteModalItem.immobile}</strong>
                  </p>
                </div>
              </div>
              <button 
                type="button"
                onClick={() => setViewingBolletteModalItem(null)} 
                className="text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white p-1.5 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800 transition cursor-pointer"
                title="Chiudi"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="modal-body-scrollable space-y-4 py-3">
              {(!viewingBolletteModalItem.item.bolletteList || viewingBolletteModalItem.item.bolletteList.length === 0) ? (
                <div className="py-8 text-center text-slate-500">
                  Nessun dettaglio bolletta disponibile per questo mese.
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wider px-1">
                    Elenco Analitico Spese Incluse ({viewingBolletteModalItem.item.bolletteList.length})
                  </div>

                  {/* Desktop Table View */}
                  <div className="hidden sm:block overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-100/60 dark:bg-slate-950/60">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-white/90 dark:bg-slate-900/90 text-slate-600 dark:text-slate-400 text-[11px] border-b border-slate-200 dark:border-slate-800">
                        <tr>
                          <th className="py-2.5 px-3">Utenza</th>
                          <th className="py-2.5 px-3">Fornitore & N° Doc</th>
                          <th className="py-2.5 px-3">Periodo / Emissione</th>
                          <th className="py-2.5 px-3 text-right">Tot. Bolletta</th>
                          <th className="py-2.5 px-3 text-right text-emerald-600 dark:text-emerald-400 font-bold">Quota Inquilino</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-850">
                        {viewingBolletteModalItem.item.bolletteList.map((b, bIdx) => {
                          const tipo = (b.tipoUtenza || '').toUpperCase();
                          const icon = tipo === 'LUCE' ? '⚡' : tipo === 'ACQUA' ? '💧' : tipo === 'GAS' ? '🔥' : tipo === 'TARI' ? '🗑️' : '🧾';
                          return (
                            <tr key={`${b.id || bIdx}`} className="hover:bg-slate-100/50 dark:hover:bg-slate-900/50 transition">
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                <span className="inline-flex items-center gap-1 font-bold text-slate-800 dark:text-slate-200">
                                  <span>{icon}</span>
                                  <span>{b.tipoUtenza}</span>
                                </span>
                              </td>
                              <td className="py-2.5 px-3">
                                <div className="font-semibold text-slate-900 dark:text-white">{b.fornitore || 'Fornitore'}</div>
                                <div className="text-[11px] text-slate-600 dark:text-slate-400 font-mono">N° {b.numeroBolletta || 'S/N'}</div>
                              </td>
                              <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300 font-mono text-[11px]">
                                {b.periodoDa ? (
                                  <div>{b.periodoDa} - {b.periodoA}</div>
                                ) : (
                                  <div>Periodo non spec.</div>
                                )}
                                {b.dataEmissione && (
                                  <div className="text-[10px] text-slate-500">Emessa: {b.dataEmissione}</div>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono text-slate-600 dark:text-slate-400">
                                € {b.importoTotale?.toFixed(2) ?? '0.00'}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">
                                € {b.quotaInquilino?.toFixed(2) ?? '0.00'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Card List View (Tap-friendly) */}
                  <div className="sm:hidden space-y-2">
                    {viewingBolletteModalItem.item.bolletteList.map((b, bIdx) => {
                      const tipo = (b.tipoUtenza || '').toUpperCase();
                      const icon = tipo === 'LUCE' ? '⚡' : tipo === 'ACQUA' ? '💧' : tipo === 'GAS' ? '🔥' : tipo === 'TARI' ? '🗑️' : '🧾';
                      return (
                        <div key={`m-${b.id || bIdx}`} className="p-3 rounded-2xl bg-slate-100/80 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="inline-flex items-center gap-1 font-bold text-xs text-slate-900 dark:text-white">
                              <span>{icon}</span>
                              <span>{b.tipoUtenza}</span>
                            </span>
                            <span className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400">
                              Quota: € {b.quotaInquilino?.toFixed(2) ?? '0.00'}
                            </span>
                          </div>
                          <div className="text-xs text-slate-700 dark:text-slate-300">
                            <strong>{b.fornitore}</strong> • N° {b.numeroBolletta || 'S/N'}
                          </div>
                          <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400 font-mono pt-1 border-t border-slate-200 dark:border-slate-850">
                            <span>{b.periodoDa ? `${b.periodoDa} - ${b.periodoA}` : 'Periodo N/D'}</span>
                            <span>Tot: € {b.importoTotale?.toFixed(2) ?? '0.00'}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Box Riepilogo Totale */}
              <div className="p-3.5 rounded-2xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                <span className="text-slate-600 dark:text-slate-400 font-semibold">
                  Totale Spese Utenze Imputate ({viewingBolletteModalItem.item.bolletteAbbinateCount} bollette):
                </span>
                <strong className="text-sm font-mono text-emerald-600 dark:text-emerald-400 font-extrabold">
                  € {viewingBolletteModalItem.item.speseUtenze.toFixed(2)}
                </strong>
              </div>
            </div>

            {/* Footer */}
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end flex-shrink-0">
              <button
                type="button"
                onClick={() => setViewingBolletteModalItem(null)}
                className="px-5 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-750 text-slate-800 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white rounded-xl text-xs font-bold transition cursor-pointer"
              >
                Chiudi Dettaglio
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 1, 2, 3. SEZIONE ISOLATA E PULITA PER LA STAMPA PDF DELLE RICEVUTE (@media print) */}
      {typeof document !== 'undefined' && createPortal(
        <div className="printable-receipt-container hidden print:block">
          {(selectedRicevutePerStampa && selectedRicevutePerStampa.length > 0 
            ? selectedRicevutePerStampa 
            : (filteredRicevute.length > 0 ? [filteredRicevute[0]] : [])
          ).map((ric, pageIdx) => {
          const breakdown = getAnalyticalBreakdownForReceipt(ric);
          const immObj = immobili.find(i => matchesImmobile(i.codice, ric.immobile));
          const inqObj = inquilini.find(i => (ric.inquilinoId && i.id === ric.inquilinoId) || i.nome.trim().toLowerCase() === ric.inquilinoNome.trim().toLowerCase());
          const propObj = proprietari.find(p => p.immobiliAssegnati && p.immobiliAssegnati.some(cod => matchesImmobile(cod, ric.immobile)));
          const locatoreNome = propObj?.nome || "Studio Immobiliare Trapasso / Locatore";
          const locatoreCf = propObj?.codiceFiscale || "TRPSMN78A01C352A";
          const locatoreIban = propObj?.iban ? ` • IBAN: ${propObj.iban}` : "";

          const renderMatrixBlock = (tipoCopia: 'COPIA CONDUTTORE / LOCATARIO' | 'COPIA PROPRIETARIO / LOCATORE') => {
            const isTardivo = Boolean(
              ric.canoneMensile === 0 ||
              (ric.note && (
                ric.note.toLowerCase().includes('conguaglio') ||
                ric.note.toLowerCase().includes('oneri e conguagli') ||
                ric.note.toLowerCase().includes('post-cessazione') ||
                ric.note.toLowerCase().includes('scaduto il')
              )) ||
              (ric.mese && (
                ric.mese.toLowerCase().includes('conguaglio') ||
                ric.mese.toLowerCase().includes('oneri e conguagli') ||
                ric.mese.toLowerCase().includes('post-cessazione')
              ))
            );

            const dataUscitaStr = inqObj?.dataUscita || 'termine locazione';
            const dataBollettaStr = breakdown.firstBollettaDataEm || ric.dataEmissione;
            const dicituraConguaglio = `ONERI E CONGUAGLI A SALDO • Utenze relative al periodo di locazione (scaduto il ${dataUscitaStr}) - Rif. Bolletta del ${dataBollettaStr}`;

            return (
              <div className="h-full flex flex-col justify-between text-black text-[9pt] leading-tight select-none">
                {/* Header Matrice Ufficiale */}
                <div className="flex items-start justify-between border-b-2 border-black pb-1.5">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-extrabold text-black font-mono tracking-tight">
                        QUIETANZA N° {ric.numeroRicevuta}
                      </span>
                      <span className="text-[8.5pt] text-gray-700 font-mono">
                        del {ric.dataEmissione}
                      </span>
                    </div>
                    <p className="text-[8.5pt] text-gray-800 font-semibold mt-0.5">
                      Competenza: <strong className="font-bold text-black">{isTardivo ? `Oneri e Conguagli a Saldo (${ric.mese})` : ric.mese}</strong>
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="inline-block border-2 border-black px-2 py-0.5 text-[8pt] font-black uppercase tracking-wider bg-gray-100">
                      {tipoCopia}
                    </span>
                    <p className="text-[7.5pt] text-gray-600 mt-0.5 font-mono">
                      Metodo: {ric.metodoPagamento}
                    </p>
                  </div>
                </div>

                {/* DICITURA OBBLIGATORIA ONERI E CONGUAGLI A SALDO */}
                {isTardivo && (
                  <div className="my-1 p-1.5 bg-gray-100 border-2 border-black text-center font-extrabold text-[8.5pt] uppercase tracking-wide text-black">
                    {dicituraConguaglio}
                  </div>
                )}

                {/* Dati Ufficiali: Locatore, Conduttore, Unità Immobiliare */}
                <div className="grid grid-cols-2 gap-2 text-[8.5pt] bg-gray-50 border border-gray-300 p-2 rounded">
                  <div>
                    <span className="text-[7pt] text-gray-500 uppercase tracking-wider block font-bold">LOCATORE</span>
                    <strong className="text-black text-[8.5pt] block">{locatoreNome}</strong>
                    <span className="block text-[7.5pt] text-gray-600 font-mono">
                      C.F. {locatoreCf}{locatoreIban}
                    </span>
                  </div>
                  <div>
                    <span className="text-[7pt] text-gray-500 uppercase tracking-wider block font-bold">CONDUTTORE</span>
                    <strong className="text-black text-[8.5pt] block">{ric.inquilinoNome}</strong>
                    <span className="block text-[7.5pt] text-gray-600 font-mono">
                      {inqObj?.codiceFiscale ? `C.F. ${inqObj.codiceFiscale}` : 'Codice Fiscale in atti'}
                    </span>
                  </div>
                  <div className="col-span-2 pt-1 border-t border-gray-200 flex justify-between text-[8pt]">
                    <span>
                      Unità Immobiliare: <strong className="font-bold text-black">{ric.immobile}</strong> {immObj?.indirizzo ? `— ${immObj.indirizzo}` : ''}
                      {(immObj?.foglio || immObj?.particella || immObj?.subalterno) ? ` (Fg. ${immObj?.foglio || '-'}, Part. ${immObj?.particella || '-'}, Sub. ${immObj?.subalterno || '-'})` : ''}
                    </span>
                    <span className="font-bold text-emerald-800">
                      SALDATO / QUIETANZATO
                    </span>
                  </div>
                </div>

                {/* Tabella Analitica Completa Spese & Canone */}
                <div className="my-1">
                  <table className="w-full border-collapse border-2 border-black text-[8pt]">
                    <thead>
                      <tr className="bg-gray-200 text-black font-extrabold border-b-2 border-black text-left">
                        <th className="p-1 border-r border-black w-40">Voce di Spesa</th>
                        <th className="p-1 border-r border-black">Dettagli Analitici & Riferimenti Bolletta / Periodo</th>
                        <th className="p-1 text-right w-24">Importo (€)</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="border-b border-gray-400">
                        <td className="p-1 border-r border-black font-bold">
                          {isTardivo ? 'Oneri e Conguagli a Saldo' : 'Canone Locazione'}
                        </td>
                        <td className="p-1 border-r border-black text-gray-700">
                          {isTardivo
                            ? `Canone non dovuto (€ 0,00 Tassativo) / Locazione conclusa il ${dataUscitaStr} — Oneri e Conguagli a Saldo Utenze`
                            : `Canone contrattuale pattuito relativo al mese di ${ric.mese}`}
                        </td>
                        <td className="p-1 text-right font-mono font-bold text-black">
                          € {ric.canoneMensile.toFixed(2)}
                        </td>
                      </tr>

                      {breakdown.quotaLuce > 0 && (
                        <tr className="border-b border-gray-300">
                          <td className="p-1 border-r border-black font-bold text-gray-900">⚡ LUCE</td>
                          <td className="p-1 border-r border-black text-gray-700 truncate max-w-[280px]">
                            {breakdown.riferimentiLuce || 'Quota energia elettrica fornitura di competenza'}
                          </td>
                          <td className="p-1 text-right font-mono font-semibold">
                            € {breakdown.quotaLuce.toFixed(2)}
                          </td>
                        </tr>
                      )}

                      {breakdown.quotaAcqua > 0 && (
                        <tr className="border-b border-gray-300">
                          <td className="p-1 border-r border-black font-bold text-gray-900">💧 ACQUA</td>
                          <td className="p-1 border-r border-black text-gray-700 truncate max-w-[280px]">
                            {breakdown.riferimentiAcqua || 'Quota fornitura idrica e consumi effettivi periodo'}
                          </td>
                          <td className="p-1 text-right font-mono font-semibold">
                            € {breakdown.quotaAcqua.toFixed(2)}
                          </td>
                        </tr>
                      )}

                      {breakdown.quotaTari > 0 && (
                        <tr className="border-b border-gray-300">
                          <td className="p-1 border-r border-black font-bold text-gray-900">🗑️ TARI</td>
                          <td className="p-1 border-r border-black text-gray-700 truncate max-w-[280px]">
                            {breakdown.riferimentiTari || 'Quota fissa Tassa Rifiuti solidi urbani pro-rata'}
                          </td>
                          <td className="p-1 text-right font-mono font-semibold">
                            € {breakdown.quotaTari.toFixed(2)}
                          </td>
                        </tr>
                      )}

                      {breakdown.quotaGas > 0 && (
                        <tr className="border-b border-gray-300">
                          <td className="p-1 border-r border-black font-bold text-gray-900">🔥 GAS</td>
                          <td className="p-1 border-r border-black text-gray-700 truncate max-w-[280px]">
                            {breakdown.riferimentiGas || 'Quota fornitura gas metano periodo'}
                          </td>
                          <td className="p-1 text-right font-mono font-semibold">
                            € {breakdown.quotaGas.toFixed(2)}
                          </td>
                        </tr>
                      )}

                      {breakdown.quotaManutenzioni > 0 && (
                        <tr className="border-b border-gray-300">
                          <td className="p-1 border-r border-black font-bold text-gray-900">🛠️ MANUTENZIONI</td>
                          <td className="p-1 border-r border-black text-gray-700 truncate max-w-[280px]">
                            {breakdown.riferimentiManutenzioni || 'Spese accessorie e interventi manutenzione'}
                          </td>
                          <td className="p-1 text-right font-mono font-semibold">
                            € {breakdown.quotaManutenzioni.toFixed(2)}
                          </td>
                        </tr>
                      )}

                      {/* Riga di sintesi Oneri se presenti ma non disaggregati */}
                      {breakdown.quotaLuce === 0 && breakdown.quotaAcqua === 0 && breakdown.quotaTari === 0 && breakdown.quotaGas === 0 && breakdown.quotaManutenzioni === 0 && ric.speseAccessorie > 0 && (
                        <tr className="border-b border-gray-300">
                          <td className="p-1 border-r border-black font-bold text-gray-900">Oneri & Spese Accessorie</td>
                          <td className="p-1 border-r border-black text-gray-700">
                            Ripartizione quote forfettarie e oneri accessori periodo
                          </td>
                          <td className="p-1 text-right font-mono font-semibold">
                            € {ric.speseAccessorie.toFixed(2)}
                          </td>
                        </tr>
                      )}

                      {/* Riga Gran Totale Evidenziata */}
                      <tr className="bg-gray-100 border-t-2 border-black font-black text-[9pt]">
                        <td colSpan={2} className="p-1.5 border-r border-black uppercase text-left tracking-wide">
                          TOTALE COMPLESSIVO QUIETANZATO
                        </td>
                        <td className="p-1.5 text-right font-mono font-black text-base">
                          € {ric.totale.toFixed(2)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Dicitura Marca da Bollo & Note */}
                <div className="flex items-center justify-between text-[7.5pt] text-gray-700 border-b border-gray-300 pb-1">
                  <span>
                    {ric.totale > 77.47 || ric.marcaDaBollo
                      ? "• Imposta di bollo di € 2,00 assolta sull'originale (art. 13 Tariffa Parte I allegata al D.P.R. 642/1972)."
                      : "• Operazione fuori campo I.V.A. ai sensi di legge."}
                  </span>
                  <span className="font-mono text-[7pt] font-bold text-black">
                    Gestione Immobili • Quietanza valida a tutti gli effetti di legge
                  </span>
                </div>

                {/* Spazio Firme in Calce */}
                <div className="flex justify-between items-end pt-2 text-[8pt]">
                  <div className="text-center w-52">
                    <div className="border-b border-black mb-1 h-6"></div>
                    <span className="font-semibold block text-[7.5pt]">Il Conduttore (per ricevuta)</span>
                  </div>
                  <div className="text-center w-52">
                    <div className="border-b border-black mb-1 h-6"></div>
                    <span className="font-semibold block text-[7.5pt]">Il Locatore (firma per quietanza)</span>
                  </div>
                </div>
              </div>
            );
          };

          return (
            <div key={`${ric.id}-${pageIdx}`} className="print-page-a4">
              {/* METÀ SUPERIORE: COPIA LOCATARIO / INQUILINO */}
              <div className="receipt-matrix-half">
                {renderMatrixBlock('COPIA CONDUTTORE / LOCATARIO')}
              </div>

              {/* LINEA TRATTEGGIATA CENTRALE CON FORBICI PER IL TAGLIO MANUALE */}
              <div className="receipt-cut-line">
                <span className="receipt-cut-badge">
                  ✂️ - - - - - - - - - Tagliare lungo la linea tratteggiata per separare le due copie originali - - - - - - - - - ✂️
                </span>
              </div>

              {/* METÀ INFERIORE: COPIA PROPRIETARIO / LOCATORE */}
              <div className="receipt-matrix-half">
                {renderMatrixBlock('COPIA PROPRIETARIO / LOCATORE')}
              </div>
            </div>
          );
        })}
      </div>,
      document.body
    )}

    {/* MODAL CONFERMA CANCELLAZIONE IN BLOCCO (v4.10.1) */}
    {isDeleteBatchModalOpen && (
      <div className="modal-overlay-responsive">
        <div className="modal-container-responsive max-w-md p-6 bg-slate-900 border border-rose-900/60 rounded-3xl shadow-2xl space-y-4">
          <div className="flex items-center gap-3 text-rose-400">
            <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/20">
              <Trash2 className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Conferma Cancellazione Multipla</h3>
              <p className="text-xs text-slate-400">Operazione con ripristino automatico quietanze</p>
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 text-xs text-slate-300 space-y-2">
            <p>
              Stai per eliminare definitivamente <strong className="text-white font-mono">{selectedReceiptIds.size}</strong> ricevute selezionate.
            </p>
            <p className="text-amber-300 font-medium flex items-start gap-1.5">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span>
                Tutte le bollette e le spese collegate verranno automaticamente ripristinate allo stato <strong>"Da Quietanzare"</strong> (Quietanziata = false) per permettere future emissioni corrette.
              </span>
            </p>
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setIsDeleteBatchModalOpen(false)}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-750 text-slate-300 rounded-xl text-xs font-semibold cursor-pointer"
            >
              Annulla
            </button>
            <button
              type="button"
              onClick={handleConfirmBatchDelete}
              className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold transition active:scale-95 shadow-md shadow-rose-950/50 cursor-pointer"
            >
              🗑️ Conferma Eliminazione ({selectedReceiptIds.size})
            </button>
          </div>
        </div>
      </div>
    )}

    </div>
  );
};
