/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { 
  Receipt, 
  Users, 
  Calculator, 
  Filter, 
  Zap, 
  Droplets, 
  Flame, 
  Trash2, 
  Building, 
  Wrench, 
  Plus, 
  FileSpreadsheet, 
  ShieldAlert, 
  HelpCircle,
  Info,
  FileCheck2,
  FileText,
  Paperclip,
  ChevronLeft,
  ChevronRight,
  UserCheck
} from 'lucide-react';
import { 
  ContrattoAllegato,
  ContrattoFitto, 
  Immobile, 
  Inquilino, 
  Proprietario,
  RipartizioneDettaglio, 
  SpesaBolletta, 
  SpesaManutenzione,
  SubTabFitto, 
  TipoUtenza,
  RicevutaFitto 
} from '../../types';
import { matchesImmobile, normalizeImmobile } from '../../utils/dateCalculations';
import { calcolaRipartizioneBolletta } from '../../utils/ripartizione';
import { PropertySelector } from '../PropertySelector';
import { StoricoInquilini } from '../StoricoInquilini';
import { StoricoSpeseInquilino } from '../StoricoSpeseInquilino';
import { ModalViewAllegati } from '../ModalViewAllegati';
import { ViewManutenzioni } from './ViewManutenzioni';
import { SubTabRicevuteContestuali } from './SubTabRicevuteContestuali';
import { SubTabBolletteOneri } from './SubTabBolletteOneri';
import { InfoButton } from '../InfoButton';
import { MenuNuoveAzioni } from '../MenuNuoveAzioni';

interface ViewFittoRipartizioniProps {
  immobili: Immobile[];
  inquilini: Inquilino[];
  contratti: ContrattoFitto[];
  spese: SpesaBolletta[];
  proprietari?: Proprietario[];
  manutenzioni?: SpesaManutenzione[];
  ricevute?: RicevutaFitto[];
  selectedImmobile: string;
  onSelectImmobile: (imm: string) => void;
  onOpenAddExpenseModal: () => void;
  onOpenTabSpeseEditor: () => void;
  onOpenNewContractModal: () => void;
  onOpenAddTenantModal: () => void;
  onOpenNewPropertyModal: () => void;
  onEditExpense: (spesa: SpesaBolletta) => void;
  onUpdateExpense?: (spesa: SpesaBolletta) => void;
  onDeleteExpense: (id: string) => void;
  onTogglePayment: (id: string) => void;
  onEditTenant: (inq: Inquilino) => void;
  onDeleteTenant: (id: string) => void;
  onEditContract?: (c: ContrattoFitto) => void;
  onDeleteContract?: (id: string) => void;
  onSaveManutenzione?: (m: SpesaManutenzione) => void;
  onDeleteManutenzione?: (id: string) => void;
  onSaveRicevuta?: (ric: RicevutaFitto) => void;
  onSaveMultipleRicevute?: (rics: RicevutaFitto[]) => void;
  onNavigateToRicevute?: () => void;
  onMarkSpeseQuietanziate?: (speseIds: string[], inqId: string, inqNome: string) => void;
  initialSubTab?: SubTabFitto;
  targetInquilinoId?: string;
}

export const ViewFittoRipartizioni: React.FC<ViewFittoRipartizioniProps> = ({
  immobili,
  inquilini,
  contratti,
  spese,
  proprietari = [],
  manutenzioni = [],
  ricevute = [],
  selectedImmobile,
  onSelectImmobile,
  onOpenAddExpenseModal,
  onOpenTabSpeseEditor,
  onOpenNewContractModal,
  onOpenAddTenantModal,
  onOpenNewPropertyModal,
  onEditExpense,
  onUpdateExpense,
  onDeleteExpense,
  onTogglePayment,
  onEditTenant,
  onDeleteTenant,
  onEditContract,
  onDeleteContract,
  onSaveManutenzione,
  onDeleteManutenzione,
  onSaveRicevuta,
  onSaveMultipleRicevute,
  onNavigateToRicevute,
  onMarkSpeseQuietanziate,
  initialSubTab = 'storico_spese_inquilino',
  targetInquilinoId,
}) => {
  // Sotto-sezioni: "Spese & Utenze (Estratto Conto)", "Inquilini & Contratti", "Spese Manutenzione", "Visualizza Ripartizione", "Ricevute di Fitto"
  const [activeSubTab, setActiveSubTab] = useState<SubTabFitto>(() => {
    if (initialSubTab && initialSubTab !== 'tabella_spese') return initialSubTab;
    return 'storico_spese_inquilino';
  });

  // Target Contratto / Inquilino condiviso e sincronizzato tra le sub-tab
  const [sharedTargetKey, setSharedTargetKey] = useState<string>(targetInquilinoId || '');

  React.useEffect(() => {
    if (initialSubTab) {
      setActiveSubTab(initialSubTab === 'tabella_spese' ? 'storico_spese_inquilino' : initialSubTab);
    }
  }, [initialSubTab]);

  React.useEffect(() => {
    if (targetInquilinoId) {
      setSharedTargetKey(targetInquilinoId);
    }
  }, [targetInquilinoId]);

  // Filtri categoria spesa: [TUTTI] [LUCE] [ACQUA] [TARI] [ALTRE SPESE]
  const [filterUtenza, setFilterUtenza] = useState<'TUTTI' | 'LUCE' | 'ACQUA' | 'TARI' | 'ALTRE SPESE'>('TUTTI');
  const [viewingAllegati, setViewingAllegati] = useState<{ title: string; subtitle?: string; allegati: ContrattoAllegato[] } | null>(null);

  const isAllImmobili = selectedImmobile === 'TUTTI';

  // 1. Filtraggio simultaneo su Immobile (case-insensitive + trim)
  const speseFiltratePerImmobile = isAllImmobili
    ? spese
    : spese.filter(s => matchesImmobile(s.immobile, selectedImmobile));

  const manutenzioniPerImmobile = isAllImmobili
    ? manutenzioni
    : manutenzioni.filter(m => matchesImmobile(m.immobile, selectedImmobile));

  // 2. Filtraggio simultaneo su Tipologia Utenza
  const speseFiltrate = speseFiltratePerImmobile.filter(s => {
    if (filterUtenza === 'TUTTI') return true;
    if (filterUtenza === 'ALTRE SPESE') {
      return s.tipoUtenza === 'ALTRE SPESE' || s.tipoUtenza === 'MANUTENZIONE' || s.tipoUtenza === 'GAS' || s.tipoUtenza === 'CONDOMINIO';
    }
    return s.tipoUtenza === filterUtenza;
  });

  // Ricalcolo in tempo reale delle ripartizioni per le spese visibili
  const calcoliRipartizione: RipartizioneDettaglio[] = speseFiltrate.map(s => 
    calcolaRipartizioneBolletta(s, immobili, inquilini, contratti)
  );

  const totaleImporto = speseFiltrate.reduce((sum, s) => sum + s.importoTotale, 0);
  const totaleQuotaInquilini = calcoliRipartizione.reduce((sum, c) => sum + c.importoInquilino, 0);
  const totaleQuotaProprietario = calcoliRipartizione.reduce((sum, c) => sum + c.importoProprietario, 0);

  const isPermanentlyVacant = 
    normalizeImmobile(selectedImmobile) === 'casa mia-p1' ||
    immobili.find(i => matchesImmobile(i.codice, selectedImmobile))?.stato === 'permanentemente_sfitto';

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

  const availableGlobalTargets = React.useMemo(() => {
    const list: {
      key: string;
      id: string;
      contract_id: string;
      inquilinoId: string;
      inquilinoNome: string;
      immobile: string;
      dataInizio: string;
      dataFine: string;
      canoneMensile: number;
      isAttivo: boolean;
      label: string;
    }[] = [];

    const targetContratti = isAllImmobili
      ? contratti
      : contratti.filter(c => matchesImmobile(c.immobile, selectedImmobile));

    targetContratti.forEach(c => {
      const inq = inquilini.find(i => 
        (c.inquilinoId && i.id === c.inquilinoId) ||
        (i.nome && c.inquilinoNome && i.nome.trim().toLowerCase() === c.inquilinoNome.trim().toLowerCase())
      );
      const inqNome = c.inquilinoNome || inq?.nome || 'Inquilino';
      const dFine = (c.dataFineEffettiva && c.dataFineEffettiva.trim()) || 
                    (c.dataFineIniziale && c.dataFineIniziale.trim()) || 
                    inq?.dataUscita || 'In corso';
      const isAttivo = c.stato === 'attivo' && (!c.dataFineEffettiva || c.dataFineEffettiva.trim() === '');
      const key = `contract:${c.id}`;
      list.push({
        key,
        id: c.id,
        contract_id: c.contract_id || c.id,
        inquilinoId: c.inquilinoId || inq?.id || c.id,
        inquilinoNome: inqNome,
        immobile: c.immobile || selectedImmobile,
        dataInizio: c.dataInizio || inq?.dataEntrata || '',
        dataFine: dFine,
        canoneMensile: c.canoneMensile || inq?.canoneMensile || 0,
        isAttivo,
        label: `${inqNome} • ${c.immobile} (${isAttivo ? 'ATTIVO' : 'CESSATO'}) [${c.contract_id || c.id}]`,
      });
    });

    // Inquilini registrati senza contratto dedicato
    const targetInquilini = isAllImmobili
      ? inquilini
      : inquilini.filter(i => matchesImmobile(i.immobile, selectedImmobile));

    targetInquilini.forEach(i => {
      const alreadyInList = list.some(item => 
        item.inquilinoId === i.id || 
        item.inquilinoNome.trim().toLowerCase() === i.nome.trim().toLowerCase()
      );
      if (!alreadyInList) {
        const inqAttivo = i.attivo !== false && (!i.dataUscita || i.dataUscita.trim() === '');
        list.push({
          key: `tenant:${i.id}`,
          id: i.id,
          contract_id: `INQ-${i.id}`,
          inquilinoId: i.id,
          inquilinoNome: i.nome,
          immobile: i.immobile || selectedImmobile,
          dataInizio: i.dataEntrata || '',
          dataFine: i.dataUscita || 'In corso',
          canoneMensile: i.canoneMensile || 0,
          isAttivo: inqAttivo,
          label: `${i.nome} • ${i.immobile || selectedImmobile} (${inqAttivo ? 'ATTIVO' : 'CESSATO'})`,
        });
      }
    });

    return list;
  }, [contratti, inquilini, selectedImmobile, isAllImmobili]);

  const activeSelectedTarget = React.useMemo(() => {
    if (!sharedTargetKey || sharedTargetKey === 'TUTTI_INQUILINI') return null;
    return availableGlobalTargets.find(t => 
      t.key === sharedTargetKey || 
      t.id === sharedTargetKey || 
      t.contract_id === sharedTargetKey ||
      t.inquilinoId === sharedTargetKey ||
      (sharedTargetKey.startsWith('contract:') && sharedTargetKey.slice(9) === t.id) ||
      (sharedTargetKey.startsWith('ctr-') && sharedTargetKey.slice(4) === t.id) ||
      t.inquilinoNome.trim().toLowerCase() === sharedTargetKey.trim().toLowerCase()
    );
  }, [availableGlobalTargets, sharedTargetKey]);

  return (
    <div className="space-y-6 w-full max-w-full overflow-x-hidden">
      
      {/* 1. SELETTORE IMMOBILI IN ALTO */}
      <PropertySelector
        immobili={immobili}
        selectedImmobile={selectedImmobile}
        onSelectImmobile={onSelectImmobile}
        inquilini={inquilini}
        spese={spese}
      />

      {/* 1-BIS. CARD SELETTORE GLOBALE SINCRONIZZATO CONDUTTORE / CONTRATTO */}
      <div className="bg-gradient-to-r from-white dark:from-slate-900 via-slate-50 dark:via-slate-850 to-indigo-50/80 dark:to-indigo-950/40 p-4 sm:p-5 rounded-2xl border border-indigo-500/30 shadow-lg shadow-indigo-500/15 dark:shadow-indigo-950/20 backdrop-blur-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30">
                <UserCheck className="w-4 h-4" />
              </span>
              <span className="text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                Filtro Globale Sincronizzato
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700">
                Propagato su tutti i 5 Sub-Tab
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Seleziona un conduttore o contratto: l'estratto conto, i calcoli, lo storico e la lista delle ricevute/bollette si aggiornano all'istante.
            </p>
          </div>

          <div className="w-full md:w-auto flex-1 md:max-w-md">
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Conduttore / Contratto Associato
            </label>
            <select
              value={sharedTargetKey}
              onChange={(e) => {
                const newKey = e.target.value;
                setSharedTargetKey(newKey);
                if (newKey) {
                  const target = availableGlobalTargets.find(t => 
                    t.key === newKey || t.id === newKey || t.inquilinoId === newKey
                  );
                  if (target && !matchesImmobile(target.immobile, selectedImmobile) && selectedImmobile !== 'TUTTI') {
                    onSelectImmobile(target.immobile);
                  }
                }
              }}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100/90 dark:bg-slate-950/90 border border-indigo-500/40 text-slate-900 dark:text-white font-medium text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-inner"
            >
              <option value="">-- Tutti i Conduttori / Contratti ({availableGlobalTargets.length}) --</option>
              {availableGlobalTargets.map((item) => (
                <option key={item.key} value={item.key}>
                  {item.inquilinoNome} • {item.immobile} ({item.isAttivo ? 'ATTIVO' : 'CESSATO'}) - € {item.canoneMensile.toFixed(2)}/m
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* DETTAGLIO TARGET SELEZIONATO */}
        {activeSelectedTarget && (
          <div className="mt-3.5 pt-3.5 border-t border-indigo-500/20 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-slate-900 dark:text-white text-sm flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-indigo-400"></span>
                {activeSelectedTarget.inquilinoNome}
              </span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                activeSelectedTarget.isAttivo 
                  ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30' 
                  : 'bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-500/30'
              }`}>
                {activeSelectedTarget.isAttivo ? 'Contratto Attivo' : 'Cessato'}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-slate-100/80 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 font-mono text-[11px]">
                {activeSelectedTarget.immobile}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/20 font-mono text-[11px]">
                Canone: € {activeSelectedTarget.canoneMensile.toFixed(2)}/m
              </span>
              {activeSelectedTarget.dataInizio && (
                <span className="text-slate-600 dark:text-slate-400 text-[11px]">
                  Periodo: {activeSelectedTarget.dataInizio} → {activeSelectedTarget.dataFine}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setSharedTargetKey('')}
              className="text-[11px] text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 font-medium underline cursor-pointer"
            >
              Mostra Tutti
            </button>
          </div>
        )}
      </div>

      {/* 2. SUB-NAVIGAZIONE: INTERFACCIA A TESSERE (GRID CARDS) & FRECCE SU MOBILE (<768px) / BARRA HIGH-CONTRAST SU DESKTOP */}
      {(() => {
        const subTabsConfig: { id: SubTabFitto; label: string; icon: any; count?: number }[] = [
          { id: 'storico_spese_inquilino', label: 'Spese & Utenze (Estratto Conto)', icon: Receipt, count: speseFiltratePerImmobile.length },
          { id: 'storico_inquilini', label: 'Inquilini & Contratti', icon: Users },
          { id: 'spese_manutenzione', label: 'Manutenzione / Altre Spese', icon: Wrench, count: manutenzioniPerImmobile.length },
          { id: 'visualizza_ripartizione', label: 'Ripartizione', icon: Calculator },
          { id: 'ricevute_fitto_tab', label: '🧾 Ricevute di Fitto', icon: Receipt },
          { id: 'bollette_oneri_tab', label: '⚡ Bollette & Oneri', icon: Zap },
        ];
        const activeNormalized = activeSubTab === 'tabella_spese' ? 'storico_spese_inquilino' : activeSubTab;
        const currentSubTabIdx = subTabsConfig.findIndex(t => t.id === activeNormalized);
        const handlePrevSubTab = () => {
          const prevIdx = (currentSubTabIdx - 1 + subTabsConfig.length) % subTabsConfig.length;
          setActiveSubTab(subTabsConfig[prevIdx].id);
        };
        const handleNextSubTab = () => {
          const nextIdx = (currentSubTabIdx + 1) % subTabsConfig.length;
          setActiveSubTab(subTabsConfig[nextIdx].id);
        };

        return (
          <div className="space-y-3 border-b-2 border-slate-300 dark:border-[#334155] pb-3">
            {/* Mobile Header con Frecce ◀ / ▶ */}
            <div className="flex md:hidden items-center justify-between gap-2 p-2 bg-slate-100 dark:bg-[#1e293b] border-2 border-slate-300 dark:border-[#334155] rounded-2xl shadow-xl">
              <button
                type="button"
                onClick={handlePrevSubTab}
                className="p-2.5 rounded-xl bg-white dark:bg-[#0f172a] hover:bg-slate-100/80 dark:hover:bg-[#0f172a]/80 text-slate-900 dark:text-white border-2 border-slate-300 dark:border-[#334155] active:scale-95 transition cursor-pointer"
                title="Sotto-menu precedente"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              
              <div className="flex items-center gap-2 text-center truncate">
                {React.createElement(subTabsConfig[currentSubTabIdx]?.icon || Receipt, { className: "w-4 h-4 text-cyan-700 dark:text-[#06b6d4] flex-shrink-0" })}
                <span className="text-xs font-black text-slate-900 dark:text-white truncate">
                  {subTabsConfig[currentSubTabIdx]?.label}
                </span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white dark:bg-[#0f172a] text-cyan-700 dark:text-[#06b6d4] border border-slate-300 dark:border-[#334155] font-bold">
                  {currentSubTabIdx + 1}/{subTabsConfig.length}
                </span>
              </div>

              <div className="flex items-center gap-1 flex-shrink-0">
                <button
                  type="button"
                  onClick={handleNextSubTab}
                  className="p-2.5 rounded-xl bg-white dark:bg-[#0f172a] hover:bg-slate-100/80 dark:hover:bg-[#0f172a]/80 text-slate-900 dark:text-white border-2 border-slate-300 dark:border-[#334155] active:scale-95 transition cursor-pointer"
                  title="Sotto-menu successivo"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Mobile Grid Cards Layout (Tessere responsive con contorni marcati) */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 md:hidden">
              {subTabsConfig.map(tab => {
                const isActive = tab.id === activeNormalized;
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveSubTab(tab.id)}
                    className={`p-3 rounded-xl flex flex-col items-center justify-center text-center gap-1.5 transition cursor-pointer ${
                      isActive
                        ? tab.id === 'ricevute_fitto_tab'
                          ? 'border-2 border-[#10b981] bg-[#10b981]/25 text-slate-900 dark:text-white shadow-lg shadow-[#10b981]/30 ring-1 ring-[#10b981]'
                          : 'border-2 border-[#06b6d4] bg-[#06b6d4]/25 text-slate-900 dark:text-white shadow-lg shadow-[#06b6d4]/30 ring-1 ring-[#06b6d4]'
                        : 'border-2 border-slate-300 dark:border-[#334155] bg-slate-100 dark:bg-[#1e293b] text-slate-900 dark:text-white hover:border-[#06b6d4]/60'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <Icon className={`w-4 h-4 ${tab.id === 'ricevute_fitto_tab' ? 'text-emerald-700 dark:text-[#10b981]' : 'text-cyan-700 dark:text-[#06b6d4]'}`} />
                      {typeof tab.count === 'number' && (
                        <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-white dark:bg-[#0f172a] text-cyan-700 dark:text-[#06b6d4] border border-slate-300 dark:border-[#334155] font-bold">
                          {tab.count}
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] font-black text-slate-900 dark:text-white leading-tight">
                      {tab.label}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Desktop Barra Orizzontale High-Contrast (>= 768px) */}
            <div className="hidden md:flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 p-2 bg-white dark:bg-[#0f172a] border-2 border-slate-300 dark:border-[#334155] rounded-2xl w-full lg:w-auto shadow-xl">
                {subTabsConfig.map(tab => {
                  const isActive = tab.id === activeNormalized;
                  const Icon = tab.icon;
                  return (
                    <button
                      key={tab.id}
                      onClick={() => setActiveSubTab(tab.id)}
                      className={`flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-black transition flex-1 sm:flex-initial text-center cursor-pointer ${
                        isActive
                          ? tab.id === 'ricevute_fitto_tab'
                            ? 'border-2 border-[#10b981] bg-[#10b981]/20 text-slate-900 dark:text-white shadow-lg shadow-[#10b981]/25 ring-1 ring-[#10b981]/50'
                            : 'border-2 border-[#06b6d4] bg-[#06b6d4]/20 text-slate-900 dark:text-white shadow-lg shadow-[#06b6d4]/25 ring-1 ring-[#06b6d4]/50'
                          : 'border-2 border-transparent text-slate-900 dark:text-white hover:border-[#334155] hover:bg-slate-100 dark:hover:bg-slate-850'
                      }`}
                    >
                      <Icon className={`w-4 h-4 ${tab.id === 'ricevute_fitto_tab' ? 'text-emerald-700 dark:text-[#10b981]' : 'text-cyan-700 dark:text-[#06b6d4]'} flex-shrink-0`} />
                      <span className="text-slate-900 dark:text-white">{tab.label}</span>
                      {typeof tab.count === 'number' && (
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white dark:bg-slate-900 text-cyan-700 dark:text-[#06b6d4] border border-slate-300 dark:border-[#334155] ml-0.5 font-bold">
                          {tab.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        );
      })()}

      {/* 3. CONTENUTO DEI SUB-TAB UNIFICATI */}
      {/* SUB-TAB A: STORICO SPESE PER INQUILINO / ESTRATTO CONTO (STRUTTURA UNIFICATA FOTO 2) */}
      {(activeSubTab === 'storico_spese_inquilino' || activeSubTab === 'tabella_spese') && (
        <StoricoSpeseInquilino
          selectedImmobile={selectedImmobile}
          immobili={immobili}
          inquilini={inquilini}
          contratti={contratti}
          spese={spese}
          proprietari={proprietari}
          targetInquilinoId={targetInquilinoId}
          selectedInquilinoKey={sharedTargetKey}
          onSelectInquilinoKey={setSharedTargetKey}
          onEditExpense={onEditExpense}
          onUpdateExpense={onUpdateExpense}
          onDeleteExpense={onDeleteExpense}
          onTogglePayment={onTogglePayment}
          onOpenAddExpenseModal={onOpenAddExpenseModal}
          onOpenTabSpeseEditor={onOpenTabSpeseEditor}
          onSaveRicevuta={onSaveRicevuta}
          onNavigateToRicevute={onNavigateToRicevute}
          onMarkSpeseQuietanziate={onMarkSpeseQuietanziate}
        />
      )}

      {/* SUB-TAB B: STORICO INQUILINI & CONTRATTI */}
      {activeSubTab === 'storico_inquilini' && (
        <StoricoInquilini
          selectedImmobile={selectedImmobile}
          immobili={immobili}
          inquilini={inquilini}
          contratti={contratti}
          selectedTargetKey={sharedTargetKey}
          onOpenAddTenantModal={onOpenAddTenantModal}
          onOpenNewContractModal={onOpenNewContractModal}
          onEditTenant={onEditTenant}
          onDeleteTenant={onDeleteTenant}
          onEditContract={onEditContract}
          onDeleteContract={onDeleteContract}
        />
      )}

      {/* SUB-TAB C: SPESE MANUTENZIONE (REGISTRO DIRETTO INTERVENTI) */}
      {activeSubTab === 'spese_manutenzione' && (
        <ViewManutenzioni
          manutenzioni={manutenzioniPerImmobile}
          immobili={immobili}
          inquilini={inquilini}
          selectedImmobile={selectedImmobile}
          onSaveManutenzione={onSaveManutenzione || (() => {})}
          onDeleteManutenzione={onDeleteManutenzione || (() => {})}
        />
      )}

      {/* SUB-TAB D: VISUALIZZA RIPARTIZIONE & SIMULATORE OVERLAP */}
      {activeSubTab === 'visualizza_ripartizione' && (
        <div className="space-y-4">
          <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <h3 className="font-bold text-xs sm:text-sm md:text-base text-slate-900 dark:text-white flex items-center gap-2 flex-wrap line-clamp-2 leading-tight">
              <Calculator className="w-5 h-5 text-indigo-600 dark:text-indigo-400 flex-shrink-0" />
              <span>Dettaglio Matematico Ripartizioni: {selectedImmobile}</span>
              <InfoButton 
                title="Ripartizioni Matematiche"
                text="Verifica trasparente delle intersezioni temporali, quote percentuali e formule applicate tra periodi contrattuali e periodi di sfitto."
              />
            </h3>

            {isPermanentlyVacant && (
              <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-200 text-xs">
                <strong className="text-amber-700 dark:text-amber-300 block mb-1">
                  Regola Tassativa Unità Sfitto ({selectedImmobile})
                </strong>
                L'immobile è stabilmente sfitto o privo di inquilini registrati. Il sistema assegna automaticamente `ggFitto = 0`, `ggSfitti = 100%`, Quota Inquilino = € 0,00 e addebita il 100% dell'importo al proprietario.
              </div>
            )}

            <div className="space-y-3 mt-4">
              {calcoliRipartizione.map((c, i) => (
                <div key={i} className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <span className="font-bold text-slate-900 dark:text-white text-sm font-mono mr-2">
                        {c.bolletta.numeroBolletta}
                      </span>
                      <span className="text-indigo-600 dark:text-indigo-400 font-semibold">
                        {c.bolletta.tipoUtenza} ({c.bolletta.fornitore})
                      </span>
                      <span className="text-slate-600 dark:text-slate-400 block font-mono text-[11px] mt-0.5">
                        Periodo fattura: {c.bolletta.periodoDa} - {c.bolletta.periodoA} ({c.ggTotali} giorni totali)
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <span className="text-[10px] text-slate-600 dark:text-slate-400 block">Totale Bolletta</span>
                        <span className="font-mono font-bold text-slate-900 dark:text-white text-sm">€ {c.bolletta.importoTotale.toFixed(2)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-center text-xs">
                    <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <span className="text-[10px] text-slate-600 dark:text-slate-400 block">Giorni Fitto / Inquilini</span>
                      <strong className="font-mono text-indigo-700 dark:text-indigo-300 text-sm">{c.ggFitto} gg ({c.percentualeFitto}%)</strong>
                    </div>
                    <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <span className="text-[10px] text-slate-600 dark:text-slate-400 block">Giorni Sfitto / Proprietario</span>
                      <strong className="font-mono text-amber-700 dark:text-amber-300 text-sm">{c.ggSfitti} gg ({c.percentualeSfitto}%)</strong>
                    </div>
                    <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-center items-center">
                      <span className="text-[10px] text-slate-600 dark:text-slate-400 block mb-0.5">Formula di Calcolo</span>
                      <InfoButton 
                        title="Formula Ripartizione" 
                        text={c.formulaDescrizione} 
                        className="mt-0.5"
                      />
                    </div>
                  </div>

                  {/* Quote Risultanti */}
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <div className="p-2.5 rounded-xl bg-indigo-50/90 dark:bg-indigo-950/60 border border-indigo-300 dark:border-indigo-800 text-center">
                      <span className="text-[10px] text-indigo-700 dark:text-indigo-300 block">Quota Inquilino</span>
                      <strong className="font-mono text-indigo-800 dark:text-indigo-200 text-sm">€ {c.importoInquilino.toFixed(2)}</strong>
                    </div>
                    <div className="p-2.5 rounded-xl bg-amber-50/90 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800 text-center">
                      <span className="text-[10px] text-amber-700 dark:text-amber-300 block">Quota Proprietario</span>
                      <strong className="font-mono text-amber-800 dark:text-amber-200 text-sm">€ {c.importoProprietario.toFixed(2)}</strong>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB E: 🧾 RICEVUTE DI FITTO (EMISSIONE CONTESTUALE SINGOLA / BATCH) */}
      {activeSubTab === 'ricevute_fitto_tab' && (
        <SubTabRicevuteContestuali
          selectedImmobile={selectedImmobile}
          immobili={immobili}
          inquilini={inquilini}
          contratti={contratti}
          spese={spese}
          proprietari={proprietari}
          manutenzioni={manutenzioni}
          ricevute={ricevute}
          selectedTargetKey={sharedTargetKey}
          onSaveRicevuta={onSaveRicevuta || (() => {})}
          onSaveMultipleRicevute={onSaveMultipleRicevute}
          onMarkSpeseQuietanziate={onMarkSpeseQuietanziate}
          onNavigateToArchivioRicevute={onNavigateToRicevute || (() => {})}
        />
      )}

      {/* SUB-TAB F: ⚡ BOLLETTE & ONERI (EMISSIONE QUIETANZA UTENZE - CANONE ZERO) */}
      {activeSubTab === 'bollette_oneri_tab' && (
        <SubTabBolletteOneri
          selectedImmobile={selectedImmobile}
          immobili={immobili}
          inquilini={inquilini}
          contratti={contratti}
          spese={spese}
          proprietari={proprietari}
          manutenzioni={manutenzioni}
          ricevute={ricevute}
          selectedTargetKey={sharedTargetKey}
          onSaveRicevuta={onSaveRicevuta || (() => {})}
          onSaveMultipleRicevute={onSaveMultipleRicevute}
          onMarkSpeseQuietanziate={onMarkSpeseQuietanziate}
          onNavigateToArchivioRicevute={onNavigateToRicevute || (() => {})}
        />
      )}

      {/* Modal Visualizzazione Allegati Bolletta */}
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
