/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as XLSX from 'xlsx';
import { 
  AppDataBackup, 
  ContrattoFitto, 
  Immobile, 
  Inquilino, 
  Proprietario, 
  RicevutaFitto, 
  SoggiornoBreve,
  SpesaBolletta, 
  SpesaManutenzione,
  TipoUtenza 
} from '../types';
import { formatDateDDMMYYYY, parseDateDDMMYYYY } from './dateCalculations';
import { calcolaRipartizioneBolletta } from './ripartizione';
import { APP_VERSION } from '../constants/version';

/**
 * Parsing sicuro dell'importo valuta (€ e virgola come da punto 1.C)
 * Pulisce rigorosamente il simbolo '€', spazi e converte la virgola in punto decimale con parseFloat.
 */
export function parseImporto(val: any): number {
  if (typeof val === 'number') return isNaN(val) ? 0 : val;
  if (!val && val !== 0) return 0;
  const clean = String(val).replace(/€/g, '').replace(/\s+/g, '').replace(',', '.').trim();
  const num = parseFloat(clean);
  return isNaN(num) ? 0 : num;
}

export const parseImportoExcel = parseImporto;

/**
 * Cerca in un oggetto riga di Excel un valore provando diverse chiavi candidate,
 * con confronto esatto o normalizzato (case-insensitive, senza spazi e simboli come °)
 */
function getRowValue(row: Record<string, any>, candidateKeys: string[]): any {
  if (!row) return undefined;
  const rowKeys = Object.keys(row);

  for (const candidate of candidateKeys) {
    // 1. Corrispondenza diretta
    if (row[candidate] !== undefined && row[candidate] !== null && String(row[candidate]).trim() !== '') {
      return row[candidate];
    }

    // 2. Corrispondenza normalizzata (rimuove spazi, simboli e minuscole)
    const normCandidate = candidate.toLowerCase().replace(/[^a-z0-9]/g, '');
    const foundKey = rowKeys.find(k => k.toLowerCase().replace(/[^a-z0-9]/g, '') === normCandidate);
    if (foundKey && row[foundKey] !== undefined && row[foundKey] !== null && String(row[foundKey]).trim() !== '') {
      return row[foundKey];
    }
  }

  return undefined;
}

/**
 * Esporta tutti i dati in un file Excel (.xlsx) professionale con foglio esatto "INSERISCI BOLLETTE"
 */
export function exportToExcel(
  immobili: Immobile[],
  inquilini: Inquilino[],
  spese: SpesaBolletta[],
  contratti: ContrattoFitto[] = [],
  proprietari: Proprietario[] = [],
  manutenzioni: SpesaManutenzione[] = [],
  ricevute: RicevutaFitto[] = [],
  filename: string = 'gestione_immobili_e_ripartizione_bollette.xlsx'
) {
  const wb = XLSX.utils.book_new();

  // 1. Foglio Tassativo: "INSERISCI BOLLETTE" (con mappatura fedele a Foto 1)
  // Colonna A: n°Bolletta
  // Colonna B: Bolletta
  // Colonna C: da
  // Colonna D: a
  // Colonna E: importo
  // Colonna F: Ripartizione su
  // Colonna G: gg_totali
  // Colonna H: emessa
  // Colonna I: POD
  // Colonna J: INDIRIZZO
  // Colonna K: CONSUMO
  // Colonna L: INQUILINO
  const inserisciBolletteRows = spese.map((s, idx) => {
    const dStart = parseDateDDMMYYYY(s.periodoDa);
    const dEnd = parseDateDDMMYYYY(s.periodoA);
    const ggTot = s.ggTotali || Math.max(1, Math.round((dEnd.getTime() - dStart.getTime()) / (1000 * 60 * 60 * 24)) + 1);

    return {
      'n°Bolletta': s.numeroBolletta || String(idx + 1),
      'Bolletta': s.tipoUtenza || 'LUCE',
      'da': s.periodoDa,
      'a': s.periodoA,
      'importo': s.importoTotale,
      'Ripartizione su': s.immobile,
      'gg_totali': ggTot,
      'emessa': s.emessa || s.periodoA,
      'POD': s.pod || '',
      'INDIRIZZO': s.indirizzoFornitura || '',
      'CONSUMO': s.consumoAcquaLuce ?? (s.consumiAcquaInquilino || ''),
      'INQUILINO': s.inquilinoNome || '',
    };
  });
  const wsInserisci = XLSX.utils.json_to_sheet(inserisciBolletteRows);
  XLSX.utils.book_append_sheet(wb, wsInserisci, 'INSERISCI BOLLETTE');

  // 2. Foglio: Ripartizione Dettagliata Spese (con quote calcolate in tempo reale)
  const ripartizioneRows = spese.map(spesa => {
    const calc = calcolaRipartizioneBolletta(spesa, immobili, inquilini);
    const nomiInquilini = calc.dettagliInquilini.map(d => d.inquilinoNome).join(', ') || 
      (calc.isPermanentlyVacant ? '(Unità Sfitto - 100% Proprietario)' : '(Nessun inquilino attivo)');
    
    return {
      'n°Bolletta': spesa.numeroBolletta,
      'Ripartizione su': spesa.immobile,
      'Bolletta': spesa.tipoUtenza,
      'Fornitore': spesa.fornitore,
      'da': spesa.periodoDa,
      'a': spesa.periodoA,
      'gg_totali': calc.ggTotali,
      'gg Fitto': calc.ggFitto,
      'gg Sfitti': calc.ggSfitti,
      '% Fitto': `${calc.percentualeFitto}%`,
      '% Sfitto': `${calc.percentualeSfitto}%`,
      'Importo Totale (€)': spesa.importoTotale,
      'Quota Inquilino (€)': calc.importoInquilino,
      'Quota Proprietario (€)': calc.importoProprietario,
      'Inquilini Assegnati': nomiInquilini,
      'Dettaglio Formula': calc.formulaDescrizione,
      'Stato': spesa.pagata ? 'Pagata' : 'Da Pagare',
      'Scadenza': spesa.dataScadenza || '',
      'POD': spesa.pod || '',
    };
  });
  const wsRipartizione = XLSX.utils.json_to_sheet(ripartizioneRows);
  XLSX.utils.book_append_sheet(wb, wsRipartizione, 'Ripartizione_Spese');

  // 3. Foglio: Contratti di Fitto
  if (contratti.length > 0) {
    const contrattiRows = contratti.map(c => ({
      'ID Contratto': c.id,
      'Immobile': c.immobile,
      'Inquilino Conduttore': c.inquilinoNome,
      'Stato Contratto': c.stato.toUpperCase(),
      'Tipologia': c.tipologia,
      'Data Inizio': c.dataInizio,
      'Data Fine Iniziale': c.dataFineIniziale,
      'Canone Mensile (€)': c.canoneMensile,
      'Deposito (€)': c.deposito,
      'Giorno Scadenza Pagamento': c.giornoScadenzaPagamento,
      'Numero Allegati': c.allegati?.length || 0,
      'Note': c.note || '',
    }));
    const wsContratti = XLSX.utils.json_to_sheet(contrattiRows);
    XLSX.utils.book_append_sheet(wb, wsContratti, 'Contratti_Fitto');
  }

  // 4. Foglio: Inquilini
  const inquiliniRows = inquilini.map(inq => ({
    'Immobile': inq.immobile,
    'Nome Inquilino': inq.nome,
    'Codice Fiscale': inq.codiceFiscale || '',
    'Telefono': inq.telefono || '',
    'Email': inq.email || '',
    'Data Entrata': inq.dataEntrata,
    'Data Uscita': inq.dataUscita || 'In corso',
    'Canone Mensile (€)': inq.canoneMensile ?? '',
    'Deposito Cauzionale (€)': inq.depositoCauzionale ?? '',
    'Stato': inq.attivo ? 'Attivo' : 'Cessato',
  }));
  const wsInquilini = XLSX.utils.json_to_sheet(inquiliniRows);
  XLSX.utils.book_append_sheet(wb, wsInquilini, 'Inquilini');

  // 5. Foglio: Immobili & Proprietà
  const immobiliRows = immobili.map(imm => ({
    'Codice Immobile': imm.codice,
    'Denominazione': imm.nome,
    'Indirizzo': imm.indirizzo,
    'Stato': imm.stato,
    'Tariffa Acqua (€/m³)': imm.tariffaAcquaUnitario ?? 2.10,
    'Quota TARI (€)': imm.quotaTariFissa ?? '',
    'Note': imm.note || '',
  }));
  const wsImmobili = XLSX.utils.json_to_sheet(immobiliRows);
  XLSX.utils.book_append_sheet(wb, wsImmobili, 'Proprietà_Immobili');

  // 6. Foglio: Spese Manutenzione
  if (manutenzioni.length > 0) {
    const manutenzioneRows = manutenzioni.map(m => ({
      'N° Intervento': m.numeroIntervento,
      'Immobile': m.immobile,
      'Tipo Intervento': m.tipoIntervento,
      'Descrizione': m.descrizione,
      'Ditta / Fornitore': m.fornitore,
      'Data (DD/MM/YYYY)': m.data,
      'Importo (€)': m.importo,
      'A Carico Di': m.aCaricoDi,
      'Stato': m.pagata ? 'Pagata' : 'In sospeso',
    }));
    const wsManutenzioni = XLSX.utils.json_to_sheet(manutenzioneRows);
    XLSX.utils.book_append_sheet(wb, wsManutenzioni, 'Spese_Manutenzione');
  }

  // 7. Foglio: Ricevute di Fitto
  if (ricevute.length > 0) {
    const ricevuteRows = ricevute.map(r => ({
      'N° Ricevuta': r.numeroRicevuta,
      'Data Emissione': r.dataEmissione,
      'Periodo / Mese': r.mese,
      'Immobile': r.immobile,
      'Inquilino': r.inquilinoNome,
      'Canone (€)': r.canoneMensile,
      'Spese Accessorie (€)': r.speseAccessorie,
      'Totale (€)': r.totale,
      'Marca da Bollo (€ 2,00)': r.marcaDaBollo ? 'Applicata' : 'Non Dovuta',
      'Metodo': r.metodoPagamento,
      'Stato': r.stato,
    }));
    const wsRicevute = XLSX.utils.json_to_sheet(ricevuteRows);
    XLSX.utils.book_append_sheet(wb, wsRicevute, 'Ricevute_Fitto');
  }

  XLSX.writeFile(wb, filename);
}

/**
 * Esporta il Report Completo Excel con tutti i prospetti e fogli di calcolo organizzati
 */
export const exportReportCompletoExcel = (
  immobili: Immobile[],
  inquilini: Inquilino[],
  spese: SpesaBolletta[],
  contratti: ContrattoFitto[] = [],
  proprietari: Proprietario[] = [],
  manutenzioni: SpesaManutenzione[] = [],
  ricevute: RicevutaFitto[] = []
) => {
  return exportToExcel(
    immobili, 
    inquilini, 
    spese, 
    contratti, 
    proprietari, 
    manutenzioni, 
    ricevute, 
    `Report_Completo_Gestionale_Immobili_${formatDateDDMMYYYY(new Date()).replace(/\//g, '-')}.xlsx`
  );
};

/**
 * 1.a) Esportazione Registro Spese e Utenze (con filtri opzionali per immobile, inquilino, utenza e periodo)
 */
export function exportRegistroSpeseFilteredExcel(
  spese: SpesaBolletta[],
  immobili: Immobile[],
  inquilini: Inquilino[],
  filters: {
    immobile?: string;
    inquilino?: string;
    tipoUtenza?: string;
    dateFrom?: string;
    dateTo?: string;
  } = {},
  format: 'xlsx' | 'csv' = 'xlsx',
  filename?: string
) {
  let filtered = [...spese];

  if (filters.immobile && filters.immobile !== 'ALL') {
    filtered = filtered.filter(s => s.immobile === filters.immobile);
  }
  if (filters.tipoUtenza && filters.tipoUtenza !== 'ALL') {
    filtered = filtered.filter(s => s.tipoUtenza === filters.tipoUtenza);
  }
  if (filters.inquilino && filters.inquilino !== 'ALL') {
    filtered = filtered.filter(s => {
      const calc = calcolaRipartizioneBolletta(s, immobili, inquilini);
      return calc.dettagliInquilini.some(d => d.inquilinoNome.toLowerCase() === filters.inquilino!.toLowerCase()) ||
        (s.inquilinoNome && s.inquilinoNome.toLowerCase() === filters.inquilino!.toLowerCase());
    });
  }
  if (filters.dateFrom) {
    const dFrom = parseDateDDMMYYYY(filters.dateFrom);
    if (!isNaN(dFrom.getTime())) {
      filtered = filtered.filter(s => {
        const d = parseDateDDMMYYYY(s.periodoDa);
        return !isNaN(d.getTime()) && d >= dFrom;
      });
    }
  }
  if (filters.dateTo) {
    const dTo = parseDateDDMMYYYY(filters.dateTo);
    if (!isNaN(dTo.getTime())) {
      filtered = filtered.filter(s => {
        const d = parseDateDDMMYYYY(s.periodoA);
        return !isNaN(d.getTime()) && d <= dTo;
      });
    }
  }

  const outName = filename || `Registro_Spese_Utenze_${formatDateDDMMYYYY(new Date()).replace(/\//g, '-')}.${format}`;

  if (format === 'csv') {
    return exportToCSV(filtered, immobili, inquilini, outName);
  }

  const wb = XLSX.utils.book_new();

  // Foglio 1: Elenco Bollette
  const bolletteRows = filtered.map((s, idx) => {
    const calc = calcolaRipartizioneBolletta(s, immobili, inquilini);
    return {
      'n°Bolletta': s.numeroBolletta || String(idx + 1),
      'Immobile': s.immobile,
      'Utenza': s.tipoUtenza,
      'Fornitore': s.fornitore,
      'Da': s.periodoDa,
      'A': s.periodoA,
      'Data Emissione': s.emessa || s.dataEmissione || '',
      'Giorni Totali': calc.ggTotali,
      'Giorni Fitto': calc.ggFitto,
      'Giorni Sfitti': calc.ggSfitti,
      'Importo Totale (€)': s.importoTotale,
      'Quota Conduttore (€)': calc.importoInquilino,
      'Quota Proprietario (€)': calc.importoProprietario,
      'Inquilini Assegnati': calc.dettagliInquilini.map(d => d.inquilinoNome).join(', ') || '(Nessuno)',
      'Stato': s.pagata ? 'Pagata' : 'Da Pagare',
      'Scadenza': s.dataScadenza || '',
      'POD': s.pod || '',
      'Indirizzo Fornitura': s.indirizzoFornitura || '',
      'Consumo': s.consumoAcquaLuce ?? (s.consumiAcquaInquilino || ''),
    };
  });
  const wsBollette = XLSX.utils.json_to_sheet(bolletteRows);
  XLSX.utils.book_append_sheet(wb, wsBollette, 'Registro_Bollette');

  // Foglio 2: Inserisci Bollette formato importazione Excel 1:1
  const rawRows = filtered.map((s, idx) => ({
    'n°Bolletta': s.numeroBolletta || String(idx + 1),
    'Bolletta': s.tipoUtenza || 'LUCE',
    'da': s.periodoDa,
    'a': s.periodoA,
    'importo': s.importoTotale,
    'Ripartizione su': s.immobile,
    'gg_totali': s.ggTotali || 30,
    'emessa': s.emessa || s.dataEmissione || s.periodoA,
    'POD': s.pod || '',
    'INDIRIZZO': s.indirizzoFornitura || '',
    'CONSUMO': s.consumoAcquaLuce ?? (s.consumiAcquaInquilino || ''),
    'INQUILINO': s.inquilinoNome || '',
  }));
  const wsRaw = XLSX.utils.json_to_sheet(rawRows);
  XLSX.utils.book_append_sheet(wb, wsRaw, 'INSERISCI BOLLETTE');

  XLSX.writeFile(wb, outName);
}

/**
 * 1.b) Esportazione Storico Ricevute di Fitto emesse
 */
export function exportStoricoRicevuteExcel(
  ricevute: RicevutaFitto[],
  format: 'xlsx' | 'csv' = 'xlsx',
  filename?: string
) {
  const outName = filename || `Storico_Ricevute_Fitto_${formatDateDDMMYYYY(new Date()).replace(/\//g, '-')}.${format}`;

  if (format === 'csv') {
    const headers = [
      'N° Ricevuta',
      'Data Emissione',
      'Mese / Periodo',
      'Immobile',
      'Inquilino Conduttore',
      'Canone (€)',
      'Spese Accessorie (€)',
      'Totale Ricevuta (€)',
      'Marca da Bollo (€)',
      'Metodo Pagamento',
      'Stato',
    ];
    const rows = ricevute.map(r => [
      `"${r.numeroRicevuta}"`,
      `"${r.dataEmissione}"`,
      `"${r.mese}"`,
      `"${r.immobile}"`,
      `"${r.inquilinoNome}"`,
      r.canoneMensile.toFixed(2),
      r.speseAccessorie.toFixed(2),
      r.totale.toFixed(2),
      r.marcaDaBollo ? '2.00' : '0.00',
      `"${r.metodoPagamento || ''}"`,
      `"${r.stato || ''}"`,
    ].join(';'));
    const csvContent = '\uFEFF' + [headers.join(';'), ...rows].join('\r\n');
    downloadBlob(new Blob([csvContent], { type: 'text/csv;charset=utf-8;' }), outName);
    return;
  }

  const wb = XLSX.utils.book_new();
  const ricevuteRows = ricevute.map(r => ({
    'N° Ricevuta': r.numeroRicevuta,
    'Data Emissione': r.dataEmissione,
    'Periodo / Mese': r.mese,
    'Immobile': r.immobile,
    'Inquilino Conduttore': r.inquilinoNome,
    'Canone Mensile (€)': r.canoneMensile,
    'Spese Accessorie Utenze (€)': r.speseAccessorie,
    'Totale Ricevuta (€)': r.totale,
    'Marca da Bollo (€ 2.00)': r.marcaDaBollo ? 'Applicata' : 'Non Dovuta',
    'Metodo Pagamento': r.metodoPagamento || 'Bonifico Bancario',
    'Stato Pagamento': r.stato || 'Emessa',
    'Note': r.note || '',
  }));
  const ws = XLSX.utils.json_to_sheet(ricevuteRows);
  XLSX.utils.book_append_sheet(wb, ws, 'Ricevute_Fitto');
  XLSX.writeFile(wb, outName);
}

/**
 * 1.c) Esportazione Anagrafica Inquilini e Contratti di Fitto
 */
export function exportAnagraficaInquiliniContrattiExcel(
  inquilini: Inquilino[],
  contratti: ContrattoFitto[],
  immobili: Immobile[] = [],
  format: 'xlsx' | 'csv' = 'xlsx',
  filename?: string
) {
  const outName = filename || `Anagrafica_Inquilini_e_Contratti_${formatDateDDMMYYYY(new Date()).replace(/\//g, '-')}.${format}`;

  if (format === 'csv') {
    const headers = [
      'Tipo Record',
      'ID',
      'Immobile',
      'Nome Inquilino / Conduttore',
      'Codice Fiscale',
      'Telefono',
      'Email',
      'Data Inizio / Entrata',
      'Data Fine / Uscita',
      'Canone Mensile (€)',
      'Deposito (€)',
      'Stato',
    ];
    const rows = [
      ...inquilini.map(i => [
        '"INQUILINO"',
        `"${i.id}"`,
        `"${i.immobile || ''}"`,
        `"${i.nome}"`,
        `"${i.codiceFiscale || ''}"`,
        `"${i.telefono || ''}"`,
        `"${i.email || ''}"`,
        `"${i.dataEntrata}"`,
        `"${i.dataUscita || 'In corso'}"`,
        (i.canoneMensile ?? 0).toFixed(2),
        (i.depositoCauzionale ?? 0).toFixed(2),
        `"${i.attivo ? 'Attivo' : 'Cessato'}"`,
      ].join(';')),
      ...contratti.map(c => [
        '"CONTRATTO"',
        `"${c.id}"`,
        `"${c.immobile}"`,
        `"${c.inquilinoNome}"`,
        '""',
        '""',
        '""',
        `"${c.dataInizio}"`,
        `"${c.dataFineIniziale}"`,
        c.canoneMensile.toFixed(2),
        c.deposito.toFixed(2),
        `"${c.stato.toUpperCase()}"`,
      ].join(';'))
    ];
    const csvContent = '\uFEFF' + [headers.join(';'), ...rows].join('\r\n');
    downloadBlob(new Blob([csvContent], { type: 'text/csv;charset=utf-8;' }), outName);
    return;
  }

  const wb = XLSX.utils.book_new();

  // Foglio 1: Inquilini
  const inquiliniRows = inquilini.map(inq => ({
    'ID': inq.id,
    'Immobile Assegnato': inq.immobile,
    'Nome Conduttore': inq.nome,
    'Codice Fiscale': inq.codiceFiscale || '',
    'Telefono': inq.telefono || '',
    'Email': inq.email || '',
    'Data Entrata': inq.dataEntrata,
    'Data Uscita / Cessazione': inq.dataUscita || 'In corso',
    'Canone Mensile (€)': inq.canoneMensile ?? '',
    'Deposito Cauzionale (€)': inq.depositoCauzionale ?? '',
    'Stato': inq.attivo ? 'Attivo' : 'Cessato',
  }));
  const wsInq = XLSX.utils.json_to_sheet(inquiliniRows);
  XLSX.utils.book_append_sheet(wb, wsInq, 'Anagrafica_Inquilini');

  // Foglio 2: Contratti
  const contrattiRows = contratti.map(c => ({
    'ID Contratto': c.id,
    'Immobile': c.immobile,
    'Inquilino Conduttore': c.inquilinoNome,
    'Stato': c.stato.toUpperCase(),
    'Tipologia Contratto': c.tipologia,
    'Data Inizio': c.dataInizio,
    'Data Fine Iniziale': c.dataFineIniziale,
    'Canone Mensile (€)': c.canoneMensile,
    'Deposito Cauzionale (€)': c.deposito,
    'Giorno Scadenza': c.giornoScadenzaPagamento,
    'Numero Allegati': c.allegati?.length || 0,
    'Note': c.note || '',
  }));
  const wsCon = XLSX.utils.json_to_sheet(contrattiRows);
  XLSX.utils.book_append_sheet(wb, wsCon, 'Contratti_Locazione');

  XLSX.writeFile(wb, outName);
}

/**
 * Esporta la tabella di ripartizione spese in CSV compatibile Excel (UTF-8 BOM)
 */
export function exportToCSV(
  spese: SpesaBolletta[],
  immobili: Immobile[],
  inquilini: Inquilino[],
  filename: string = 'ripartizione_bollette.csv'
) {
  const headers = [
    'n°Bolletta',
    'Bolletta',
    'da',
    'a',
    'importo',
    'Ripartizione su',
    'gg_totali',
    'emessa',
    'POD',
    'INDIRIZZO',
    'CONSUMO',
    'INQUILINO',
    'Quota Inquilino (€)',
    'Quota Proprietario (€)',
    'Stato Pagamento',
  ];

  const rows = spese.map(spesa => {
    const calc = calcolaRipartizioneBolletta(spesa, immobili, inquilini);
    return [
      `"${(spesa.numeroBolletta || '').replace(/"/g, '""')}"`,
      `"${spesa.tipoUtenza}"`,
      `"${spesa.periodoDa}"`,
      `"${spesa.periodoA}"`,
      spesa.importoTotale.toFixed(2),
      `"${(spesa.immobile || '').replace(/"/g, '""')}"`,
      calc.ggTotali,
      `"${spesa.emessa || spesa.periodoA}"`,
      `"${(spesa.pod || '').replace(/"/g, '""')}"`,
      `"${(spesa.indirizzoFornitura || '').replace(/"/g, '""')}"`,
      `"${spesa.consumoAcquaLuce ?? ''}"`,
      `"${(spesa.inquilinoNome || '').replace(/"/g, '""')}"`,
      calc.importoInquilino.toFixed(2),
      calc.importoProprietario.toFixed(2),
      `"${spesa.pagata ? 'Pagata' : 'Da Pagare'}"`,
    ].join(';');
  });

  const csvContent = '\uFEFF' + [headers.join(';'), ...rows].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  downloadBlob(blob, filename);
}

/**
 * Esporta il file di backup completo `gestione_immobili_backup.json`
 */
export function exportToJSONBackup(
  immobili: Immobile[],
  inquilini: Inquilino[],
  spese: SpesaBolletta[],
  contratti: ContrattoFitto[] = [],
  proprietari: Proprietario[] = [],
  manutenzioni: SpesaManutenzione[] = [],
  ricevute: RicevutaFitto[] = [],
  soggiorni: SoggiornoBreve[] = [],
  filename: string = 'gestione_immobili_backup.json'
) {
  const data: AppDataBackup = {
    app: 'Gestione Immobili & Ripartizione Bollette',
    version: APP_VERSION,
    dataEsportazione: formatDateDDMMYYYY(new Date()),
    immobili,
    inquilini,
    contratti,
    proprietari,
    spese,
    manutenzioni,
    ricevute,
    soggiorni,
  };

  const jsonString = JSON.stringify(data, null, 2);
  const blob = new Blob([jsonString], { type: 'application/json' });
  downloadBlob(blob, filename);
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Importa da file JSON (backup completo con tutti i 5 moduli)
 */
export async function importFromJSONFile(file: File): Promise<AppDataBackup> {
  const text = await file.text();
  const parsed = JSON.parse(text);
  if (!parsed.immobili && !parsed.spese && !parsed.inquilini) {
    throw new Error('Il file JSON non contiene dati validi per immobili, inquilini o spese.');
  }
  return {
    app: parsed.app || 'Gestione Immobili & Ripartizione Bollette',
    version: parsed.version || APP_VERSION,
    dataEsportazione: parsed.dataEsportazione || formatDateDDMMYYYY(new Date()),
    immobili: Array.isArray(parsed.immobili) ? parsed.immobili : [],
    inquilini: Array.isArray(parsed.inquilini) ? parsed.inquilini : [],
    contratti: Array.isArray(parsed.contratti) ? parsed.contratti : [],
    proprietari: Array.isArray(parsed.proprietari) ? parsed.proprietari : [],
    spese: Array.isArray(parsed.spese) ? parsed.spese : [],
    manutenzioni: Array.isArray(parsed.manutenzioni) ? parsed.manutenzioni : [],
    ricevute: Array.isArray(parsed.ricevute) ? parsed.ricevute : [],
    soggiorni: Array.isArray(parsed.soggiorni) ? parsed.soggiorni : [],
  };
}

/**
 * Importatore espertizzato bollette per tabella "INSERISCI BOLLETTE" (Excel / CSV)
 * Mappatura rigida delle colonne:
 * - Colonna A: n°Bolletta (o n°Bollet) -> Assegnare direttamente come ID/Numero Bolletta (es. "40", "39", "38")
 * - Colonna B: Bolletta (o Bollet) -> Tipo utenza (LUCE, ACQUA, TARI, MANUTENZIONE)
 * - Colonna C: da -> Data inizio periodo (formato DD/MM/YYYY)
 * - Colonna D: a -> Data fine periodo (formato DD/MM/YYYY)
 * - Colonna E: importo -> Importo totale con parsing sicuro valuta (€ e virgola)
 * - Colonna F: Ripartizione su -> Nome dell'immobile (es. "CASA MIA-PT", "PICCOLO", "GRANDE", ecc.)
 * - Colonna G: gg_totali -> Giorni totali bolletta
 * - Colonna H: emessa -> Data emissione bolletta
 * - Colonna I: POD -> Codice POD / PDR / Matricola
 * - Colonna J: INDIRIZZO -> Indirizzo di fornitura
 * - Colonna K: CONSUMO -> Consumo numerico
 * - Colonna L: INQUILINO -> Inquilino conduttore associato
 */
export async function importFromSpreadsheetFile(file: File): Promise<{
  speseImportate: SpesaBolletta[];
  inquiliniImportati?: Inquilino[];
  immobiliImportati?: Immobile[];
  contrattiImportati?: ContrattoFitto[];
}> {
  let workbook: XLSX.WorkBook;
  try {
    const arrayBuffer = await file.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    workbook = XLSX.read(binary, { type: 'binary', cellDates: true, raw: false });
  } catch {
    const data = await file.arrayBuffer();
    workbook = XLSX.read(data, { type: 'array', cellDates: true, raw: false });
  }

  let speseImportate: SpesaBolletta[] = [];
  let inquiliniImportati: Inquilino[] = [];
  let immobiliImportati: Immobile[] = [];
  let contrattiImportati: ContrattoFitto[] = [];

  const sheetNames = workbook.SheetNames;

  // Cerca con priorità il foglio "INSERISCI BOLLETTE" o fogli con nome simile, oppure il primo foglio
  const inserisciBolletteSheet = sheetNames.find(s => 
    s.trim().toUpperCase() === 'INSERISCI BOLLETTE' || 
    s.toLowerCase().includes('inserisci') ||
    s.toLowerCase().includes('bollette')
  ) || sheetNames[0];

  if (inserisciBolletteSheet) {
    const ws = workbook.Sheets[inserisciBolletteSheet];
    // Lettura integrale di TUTTE le righe senza fermarsi a 15 righe (processando l'intero set di dati)
    const jsonRows: any[] = XLSX.utils.sheet_to_json(ws, { defval: '', blankrows: false });
    speseImportate = parseExactInserisciBolletteRows(jsonRows);
  }

  // Controlla anche gli altri fogli per inquilini, immobili, contratti
  for (const sheetName of sheetNames) {
    const ws = workbook.Sheets[sheetName];
    const jsonRows: any[] = XLSX.utils.sheet_to_json(ws, { defval: '', blankrows: false });
    const lowerName = sheetName.toLowerCase();

    if (speseImportate.length === 0 && (lowerName.includes('spese') || lowerName.includes('tab_spese'))) {
      speseImportate = parseExactInserisciBolletteRows(jsonRows);
    }
    if (lowerName.includes('inquilin')) {
      inquiliniImportati = parseInquiliniFromRows(jsonRows);
    }
    if (lowerName.includes('immobili') || lowerName.includes('propriet')) {
      immobiliImportati = parseImmobiliFromRows(jsonRows);
    }
    if (lowerName.includes('contratt')) {
      contrattiImportati = parseContrattiFromRows(jsonRows);
    }
  }

  return {
    speseImportate,
    inquiliniImportati: inquiliniImportati.length > 0 ? inquiliniImportati : undefined,
    immobiliImportati: immobiliImportati.length > 0 ? immobiliImportati : undefined,
    contrattiImportati: contrattiImportati.length > 0 ? contrattiImportati : undefined,
  };
}

/**
 * Parser fedele della tabella "INSERISCI BOLLETTE":
 * Interpreta esattamente le 12 colonne specificate nel punto 1:
 * - Colonna A: n°Bolletta (o n°Bollet) -> Assegnare direttamente come ID/Numero Bolletta (es. "40", "39", "38"). NON GENERARE CODICI CASUALI.
 * - Colonna B: Bolletta (o Bollet) -> Tipo utenza (LUCE, ACQUA, TARI, MANUTENZIONE)
 * - Colonna C: da -> Data inizio periodo (formato DD/MM/YYYY)
 * - Colonna D: a -> Data fine periodo (formato DD/MM/YYYY)
 * - Colonna E: importo -> Importo totale con parsing sicuro valuta (€ e virgola)
 * - Colonna F: Ripartizione su -> Nome dell'immobile (es. "CASA MIA-PT", "PICCOLO", "GRANDE")
 * - Colonna G: gg_totali -> Giorni totali bolletta
 * - Colonna H: emessa -> Data emissione bolletta
 * - Colonna I: POD -> Codice POD / PDR / Matricola
 * - Colonna J: INDIRIZZO -> Indirizzo di fornitura
 * - Colonna K: CONSUMO -> Consumo numerico
 * - Colonna L: INQUILINO -> Inquilino conduttore associato
 */
function parseExactInserisciBolletteRows(rows: any[]): SpesaBolletta[] {
  const result: SpesaBolletta[] = [];
  let idx = 1;

  for (const row of rows) {
    // 1. Colonna A: n°Bolletta (o n°Bollet)
    // Assegnare DIRETTAMENTE come ID/Numero Bolletta (es. "40", "39", "38") senza codici casuali
    const rawNBollet = getRowValue(row, [
      'n°Bolletta', 'n° Bolletta', 'n°Bollet', 'n° Bollet', 
      'nBolletta', 'nBollet', 'Numero Bolletta', 'N° Bolletta', 
      'N. Bolletta', 'Bolletta N°', 'Numero', 'N°', 'ID'
    ]);

    // Ignora solo righe al 100% vuote per processare integralmente tutte le 39 righe
    const hasAnyContent = Object.values(row).some(v => v !== undefined && v !== null && String(v).trim() !== '');
    if (!hasAnyContent) {
      continue;
    }

    const rawDa = getRowValue(row, ['da', 'Da', 'periodoDa', 'Periodo Da', 'Dal']);
    const rawImporto = getRowValue(row, ['importo', 'Importo', 'importoTotale', 'Importo Totale', 'Totale', 'Importo (€)']);

    const cleanNum = rawNBollet !== undefined && rawNBollet !== null && String(rawNBollet).trim() !== ''
      ? String(rawNBollet).trim()
      : String(idx);

    // ID ed esatto Numero Bolletta assegnati direttamente (es. "40", "39", "38") - MAI codici casuali
    const numeroBolletta = cleanNum;
    const id = cleanNum;

    // 2. Colonna B: Bolletta (oppure Bollet) -> Tipo utenza (LUCE, ACQUA, TARI, MANUTENZIONE)
    const rawBollet = getRowValue(row, ['Bolletta', 'Bollet', 'tipoUtenza', 'Tipo Utenza', 'Utenza', 'Spesa']) || 'LUCE';
    const strBollet = String(rawBollet).trim().toUpperCase();
    let tipoUtenza: TipoUtenza = 'LUCE';
    if (strBollet.includes('ACQUA')) tipoUtenza = 'ACQUA';
    else if (strBollet.includes('TARI') || strBollet.includes('RIFIUTI')) tipoUtenza = 'TARI';
    else if (strBollet.includes('MANUTENZION')) tipoUtenza = 'MANUTENZIONE';
    else if (strBollet.includes('GAS') || strBollet.includes('METANO')) tipoUtenza = 'GAS';
    else if (strBollet.includes('ALTRE') || strBollet.includes('CONDOMINIO') || strBollet.includes('VARIE')) tipoUtenza = 'ALTRE SPESE';
    else if (strBollet.includes('LUCE') || strBollet.includes('ENEL') || strBollet.includes('ELETTRIC')) tipoUtenza = 'LUCE';

    // 3. Colonna C: da -> Data inizio periodo (formato DD/MM/YYYY)
    const da = cleanDate(rawDa || '01/01/2024');

    // 4. Colonna D: a -> Data fine periodo (formato DD/MM/YYYY)
    const rawA = getRowValue(row, ['a', 'A', 'periodoA', 'Periodo A', 'Al']);
    const a = cleanDate(rawA || '29/02/2024');

    // 5. Colonna E: importo -> Parsing sicuro della valuta (€ e virgola come da punto 1.C)
    const importoTotale = parseImportoExcel(rawImporto);

    // 6. Colonna F: Ripartizione su -> Nome dell'immobile (es. "CASA MIA-PT", "PICCOLO", "GRANDE", "CASA CRICHI", "CASA MIA-P1")
    const rawImm = getRowValue(row, [
      'Ripartizione su', 'Ripartizione Su', 'ripartizione su', 
      'Ripartizione spesa', 'Ripartizione Spesa', 'Ripartizione', 'ripartizione',
      'immobile', 'Immobile', 'Unità', 'Unita', 'Immobile di riferimento'
    ]);
    let imm = rawImm ? String(rawImm).trim() : '';
    if (!imm) {
      const rawIndirizzoCheck = String(getRowValue(row, ['INDIRIZZO', 'Indirizzo', 'INDIRIZZO DI FORNITURA']) || '').toUpperCase();
      if (rawIndirizzoCheck.includes('CRICHI')) imm = 'CASA CRICHI';
      else if (rawIndirizzoCheck.includes('P1') || rawIndirizzoCheck.includes('PIANO 1')) imm = 'CASA MIA-P1';
      else if (rawIndirizzoCheck.includes('PICCOLO')) imm = 'PICCOLO';
      else if (rawIndirizzoCheck.includes('GRANDE')) imm = 'GRANDE';
      else imm = 'CASA MIA-PT';
    }

    // 7. Colonna G: gg_totali -> Giorni totali bolletta
    const rawGgTot = getRowValue(row, ['gg_totali', 'gg totali', 'ggTotali', 'Giorni totali', 'Giorni Totali', 'gg_tot']);
    let ggTotali: number;
    if (rawGgTot !== undefined && rawGgTot !== null && String(rawGgTot).trim() !== '') {
      ggTotali = parseInt(String(rawGgTot).replace(/\D/g, ''), 10) || 1;
    } else {
      const dStart = parseDateDDMMYYYY(da);
      const dEnd = parseDateDDMMYYYY(a);
      dStart.setHours(0, 0, 0, 0);
      dEnd.setHours(0, 0, 0, 0);
      ggTotali = Math.max(1, Math.round((dEnd.getTime() - dStart.getTime()) / (1000 * 60 * 60 * 24)) + 1);
    }

    // 8. Colonna H: emessa -> Data emissione bolletta (DD/MM/YYYY)
    const rawEmessa = getRowValue(row, [
      'emessa', 'Emessa', 'Data emissione', 'Data Emissione', 'Data Emessa',
      'dataEmissione', 'DataEmissione', 'data emissione', 'DATA EMISSIONE', 'EMESSA'
    ]);
    const emessa = rawEmessa ? cleanDate(rawEmessa) : undefined;

    // 9. Colonna I: POD -> Codice POD / PDR / Matricola
    const rawPod = getRowValue(row, ['POD', 'pod', 'PDR', 'Matricola', 'Codice POD']);
    const pod = rawPod ? String(rawPod).trim() : undefined;

    // 10. Colonna J: INDIRIZZO -> Indirizzo di fornitura
    const rawIndirizzo = getRowValue(row, ['INDIRIZZO', 'Indirizzo', 'INDIRIZZO DI FORNITURA', 'Indirizzo di fornitura', 'Indirizzo Fornitura']);
    const indirizzoFornitura = rawIndirizzo ? String(rawIndirizzo).trim() : undefined;

    // 11. Colonna K: CONSUMO (o CONSUMO ACQUA/LUCE) -> Consumo numerico
    const rawConsumo = getRowValue(row, [
      'CONSUMO', 'Consumo', 'CONSUMO ACQUA/LUCE', 'Consumo Acqua/Luce', 
      'Consumo rilevato', 'consumoAcquaLuce', 'consumiAcquaInquilino'
    ]);
    const consumoNumeric = rawConsumo !== undefined && rawConsumo !== null && String(rawConsumo).trim() !== ''
      ? parseImportoExcel(rawConsumo) 
      : undefined;
    const consumoAcquaLuce = rawConsumo !== undefined && rawConsumo !== null && String(rawConsumo).trim() !== ''
      ? rawConsumo
      : undefined;

    // 12. Colonna L: INQUILINO -> Inquilino conduttore associato
    const rawInquilino = getRowValue(row, ['INQUILINO', 'Inquilino', 'Inquilino associato', 'inquilinoNome', 'Nome Inquilino']);
    const inquilinoNome = rawInquilino ? String(rawInquilino).trim() : undefined;

    // Fornitore (desunto dal tipo o da eventuale colonna fornitore)
    const rawFornitore = getRowValue(row, ['fornitore', 'Fornitore', 'Ente', 'Gestore']);
    const fornitore = rawFornitore ? String(rawFornitore).trim() : (
      tipoUtenza === 'LUCE' ? 'Servizio Elettrico' :
      tipoUtenza === 'ACQUA' ? 'Gestore Idrico' :
      tipoUtenza === 'TARI' ? 'Comune' : 
      tipoUtenza === 'MANUTENZIONE' ? 'Ditta Manutenzione' : 'Fornitore Utenza'
    );

    // Stato pagata
    const rawPagata = getRowValue(row, ['pagata', 'Stato', 'Stato Pagamento']);
    const pagataStr = rawPagata ? String(rawPagata).toLowerCase() : 'si';
    const pagata = !pagataStr.includes('no') && !pagataStr.includes('sospes') && !pagataStr.includes('false') && !pagataStr.includes('da pag');

    result.push({
      id,
      numeroBolletta,
      immobile: imm,
      tipoUtenza,
      fornitore,
      periodoDa: da,
      periodoA: a,
      importoTotale: Math.max(0, importoTotale),
      ggTotali,
      emessa,
      dataEmissione: emessa,
      pod,
      indirizzoFornitura,
      consumoAcquaLuce,
      inquilinoNome,
      consumiAcquaInquilino: tipoUtenza === 'ACQUA' ? consumoNumeric : undefined,
      pagata,
      note: row['note'] || row['Note'] || `Importata da "INSERISCI BOLLETTE"`,
    });

    idx++;
  }

  return result;
}

function parseInquiliniFromRows(rows: any[]): Inquilino[] {
  let idx = 1;
  return rows.map(r => ({
    id: `inq-imp-${Date.now()}-${idx++}`,
    immobile: String(r['immobile'] || r['Immobile'] || 'CASA MIA-PT').trim(),
    nome: String(r['nome'] || r['Nome Inquilino'] || r['Nome'] || 'Inquilino').trim(),
    codiceFiscale: r['codiceFiscale'] || r['Codice Fiscale'],
    telefono: r['telefono'] || r['Telefono'],
    email: r['email'] || r['Email'],
    dataEntrata: cleanDate(r['dataEntrata'] || r['Data Entrata'] || '01/01/2024'),
    dataUscita: r['dataUscita'] || r['Data Uscita'] ? cleanDate(r['dataUscita'] || r['Data Uscita']) : '',
    canoneMensile: r['canoneMensile'] ? parseImportoExcel(r['canoneMensile']) : undefined,
    attivo: !(r['Stato']?.toString().toLowerCase().includes('cessat')),
    note: r['note'] || r['Note'],
  }));
}

function parseImmobiliFromRows(rows: any[]): Immobile[] {
  let idx = 1;
  return rows.map(r => ({
    id: `imm-imp-${Date.now()}-${idx++}`,
    codice: String(r['codice'] || r['Codice Immobile'] || r['Codice'] || `IMM-${idx}`).trim(),
    nome: String(r['nome'] || r['Denominazione'] || r['Nome'] || 'Immobile').trim(),
    indirizzo: String(r['indirizzo'] || r['Indirizzo'] || '').trim(),
    stato: (r['stato'] || r['Stato'] || 'affittato').toString().toLowerCase().includes('permanent') 
      ? 'permanentemente_sfitto' 
      : 'affittato',
    tariffaAcquaUnitario: r['tariffaAcquaUnitario'] ? parseImportoExcel(r['tariffaAcquaUnitario']) : 2.10,
    quotaTariFissa: r['quotaTariFissa'] ? parseImportoExcel(r['quotaTariFissa']) : undefined,
    note: r['note'] || r['Note'],
  }));
}

function parseContrattiFromRows(rows: any[]): ContrattoFitto[] {
  let idx = 1;
  return rows.map(r => ({
    id: `contratto-imp-${Date.now()}-${idx++}`,
    immobile: String(r['immobile'] || r['Immobile'] || 'CASA MIA-PT').trim(),
    inquilinoId: `inq-imp-${idx}`,
    inquilinoNome: String(r['inquilinoNome'] || r['Inquilino Conduttore'] || r['Inquilino'] || 'Conduttore').trim(),
    stato: (r['stato'] || r['Stato Contratto'] || 'attivo').toString().toLowerCase().includes('cessat') 
      ? 'cessato' 
      : (r['stato']?.toString().toLowerCase().includes('rinnov') ? 'rinnovato' : 'attivo'),
    tipologia: r['tipologia'] || r['Tipologia'] || '4+4 Libero',
    dataInizio: cleanDate(r['dataInizio'] || r['Data Inizio'] || '01/01/2024'),
    dataFineIniziale: cleanDate(r['dataFineIniziale'] || r['Data Fine Iniziale'] || '31/12/2027'),
    canoneMensile: parseImportoExcel(r['canoneMensile'] || r['Canone Mensile (€)'] || 500),
    deposito: parseImportoExcel(r['deposito'] || r['Deposito (€)'] || 1000),
    giornoScadenzaPagamento: parseInt(r['giornoScadenzaPagamento'] || '5', 10),
    allegati: [],
    note: r['note'] || r['Note'] || '',
  }));
}

/**
 * Pulisce e restituisce date rigorosamente in formato DD/MM/YYYY
 */
export function cleanDate(val: any): string {
  if (!val && val !== 0) return '01/01/2024';
  if (val instanceof Date) {
    return formatDateDDMMYYYY(val);
  }
  if (typeof val === 'number') {
    // Numero seriale data Excel (25569 giorni tra 1900-01-01 e 1970-01-01)
    const dateObj = new Date(Math.round((val - 25569) * 86400 * 1000));
    return formatDateDDMMYYYY(dateObj);
  }
  const str = String(val).trim();
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(str)) {
    return str;
  }
  const parsed = parseDateDDMMYYYY(str);
  return isNaN(parsed.getTime()) ? str : formatDateDDMMYYYY(parsed);
}
