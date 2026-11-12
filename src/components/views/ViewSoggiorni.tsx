/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { 
  CalendarDays, 
  Plus, 
  Home, 
  UserCheck, 
  CheckCircle2, 
  Clock, 
  Zap, 
  Droplets, 
  Flame, 
  Printer, 
  Camera, 
  Eye, 
  Edit, 
  Trash2, 
  Euro, 
  Filter, 
  Check, 
  X,
  AlertCircle,
  Building,
  Image as ImageIcon,
  ChevronDown,
  ChevronUp,
  Users,
  UserPlus,
  Phone,
  Mail,
  FileText,
  Paperclip,
  Search
} from 'lucide-react';
import { 
  Immobile, 
  Inquilino, 
  ContrattoFitto, 
  SoggiornoBreve, 
  SpesaBolletta,
  OspiteSoggiorno 
} from '../../types';
import { calcolaStatoDinamicoImmobile, matchesImmobile } from '../../utils/dateCalculations';
import { ModalSoggiorno } from '../ModalSoggiorno';
import { ModalOspiteSoggiorno } from '../ModalOspiteSoggiorno';
import { InfoButton } from '../InfoButton';
import { AuthenticatedImage } from '../AuthenticatedImage';

interface ViewSoggiorniProps {
  immobili: Immobile[];
  inquilini: Inquilino[];
  contratti: ContrattoFitto[];
  spese: SpesaBolletta[];
  soggiorni: SoggiornoBreve[];
  onSaveSoggiorno: (soggiorno: SoggiornoBreve) => void;
  onDeleteSoggiorno: (id: string) => void;
  onAddNewGuest: (guest: Inquilino) => void;
}

export const ViewSoggiorni: React.FC<ViewSoggiorniProps> = ({
  immobili,
  inquilini,
  contratti,
  spese,
  soggiorni,
  onSaveSoggiorno,
  onDeleteSoggiorno,
  onAddNewGuest,
}) => {
  // 1. STATO ANAGRAFICA OSPITI DEDICATA (PUNTO 1 - Isolamento da Inquilini Standard)
  const [ospiti, setOspiti] = useState<OspiteSoggiorno[]>(() => {
    try {
      const saved = localStorage.getItem('app_ospiti_soggiorni_v1');
      if (saved) return JSON.parse(saved);
    } catch {}

    // Auto-estrazione ospiti unici da soggiorni storici come seed iniziale
    const map = new Map<string, OspiteSoggiorno>();
    soggiorni.forEach(s => {
      const nome = s.ospiteNome?.trim();
      if (nome && !map.has(nome.toLowerCase())) {
        map.set(nome.toLowerCase(), {
          id: s.ospiteId || `ospite-${Math.random().toString(36).substring(2, 9)}`,
          nome: s.ospiteNome,
          telefono: s.ospiteTelefono,
          email: s.ospiteEmail,
          codiceFiscale: s.ospiteCodiceFiscale,
          immobileCodice: s.immobileCodice,
        });
      }
    });
    return Array.from(map.values());
  });

  const [isGuestModalOpen, setIsGuestModalOpen] = useState(false);
  const [editingGuest, setEditingGuest] = useState<OspiteSoggiorno | null>(null);

  const handleSaveOspite = (savedGuest: OspiteSoggiorno) => {
    setOspiti(prev => {
      const idx = prev.findIndex(o => o.id === savedGuest.id);
      let updated: OspiteSoggiorno[];
      if (idx >= 0) {
        updated = [...prev];
        updated[idx] = savedGuest;
      } else {
        updated = [savedGuest, ...prev];
      }
      try {
        localStorage.setItem('app_ospiti_soggiorni_v1', JSON.stringify(updated));
      } catch (err) {
        console.error("Errore salvataggio ospiti brevi:", err);
      }
      return updated;
    });
  };

  const handleDeleteOspite = (id: string) => {
    if (!window.confirm("Sei sicuro di voler eliminare questo ospite dall'anagrafica affitti brevi?")) return;
    setOspiti(prev => {
      const updated = prev.filter(o => o.id !== id);
      try {
        localStorage.setItem('app_ospiti_soggiorni_v1', JSON.stringify(updated));
      } catch (err) {
        console.error("Errore eliminazione ospite:", err);
      }
      return updated;
    });
  };

  // 2. VISTA A SCHEDE DISTINTE (PUNTO 3 - v5.71):
  // [Stato Unità Immobiliari & Ospiti Associati] vs [Registro Ospiti] (+ [Tutti i Soggiorni])
  const [activeTabSoggiorni, setActiveTabSoggiorni] = useState<'stato_unita' | 'registro_ospiti' | 'tutti_soggiorni'>('stato_unita');
  const [expandedPropertyCode, setExpandedPropertyCode] = useState<string | null>(null);
  const [filterSoloLiberi, setFilterSoloLiberi] = useState<boolean>(true);
  const [selectedPropertyCardFilter, setSelectedPropertyCardFilter] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchGuestQuery, setSearchGuestQuery] = useState('');
  
  // Modale Soggiorno
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSoggiorno, setEditingSoggiorno] = useState<SoggiornoBreve | null>(null);
  const [targetPropertyCode, setTargetPropertyCode] = useState<string>('');

  // Modal per visualizzare ingrandite le foto del contatore
  const [viewingPhoto, setViewingPhoto] = useState<{
    title: string;
    fase: string;
    url: string;
    lettura?: number;
    unita: string;
  } | null>(null);

  // Calcola dinamicamente lo stato di tutti gli immobili
  const immobiliConStato = immobili.map(imm => {
    const statoInfo = calcolaStatoDinamicoImmobile(imm.codice, contratti, new Date(), soggiorni);
    return {
      immobile: imm,
      statoInfo,
      isLibero: !statoInfo.isAffittato,
    };
  });

  const immobiliLiberi = immobiliConStato.filter(item => item.isLibero);
  const immobiliDaMostrare = filterSoloLiberi ? immobiliLiberi : immobiliConStato;

  // Filtraggio soggiorni per fabbricato cliccato e query di ricerca
  const filteredSoggiorni = soggiorni.filter(s => {
    if (selectedPropertyCardFilter && !matchesImmobile(s.immobileCodice, selectedPropertyCardFilter)) {
      return false;
    }
    const matchQuery = 
      s.ospiteNome.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.immobileCodice.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.tipologia.toLowerCase().includes(searchQuery.toLowerCase());
    return matchQuery;
  });

  const handleOpenNew = (immCodice?: string, defaultOspiteId?: string) => {
    setEditingSoggiorno(null);
    setTargetPropertyCode(immCodice || '');
    setIsModalOpen(true);
  };

  const handleEdit = (soggiorno: SoggiornoBreve) => {
    setEditingSoggiorno(soggiorno);
    setTargetPropertyCode(soggiorno.immobileCodice);
    setIsModalOpen(true);
  };

  // Funzione di stampa ricevuta/estratto per il soggiorno
  const handlePrintEstratto = (s: SoggiornoBreve) => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const imm = immobili.find(i => matchesImmobile(i.codice, s.immobileCodice));
    const guestFromOspiti = ospiti.find(o => (s.ospiteId && o.id === s.ospiteId) || (o.nome && s.ospiteNome && o.nome.trim().toLowerCase() === s.ospiteNome.trim().toLowerCase()));
    const guestFromInq = inquilini.find(i => (s.ospiteId && i.id === s.ospiteId) || (i.nome && s.ospiteNome && i.nome.trim().toLowerCase() === s.ospiteNome.trim().toLowerCase()));
    
    const guestNome = guestFromOspiti?.nome || guestFromInq?.nome || s.ospiteNome || 'Ospite Soggiorno';
    const guestCF = guestFromOspiti?.codiceFiscale || guestFromInq?.codiceFiscale || s.ospiteCodiceFiscale;
    const guestTel = guestFromOspiti?.telefono || guestFromInq?.telefono || s.ospiteTelefono;
    const guestEmail = guestFromOspiti?.email || guestFromInq?.email || s.ospiteEmail;

    const luce = s.lettureUtenze.find(l => l.tipo === 'LUCE');
    const acqua = s.lettureUtenze.find(l => l.tipo === 'ACQUA');
    const gas = s.lettureUtenze.find(l => l.tipo === 'GAS');

    const totGenerale = (s.canoneTotale || 0) + s.totaleSpeseUtenze;

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Ricevuta Soggiorno - ${guestNome} - ${s.immobileCodice}</title>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; padding: 30px; color: #1e293b; line-height: 1.5; }
            .header { border-bottom: 2px solid #0284c7; padding-bottom: 15px; margin-bottom: 20px; display: flex; justify-content: space-between; align-items: flex-start; }
            h1 { margin: 0; font-size: 20px; color: #0f172a; }
            h2 { font-size: 14px; color: #64748b; margin-top: 4px; font-weight: normal; }
            .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-bottom: 20px; font-size: 13px; }
            .card { background: #f8fafc; border: 1px solid #e2e8f0; padding: 12px; border-radius: 8px; }
            table { width: 100%; border-collapse: collapse; margin-top: 15px; font-size: 12px; }
            th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; }
            th { background-color: #f1f5f9; font-weight: 600; }
            .text-right { text-align: right; }
            .total-row { font-weight: bold; background: #e0f2fe; }
            .footer { margin-top: 30px; font-size: 11px; color: #64748b; text-align: center; border-top: 1px solid #e2e8f0; padding-top: 10px; }
            @media print { button { display: none; } body { padding: 0; } }
          </style>
        </head>
        <body>
          <div class="header">
            <div>
              <h1>RICEVUTA & ESTRATTO CONTO SOGGIORNO</h1>
              <h2>Tipologia: ${s.tipologia} • Immobile: <strong>${s.immobileCodice}</strong> (${imm?.nome || ''})</h2>
            </div>
            <div style="text-align: right; font-size: 12px;">
              <div>Data Emissione: <strong>${new Date().toLocaleDateString('it-IT')}</strong></div>
              <div>Stato Pagamento: <strong>${s.statoPagamento.toUpperCase()}</strong></div>
            </div>
          </div>

          <div class="grid">
            <div class="card">
              <strong style="color: #0284c7;">Dati Ospite / Conduttore:</strong><br/>
              Nome: <strong>${guestNome}</strong><br/>
              ${guestCF ? `Codice Fiscale: <code>${guestCF}</code><br/>` : ''}
              ${guestTel ? `Telefono: ${guestTel}<br/>` : ''}
              ${guestEmail ? `Email: ${guestEmail}<br/>` : ''}
            </div>
            <div class="card">
              <strong style="color: #0284c7;">Periodo di Soggiorno:</strong><br/>
              Check-in: <strong>${s.checkIn}</strong><br/>
              Check-out: <strong>${s.checkOut}</strong><br/>
              Durata Effettiva: <strong>${s.giorniTotali} giorni</strong><br/>
              ${imm?.indirizzo ? `Indirizzo: ${imm.indirizzo}` : ''}
            </div>
          </div>

          <h3 style="font-size: 14px; margin-bottom: 5px;">Dettaglio Calcolo Utenze (Letture Contatori Inizio / Fine)</h3>
          <table>
            <thead>
              <tr>
                <th>Utenza</th>
                <th>Lettura Inizio</th>
                <th>Lettura Fine</th>
                <th>Consumo Effettivo</th>
                <th>Tariffa Unitaria</th>
                <th class="text-right">Importo Quota (€)</th>
              </tr>
            </thead>
            <tbody>
              ${luce ? `
                <tr>
                  <td>⚡ Luce (Energia Elettrica)</td>
                  <td>${luce.letturaIniziale ?? '-'} kWh</td>
                  <td>${luce.letturaFinale ?? '-'} kWh</td>
                  <td><strong>${luce.consumoEffettivo ?? 0} kWh</strong></td>
                  <td>€ ${(luce.costoUnitario || 0).toFixed(2)} / kWh</td>
                  <td class="text-right"><strong>€ ${(luce.importoCalcolato || 0).toFixed(2)}</strong></td>
                </tr>
              ` : ''}
              ${acqua ? `
                <tr>
                  <td>💧 Acqua (Fornitura Idrica)</td>
                  <td>${acqua.letturaIniziale ?? '-'} m³</td>
                  <td>${acqua.letturaFinale ?? '-'} m³</td>
                  <td><strong>${acqua.consumoEffettivo ?? 0} m³</strong></td>
                  <td>€ ${(acqua.costoUnitario || 0).toFixed(2)} / m³</td>
                  <td class="text-right"><strong>€ ${(acqua.importoCalcolato || 0).toFixed(2)}</strong></td>
                </tr>
              ` : ''}
              ${gas ? `
                <tr>
                  <td>🔥 Gas Metano / GPL</td>
                  <td>${gas.letturaIniziale ?? '-'} smc</td>
                  <td>${gas.letturaFinale ?? '-'} smc</td>
                  <td><strong>${gas.consumoEffettivo ?? 0} smc</strong></td>
                  <td>€ ${(gas.costoUnitario || 0).toFixed(2)} / smc</td>
                  <td class="text-right"><strong>€ ${(gas.importoCalcolato || 0).toFixed(2)}</strong></td>
                </tr>
              ` : ''}
              <tr class="total-row">
                <td colspan="5">Totale Ripartizione Spese Utenze</td>
                <td class="text-right">€ ${s.totaleSpeseUtenze.toFixed(2)}</td>
              </tr>
            </tbody>
          </table>

          <div style="margin-top: 25px; padding: 15px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px;">
            <div style="display: flex; justify-content: space-between; font-size: 13px; margin-bottom: 5px;">
              <span>Canone Alloggio (${s.tipologia}):</span>
              <strong>€ ${(s.canoneTotale || 0).toFixed(2)}</strong>
            </div>
            <div style="display: flex; justify-content: space-between; font-size: 13px; margin-bottom: 8px;">
              <span>Totale Ripartizione Utenze Rilevate:</span>
              <strong>€ ${s.totaleSpeseUtenze.toFixed(2)}</strong>
            </div>
            <div style="display: flex; justify-content: space-between; font-size: 16px; font-weight: bold; border-top: 2px solid #0f172a; padding-top: 8px; color: #0284c7;">
              <span>TOTALE DOVUTO DAL CONDUTTORE:</span>
              <span>€ ${totGenerale.toFixed(2)}</span>
            </div>
            ${s.depositoCauzionale ? `
              <div style="font-size: 11px; color: #64748b; margin-top: 6px;">
                * Deposito cauzionale versato all'ingresso: € ${s.depositoCauzionale.toFixed(2)} (da restituire previo controllo integrità locali).
              </div>
            ` : ''}
          </div>

          ${s.note ? `
            <div style="margin-top: 15px; font-size: 12px; color: #475569;">
              <strong>Note:</strong> ${s.note}
            </div>
          ` : ''}

          <div class="footer">
            Gestione Immobili & Ripartizione Utenze • Ricevuta valida come estratto conto del soggiorno
          </div>
          <script>
            window.onload = function() { window.print(); }
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  // Helper per trovare tutti gli ospiti associati a uno specifico immobile
  const getOspitiAssociatiPerImmobile = (codiceImm: string) => {
    // Ospiti che hanno soggiornato in questo immobile
    const soggiorniImm = soggiorni.filter(s => matchesImmobile(s.immobileCodice, codiceImm));
    const guestMap = new Map<string, { nome: string; telefono?: string; email?: string; soggiorniCount: number; ultimoCheckOut?: string }>();
    
    // Prima dagli ospiti dedicati con immobile preferito
    ospiti.filter(o => o.immobileCodice && matchesImmobile(o.immobileCodice, codiceImm)).forEach(o => {
      guestMap.set(o.nome.trim().toLowerCase(), {
        nome: o.nome,
        telefono: o.telefono,
        email: o.email,
        soggiorniCount: 0,
      });
    });

    // Poi dai soggiorni registrati
    soggiorniImm.forEach(s => {
      const k = s.ospiteNome.trim().toLowerCase();
      const existing = guestMap.get(k);
      if (existing) {
        existing.soggiorniCount += 1;
        if (!existing.ultimoCheckOut || s.checkOut > existing.ultimoCheckOut) {
          existing.ultimoCheckOut = s.checkOut;
        }
      } else {
        guestMap.set(k, {
          nome: s.ospiteNome,
          telefono: s.ospiteTelefono,
          email: s.ospiteEmail,
          soggiorniCount: 1,
          ultimoCheckOut: s.checkOut,
        });
      }
    });

    return Array.from(guestMap.values());
  };

  // Rendering componente scheda singolo soggiorno
  const renderSoggiornoCard = (s: SoggiornoBreve) => {
    const guestFromOspiti = ospiti.find(o => (s.ospiteId && o.id === s.ospiteId) || (o.nome && s.ospiteNome && o.nome.trim().toLowerCase() === s.ospiteNome.trim().toLowerCase()));
    const displayName = guestFromOspiti?.nome || s.ospiteNome || 'Ospite Soggiorno';

    const luce = s.lettureUtenze.find(l => l.tipo === 'LUCE');
    const acqua = s.lettureUtenze.find(l => l.tipo === 'ACQUA');
    const gas = s.lettureUtenze.find(l => l.tipo === 'GAS');

    return (
      <div
        key={s.id}
        className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border-2 border-slate-300 dark:border-[#334155] hover:border-[#06b6d4] shadow-lg space-y-3 transition"
      >
        {/* RIGA 1: [Icona] Nome e Cognome Ospite + [Badge Immobile] + [Badge Tipo] + [Badge Stato] */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="p-1.5 rounded-xl bg-fuchsia-50/90 dark:bg-fuchsia-950/80 text-fuchsia-600 dark:text-fuchsia-400 border border-fuchsia-300 dark:border-fuchsia-700/50 flex-shrink-0">
              <CalendarDays className="w-4 h-4" />
            </div>
            <h4 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white tracking-wide truncate max-w-[200px] sm:max-w-none" title={displayName}>
              {displayName}
            </h4>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap flex-shrink-0">
            <span className="font-mono font-bold text-[10px] text-indigo-700 dark:text-indigo-300 bg-indigo-50/90 dark:bg-indigo-950/80 px-2.5 py-1 rounded-lg border border-indigo-300 dark:border-indigo-700/50">
              {s.immobileCodice}
            </span>
            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-lg bg-fuchsia-50 dark:bg-fuchsia-950 text-fuchsia-700 dark:text-fuchsia-300 border border-fuchsia-300 dark:border-fuchsia-700/50">
              {s.tipologia}
            </span>
            <span className={`text-[10px] font-black px-2 py-0.5 rounded-full border ${
              s.statoPagamento === 'saldato'
                ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 border-emerald-600/50'
                : 'bg-amber-50 dark:bg-amber-950 text-amber-600 dark:text-amber-400 border-amber-600/50'
            }`}>
              {s.statoPagamento === 'saldato' ? 'SALDATO' : 'DA SALDARE'}
            </span>
          </div>
        </div>

        {/* RIGA 2 (Dati del periodo e importi economici fluidi) */}
        <div className="text-xs text-slate-800 dark:text-slate-200 font-mono flex items-center justify-between gap-2 flex-wrap py-2 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2 flex-wrap">
            <span>
              Periodo: <strong className="text-slate-900 dark:text-white">{s.checkIn} ➔ {s.checkOut}</strong> ({s.giorniTotali} gg)
            </span>
            <span className="text-slate-600">•</span>
            <span>
              Canone: <strong className="text-slate-900 dark:text-white">€ {(s.canoneTotale || 0).toFixed(2)}</strong>
            </span>
            <span className="text-slate-600">•</span>
            <span>
              Utenze: <strong className="text-cyan-700 dark:text-cyan-300">€ {s.totaleSpeseUtenze.toFixed(2)}</strong>
            </span>
            <span className="text-slate-600">•</span>
            <span>
              Totale: <strong className="text-emerald-600 dark:text-emerald-400 font-bold">€ {((s.canoneTotale || 0) + s.totaleSpeseUtenze).toFixed(2)}</strong>
            </span>
          </div>

          {s.depositoCauzionale && s.depositoCauzionale > 0 ? (
            <span className="text-[10px] text-amber-600 dark:text-amber-400 font-mono font-bold">
              Deposito: € {s.depositoCauzionale.toFixed(2)}
            </span>
          ) : null}
        </div>

        {/* Micro letture contatori con accesso foto se presenti */}
        {(luce || acqua || gas) && (
          <div className="flex items-center gap-2 flex-wrap px-1 text-[10px] text-slate-600 dark:text-slate-400 font-mono">
            {luce && (
              <span className="inline-flex items-center gap-1.5 bg-yellow-50/90 dark:bg-yellow-950/40 text-yellow-700 dark:text-yellow-300 px-2 py-0.5 rounded border border-yellow-300 dark:border-yellow-700/40">
                ⚡ Luce: {luce.consumoEffettivo ?? 0} kWh (€{(luce.importoCalcolato || 0).toFixed(2)})
                {luce.fotoInizialeUrl && (
                  <button
                    type="button"
                    onClick={() => setViewingPhoto({
                      title: 'Luce - Contatore Ingresso',
                      fase: 'Inizio Soggiorno',
                      url: luce.fotoInizialeUrl!,
                      lettura: luce.letturaIniziale,
                      unita: 'kWh'
                    })}
                    className="hover:text-slate-900 dark:hover:text-white"
                  >
                    📷 Inizio
                  </button>
                )}
                {luce.fotoFinaleUrl && (
                  <button
                    type="button"
                    onClick={() => setViewingPhoto({
                      title: 'Luce - Contatore Uscita',
                      fase: 'Fine Soggiorno',
                      url: luce.fotoFinaleUrl!,
                      lettura: luce.letturaFinale,
                      unita: 'kWh'
                    })}
                    className="hover:text-slate-900 dark:hover:text-white"
                  >
                    📷 Fine
                  </button>
                )}
              </span>
            )}
            {acqua && (
              <span className="inline-flex items-center gap-1.5 bg-sky-50/90 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 px-2 py-0.5 rounded border border-sky-300 dark:border-sky-700/40">
                💧 Acqua: {acqua.consumoEffettivo ?? 0} m³ (€{(acqua.importoCalcolato || 0).toFixed(2)})
              </span>
            )}
            {gas && (
              <span className="inline-flex items-center gap-1.5 bg-rose-50/90 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 px-2 py-0.5 rounded border border-rose-300 dark:border-rose-700/40">
                🔥 Gas: {gas.consumoEffettivo ?? 0} smc (€{(gas.importoCalcolato || 0).toFixed(2)})
              </span>
            )}
          </div>
        )}

        {/* RIGA 3 (Pulsanti d'Azione/Comandi su unica linea orizzontale) */}
        <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <div className="text-[11px] text-slate-600 dark:text-slate-400 truncate font-mono">
            {s.ospiteTelefono ? `Tel: ${s.ospiteTelefono}` : (s.ospiteCodiceFiscale ? `CF: ${s.ospiteCodiceFiscale}` : (s.ospiteEmail ? `Email: ${s.ospiteEmail}` : ''))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handlePrintEstratto(s)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-850 text-slate-900 dark:text-white font-bold text-xs border-2 border-slate-300 dark:border-[#334155] hover:border-cyan-400 transition cursor-pointer active:scale-95 shadow-sm"
              title="Stampa Ricevuta & Estratto Soggiorno"
            >
              <Printer className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
              <span>Stampa</span>
            </button>

            <button
              type="button"
              onClick={() => handleEdit(s)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50/90 dark:bg-indigo-950/80 hover:bg-indigo-100 dark:hover:bg-indigo-900 text-indigo-700 dark:text-indigo-300 hover:text-slate-900 dark:hover:text-white font-bold text-xs border-2 border-indigo-300 dark:border-indigo-700/60 transition cursor-pointer active:scale-95 shadow-sm"
              title="Modifica Soggiorno & Rilevazione Utenze"
            >
              <Edit className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              <span>Modifica</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (confirm(`Sei sicuro di voler eliminare il soggiorno di "${s.ospiteNome}"?`)) {
                  onDeleteSoggiorno(s.id);
                }
              }}
              className="p-1.5 rounded-xl bg-rose-50/90 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 hover:text-slate-900 dark:hover:text-white border-2 border-rose-300 dark:border-rose-900/60 transition cursor-pointer active:scale-95"
              title="Elimina Soggiorno"
            >
              <Trash2 className="w-3.5 h-3.5 text-rose-500" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6 w-full max-w-full overflow-x-hidden">
      
      {/* Header Sezione con Controlli di Vista & Azioni Rapide */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-3xl bg-slate-100 dark:bg-[#1e293b] border-2 border-slate-300 dark:border-[#334155] shadow-xl">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <CalendarDays className="w-5 h-5 text-cyan-700 dark:text-[#06b6d4]" />
            <h2 className="text-sm sm:text-base md:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2 flex-wrap line-clamp-2 leading-tight">
              <span>Soggiorni & Affitti Brevi</span>
              <InfoButton 
                title="Soggiorni & Affitti Brevi"
                text="Gestione disponibilità immobili liberi, anagrafica ospiti dedicata isolata, check-in/out e rilevazione consumi contatori con foto prova."
              />
            </h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            Gestione completa per affitti brevi suddivisa in schede dedicate • Disponibilità unità immobiliari e anagrafica ospiti dedicata
          </p>
        </div>

        {/* Selettore Modalità Vista & Tasti Creazione */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Toggle Schede Principali: Stato Unità vs Registro Ospiti vs Tutti i Soggiorni */}
          <div className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-750 rounded-2xl gap-1 shadow-inner">
            <button
              type="button"
              onClick={() => setActiveTabSoggiorni('stato_unita')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                activeTabSoggiorni === 'stato_unita'
                  ? 'bg-emerald-600 text-white shadow-md shadow-emerald-500/15 dark:shadow-emerald-950/40 ring-1 ring-emerald-400'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
              title="Stato disponibilità unità immobiliari (libero/occupato) e ospiti associati"
            >
              <Home className="w-3.5 h-3.5" />
              <span>Stato Unità & Ospiti</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTabSoggiorni('registro_ospiti')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                activeTabSoggiorni === 'registro_ospiti'
                  ? 'bg-fuchsia-600 text-white shadow-md shadow-fuchsia-500/15 dark:shadow-fuchsia-950/40 ring-1 ring-fuchsia-400'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
              title="Anagrafica e gestione degli ospiti dedicati agli affitti brevi"
            >
              <Users className="w-3.5 h-3.5" />
              <span>Registro Ospiti ({ospiti.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTabSoggiorni('tutti_soggiorni')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                activeTabSoggiorni === 'tutti_soggiorni'
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/15 dark:shadow-indigo-950/40 ring-1 ring-indigo-400'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
              title="Visualizza l'elenco generale di tutti i soggiorni registrati"
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>Tutti i Soggiorni ({soggiorni.length})</span>
            </button>
          </div>

          {/* Pulsante Nuovo Ospite Dedicato (Punto 1) */}
          <button
            type="button"
            onClick={() => {
              setEditingGuest(null);
              setIsGuestModalOpen(true);
            }}
            className="px-3.5 py-2 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-850 text-fuchsia-700 dark:text-fuchsia-300 hover:text-slate-900 dark:hover:text-white border-2 border-fuchsia-500/50 shadow-md transition flex items-center gap-1.5 cursor-pointer active:scale-95"
            title="Aggiungi nuovo ospite dedicato agli affitti brevi"
          >
            <UserPlus className="w-4 h-4 text-fuchsia-600 dark:text-fuchsia-400" />
            <span>+ Nuovo Ospite</span>
          </button>

          {/* Pulsante Nuovo Soggiorno */}
          <button
            type="button"
            onClick={() => handleOpenNew()}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white shadow-md shadow-cyan-500/15 dark:shadow-cyan-950/40 transition flex items-center gap-1.5 cursor-pointer active:scale-95 border-2 border-cyan-400/40"
            title="Crea nuova rilevazione soggiorno con contatori"
          >
            <Plus className="w-4 h-4" />
            <span>+ Nuovo Soggiorno</span>
          </button>
        </div>
      </div>

      {/* SCHEDA 1: STATO UNITÀ IMMOBILIARI & OSPITI ASSOCIATI (PUNTO 3 - v5.71) */}
      {activeTabSoggiorni === 'stato_unita' && (
        <div className="space-y-6">
          
          {/* SEZIONE 1.A: DISPONIBILITÀ IMMOBILI LIBERI / VUOTI */}
          <div className="space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-2">
                <Home className="w-4 h-4 text-emerald-700 dark:text-[#10b981]" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                  Stato Unità Immobiliari & Ospiti Associati
                </h3>
                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-[#10b981]/20 text-emerald-700 dark:text-[#10b981] border border-[#10b981]/40">
                  {immobiliLiberi.length} Libere Oggi
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFilterSoloLiberi(true)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                    filterSoloLiberi
                      ? 'bg-[#10b981]/20 text-slate-900 dark:text-white border-2 border-[#10b981] shadow-lg shadow-[#10b981]/20'
                      : 'bg-slate-100 dark:bg-[#1e293b] text-slate-900 dark:text-white hover:text-slate-900 dark:hover:text-white border-2 border-slate-300 dark:border-[#334155]'
                  }`}
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Solo Libere / Sfitte ({immobiliLiberi.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFilterSoloLiberi(false)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                    !filterSoloLiberi
                      ? 'bg-[#06b6d4]/20 text-slate-900 dark:text-white border-2 border-[#06b6d4] shadow-lg shadow-[#06b6d4]/20'
                      : 'bg-slate-100 dark:bg-[#1e293b] text-slate-900 dark:text-white hover:text-slate-900 dark:hover:text-white border-2 border-slate-300 dark:border-[#334155]'
                  }`}
                >
                  <span>Tutti gli Immobili ({immobili.length})</span>
                </button>
              </div>
            </div>

            {/* Griglia Card Immobili con Espansione Dettaglio e Ospiti Associati */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {immobiliDaMostrare.map(({ immobile, statoInfo, isLibero }) => {
                const isExpanded = expandedPropertyCode === immobile.codice;
                const soggiorniUnita = soggiorni.filter(s => matchesImmobile(s.immobileCodice, immobile.codice));
                const ospitiAssociati = getOspitiAssociatiPerImmobile(immobile.codice);

                return (
                  <div
                    key={immobile.id}
                    className={`rounded-3xl border-2 transition-all flex flex-col justify-between overflow-hidden ${
                      isExpanded
                        ? 'bg-white dark:bg-slate-900 border-fuchsia-500 shadow-xl shadow-fuchsia-500/15 dark:shadow-fuchsia-950/40 md:col-span-2 lg:col-span-3'
                        : isLibero
                        ? 'bg-white/90 dark:bg-slate-900/90 border-emerald-500/40 hover:border-emerald-400 shadow-md shadow-emerald-500/15 dark:shadow-emerald-950/20'
                        : 'bg-white/60 dark:bg-slate-900/60 border-slate-200 dark:border-slate-800 hover:border-slate-700 opacity-90'
                    }`}
                  >
                    {/* Header Card Immobile */}
                    <div 
                      className="p-4 sm:p-5 cursor-pointer select-none"
                      onClick={() => setExpandedPropertyCode(prev => prev === immobile.codice ? null : immobile.codice)}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <span className={`font-mono font-black text-xs px-2.5 py-1 rounded-xl border ${
                            isExpanded
                              ? 'bg-fuchsia-50 dark:bg-fuchsia-950 text-fuchsia-700 dark:text-fuchsia-300 border-fuchsia-300 dark:border-fuchsia-700'
                              : 'bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border-indigo-300 dark:border-indigo-800/50'
                          }`}>
                            {immobile.codice}
                          </span>
                          {isLibero ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                              <Clock className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                              Libero / Vuoto Oggi
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                              <CheckCircle2 className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />
                              Affittato
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300">
                          <span>{soggiorniUnita.length} Soggiorni</span>
                          {isExpanded ? (
                            <ChevronUp className="w-4 h-4 text-fuchsia-600 dark:text-fuchsia-400" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                          )}
                        </div>
                      </div>

                      <h4 className="font-extrabold text-base text-slate-900 dark:text-white truncate">{immobile.nome}</h4>
                      <p className="text-xs text-slate-600 dark:text-slate-400 truncate">{immobile.indirizzo || 'Indirizzo non registrato'}</p>
                      <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-1 italic">
                        {statoInfo.motivo}
                      </div>

                      {/* Micro-elenco Ospiti Associati a questo immobile */}
                      <div className="mt-3 pt-2.5 border-t border-slate-200 dark:border-slate-800">
                        <div className="flex items-center justify-between text-[11px] mb-1.5">
                          <span className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                            <Users className="w-3 h-3 text-fuchsia-600 dark:text-fuchsia-400" />
                            <span>Ospiti Associati ({ospitiAssociati.length}):</span>
                          </span>
                        </div>

                        {ospitiAssociati.length === 0 ? (
                          <span className="text-[10px] text-slate-500 italic block">
                            Nessun ospite ancora associato a questa unità.
                          </span>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {ospitiAssociati.slice(0, 4).map((o, idx) => (
                              <span
                                key={idx}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-medium bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-fuchsia-800 dark:text-fuchsia-200"
                                title={`Soggiorni: ${o.soggiorniCount}${o.ultimoCheckOut ? ` • Ultimo: ${o.ultimoCheckOut}` : ''}`}
                              >
                                <span>👤 {o.nome}</span>
                                {o.soggiorniCount > 0 && (
                                  <span className="text-[9px] font-mono text-cyan-700 dark:text-cyan-300">({o.soggiorniCount})</span>
                                )}
                              </span>
                            ))}
                            {ospitiAssociati.length > 4 && (
                              <span className="text-[10px] text-slate-600 dark:text-slate-400 font-mono self-center">
                                +{ospitiAssociati.length - 4} altri
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Barra Azioni Card */}
                    <div className="px-4 py-3 bg-slate-100/80 dark:bg-slate-950/80 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setExpandedPropertyCode(prev => prev === immobile.codice ? null : immobile.codice);
                        }}
                        className="text-xs font-bold text-fuchsia-600 dark:text-fuchsia-400 hover:text-fuchsia-800 dark:hover:text-fuchsia-300 flex items-center gap-1 cursor-pointer"
                      >
                        {isExpanded ? (
                          <>
                            <ChevronUp className="w-3.5 h-3.5" />
                            <span>Comprimi Dettaglio</span>
                          </>
                        ) : (
                          <>
                            <ChevronDown className="w-3.5 h-3.5" />
                            <span>Espandi Dettaglio Completo ({soggiorniUnita.length})</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenNew(immobile.codice);
                        }}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold transition shadow-sm cursor-pointer ${
                          isLibero
                            ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Assegna Soggiorno</span>
                      </button>
                    </div>

                    {/* DETTAGLIO ESPANSO COMPLETO SULL'IMMOBILE (PUNTO 2) */}
                    {isExpanded && (
                      <div className="p-4 sm:p-5 bg-slate-100 dark:bg-slate-950 border-t border-fuchsia-600/40 space-y-4 animate-in fade-in duration-200">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
                          <div>
                            <h5 className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                              <span>📜 Storico Completo Soggiorni per {immobile.codice}</span>
                              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-cyan-700 dark:text-cyan-300 border border-slate-300 dark:border-slate-700">
                                {soggiorniUnita.length} registrati
                              </span>
                            </h5>
                            <p className="text-[11px] text-slate-600 dark:text-slate-400">
                              Dettaglio completo di check-in/out, canoni di alloggio e ripartizioni contatori per questa specifica unità
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleOpenNew(immobile.codice)}
                            className="px-3 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs shadow transition flex items-center gap-1 cursor-pointer self-start sm:self-auto"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>+ Nuovo Soggiorno su {immobile.codice}</span>
                          </button>
                        </div>

                        {soggiorniUnita.length === 0 ? (
                          <div className="py-8 text-center text-slate-500 text-xs rounded-2xl bg-white/50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800">
                            Nessun soggiorno registrato per questa unità. Clicca su "+ Nuovo Soggiorno" per assegnare il primo ospite con contatori.
                          </div>
                        ) : (
                          <div className="space-y-3">
                            {soggiorniUnita.map(s => renderSoggiornoCard(s))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* SCHEDA 2: REGISTRO OSPITI DEDICATO AGLI AFFITTI BREVI (PUNTO 3 - v5.71) */}
      {activeTabSoggiorni === 'registro_ospiti' && (
        <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-[#334155] space-y-4 shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-fuchsia-50/90 dark:bg-fuchsia-950/80 text-fuchsia-600 dark:text-fuchsia-400 border border-fuchsia-300 dark:border-fuchsia-800/50">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white flex items-center gap-2">
                  <span>Registro Ospiti Dedicati (Affitti Brevi)</span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-fuchsia-700 dark:text-fuchsia-300 border border-slate-300 dark:border-slate-700">
                    {ospiti.length} ospiti registrati
                  </span>
                </h3>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  Anagrafica riservata ai conduttori di soggiorni brevi, rigorosamente separata dalla tabella degli inquilini standard di lungo termine
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap">
              <div className="relative w-full sm:w-60">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Cerca ospite per nome, tel..."
                  value={searchGuestQuery}
                  onChange={(e) => setSearchGuestQuery(e.target.value)}
                  className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl pl-8 pr-3 py-1.5 text-slate-900 dark:text-white placeholder-slate-500 focus:outline-none focus:border-fuchsia-500 text-xs"
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  setEditingGuest(null);
                  setIsGuestModalOpen(true);
                }}
                className="px-3.5 py-2 rounded-xl text-xs font-bold bg-fuchsia-600 hover:bg-fuchsia-500 text-white shadow-md shadow-fuchsia-500/15 dark:shadow-fuchsia-950/40 transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap active:scale-95"
              >
                <UserPlus className="w-4 h-4" />
                <span>+ Aggiungi Nuovo Ospite</span>
              </button>
            </div>
          </div>

          {ospiti.length === 0 ? (
            <div className="py-12 text-center text-slate-500 text-xs rounded-2xl bg-slate-100/60 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-850">
              <Users className="w-8 h-8 mx-auto mb-2 opacity-40 text-fuchsia-600 dark:text-fuchsia-400" />
              Nessun ospite ancora registrato nell'anagrafica affitti brevi. Clicca su "+ Aggiungi Nuovo Ospite" per censire il primo ospite.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {ospiti
                .filter(o => 
                  !searchGuestQuery.trim() ||
                  o.nome.toLowerCase().includes(searchGuestQuery.toLowerCase()) ||
                  (o.telefono && o.telefono.includes(searchGuestQuery)) ||
                  (o.email && o.email.toLowerCase().includes(searchGuestQuery.toLowerCase())) ||
                  (o.immobileCodice && o.immobileCodice.toLowerCase().includes(searchGuestQuery.toLowerCase()))
                )
                .map((o) => {
                  const guestStays = soggiorni.filter(s => 
                    (s.ospiteId && s.ospiteId === o.id) ||
                    (s.ospiteNome && s.ospiteNome.trim().toLowerCase() === o.nome.trim().toLowerCase())
                  );

                  return (
                    <div
                      key={o.id}
                      className="p-3.5 rounded-2xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 hover:border-fuchsia-500/50 flex flex-col justify-between space-y-2.5 transition"
                    >
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <h4 className="font-extrabold text-sm text-slate-900 dark:text-white truncate" title={o.nome}>
                            {o.nome}
                          </h4>
                          <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-fuchsia-50 dark:bg-fuchsia-950 text-fuchsia-700 dark:text-fuchsia-300 border border-fuchsia-300 dark:border-fuchsia-800/40 font-bold">
                            {guestStays.length} {guestStays.length === 1 ? 'soggiorno' : 'soggiorni'}
                          </span>
                        </div>

                        {o.immobileCodice && (
                          <div className="text-[10px] font-mono text-cyan-700 dark:text-cyan-300 mb-1 flex items-center gap-1">
                            <Building className="w-3 h-3 text-cyan-600 dark:text-cyan-400" />
                            <span>Immobile: {o.immobileCodice}</span>
                          </div>
                        )}

                        <div className="space-y-0.5 text-[11px] text-slate-600 dark:text-slate-400 font-mono">
                          {o.telefono && (
                            <div className="flex items-center gap-1 truncate">
                              <Phone className="w-3 h-3 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
                              <span>{o.telefono}</span>
                            </div>
                          )}
                          {o.email && (
                            <div className="flex items-center gap-1 truncate">
                              <Mail className="w-3 h-3 text-sky-600 dark:text-sky-400 flex-shrink-0" />
                              <span>{o.email}</span>
                            </div>
                          )}
                          {o.codiceFiscale && (
                            <div className="text-[10px] text-slate-500 truncate">
                              CF: {o.codiceFiscale}
                            </div>
                          )}
                        </div>

                        {o.note && (
                          <p className="text-[10px] text-slate-600 dark:text-slate-400 italic mt-1 line-clamp-2">
                            "{o.note}"
                          </p>
                        )}
                      </div>

                      {/* Azioni Ospite */}
                      <div className="pt-2 border-t border-slate-200 dark:border-slate-850 flex items-center justify-between gap-1">
                        <button
                          type="button"
                          onClick={() => handleOpenNew(o.immobileCodice, o.id)}
                          className="px-2.5 py-1 rounded-lg bg-indigo-50/90 dark:bg-indigo-950/80 hover:bg-indigo-100 dark:hover:bg-indigo-900 text-indigo-700 dark:text-indigo-300 hover:text-slate-900 dark:hover:text-white text-[11px] font-semibold border border-indigo-300 dark:border-indigo-800/60 transition cursor-pointer flex items-center gap-1"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Assegna</span>
                        </button>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingGuest(o);
                              setIsGuestModalOpen(true);
                            }}
                            className="p-1 rounded-lg text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800 transition cursor-pointer"
                            title="Modifica Ospite"
                          >
                            <Edit className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteOspite(o.id)}
                            className="p-1 rounded-lg text-slate-600 dark:text-slate-400 hover:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-950/40 transition cursor-pointer"
                            title="Elimina Ospite"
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

      {/* SCHEDA 3: ARCHIVIO GENERALE TUTTI I SOGGIORNI */}
      {activeTabSoggiorni === 'tutti_soggiorni' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2 flex-wrap">
              <UserCheck className="w-4 h-4 text-fuchsia-600 dark:text-fuchsia-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                Archivio Generale Soggiorni & Ripartizione Utenze ({filteredSoggiorni.length})
              </h3>
              {selectedPropertyCardFilter && (
                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-fuchsia-50 dark:bg-fuchsia-950 text-fuchsia-700 dark:text-fuchsia-300 border border-fuchsia-300 dark:border-fuchsia-800/40">
                  Filtro: {selectedPropertyCardFilter}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto flex-wrap">
              {selectedPropertyCardFilter && (
                <button
                  type="button"
                  onClick={() => setSelectedPropertyCardFilter(null)}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-750 text-fuchsia-700 dark:text-fuchsia-300 border border-fuchsia-500/40 transition flex items-center gap-1 cursor-pointer"
                  title="Mostra i soggiorni di tutti gli immobili"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>[ Mostra Tutti ]</span>
                </button>
              )}
              <input
                type="text"
                placeholder="Cerca per ospite, immobile o tipo..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-1.5 text-slate-900 dark:text-white text-xs w-full sm:w-64 focus:outline-none focus:border-fuchsia-500"
              />
            </div>
          </div>

          {filteredSoggiorni.length === 0 ? (
            <div className="p-8 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-3">
              <CalendarDays className="w-10 h-10 text-slate-600 mx-auto" />
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Nessun soggiorno registrato. Clicca su <strong>"+ Nuovo Soggiorno"</strong> per creare la prima assegnazione con rilevazione contatori.
              </p>
            </div>
          ) : (
            <div className="space-y-3.5">
              {filteredSoggiorni.map(s => renderSoggiornoCard(s))}
            </div>
          )}
        </div>
      )}

      {/* MODAL CREAZIONE / MODIFICA SOGGIORNO */}
      <ModalSoggiorno
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSave={onSaveSoggiorno}
        editingSoggiorno={editingSoggiorno}
        immobili={immobili}
        inquilini={inquilini}
        contratti={contratti}
        spese={spese}
        ospiti={ospiti}
        onAddNewGuest={onAddNewGuest}
        onAddNewDedicatedGuest={handleSaveOspite}
        initialImmobileCodice={targetPropertyCode}
      />

      {/* MODAL GESTIONE OSPITE DEDICATO (PUNTO 1) */}
      <ModalOspiteSoggiorno
        isOpen={isGuestModalOpen}
        onClose={() => {
          setIsGuestModalOpen(false);
          setEditingGuest(null);
        }}
        onSave={handleSaveOspite}
        editingOspite={editingGuest}
        immobili={immobili}
        initialImmobileCodice={targetPropertyCode}
      />

      {/* MODAL ANTEPRIMA FOTO CONTATORE INGRANDITA */}
      {viewingPhoto && (
        <div className="modal-overlay-responsive">
          <div className="modal-container-responsive max-w-xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h4 className="font-bold text-slate-900 dark:text-white text-sm flex items-center gap-2">
                  <Camera className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  {viewingPhoto.title}
                </h4>
                <span className="text-[11px] text-slate-600 dark:text-slate-400">
                  {viewingPhoto.fase} • Lettura: <strong>{viewingPhoto.lettura ?? '-'} {viewingPhoto.unita}</strong>
                </span>
              </div>
              <button
                onClick={() => setViewingPhoto(null)}
                className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-4 flex items-center justify-center p-2 rounded-2xl bg-black/60 border border-slate-200 dark:border-slate-800 overflow-hidden max-h-[70vh]">
              <AuthenticatedImage
                src={viewingPhoto.url}
                alt={viewingPhoto.title}
                fileName={viewingPhoto.title}
                className="max-h-[60vh] max-w-full object-contain rounded-xl shadow-2xl"
              />
            </div>

            <div className="mt-3 text-right">
              <button
                onClick={() => setViewingPhoto(null)}
                className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-750 text-slate-900 dark:text-white rounded-xl text-xs font-semibold"
              >
                Chiudi Anteprima
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
