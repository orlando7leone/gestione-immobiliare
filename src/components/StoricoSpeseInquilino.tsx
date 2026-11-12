/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { 
  Users, 
  Receipt, 
  Calendar, 
  Euro, 
  Zap, 
  Droplets, 
  Flame, 
  Trash2, 
  Building, 
  Printer, 
  CheckCircle2, 
  Clock, 
  ShieldAlert,
  FileSpreadsheet,
  Wrench,
  Info,
  Paperclip,
  Filter,
  Check,
  X,
  Plus,
  Pencil,
  RotateCcw,
  AlertTriangle,
  FileCheck2,
  CheckSquare,
  Square,
  ArrowRight,
  ExternalLink,
  Sparkles,
  UserCheck
} from 'lucide-react';
import { 
  Immobile, 
  Inquilino, 
  Proprietario,
  SpesaBolletta, 
  RipartizioneDettaglio, 
  ContrattoAllegato,
  TipoUtenza,
  OverrideQuotaInquilino,
  ContrattoFitto,
  RicevutaFitto
} from '../types';
import { matchesImmobile, normalizeImmobile, parseDateDDMMYYYY, parseDateFlexible } from '../utils/dateCalculations';
import { calcolaRipartizioneBolletta } from '../utils/ripartizione';
import { ModalViewAllegati } from './ModalViewAllegati';
import { InfoButton } from './InfoButton';
import { showToast } from './ToastNotification';

interface StoricoSpeseInquilinoProps {
  selectedImmobile: string;
  immobili: Immobile[];
  inquilini: Inquilino[];
  contratti?: ContrattoFitto[];
  spese: SpesaBolletta[];
  proprietari?: Proprietario[];
  targetInquilinoId?: string;
  selectedInquilinoKey?: string;
  onSelectInquilinoKey?: (key: string) => void;
  onEditExpense?: (spesa: SpesaBolletta) => void;
  onUpdateExpense?: (spesa: SpesaBolletta) => void;
  onDeleteExpense?: (id: string) => void;
  onTogglePayment?: (id: string) => void;
  onOpenAddExpenseModal?: () => void;
  onOpenTabSpeseEditor?: () => void;
  onSaveRicevuta?: (ric: RicevutaFitto) => void;
  onNavigateToRicevute?: () => void;
  onMarkSpeseQuietanziate?: (speseIds: string[], inqId: string, inqNome: string) => void;
}

export const StoricoSpeseInquilino: React.FC<StoricoSpeseInquilinoProps> = ({
  selectedImmobile,
  immobili,
  inquilini,
  contratti = [],
  spese,
  proprietari = [],
  targetInquilinoId,
  selectedInquilinoKey,
  onSelectInquilinoKey,
  onEditExpense,
  onUpdateExpense,
  onDeleteExpense,
  onTogglePayment,
  onOpenAddExpenseModal,
  onOpenTabSpeseEditor,
  onSaveRicevuta,
  onNavigateToRicevute,
  onMarkSpeseQuietanziate,
}) => {
  const isAll = selectedImmobile === 'TUTTI';

  // 1. POPOLAMENTO INTEGRALE DA STORICO CONTRATTI (v4.08):
  // 1. POPOLAMENTO RIGOROSO DA STORICO CONTRATTI & CONDUTTORI (v5.01):
  // Elenca distintamente ciascun CONTRATTO (con il proprio contract_id univoco) e inquilino
  interface SelectionTarget {
    key: string;
    tipo: 'contratto' | 'inquilino';
    contract_id?: string;
    contrattoId?: string;
    inquilinoId?: string;
    inquilinoNome: string;
    immobile: string;
    dataInizio: string;
    dataFine?: string;
    stato?: string;
    canoneMensile?: number;
    label: string;
    contratto?: ContrattoFitto;
    inquilino?: Inquilino;
  }

  const selectionTargets = React.useMemo(() => {
    const list: SelectionTarget[] = [];
    const contrattiImm = isAll
      ? contratti
      : contratti.filter(c => matchesImmobile(c.immobile, selectedImmobile));

    for (const c of contrattiImm) {
      const baseInq = inquilini.find(i => 
        (c.inquilinoId && i.id === c.inquilinoId) ||
        (i.nome && c.inquilinoNome && i.nome.trim().toLowerCase() === c.inquilinoNome.trim().toLowerCase())
      );
      const inqId = baseInq?.id || c.inquilinoId || `contratto-${c.id}`;
      const inqNome = baseInq?.nome || c.inquilinoNome || 'Inquilino';
      const cId = c.contract_id || c.id;
      const endStr = (c.dataFineEffettiva && c.dataFineEffettiva.trim()) || 
                     (c.dataFineIniziale && c.dataFineIniziale.trim()) || 
                     baseInq?.dataUscita || 'In corso';
      const startStr = c.dataInizio || baseInq?.dataEntrata || '01/01/2000';
      const statoStr = (c.stato || (c.dataFineEffettiva ? 'cessato' : 'attivo')).toUpperCase();

      const isTechId = (c.contract_id && c.contract_id.startsWith('contratto-')) || (c.id && c.id.startsWith('contratto-'));
      const displayContractId = (!isTechId && c.contract_id) ? c.contract_id : (c.tipologia ? `Contratto ${c.tipologia}` : 'Contratto Locazione');

      list.push({
        key: `contract:${c.id}`,
        tipo: 'contratto',
        contract_id: cId,
        contrattoId: c.id,
        inquilinoId: inqId,
        inquilinoNome: inqNome,
        immobile: c.immobile || selectedImmobile,
        dataInizio: startStr,
        dataFine: endStr,
        stato: statoStr,
        canoneMensile: c.canoneMensile || baseInq?.canoneMensile || 0,
        label: `📄 ${displayContractId} • ${inqNome} (${startStr} - ${endStr}) [${statoStr}]`,
        contratto: c,
        inquilino: baseInq,
      });
    }

    // Aggiungi conduttori assegnati all'immobile nell'anagrafica che non sono già coperti da contratti
    for (const inq of inquilini) {
      if (isAll || matchesImmobile(inq.immobile, selectedImmobile)) {
        const hasContract = contrattiImm.some(c => 
          (c.inquilinoId && c.inquilinoId === inq.id) ||
          (c.inquilinoNome && inq.nome && c.inquilinoNome.trim().toLowerCase() === inq.nome.trim().toLowerCase())
        );
        if (!hasContract) {
          list.push({
            key: `tenant:${inq.id}`,
            tipo: 'inquilino',
            inquilinoId: inq.id,
            inquilinoNome: inq.nome,
            immobile: inq.immobile || selectedImmobile,
            dataInizio: inq.dataEntrata || '01/01/2000',
            dataFine: inq.dataUscita || 'In corso',
            stato: inq.attivo ? 'ATTIVO' : 'CESSATO',
            canoneMensile: inq.canoneMensile || 0,
            label: `👤 ${inq.nome} • Conduttore (${inq.dataEntrata} - ${inq.dataUscita || 'In corso'})`,
            inquilino: inq,
          });
        }
      }
    }

    return list;
  }, [inquilini, contratti, selectedImmobile, isAll]);

  // Opzione iniziale: selectedInquilinoKey || targetInquilinoId || TUTTI_INQUILINI
  const [selectedInquilinoId, setSelectedInquilinoId] = useState<string>(() => {
    if (selectedInquilinoKey) return selectedInquilinoKey;
    if (targetInquilinoId) return targetInquilinoId;
    return 'TUTTI_INQUILINI';
  });

  React.useEffect(() => {
    if (selectedInquilinoKey) {
      setSelectedInquilinoId(selectedInquilinoKey);
    } else if (targetInquilinoId) {
      setSelectedInquilinoId(targetInquilinoId);
    }
  }, [selectedInquilinoKey, targetInquilinoId]);

  // Filtri categoria rapida utenza: [TUTTI] [LUCE] [ACQUA] [GAS] [TARI]
  const [filterUtenza, setFilterUtenza] = useState<'TUTTI' | 'LUCE' | 'ACQUA' | 'GAS' | 'TARI'>('TUTTI');
  
  // 1. Risoluzione Strutturale del Proprietario dell'Immobile (Anagrafica Fissa di Sola Lettura)
  const immobileCorrente = isAll
    ? (immobili.length === 1 ? immobili[0] : null)
    : immobili.find(i => matchesImmobile(i.codice, selectedImmobile));

  const proprietarioCorrente = immobileCorrente
    ? proprietari.find(p => 
        (immobileCorrente.proprietarioId && p.id === immobileCorrente.proprietarioId) ||
        (p.nome && (immobileCorrente as any).proprietarioNome && p.nome.trim().toLowerCase() === (immobileCorrente as any).proprietarioNome.trim().toLowerCase())
      )
    : (proprietari.length === 1 ? proprietari[0] : null);

  const proprietarioNomeFisso = proprietarioCorrente?.nome 
    || (immobileCorrente as any)?.proprietarioNome 
    || (proprietari.length > 0 ? proprietari[0].nome : 'Trapasso Orlando');

  // Filtro Specifico: Visualizza bollette del solo proprietario con Override Totale (Punti 1, 2 e 3)
  const [filterSoloProprietario, setFilterSoloProprietario] = useState<boolean>(false);
  const [detailModalItem, setDetailModalItem] = useState<RipartizioneDettaglio | null>(null);
  const [viewingAllegati, setViewingAllegati] = useState<{ title: string; subtitle?: string; allegati: ContrattoAllegato[] } | null>(null);

  // Modale per Modifica Quota Manuale (Punto 7)
  const [overrideModalItem, setOverrideModalItem] = useState<{
    bolletta: SpesaBolletta;
    quotaInquilinoInput: string;
    quotaProprietarioInput: string;
    quotaOriginale: number;
    proprietarioOriginale: number;
  } | null>(null);
  const [showExcludedSection, setShowExcludedSection] = useState(false);

  const isTuttiInquilini = selectedInquilinoId === 'TUTTI_INQUILINI';
  // Override Totale: Quando filterSoloProprietario è attivo, ignora la vista singolo inquilino e forza la visualizzazione proprietario
  const isVistaFabbricatoOProprietario = isTuttiInquilini || filterSoloProprietario;

  const currentTarget: SelectionTarget | null = isVistaFabbricatoOProprietario 
    ? null 
    : (
        selectionTargets.find(t => 
          t.key === selectedInquilinoId ||
          t.contract_id === selectedInquilinoId ||
          t.contrattoId === selectedInquilinoId ||
          t.inquilinoId === selectedInquilinoId ||
          t.inquilinoNome.trim().toLowerCase() === selectedInquilinoId.trim().toLowerCase()
        ) || selectionTargets[0] || null
      );

  const currentInquilino = currentTarget ? {
    id: currentTarget.inquilinoId || currentTarget.key,
    nome: currentTarget.inquilinoNome,
    immobile: currentTarget.immobile,
    codiceFiscale: currentTarget.inquilino?.codiceFiscale || '',
    telefono: currentTarget.inquilino?.telefono || '',
    email: currentTarget.inquilino?.email || '',
    canoneMensile: currentTarget.canoneMensile || 0,
    dataEntrata: currentTarget.dataInizio,
    dataUscita: currentTarget.dataFine,
    attivo: currentTarget.stato === 'ATTIVO' || currentTarget.stato === 'RINNOVATO',
    consumiAcquaInquilino: currentTarget.inquilino?.consumiAcquaInquilino,
    quotaTariFissa: currentTarget.inquilino?.quotaTariFissa,
    statoContrattoImmobile: currentTarget.stato === 'ATTIVO' ? ('Attivo' as const) : ('Cessato' as const),
  } : null;

  // 2. Bollette collegate alla proprietà
  const speseImmobile = isAll
    ? spese
    : spese.filter(s => matchesImmobile(s.immobile, selectedImmobile));

  // 3. Filtraggio Solo Quota Proprietario (Punto 2: spese a carico del proprietario incluse bollette dei periodi di sfitto)
  const hasQuotaProprietario = (s: SpesaBolletta): boolean => {
    if (s.destinazioneSpesa === 'proprietario_non_ripartibile' || s.nonRipartibile) return true;
    const rip = calcolaRipartizioneBolletta(s, immobili, inquilini, contratti);
    return rip.importoProprietario > 0 || rip.ggSfitti > 0;
  };

  const speseFiltrate = speseImmobile.filter(s => {
    if (filterUtenza !== 'TUTTI' && s.tipoUtenza !== filterUtenza) return false;
    if (filterSoloProprietario) {
      return hasQuotaProprietario(s);
    }
    // Quando la vista globale è impostata su "TUTTI I CONTRATTI & INQUILINI / VISTA FABBRICATO" (isTuttiInquilini) e non su Solo Proprietario:
    // Requisito 4: Mostrare UNICAMENTE le spese utenze effettivamente associate ai contratti/inquilini attivi (con quote dovute).
    // Esclusione Totale: escludere tutte le bollette del solo proprietario, spese non ripartibili e periodi di sfitto (100% sfitto).
    if (isTuttiInquilini) {
      if (s.destinazioneSpesa === 'proprietario_non_ripartibile' || s.nonRipartibile) return false;
      const rip = calcolaRipartizioneBolletta(s, immobili, inquilini, contratti);
      if (rip.ggFitto === 0 || rip.importoInquilino <= 0) return false;
    }
    return true;
  });

  // Helper per decimali con supporto a virgola e punto (Punto 9)
  const parseDecimal = (val: string): number => {
    if (!val) return 0;
    const clean = val.replace(',', '.').replace(/[^0-9.]/g, '');
    const num = parseFloat(clean);
    return isNaN(num) ? 0 : num;
  };

  // Calcoli per Vista Singolo Contratto / Inquilino con gestione override (v5.01)
  const tuttiDettagliSpeseSingoloInquilino = currentTarget ? speseFiltrate.map(spesa => {
    const ripartizione = calcolaRipartizioneBolletta(spesa, immobili, inquilini, contratti);
    
    // MATCH SPECIFICO SUL CONTRATTO O CONDUTTORE SELEZIONATO (Nessun cross-leak tra contratti!)
    let dettaglioInq: (typeof ripartizione.dettagliInquilini)[0] | undefined;
    if (currentTarget.tipo === 'contratto') {
      dettaglioInq = ripartizione.dettagliInquilini.find(d => 
        (currentTarget.contract_id && d.contract_id && (d.contract_id === currentTarget.contract_id || d.contract_id === currentTarget.contrattoId)) ||
        (currentTarget.contrattoId && d.contrattoId && (d.contrattoId === currentTarget.contrattoId || d.contrattoId === currentTarget.contract_id))
      );
    } else {
      const cleanTargetName = currentTarget.inquilinoNome.replace(/\s*\([^)]*\)/g, '').trim().toLowerCase();
      dettaglioInq = ripartizione.dettagliInquilini.find(d => 
        (d.inquilinoId && d.inquilinoId === currentTarget.inquilinoId) ||
        d.inquilinoNome.trim().toLowerCase() === currentTarget.inquilinoNome.trim().toLowerCase() ||
        d.inquilinoNome.replace(/\s*\([^)]*\)/g, '').trim().toLowerCase() === cleanTargetName
      );
    }

    const isEscluso = Boolean(
      dettaglioInq?.esclusoDaEstrattoConto ||
      (currentTarget.contract_id && spesa.overrideQuoteInquilini?.[currentTarget.contract_id]?.esclusoDaEstrattoConto) ||
      (currentTarget.inquilinoId && spesa.overrideQuoteInquilini?.[currentTarget.inquilinoId]?.esclusoDaEstrattoConto) ||
      spesa.overrideQuoteInquilini?.[currentTarget.inquilinoNome.trim().toLowerCase()]?.esclusoDaEstrattoConto
    );

    const quotaInquilino = isEscluso ? 0 : (dettaglioInq?.quotaInquilino ?? 0);
    const quotaProprietario = isEscluso ? spesa.importoTotale : ripartizione.importoProprietario;
    const quotaCalcolataOriginale = dettaglioInq?.quotaCalcolataOriginale ?? (dettaglioInq?.quotaInquilino || 0);
    const proprietarioCalcolatoOriginale = Math.max(0, spesa.importoTotale - quotaCalcolataOriginale);

    return {
      bolletta: spesa,
      ripartizione,
      dettaglioInq,
      quotaInquilino,
      quotaProprietario,
      quotaCalcolataOriginale,
      proprietarioCalcolatoOriginale,
      ggFittoInquilino: dettaglioInq?.ggFitto || 0,
      formula: dettaglioInq?.formulaApplicata || ripartizione.formulaDescrizione,
      esclusoDaEstrattoConto: isEscluso,
    };
  }) : [];

  // 3. Logica del Filtro "Contratti & Inquilini" (Selezione Singola/Speculare):
  // Mostra esclusivamente le bollette di competenza di quel contratto.
  // Esclude in automatico tutte le bollette del proprietario e quelle dei periodi di sfitto.
  const dettagliSpeseSingoloInquilino = tuttiDettagliSpeseSingoloInquilino.filter(item => {
    // Esclusione manuale dall'estratto conto
    if (item.esclusoDaEstrattoConto) return false;

    // Esclusione bollette proprietario / non ripartibili
    if (item.bolletta.nonRipartibile || item.bolletta.destinazioneSpesa === 'proprietario_non_ripartibile') {
      return false;
    }

    // Esclusione spese senza quota spettante all'inquilino o senza giorni di locazione effettiva (sfitti)
    if (item.quotaInquilino <= 0 || item.ggFittoInquilino <= 0) {
      return false;
    }

    // Se la bolletta ha un contratto esplicitamente abbinato, deve coincidere con il contratto selezionato
    const bContractId = item.bolletta.contract_id || item.bolletta.contrattoId;
    if (bContractId && currentTarget?.tipo === 'contratto') {
      const targetCId = currentTarget.contract_id || currentTarget.contrattoId;
      if (targetCId && bContractId !== targetCId && bContractId !== currentTarget.contrattoId) {
        return false;
      }
    }

    return true;
  });

  const speseEscluseDallEstrattoConto = tuttiDettagliSpeseSingoloInquilino.filter(item =>
    item.esclusoDaEstrattoConto && (item.ggFittoInquilino > 0 || item.quotaCalcolataOriginale > 0)
  );

  const totaleQuotaInquilinoSingolo = dettagliSpeseSingoloInquilino.reduce((sum, item) => sum + item.quotaInquilino, 0);
  const quotaSaldataSingolo = dettagliSpeseSingoloInquilino
    .filter(item => item.bolletta.pagata)
    .reduce((sum, item) => sum + item.quotaInquilino, 0);
  const quotaResiduaSingolo = dettagliSpeseSingoloInquilino
    .filter(item => !item.bolletta.pagata)
    .reduce((sum, item) => sum + item.quotaInquilino, 0);
  const bollettePagateCount = dettagliSpeseSingoloInquilino.filter(item => item.bolletta.pagata).length;



  // Handlers Azioni Estratto Conto Inquilino (Punto 7)
  const handleOpenOverrideModal = (item: (typeof tuttiDettagliSpeseSingoloInquilino)[0]) => {
    setOverrideModalItem({
      bolletta: item.bolletta,
      quotaInquilinoInput: item.quotaInquilino.toFixed(2),
      quotaProprietarioInput: item.quotaProprietario.toFixed(2),
      quotaOriginale: item.quotaCalcolataOriginale,
      proprietarioOriginale: item.proprietarioCalcolatoOriginale,
    });
  };

  const handleSaveOverrideModal = () => {
    if (!overrideModalItem || !currentInquilino) return;
    const qInq = parseDecimal(overrideModalItem.quotaInquilinoInput);
    const qProp = parseDecimal(overrideModalItem.quotaProprietarioInput);
    const spesa = overrideModalItem.bolletta;

    const newOverrides: Record<string, OverrideQuotaInquilino> = {
      ...(spesa.overrideQuoteInquilini || {}),
      [currentInquilino.id]: {
        quotaInquilino: qInq,
        quotaProprietario: qProp,
        esclusoDaEstrattoConto: false,
      },
      [currentInquilino.nome.trim().toLowerCase()]: {
        quotaInquilino: qInq,
        quotaProprietario: qProp,
        esclusoDaEstrattoConto: false,
      }
    };

    if (currentTarget?.contract_id) {
      newOverrides[currentTarget.contract_id] = {
        quotaInquilino: qInq,
        quotaProprietario: qProp,
        esclusoDaEstrattoConto: false,
      };
    }
    if (currentTarget?.contrattoId) {
      newOverrides[currentTarget.contrattoId] = {
        quotaInquilino: qInq,
        quotaProprietario: qProp,
        esclusoDaEstrattoConto: false,
      };
    }

    const updatedSpesa: SpesaBolletta = {
      ...spesa,
      overrideQuoteInquilini: newOverrides,
    };

    if (onUpdateExpense) {
      onUpdateExpense(updatedSpesa);
    }
    setOverrideModalItem(null);
  };

  const handleResetToCalculated = () => {
    if (!overrideModalItem || !currentInquilino) return;
    const spesa = overrideModalItem.bolletta;
    const newOverrides = { ...(spesa.overrideQuoteInquilini || {}) };
    delete newOverrides[currentInquilino.id];
    delete newOverrides[currentInquilino.nome.trim().toLowerCase()];
    if (currentTarget?.contract_id) delete newOverrides[currentTarget.contract_id];
    if (currentTarget?.contrattoId) delete newOverrides[currentTarget.contrattoId];

    const updatedSpesa: SpesaBolletta = {
      ...spesa,
      overrideQuoteInquilini: Object.keys(newOverrides).length > 0 ? newOverrides : undefined,
    };

    if (onUpdateExpense) {
      onUpdateExpense(updatedSpesa);
    }
    setOverrideModalItem(null);
  };

  const handleExcludeFromStatement = (spesa: SpesaBolletta) => {
    if (!currentInquilino) return;
    const labelTitle = currentTarget?.contract_id ? `Contratto ${currentTarget.contract_id}` : currentInquilino.nome;
    if (window.confirm(`Rimuovere la bolletta N° ${spesa.numeroBolletta} dall'estratto conto di ${labelTitle}?\n\nLa bolletta NON verrà eliminata dal registro generale dell'immobile, ma verrà sganciata unicamente dalle spese di questa locazione.`)) {
      const newOverrides: Record<string, OverrideQuotaInquilino> = {
        ...(spesa.overrideQuoteInquilini || {}),
        [currentInquilino.id]: {
          quotaInquilino: 0,
          quotaProprietario: spesa.importoTotale,
          esclusoDaEstrattoConto: true,
        },
        [currentInquilino.nome.trim().toLowerCase()]: {
          quotaInquilino: 0,
          quotaProprietario: spesa.importoTotale,
          esclusoDaEstrattoConto: true,
        }
      };

      if (currentTarget?.contract_id) {
        newOverrides[currentTarget.contract_id] = {
          quotaInquilino: 0,
          quotaProprietario: spesa.importoTotale,
          esclusoDaEstrattoConto: true,
        };
      }
      if (currentTarget?.contrattoId) {
        newOverrides[currentTarget.contrattoId] = {
          quotaInquilino: 0,
          quotaProprietario: spesa.importoTotale,
          esclusoDaEstrattoConto: true,
        };
      }

      const updatedSpesa: SpesaBolletta = {
        ...spesa,
        overrideQuoteInquilini: newOverrides,
      };

      if (onUpdateExpense) {
        onUpdateExpense(updatedSpesa);
      }
    }
  };

  const handleRestoreToStatement = (spesa: SpesaBolletta) => {
    if (!currentInquilino) return;
    const newOverrides = { ...(spesa.overrideQuoteInquilini || {}) };
    delete newOverrides[currentInquilino.id];
    delete newOverrides[currentInquilino.nome.trim().toLowerCase()];
    if (currentTarget?.contract_id) delete newOverrides[currentTarget.contract_id];
    if (currentTarget?.contrattoId) delete newOverrides[currentTarget.contrattoId];

    const updatedSpesa: SpesaBolletta = {
      ...spesa,
      overrideQuoteInquilini: Object.keys(newOverrides).length > 0 ? newOverrides : undefined,
    };

    if (onUpdateExpense) {
      onUpdateExpense(updatedSpesa);
    }
  };

  // Calcoli per Vista Fabbricato ("TUTTI GLI INQUILINI")
  const calcoliRipartizioneGenerale: RipartizioneDettaglio[] = speseFiltrate.map(s => 
    calcolaRipartizioneBolletta(s, immobili, inquilini, contratti)
  );
  const totaleGeneraleImmobile = speseFiltrate.reduce((sum, s) => sum + s.importoTotale, 0);
  const totaleQuotaInquiliniGenerale = calcoliRipartizioneGenerale.reduce((sum, c) => sum + c.importoInquilino, 0);
  const totaleQuotaProprietarioGenerale = calcoliRipartizioneGenerale.reduce((sum, c) => sum + c.importoProprietario, 0);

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
      case 'MANUTENZIONE':
        return <Wrench className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />;
      default:
        return <Receipt className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />;
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-5 w-full max-w-full overflow-x-hidden">
      
      {/* 1. BARRA FILTRI RAPIDI CATEGORIA UTENZA (FOTO 1 + FOTO 2 UNIFICATE) */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-100 dark:bg-[#1e293b] border-2 border-slate-300 dark:border-[#334155] text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-black text-slate-900 dark:text-white flex items-center gap-1.5 mr-1 uppercase tracking-wider">
            <Filter className="w-3.5 h-3.5 text-cyan-700 dark:text-[#06b6d4]" />
            <span>Categoria Utenza:</span>
          </span>

          <button
            type="button"
            onClick={() => setFilterUtenza('TUTTI')}
            className={`px-3 py-1.5 rounded-xl font-black transition flex items-center gap-1.5 cursor-pointer ${
              filterUtenza === 'TUTTI'
                ? 'border-2 border-[#06b6d4] bg-[#06b6d4]/20 text-slate-900 dark:text-white shadow-md shadow-[#06b6d4]/20'
                : 'border-2 border-transparent bg-white dark:bg-[#0f172a] text-slate-900 dark:text-white hover:border-[#334155]'
            }`}
          >
            <span>TUTTI</span>
          </button>

          <button
            type="button"
            onClick={() => setFilterUtenza('LUCE')}
            className={`px-3 py-1.5 rounded-xl font-black transition flex items-center gap-1.5 cursor-pointer ${
              filterUtenza === 'LUCE'
                ? 'border-2 border-[#eab308] bg-[#eab308]/20 text-slate-900 dark:text-white shadow-md shadow-[#eab308]/20'
                : 'border-2 border-transparent bg-white dark:bg-[#0f172a] text-slate-900 dark:text-white hover:border-[#334155]'
            }`}
          >
            <Zap className="w-3.5 h-3.5 text-amber-600 dark:text-[#eab308]" />
            <span>LUCE</span>
          </button>

          <button
            type="button"
            onClick={() => setFilterUtenza('ACQUA')}
            className={`px-3 py-1.5 rounded-xl font-black transition flex items-center gap-1.5 cursor-pointer ${
              filterUtenza === 'ACQUA'
                ? 'border-2 border-[#06b6d4] bg-[#06b6d4]/20 text-slate-900 dark:text-white shadow-md shadow-[#06b6d4]/20'
                : 'border-2 border-transparent bg-white dark:bg-[#0f172a] text-slate-900 dark:text-white hover:border-[#334155]'
            }`}
          >
            <Droplets className="w-3.5 h-3.5 text-cyan-700 dark:text-[#06b6d4]" />
            <span>ACQUA</span>
          </button>

          <button
            type="button"
            onClick={() => setFilterUtenza('GAS')}
            className={`px-3 py-1.5 rounded-xl font-black transition flex items-center gap-1.5 cursor-pointer ${
              filterUtenza === 'GAS'
                ? 'border-2 border-[#f97316] bg-[#f97316]/20 text-slate-900 dark:text-white shadow-md shadow-[#f97316]/20'
                : 'border-2 border-transparent bg-white dark:bg-[#0f172a] text-slate-900 dark:text-white hover:border-[#334155]'
            }`}
          >
            <Flame className="w-3.5 h-3.5 text-orange-600 dark:text-[#f97316]" />
            <span>GAS</span>
          </button>

          <button
            type="button"
            onClick={() => setFilterUtenza('TARI')}
            className={`px-3 py-1.5 rounded-xl font-black transition flex items-center gap-1.5 cursor-pointer ${
              filterUtenza === 'TARI'
                ? 'border-2 border-[#10b981] bg-[#10b981]/20 text-slate-900 dark:text-white shadow-md shadow-[#10b981]/20'
                : 'border-2 border-transparent bg-white dark:bg-[#0f172a] text-slate-900 dark:text-white hover:border-[#334155]'
            }`}
          >
            <Trash2 className="w-3.5 h-3.5 text-emerald-700 dark:text-[#10b981]" />
            <span>TARI</span>
          </button>
        </div>

        <div className="text-[11px] text-slate-600 dark:text-[#94a3b8] font-mono">
          Immobile: <strong className="text-slate-900 dark:text-white">{selectedImmobile}</strong> • Trovate: <strong className="text-cyan-700 dark:text-cyan-300">{speseFiltrate.length}</strong> bollette
        </div>
      </div>

      {/* 2. BARRA SUPERIORE: SELETTORE INQUILINI / VISTA FABBRICATO (FOTO 2) */}
      <div className="p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h3 className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white flex items-center gap-2 flex-wrap line-clamp-2 leading-tight">
            <Users className="w-4 h-4 text-sky-600 dark:text-sky-400 flex-shrink-0" />
            <span>
              {filterSoloProprietario 
                ? 'Quadro Spese del Solo Proprietario (Sfitti & Quota Proprietà)' 
                : (isVistaFabbricatoOProprietario 
                    ? 'Quadro Generale Spese & Ripartizioni Fabbricato' 
                    : 'Storico Spese per Ciascun Inquilino')}
            </span>
            <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 font-mono flex-shrink-0">
              {selectedImmobile}
            </span>
            <InfoButton 
              title={filterSoloProprietario ? 'Spese Proprietario' : (isVistaFabbricatoOProprietario ? 'Quadro Generale Fabbricato' : 'Storico Spese Inquilino')}
              text={filterSoloProprietario
                ? 'Visualizzazione isolata delle bollette con quota a carico del proprietario, spese non ripartibili e periodi di sfitto.'
                : (isVistaFabbricatoOProprietario
                    ? 'Riepilogo globale di tutte le spese utenze, ripartizione quote inquilini e quota a carico proprietario'
                    : 'Elenco completo delle sole bollette di competenza del conduttore selezionato, escluse le spese del proprietario e periodi di sfitto')}
            />
          </h3>
        </div>

        {/* 1. Blocco Campo Proprietario Fisso & 2. Selettore Contratti con Override Totale */}
        <div className="flex flex-wrap items-center gap-2">
          {/* 1. Blocco Campo Proprietario (Sola Lettura / Anagrafica Strutturale Fissa) */}
          <div 
            className="flex items-center gap-2 bg-slate-100/90 dark:bg-slate-950/90 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 shadow-sm text-xs select-none"
            title={`Proprietario strutturale dell'immobile: ${proprietarioNomeFisso} (Anagrafica fissa di sola lettura)`}
          >
            <UserCheck className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 flex-shrink-0" />
            <span className="text-slate-600 dark:text-slate-400 font-medium">Proprietario:</span>
            <span className="text-slate-900 dark:text-white font-bold tracking-tight">{proprietarioNomeFisso}</span>
          </div>

          {/* Indicatore Conduttore / Contratto (Sola Lettura - Guidato dal Filtro Globale Superiore) */}
          <div 
            className="flex items-center gap-2 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white shadow-sm select-none"
            title="Selezione conduttore sincronizzata dal filtro globale principale in alto"
          >
            <span className="w-2 h-2 rounded-full bg-indigo-400 flex-shrink-0 animate-pulse"></span>
            <span className="text-slate-600 dark:text-slate-400 font-medium">Conduttore:</span>
            <span className="text-indigo-700 dark:text-indigo-300 font-bold tracking-tight truncate max-w-[200px] sm:max-w-[280px]">
              {filterSoloProprietario 
                ? 'SOLO PROPRIETARIO' 
                : (currentTarget ? `${currentTarget.inquilinoNome} [${currentTarget.contract_id || currentTarget.key}]` : 'TUTTI I CONDUTTORI')}
            </span>
          </div>

          {/* 2. Filtro "Visualizza bollette del solo proprietario" (ON / OFF con Override Totale) */}
          <button
            type="button"
            onClick={() => setFilterSoloProprietario(prev => !prev)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer border-2 active:scale-95 ${
              filterSoloProprietario
                ? 'bg-amber-500/25 border-amber-400 text-amber-700 dark:text-amber-300 shadow-lg shadow-amber-500/15 dark:shadow-amber-950/40 ring-1 ring-amber-400'
                : 'bg-slate-100 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-amber-500/60 hover:text-slate-900 dark:hover:text-white'
            }`}
            title="Visualizza bollette del solo proprietario: quando attivo applica override totale disattivando i contratti e mostrando esclusivamente le spese del proprietario e periodi di sfitto"
          >
            <Building className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>Visualizza bollette del solo proprietario</span>
            {filterSoloProprietario ? (
              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-amber-500 text-slate-950 font-black">
                ON
              </span>
            ) : (
              <span className="text-[10px] text-slate-600 dark:text-slate-400 font-mono">
                (Solo Quota Proprietario)
              </span>
            )}
          </button>

          {onNavigateToRicevute && (
            <button
              type="button"
              onClick={onNavigateToRicevute}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-50/90 dark:bg-indigo-950/80 hover:bg-indigo-100 dark:hover:bg-indigo-900 text-indigo-700 dark:text-indigo-300 hover:text-slate-900 dark:hover:text-white text-xs font-semibold border border-indigo-300 dark:border-indigo-800/60 transition cursor-pointer"
              title="Apri la schermata Ricevute di Fitto per Stampa, Download PDF e gestione pagamenti"
            >
              <Receipt className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              <span>Ricevute di Fitto (Stampa/PDF) ↗</span>
            </button>
          )}
        </div>
      </div>

      {/* CASO A: VISTA SINGOLO CONTRATTO / INQUILINO SELEZIONATO */}
      {!isVistaFabbricatoOProprietario && currentTarget && currentInquilino && (
        <div className="space-y-4">
          
          {/* Scheda Contratto / Inquilino Selezionato & 3 KPI Spese */}
          <div className="p-5 rounded-3xl bg-gradient-to-r from-white dark:from-slate-900 via-slate-50 dark:via-slate-850 to-indigo-50/80 dark:to-indigo-950/40 border border-slate-200 dark:border-slate-800 shadow-lg">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-mono font-bold px-2.5 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border border-indigo-300 dark:border-indigo-800/40">
                    {currentTarget.immobile}
                  </span>
                  {currentTarget.contract_id && (
                    <span className="text-xs font-mono font-bold px-2.5 py-0.5 rounded-md bg-emerald-50/90 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800/40 flex items-center gap-1">
                      <FileCheck2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>{currentTarget.contract_id}</span>
                    </span>
                  )}
                  {currentTarget.stato && (
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md uppercase ${
                      currentTarget.stato === 'ATTIVO' || currentTarget.stato === 'RINNOVATO'
                        ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300' 
                        : 'bg-rose-500/20 text-rose-700 dark:text-rose-300'
                    }`}>
                      {currentTarget.stato}
                    </span>
                  )}
                </div>

                <h4 className="text-lg font-bold text-slate-900 dark:text-white mt-1.5 flex items-center gap-2">
                  <span>{currentTarget.inquilinoNome.replace(/\s*\([^)]*\)/g, '').trim()}</span>
                  {currentTarget.tipo === 'contratto' && currentTarget.contratto?.tipologia && (
                    <span className="text-xs font-normal text-slate-600 dark:text-slate-400">
                      ({currentTarget.contratto.tipologia})
                    </span>
                  )}
                </h4>

                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-400 mt-1">
                  <span className="flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    Decorrenza: <strong className="font-mono text-slate-900 dark:text-white">{currentTarget.dataInizio}</strong>
                  </span>
                  <span>•</span>
                  <span className="flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                    Scadenza/Cessazione: <strong className="font-mono text-slate-900 dark:text-white">{currentTarget.dataFine || 'In corso'}</strong>
                  </span>
                  {currentTarget.canoneMensile !== undefined && currentTarget.canoneMensile > 0 && (
                    <>
                      <span>•</span>
                      <span>Canone: <strong className="font-mono text-emerald-600 dark:text-emerald-400">€ {currentTarget.canoneMensile}/mese</strong></span>
                    </>
                  )}
                </div>
              </div>

              {/* 3 KPI Inquilino (Totale Spese Periodo, Quota Già Saldata, Quota Residua da Pagare) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3 rounded-2xl bg-slate-100/80 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 text-center">
                  <span className="text-[10px] text-slate-600 dark:text-slate-400 block font-medium">Totale Spese Periodo</span>
                  <strong className="text-base font-bold font-mono text-emerald-600 dark:text-emerald-400 block mt-0.5">
                    € {totaleQuotaInquilinoSingolo.toFixed(2)}
                  </strong>
                  <span className="text-[10px] text-slate-500 block">
                    {dettagliSpeseSingoloInquilino.length} fatture coinvolte
                  </span>
                </div>

                <div className="p-3 rounded-2xl bg-slate-100/80 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 text-center">
                  <span className="text-[10px] text-slate-600 dark:text-slate-400 block font-medium">Quota Già Saldata</span>
                  <strong className="text-base font-bold font-mono text-sky-600 dark:text-sky-400 block mt-0.5">
                    € {quotaSaldataSingolo.toFixed(2)}
                  </strong>
                  <span className="text-[10px] text-slate-500 block">
                    {bollettePagateCount} pagate
                  </span>
                </div>

                <div className="p-3 rounded-2xl bg-slate-100/80 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 text-center">
                  <span className="text-[10px] text-slate-600 dark:text-slate-400 block font-medium">Quota Residua da Pagare</span>
                  <strong className="text-base font-bold font-mono text-amber-600 dark:text-amber-400 block mt-0.5">
                    € {quotaResiduaSingolo.toFixed(2)}
                  </strong>
                  <span className="text-[10px] text-slate-500 block">
                    {dettagliSpeseSingoloInquilino.length - bollettePagateCount} da saldare
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Tabella Dettagliata Spese Inquilino (Foto 2) */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden bg-white dark:bg-slate-900 shadow-xl">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse min-w-[700px]">
                <thead className="bg-slate-100 dark:bg-slate-950 text-slate-600 dark:text-slate-400 font-semibold border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-3 px-4">N° Bolletta & Fornitore</th>
                    <th className="py-3 px-3">Contratto Associato (contract_id)</th>
                    <th className="py-3 px-3">Utenza</th>
                    <th className="py-3 px-3">Periodo (DD/MM/YYYY)</th>
                    <th className="py-3 px-3 text-center">Giorni di Locazione</th>
                    <th className="py-3 px-3 text-right">Totale Fattura</th>
                    <th className="py-3 px-3 text-right text-emerald-600 dark:text-emerald-400">Quota Inquilino</th>
                    <th className="py-3 px-3 text-right text-amber-600 dark:text-amber-400">Quota Proprietario</th>
                    <th className="py-3 px-3 text-center">Stato</th>
                    <th className="py-3 px-3 text-center">Azioni</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-850">
                  {dettagliSpeseSingoloInquilino.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-10 text-center text-slate-500">
                        Nessuna spesa con sovrapposizione temporale trovata per {currentInquilino.nome} con il filtro selezionato ({filterUtenza}).
                      </td>
                    </tr>
                  ) : (
                    dettagliSpeseSingoloInquilino.map((item) => {
                      const s = item.bolletta;
                      const hasManualOverride = Boolean(
                        s.overrideQuoteInquilini?.[currentInquilino.id] &&
                        !s.overrideQuoteInquilini[currentInquilino.id]?.esclusoDaEstrattoConto
                      );
                      return (
                        <tr key={s.id} className="hover:bg-slate-100/50 dark:hover:bg-slate-850/50 transition">
                          <td className="py-3 px-4">
                            <span className="font-bold font-mono text-slate-900 dark:text-white text-xs block">
                              {s.numeroBolletta}
                            </span>
                            <span className="text-[11px] text-slate-600 dark:text-slate-400">
                              {s.fornitore}
                            </span>
                          </td>

                          <td className="py-3 px-3 whitespace-nowrap">
                            {(() => {
                              const cId = s.contract_id || s.contrattoId;
                              if (cId) {
                                return (
                                  <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border border-indigo-300 dark:border-indigo-800/50">
                                    <FileCheck2 className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />
                                    <span>{cId}</span>
                                  </span>
                                );
                              }
                              const matchedC = contratti.find(c =>
                                normalizeImmobile(c.immobile) === normalizeImmobile(s.immobile) &&
                                ((c.inquilinoId && c.inquilinoId === currentInquilino.id) ||
                                 (c.inquilinoNome && currentInquilino.nome && c.inquilinoNome.trim().toLowerCase() === currentInquilino.nome.trim().toLowerCase()))
                              );
                              if (matchedC) {
                                const idToShow = matchedC.contract_id || matchedC.id;
                                return (
                                  <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold px-2 py-0.5 rounded-md bg-indigo-50/90 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border border-indigo-300 dark:border-indigo-800/40">
                                    <FileCheck2 className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />
                                    <span>{idToShow}</span>
                                  </span>
                                );
                              }
                              return <span className="text-slate-500 font-mono text-[11px]">-</span>;
                            })()}
                          </td>

                          <td className="py-3 px-3">
                            <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-semibold text-[11px]">
                              {getUtenzaIcon(s.tipoUtenza)}
                              {s.tipoUtenza}
                            </span>
                          </td>

                          <td className="py-3 px-3 font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap">
                            {s.periodoDa} - {s.periodoA}
                          </td>

                          <td className="py-3 px-3 text-center">
                            <span className="font-mono font-semibold text-indigo-700 dark:text-indigo-300">
                              {item.ggFittoInquilino} gg
                            </span>
                            <span className="text-[10px] text-slate-500 block">
                              su {item.ripartizione.ggTotali} gg totali
                            </span>
                          </td>

                          <td className="py-3 px-3 text-right font-mono text-slate-700 dark:text-slate-300">
                            € {s.importoTotale.toFixed(2)}
                          </td>

                          <td className="py-3 px-3 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400 text-sm whitespace-nowrap">
                            € {item.quotaInquilino.toFixed(2)}
                            {hasManualOverride && (
                              <span className="block text-[10px] text-amber-700 dark:text-amber-300 font-normal">Quota Manuale</span>
                            )}
                          </td>

                          <td className="py-3 px-3 text-right font-mono text-amber-700 dark:text-amber-300 whitespace-nowrap">
                            € {item.quotaProprietario.toFixed(2)}
                          </td>

                          <td className="py-3 px-3 text-center">
                            {onTogglePayment ? (
                              <button
                                onClick={() => onTogglePayment(s.id)}
                                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold transition cursor-pointer ${
                                  s.pagata 
                                    ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                                    : 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                                }`}
                              >
                                {s.pagata ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                                <span>{s.pagata ? 'Pagata' : 'Da Pagare'}</span>
                              </button>
                            ) : (
                              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                s.pagata
                                  ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                              }`}>
                                {s.pagata ? 'Pagata' : 'Da Pagare'}
                              </span>
                            )}
                          </td>

                          <td className="py-3 px-3 text-center whitespace-nowrap">
                            <div className="flex items-center justify-center gap-1.5">
                              {/* 1. Modifica Quota Manuale Ampia e Visibile */}
                              <button
                                onClick={() => handleOpenOverrideModal(item)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-slate-900 dark:text-white bg-white dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 border-2 border-slate-300 dark:border-[#334155] hover:border-cyan-400 rounded-xl transition cursor-pointer active:scale-95 shadow-sm"
                                title="✏️ Modifica Quota Inquilino / Proprietario"
                              >
                                <Pencil className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                                <span>Modifica Quota</span>
                              </button>

                              {/* 2. Rimuovi da Estratto Conto (Punto 7) */}
                              <button
                                onClick={() => handleExcludeFromStatement(s)}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:text-slate-900 dark:hover:text-white bg-rose-50/90 dark:bg-rose-950/70 hover:bg-rose-100 dark:hover:bg-rose-900 border border-rose-300 dark:border-rose-800/50 rounded-lg transition"
                                title="🗑️ Rimuovi da Estratto Conto Inquilino (conserva bolletta nel fabbricato)"
                              >
                                <Trash2 className="w-3 h-3 text-rose-600 dark:text-rose-400" />
                                <span className="hidden sm:inline">Rimuovi</span>
                              </button>

                              {/* Info Formula Ripartizione */}
                              <button
                                onClick={() => setDetailModalItem(item.ripartizione)}
                                className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg transition"
                                title="Dettaglio Formula Ripartizione"
                              >
                                <Info className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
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

            {/* Riepilogo a piè di tabella */}
            <div className="p-4 bg-slate-100/80 dark:bg-slate-950/80 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <span className="text-slate-600 dark:text-slate-400">
                Totale ripartito su <strong className="text-slate-900 dark:text-white font-mono">{dettagliSpeseSingoloInquilino.length}</strong> fatture durante il periodo di fitto
              </span>
              <div className="flex items-center gap-2">
                <span className="text-slate-700 dark:text-slate-300">Totale a carico di {currentInquilino.nome}:</span>
                <span className="text-base font-bold font-mono text-emerald-600 dark:text-emerald-400">
                  € {totaleQuotaInquilinoSingolo.toFixed(2)}
                </span>
              </div>
            </div>
          </div>

          {/* 5. SEZIONE CONSULTAZIONE & NAVIGAZIONE A RICEVUTE DI FITTO (v5.22) */}
          <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-[#334155] shadow-xl space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Receipt className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                  <h4 className="text-base font-bold text-slate-900 dark:text-white">
                    Vista Consultazione Quote & Ripartizioni Utenze
                  </h4>
                  {currentTarget && (
                    <span className="text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-lg bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border border-indigo-300 dark:border-indigo-800/60">
                      {currentTarget.contract_id || currentTarget.contrattoId || currentTarget.immobile}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-900 dark:text-white font-medium">
                  Le quote sopra calcolate sono ripartite in base ai giorni di locazione effettiva (criterio pro-rata temporale). La schermata di ripartizione è una vista di consultazione e calcolo: per generare e stampare le ricevute mensili (canone + bollette abbinate) accedi alla sub-tab dedicata.
                </p>
              </div>

              {onNavigateToRicevute && (
                <button
                  type="button"
                  onClick={onNavigateToRicevute}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-lg shadow-indigo-500/15 dark:shadow-indigo-950/50 border-2 border-indigo-400/50 transition cursor-pointer self-start sm:self-auto flex-shrink-0"
                >
                  <Receipt className="w-4 h-4" />
                  <span>Vai a Ricevute di Fitto (Prospetto Ciclico & Stampa)</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Schede di Riepilogo Sintetico Consultazione */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
              <div className="p-3.5 bg-slate-100 dark:bg-slate-950 rounded-2xl border-2 border-slate-300 dark:border-[#334155]">
                <span className="text-[11px] font-bold text-slate-900 dark:text-white block">Bollette Ripartite per {currentInquilino.nome}</span>
                <span className="text-lg font-bold font-mono text-slate-900 dark:text-white mt-1 block">
                  {dettagliSpeseSingoloInquilino.length} fatture
                </span>
              </div>
              <div className="p-3.5 bg-slate-100 dark:bg-slate-950 rounded-2xl border-2 border-slate-300 dark:border-[#334155]">
                <span className="text-[11px] font-bold text-slate-900 dark:text-white block">Totale Quota a Carico Conduttore</span>
                <span className="text-lg font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-1 block">
                  € {totaleQuotaInquilinoSingolo.toFixed(2)}
                </span>
              </div>
              <div className="p-3.5 bg-slate-100 dark:bg-slate-950 rounded-2xl border-2 border-slate-300 dark:border-[#334155]">
                <span className="text-[11px] font-bold text-slate-900 dark:text-white block">Stato Pagamenti Utenze</span>
                <span className="text-xs font-bold text-slate-900 dark:text-white mt-1 block">
                  <span className="text-emerald-600 dark:text-emerald-400 font-mono">€ {quotaSaldataSingolo.toFixed(2)} saldati</span>
                  {' • '}
                  <span className="text-amber-600 dark:text-amber-400 font-mono">€ {quotaResiduaSingolo.toFixed(2)} da saldare</span>
                </span>
              </div>
            </div>
          </div>

          {/* Sezione Spese Escluse dall'Estratto Conto (Punto 7.3) */}
          {speseEscluseDallEstrattoConto.length > 0 && (
            <div className="p-4 rounded-3xl bg-amber-50/90 dark:bg-amber-950/20 border border-amber-300 dark:border-amber-800/40 text-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300 font-semibold">
                  <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 flex-shrink-0" />
                  <span>
                    {speseEscluseDallEstrattoConto.length} {speseEscluseDallEstrattoConto.length === 1 ? 'bolletta rimossa' : 'bollette rimosse'} dall'estratto conto di {currentInquilino.nome}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowExcludedSection(!showExcludedSection)}
                  className="text-amber-600 dark:text-amber-400 hover:text-amber-800 dark:hover:text-amber-200 underline font-semibold text-left sm:text-right cursor-pointer"
                >
                  {showExcludedSection ? 'Nascondi elenco spese escluse' : 'Visualizza e ripristina bollette'}
                </button>
              </div>

              {showExcludedSection && (
                <div className="mt-3 pt-3 border-t border-amber-300 dark:border-amber-900/40 space-y-2">
                  {speseEscluseDallEstrattoConto.map((exItem) => (
                    <div key={exItem.bolletta.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-100/80 dark:bg-slate-950/80 p-3 rounded-2xl border border-slate-200 dark:border-slate-800">
                      <div>
                        <span className="font-bold font-mono text-slate-900 dark:text-white text-xs">{exItem.bolletta.numeroBolletta}</span>
                        <span className="text-slate-600 dark:text-slate-400 ml-1.5 font-medium">{exItem.bolletta.fornitore}</span>
                        <span className="text-indigo-600 dark:text-indigo-400 ml-1.5 font-semibold">({exItem.bolletta.tipoUtenza})</span>
                        <span className="text-slate-500 ml-2 font-mono">• Totale: € {exItem.bolletta.importoTotale.toFixed(2)}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRestoreToStatement(exItem.bolletta)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition shadow cursor-pointer self-start sm:self-auto"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Ripristina in Estratto Conto</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

        </div>
      )}

      {/* CASO B: VISTA FABBRICATO ("TUTTI GLI INQUILINI / VISTA FABBRICATO") O SOLO PROPRIETARIO */}
      {isVistaFabbricatoOProprietario && (
        <div className="space-y-4">
          
          {/* Scheda Riepilogo Fabbricato & 3 KPI Totali Generali (Foto 1) */}
          <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4 pb-4 border-b border-slate-200 dark:border-slate-800/80">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-mono font-bold px-2.5 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border border-indigo-300 dark:border-indigo-800/40">
                    {selectedImmobile}
                  </span>
                  <span className="text-xs font-mono font-bold px-2.5 py-0.5 rounded-md bg-sky-50 dark:bg-sky-950 text-sky-700 dark:text-sky-300 border border-sky-300 dark:border-sky-800/40 flex items-center gap-1">
                    <UserCheck className="w-3 h-3 text-sky-600 dark:text-sky-400" />
                    Proprietario: {proprietarioNomeFisso}
                  </span>
                  {filterSoloProprietario && (
                    <span className="text-xs font-mono font-black px-2.5 py-0.5 rounded-md bg-amber-500 text-slate-950 flex items-center gap-1 shadow-sm">
                      <Building className="w-3.5 h-3.5 text-slate-950" />
                      FILTRO SOLO PROPRIETARIO ATTIVO
                    </span>
                  )}
                </div>
                <h4 className="text-sm sm:text-lg font-bold text-slate-900 dark:text-white mt-1.5 flex items-center gap-2 flex-wrap line-clamp-2 leading-tight">
                  <Building className="w-5 h-5 text-indigo-600 dark:text-indigo-400 flex-shrink-0" />
                  <span>
                    {filterSoloProprietario 
                      ? 'Quadro Spese del Solo Proprietario (Sfitti & Quota Proprietà)' 
                      : 'Quadro Generale Spese & Ripartizioni del Fabbricato'}
                  </span>
                  <InfoButton 
                    title={filterSoloProprietario ? 'Spese Proprietario' : 'Quadro Fabbricato'}
                    text={filterSoloProprietario
                      ? 'Visualizzazione isolata delle bollette con quote a carico del proprietario, spese non ripartibili e periodi di sfitto. I contratti/inquilini sono automaticamente esclusi.'
                      : "Visualizzazione d'insieme di tutte le bollette registrate sull'immobile con le quote calcolate in tempo reale."}
                  />
                </h4>
              </div>
            </div>

            {/* 3 KPI Generali Fabbricato (Foto 1) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-4 rounded-2xl bg-slate-100/80 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800">
                <span className="text-xs text-slate-600 dark:text-slate-400 block font-medium">
                  {filterSoloProprietario ? 'Totale Spese con Quota Proprietario' : 'Totale Bollette Selezionate'}
                </span>
                <strong className="text-xl font-bold font-mono text-slate-900 dark:text-white block mt-1">
                  € {totaleGeneraleImmobile.toFixed(2)}
                </strong>
                <span className="text-[11px] text-slate-500 block mt-0.5">
                  {speseFiltrate.length} fatture {filterSoloProprietario ? '(Filtro Solo Proprietario)' : `con filtro "${filterUtenza}"`}
                </span>
              </div>

              <div className="p-4 rounded-2xl bg-slate-100/80 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800">
                <span className="text-xs text-indigo-700 dark:text-indigo-300 block font-medium">Quota a Carico Inquilini</span>
                <strong className="text-xl font-bold font-mono text-indigo-600 dark:text-indigo-400 block mt-1">
                  € {totaleQuotaInquiliniGenerale.toFixed(2)}
                </strong>
                <span className="text-[11px] text-slate-500 block mt-0.5">
                  {filterSoloProprietario ? 'Pro-quota inquilini nelle bollette miste' : 'Ripartito sui giorni effettivi di locazione'}
                </span>
              </div>

              <div className="p-4 rounded-2xl bg-slate-100/80 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800">
                <span className="text-xs text-amber-700 dark:text-amber-300 block font-medium">Quota a Carico Proprietario</span>
                <strong className="text-xl font-bold font-mono text-amber-600 dark:text-amber-400 block mt-1">
                  € {totaleQuotaProprietarioGenerale.toFixed(2)}
                </strong>
                <span className="text-[11px] text-slate-500 block mt-0.5">
                  Periodi sfitti & spese proprietario
                </span>
              </div>
            </div>
          </div>

          {/* Tabella Completa Tutte le Bollette del Fabbricato (Foto 1) */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden bg-white dark:bg-slate-900 shadow-xl">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse min-w-[750px]">
                <thead className="bg-slate-100 dark:bg-slate-950 text-slate-600 dark:text-slate-400 font-semibold border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-3 px-4">N° Bollet / Fornitore</th>
                    {isAll && <th className="py-3 px-3">Immobile</th>}
                    <th className="py-3 px-3">Contratto Associato (contract_id)</th>
                    <th className="py-3 px-3">Bollet (Utenza)</th>
                    <th className="py-3 px-3">Periodo (da - a)</th>
                    <th className="py-3 px-3 text-center">gg_totali / fitto / sfitto</th>
                    <th className="py-3 px-3 text-right">Importo (€)</th>
                    <th className="py-3 px-3 text-right text-indigo-600 dark:text-indigo-400 font-bold">Quota Inquilino</th>
                    <th className="py-3 px-3 text-right text-amber-600 dark:text-amber-400 font-bold">Quota Proprietario</th>
                    <th className="py-3 px-3">POD & Consumo</th>
                    <th className="py-3 px-3 text-center">Stato</th>
                    <th className="py-3 px-3 text-center">Azioni</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-850">
                  {speseFiltrate.length === 0 ? (
                    <tr>
                      <td colSpan={isAll ? 12 : 11} className="py-12 text-center text-slate-500">
                        {filterSoloProprietario
                          ? `Nessuna spesa con quota proprietario o periodo di sfitto trovata per ${selectedImmobile} con il filtro ${filterUtenza}.`
                          : `Nessuna spesa trovata per la proprietà ${selectedImmobile} con il filtro ${filterUtenza}.`}
                      </td>
                    </tr>
                  ) : (
                    speseFiltrate.flatMap((s) => {
                      const c = calcolaRipartizioneBolletta(s, immobili, inquilini, contratti);
                      
                      // RIPARTIZIONE SPLIT-ROW: se la spesa copre PIÙ CONTRATTI DIVERSI, genera una riga distinta per CIASCUN contratto coinvolto (v5.01)
                      // Se il filtro "Solo Proprietario" è ON, non splittiamo per inquilini ma mostriamo una riga consolidata dell'onere proprietà
                      if (c.dettagliInquilini.length > 1 && !filterSoloProprietario) {
                        return c.dettagliInquilini.map((d, dIdx) => (
                          <tr key={`${s.id}-split-${d.contract_id || d.contrattoId || dIdx}`} className="hover:bg-slate-100/50 dark:hover:bg-slate-850/50 transition">
                            <td className="py-3 px-4">
                              <span className="font-bold font-mono text-slate-900 dark:text-white text-xs block">
                                {s.numeroBolletta}
                              </span>
                              <span className="text-[11px] text-slate-600 dark:text-slate-400 block">
                                {s.fornitore}
                              </span>
                              <div className="mt-1 flex flex-wrap gap-1">
                                <span className="inline-flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                                  Pro-Quota Multi-Contratto
                                </span>
                                {s.allegati && s.allegati.length > 0 && (
                                  <button
                                    onClick={() => setViewingAllegati({
                                      title: `Bolletta N° ${s.numeroBolletta} (${s.fornitore})`,
                                      subtitle: `Utenza ${s.tipoUtenza} • Periodo ${s.periodoDa} - ${s.periodoA}`,
                                      allegati: s.allegati || []
                                    })}
                                    className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-50/90 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 border border-indigo-300 dark:border-indigo-800/60 hover:bg-indigo-100 dark:hover:bg-indigo-900 transition"
                                    title="Visualizza allegati bolletta"
                                  >
                                    <Paperclip className="w-2.5 h-2.5 text-sky-600 dark:text-sky-400" />
                                    <span>{s.allegati.length}</span>
                                  </button>
                                )}
                              </div>
                            </td>

                            {isAll && (
                              <td className="py-3 px-3">
                                <span className="font-mono font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50/90 dark:bg-indigo-950/70 px-2 py-0.5 rounded-md border border-indigo-300 dark:border-indigo-800/40 text-[11px]">
                                  {s.immobile}
                                </span>
                              </td>
                            )}

                            <td className="py-3 px-3 whitespace-nowrap">
                              {(() => {
                                const splitTech = (d.contract_id && d.contract_id.startsWith('contratto-')) || (d.contrattoId && d.contrattoId.startsWith('contratto-'));
                                const splitDisplay = (!splitTech && d.contract_id) ? d.contract_id : 'Contratto Locazione';
                                return (
                                  <div>
                                    <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border border-indigo-300 dark:border-indigo-800/50">
                                      <FileCheck2 className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />
                                      <span>{splitDisplay}</span>
                                    </span>
                                    <span className="text-[10px] text-slate-600 dark:text-slate-400 block font-sans truncate max-w-[150px]" title={d.inquilinoNome}>
                                      {d.inquilinoNome}
                                    </span>
                                  </div>
                                );
                              })()}
                            </td>

                            <td className="py-3 px-3">
                              <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-semibold text-[11px]">
                                {getUtenzaIcon(s.tipoUtenza)}
                                {s.tipoUtenza}
                              </span>
                            </td>

                            <td className="py-3 px-3 whitespace-nowrap font-mono text-slate-700 dark:text-slate-300">
                              {s.periodoDa} - {s.periodoA}
                            </td>

                            <td className="py-3 px-3 text-center">
                              <div className="inline-flex items-center gap-1 font-mono text-[11px]">
                                <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">{c.ggTotali} gg</span>
                                <span className="text-slate-600">/</span>
                                <span className="px-1.5 py-0.5 rounded bg-indigo-50/90 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 font-bold" title="Giorni locati con questo contratto">{d.ggFitto} f</span>
                                <span className="text-slate-600">/</span>
                                <span className="px-1.5 py-0.5 rounded bg-amber-50/90 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 font-bold" title="Giorni sfitti totali nel periodo">{c.ggSfitti} s</span>
                              </div>
                            </td>

                            <td className="py-3 px-3 text-right font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap">
                              <div>€ {s.importoTotale.toFixed(2)}</div>
                              <div className="text-[9px] text-slate-500 font-normal">tot. doc</div>
                            </td>

                            <td className="py-3 px-3 text-right font-mono font-bold text-indigo-600 dark:text-indigo-400 whitespace-nowrap">
                              € {d.quotaInquilino.toFixed(2)}
                            </td>

                            <td className="py-3 px-3 text-right font-mono font-bold text-amber-700 dark:text-amber-300 whitespace-nowrap">
                              € {c.importoProprietario.toFixed(2)}
                              <div className="text-[9px] text-slate-500 font-normal">sfitti residui</div>
                            </td>

                            <td className="py-3 px-3 text-[11px]">
                              {s.pod && <div className="font-mono text-slate-700 dark:text-slate-300">{s.pod}</div>}
                              {s.consumoAcquaLuce && <div className="text-slate-600 dark:text-slate-400 font-mono">{s.consumoAcquaLuce}</div>}
                              {!s.pod && !s.consumoAcquaLuce && <span className="text-slate-600">-</span>}
                            </td>

                            <td className="py-3 px-3 text-center">
                              {onTogglePayment ? (
                                <button
                                  onClick={() => onTogglePayment(s.id)}
                                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold transition cursor-pointer ${
                                    s.pagata
                                      ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                                      : 'bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-500/30'
                                  }`}
                                >
                                  {s.pagata ? 'Pagata' : 'In Sospeso'}
                                </button>
                              ) : (
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                  s.pagata ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300' : 'bg-rose-500/20 text-rose-700 dark:text-rose-300'
                                }`}>
                                  {s.pagata ? 'Pagata' : 'In Sospeso'}
                                </span>
                              )}
                            </td>

                            <td className="py-3 px-3 text-center whitespace-nowrap">
                              <div className="flex items-center justify-center gap-1">
                                <button
                                  onClick={() => setDetailModalItem(c)}
                                  className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg transition"
                                  title="Visualizza Dettaglio Ripartizione"
                                >
                                  <Info className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                                </button>
                                {onEditExpense && (
                                  <button
                                    onClick={() => onEditExpense(s)}
                                    className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-indigo-800 dark:hover:text-indigo-300 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg transition"
                                    title="Modifica"
                                  >
                                    <Wrench className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                {onDeleteExpense && (
                                  <button
                                    onClick={() => onDeleteExpense(s.id)}
                                    className="p-1.5 text-rose-500 hover:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-950/40 rounded-lg transition cursor-pointer"
                                    title="Elimina"
                                  >
                                    <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ));
                      }

                      // Caso standard con 0 o 1 contratto associato (o vista consolidata per il solo proprietario)
                      const singleDetail = c.dettagliInquilini[0];
                      const cId = filterSoloProprietario
                        ? (c.ggFitto > 0 ? (c.dettagliInquilini.length > 1 ? `Multi-Contratto (${c.ggFitto}f / ${c.ggSfitti}s)` : (singleDetail?.contract_id || singleDetail?.contrattoId || 'Parz. Locato')) : '- (100% Sfitto)')
                        : (singleDetail?.contract_id || singleDetail?.contrattoId || s.contract_id || s.contrattoId);
                      const inqNome = filterSoloProprietario
                        ? (c.ggFitto > 0 ? (c.dettagliInquilini.length > 1 ? 'Inquilini Multipli' : (singleDetail?.inquilinoNome || 'Inquilino')) : 'Nessuno (Sfitto)')
                        : (singleDetail?.inquilinoNome || s.inquilinoNome);

                      return (
                        <tr key={s.id} className="hover:bg-slate-100/50 dark:hover:bg-slate-850/50 transition">
                          <td className="py-3 px-4">
                            <span className="font-bold font-mono text-slate-900 dark:text-white text-xs block">
                              {s.numeroBolletta}
                            </span>
                            <span className="text-[11px] text-slate-600 dark:text-slate-400 block">
                              {s.fornitore}
                            </span>
                            {s.allegati && s.allegati.length > 0 && (
                              <button
                                onClick={() => setViewingAllegati({
                                  title: `Bolletta N° ${s.numeroBolletta} (${s.fornitore})`,
                                  subtitle: `Utenza ${s.tipoUtenza} • Periodo ${s.periodoDa} - ${s.periodoA}`,
                                  allegati: s.allegati || []
                                })}
                                className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-50/90 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 border border-indigo-300 dark:border-indigo-800/60 hover:bg-indigo-100 dark:hover:bg-indigo-900 transition mt-1"
                                title="Visualizza allegati bolletta"
                              >
                                <Paperclip className="w-2.5 h-2.5 text-sky-600 dark:text-sky-400" />
                                <span>{s.allegati.length} {s.allegati.length === 1 ? 'allegato' : 'allegati'}</span>
                              </button>
                            )}
                          </td>

                          {isAll && (
                            <td className="py-3 px-3">
                              <span className="font-mono font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50/90 dark:bg-indigo-950/70 px-2 py-0.5 rounded-md border border-indigo-300 dark:border-indigo-800/40 text-[11px]">
                                {s.immobile}
                              </span>
                            </td>
                          )}

                          <td className="py-3 px-3 whitespace-nowrap">
                            {(() => {
                              const isProprietarioOnly = s.destinazioneSpesa === 'proprietario_non_ripartibile' || s.nonRipartibile;
                              const isZeroFitto = c.ggFitto === 0;

                              if (isProprietarioOnly) {
                                return (
                                  <div>
                                    <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-800/50">
                                      🏛️ PROPRIETARIO
                                    </span>
                                    <span className="text-[10px] text-slate-600 dark:text-slate-400 block font-sans truncate max-w-[150px]">
                                      {proprietarioNomeFisso}
                                    </span>
                                  </div>
                                );
                              }

                              if (isZeroFitto) {
                                return (
                                  <div>
                                    <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-50/90 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-800/40">
                                      🏠 (Sfitto)
                                    </span>
                                    <span className="text-[10px] text-slate-600 dark:text-slate-400 block font-sans">
                                      Periodo Sfitto
                                    </span>
                                  </div>
                                );
                              }

                              if (cId && cId !== '- (100% Sfitto)') {
                                const isTech = cId.startsWith('contratto-') || cId.startsWith('cont-');
                                const displayCId = !isTech ? cId : 'Contratto Locazione';
                                return (
                                  <div>
                                    <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border border-indigo-300 dark:border-indigo-800/50">
                                      <FileCheck2 className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />
                                      <span>{displayCId}</span>
                                    </span>
                                    {inqNome && (
                                      <span className="text-[10px] text-slate-600 dark:text-slate-400 block font-sans truncate max-w-[150px]" title={inqNome}>
                                        {inqNome}
                                      </span>
                                    )}
                                  </div>
                                );
                              }

                              return (
                                <span className="text-amber-600 dark:text-amber-400 font-mono text-[11px] font-bold">
                                  {filterSoloProprietario ? '🏠 Sfitto / Quota Proprietà' : 'PROPRIETARIO (Sfitto)'}
                                </span>
                              );
                            })()}
                          </td>

                          <td className="py-3 px-3">
                            <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-semibold text-[11px]">
                              {getUtenzaIcon(s.tipoUtenza)}
                              {s.tipoUtenza}
                            </span>
                          </td>

                          <td className="py-3 px-3 whitespace-nowrap font-mono text-slate-700 dark:text-slate-300">
                            {s.periodoDa} - {s.periodoA}
                          </td>

                          <td className="py-3 px-3 text-center">
                            <div className="inline-flex items-center gap-1 font-mono text-[11px]">
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">{c.ggTotali} gg</span>
                              <span className="text-slate-600">/</span>
                              <span className="px-1.5 py-0.5 rounded bg-indigo-50/90 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 font-bold">{c.ggFitto} f</span>
                              <span className="text-slate-600">/</span>
                              <span className="px-1.5 py-0.5 rounded bg-amber-50/90 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 font-bold">{c.ggSfitti} s</span>
                            </div>
                          </td>

                          <td className="py-3 px-3 text-right font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap">
                            € {s.importoTotale.toFixed(2)}
                          </td>

                          <td className="py-3 px-3 text-right font-mono font-bold text-indigo-600 dark:text-indigo-400 whitespace-nowrap">
                            € {c.importoInquilino.toFixed(2)}
                          </td>

                          <td className={`py-3 px-3 text-right font-mono font-bold whitespace-nowrap ${
                            filterSoloProprietario ? 'text-amber-700 dark:text-amber-300 text-sm font-black' : 'text-amber-700 dark:text-amber-300'
                          }`}>
                            € {c.importoProprietario.toFixed(2)}
                          </td>

                          <td className="py-3 px-3 text-[11px]">
                            {s.pod && <div className="font-mono text-slate-700 dark:text-slate-300">{s.pod}</div>}
                            {s.consumoAcquaLuce && <div className="text-slate-600 dark:text-slate-400 font-mono">{s.consumoAcquaLuce}</div>}
                            {!s.pod && !s.consumoAcquaLuce && <span className="text-slate-600">-</span>}
                          </td>

                          <td className="py-3 px-3 text-center">
                            {onTogglePayment ? (
                              <button
                                onClick={() => onTogglePayment(s.id)}
                                className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold transition cursor-pointer ${
                                  s.pagata
                                    ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                                    : 'bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-500/30'
                                }`}
                              >
                                {s.pagata ? 'Pagata' : 'In Sospeso'}
                              </button>
                            ) : (
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                s.pagata ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300' : 'bg-rose-500/20 text-rose-700 dark:text-rose-300'
                              }`}>
                                {s.pagata ? 'Pagata' : 'In Sospeso'}
                              </span>
                            )}
                          </td>

                          <td className="py-3 px-3 text-center whitespace-nowrap">
                            <div className="flex items-center justify-center gap-1">
                              <button
                                onClick={() => setDetailModalItem(c)}
                                className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg transition"
                                title="Visualizza Dettaglio Ripartizione"
                              >
                                <Info className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                              </button>
                              {onEditExpense && (
                                <button
                                  onClick={() => onEditExpense(s)}
                                  className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-indigo-800 dark:hover:text-indigo-300 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg transition"
                                  title="Modifica"
                                >
                                  <Wrench className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {onDeleteExpense && (
                                <button
                                  onClick={() => onDeleteExpense(s.id)}
                                  className="p-1.5 text-rose-500 hover:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-950/40 rounded-lg transition cursor-pointer"
                                  title="Elimina"
                                >
                                  <Trash2 className="w-3.5 h-3.5 text-rose-500" />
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

            {/* Riepilogo a piè di tabella fabbricato */}
            <div className="p-4 bg-slate-100/80 dark:bg-slate-950/80 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <span className="text-slate-600 dark:text-slate-400">
                Totale Spese Fabbricato: <strong className="text-slate-900 dark:text-white font-mono">{speseFiltrate.length}</strong> bollette registrate
              </span>
              <div className="flex flex-wrap items-center gap-4">
                <div>
                  <span className="text-slate-600 dark:text-slate-400 mr-1.5">Quota Inquilini:</span>
                  <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400 text-sm">
                    € {totaleQuotaInquiliniGenerale.toFixed(2)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-600 dark:text-slate-400 mr-1.5">Quota Proprietario:</span>
                  <span className="font-mono font-bold text-amber-700 dark:text-amber-300 text-sm">
                    € {totaleQuotaProprietarioGenerale.toFixed(2)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-600 dark:text-slate-400 mr-1.5">Totale:</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white text-sm">
                    € {totaleGeneraleImmobile.toFixed(2)}
                  </span>
                </div>
              </div>
            </div>
          </div>

        </div>
      )}

      {/* MODAL DETTAGLIO RIPARTIZIONE E FORMULA */}
      {detailModalItem && (
        <div className="modal-overlay-responsive">
          <div className="modal-container-responsive max-w-xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 flex-shrink-0">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-indigo-500/20 text-indigo-600 dark:text-indigo-400">
                  <Receipt className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                    Dettaglio Calcolo: Bolletta N° {detailModalItem.bolletta.numeroBolletta}
                  </h4>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 font-mono">
                    {detailModalItem.bolletta.tipoUtenza} • {detailModalItem.bolletta.fornitore}
                  </p>
                </div>
              </div>
              <button 
                onClick={() => setDetailModalItem(null)}
                className="text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white p-1 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="py-4 space-y-3 text-xs overflow-y-auto">
              <div className="grid grid-cols-2 gap-2 text-center">
                <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <span className="text-[10px] text-slate-600 dark:text-slate-400 block">Periodo Fatturato</span>
                  <strong className="font-mono text-slate-900 dark:text-white text-xs">{detailModalItem.bolletta.periodoDa} - {detailModalItem.bolletta.periodoA}</strong>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <span className="text-[10px] text-slate-600 dark:text-slate-400 block">Importo Totale</span>
                  <strong className="font-mono text-emerald-600 dark:text-emerald-400 text-xs">€ {detailModalItem.bolletta.importoTotale.toFixed(2)}</strong>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                <span className="font-semibold text-slate-700 dark:text-slate-300 block">Ripartizione Quote:</span>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 dark:text-slate-400">Quota Inquilini ({detailModalItem.ggFitto} gg - {detailModalItem.percentualeFitto}%):</span>
                  <strong className="font-mono text-indigo-700 dark:text-indigo-300">€ {detailModalItem.importoInquilino.toFixed(2)}</strong>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 dark:text-slate-400">Quota Proprietario ({detailModalItem.ggSfitti} gg - {detailModalItem.percentualeSfitto}%):</span>
                  <strong className="font-mono text-amber-700 dark:text-amber-300">€ {detailModalItem.importoProprietario.toFixed(2)}</strong>
                </div>
              </div>

              {detailModalItem.dettagliInquilini.length > 0 && (
                <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                  <span className="font-semibold text-slate-700 dark:text-slate-300 block">Quote Singoli Inquilini:</span>
                  {detailModalItem.dettagliInquilini.map((di, idx) => (
                    <div key={idx} className="flex items-center justify-between py-1 border-b border-slate-200 dark:border-slate-900 last:border-0">
                      <div>
                        <span className="font-bold text-slate-900 dark:text-white block">{di.inquilinoNome}</span>
                        <span className="text-[10px] text-slate-600 dark:text-slate-400 font-mono">{di.ggFitto} giorni sovrapposti</span>
                      </div>
                      <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">€ {di.quotaInquilino.toFixed(2)}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="p-3 rounded-xl bg-slate-100/60 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-850">
                <span className="text-[10px] text-slate-500 block uppercase font-bold tracking-wider">Formula Applicata:</span>
                <p className="text-[11px] text-slate-700 dark:text-slate-300 font-mono mt-0.5 leading-relaxed">
                  {detailModalItem.formulaDescrizione}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL ALLEGATI BOLLETTA */}
      {viewingAllegati && (
        <ModalViewAllegati
          isOpen={true}
          onClose={() => setViewingAllegati(null)}
          title={viewingAllegati.title}
          subtitle={viewingAllegati.subtitle}
          allegati={viewingAllegati.allegati}
        />
      )}

      {/* MODAL MODIFICA QUOTA MANUALE & RIPRISTINO CALCOLATO (PUNTO 7.2) */}
      {overrideModalItem && currentInquilino && (
        <div className="modal-overlay-responsive">
          <div className="modal-container-responsive max-w-lg">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 flex-shrink-0">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-indigo-500/20 text-indigo-600 dark:text-indigo-400">
                  <Pencil className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                    Modifica Quota Spesa - {currentInquilino.nome}
                  </h4>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 font-mono">
                    Bolletta N° {overrideModalItem.bolletta.numeroBolletta} • {overrideModalItem.bolletta.fornitore} ({overrideModalItem.bolletta.tipoUtenza})
                  </p>
                </div>
              </div>
              <button 
                onClick={() => setOverrideModalItem(null)}
                className="text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white p-1 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="py-4 space-y-4 text-xs">
              {/* Quadro Dati Bolletta */}
              <div className="grid grid-cols-2 gap-2 text-center">
                <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <span className="text-[10px] text-slate-600 dark:text-slate-400 block">Totale Bolletta Generale</span>
                  <strong className="font-mono text-slate-900 dark:text-white text-sm">
                    € {overrideModalItem.bolletta.importoTotale.toFixed(2)}
                  </strong>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <span className="text-[10px] text-slate-600 dark:text-slate-400 block">Quota Calcolata Pro-Rata</span>
                  <strong className="font-mono text-emerald-600 dark:text-emerald-400 text-sm">
                    € {overrideModalItem.quotaOriginale.toFixed(2)}
                  </strong>
                </div>
              </div>

              {/* Campi Input con supporto virgola e punto */}
              <div className="space-y-3 bg-slate-100/70 dark:bg-slate-950/70 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Quota Inquilino (€) - {currentInquilino.nome}
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      value={overrideModalItem.quotaInquilinoInput}
                      onChange={(e) => {
                        const val = e.target.value;
                        const inqNum = parseDecimal(val);
                        const autoProp = Math.max(0, overrideModalItem.bolletta.importoTotale - inqNum);
                        setOverrideModalItem({
                          ...overrideModalItem,
                          quotaInquilinoInput: val,
                          quotaProprietarioInput: autoProp.toFixed(2),
                        });
                      }}
                      placeholder="es. 45,50 oppure 45.50"
                      className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-mono text-sm focus:border-indigo-500 focus:outline-none"
                    />
                    <span className="absolute right-3 top-2.5 text-slate-500 font-mono text-xs">EUR</span>
                  </div>
                  <span className="text-[10px] text-slate-600 dark:text-slate-400 mt-0.5 block">
                    Supporta sia virgola (,) che punto (.).
                  </span>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Quota Proprietario (€)
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      value={overrideModalItem.quotaProprietarioInput}
                      onChange={(e) => {
                        setOverrideModalItem({
                          ...overrideModalItem,
                          quotaProprietarioInput: e.target.value,
                        });
                      }}
                      placeholder="es. 12,30 oppure 12.30"
                      className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-mono text-sm focus:border-indigo-500 focus:outline-none"
                    />
                    <span className="absolute right-3 top-2.5 text-slate-500 font-mono text-xs">EUR</span>
                  </div>
                </div>
              </div>

              {/* Pulsante Ripristina Calcolato (Punto 7.2) */}
              <div className="p-3 rounded-2xl bg-indigo-50/90 dark:bg-indigo-950/40 border border-indigo-300 dark:border-indigo-900/50 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <RotateCcw className="w-4 h-4 text-indigo-600 dark:text-indigo-400 flex-shrink-0" />
                  <span className="text-[11px] text-slate-700 dark:text-slate-300">
                    Vuoi azzerare le modifiche manuali e ricalcolare la quota originaria pro-rata?
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleResetToCalculated}
                  className="px-3 py-1.5 rounded-xl bg-indigo-600/80 hover:bg-indigo-600 text-slate-900 dark:text-white font-bold text-xs whitespace-nowrap transition cursor-pointer shadow flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Ripristina Calcolato</span>
                </button>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setOverrideModalItem(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-300 text-xs font-semibold transition"
              >
                Annulla
              </button>
              <button
                type="button"
                onClick={handleSaveOverrideModal}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition shadow-md shadow-emerald-500/15 dark:shadow-emerald-950/50 cursor-pointer"
              >
                Salva Override Quota
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
