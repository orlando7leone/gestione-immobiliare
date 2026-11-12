/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ContrattoFitto, Inquilino, StatoImmobile } from '../types';

/**
 * Normalizza il nome/codice dell'immobile rimuovendo spazi, trattini e underscore in minuscolo.
 * Garantisce confronti sempre uniformi e case-insensitive per "CASA MIA-PT", "CASA MIA - PT", "CASA MIA PT", ecc.
 */
export function normalizeImmobile(immobile: string | null | undefined): string {
  if (!immobile) return '';
  return String(immobile).trim().toLowerCase().replace(/[\s\-_]/g, '');
}

/**
 * Confronta due codici/nomi di immobile in modo normalizzato, tollerando spazi e trattini.
 */
export function matchesImmobile(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  const normA = normalizeImmobile(a);
  const normB = normalizeImmobile(b);
  if (normA === normB) return true;
  if (!normA || !normB) return false;

  // Evita falsi positivi tra PT e P1
  const isP1_A = normA.includes('p1') || normA.includes('primo');
  const isP1_B = normB.includes('p1') || normB.includes('primo');
  const isPT_A = normA.includes('pt') || normA.includes('terra');
  const isPT_B = normB.includes('pt') || normB.includes('terra');

  if (isP1_A && !isP1_B) return false;
  if (isP1_B && !isP1_A) return false;
  if (isPT_A && !isPT_B) return false;
  if (isPT_B && !isPT_A) return false;

  // Se una stringa contiene l'altra (es. "CASA MIA-PT" e "PT" o "Casa Mia - Piano Terra")
  if (normA.includes(normB) || normB.includes(normA)) {
    return true;
  }
  return false;
}

/**
 * Converte input numerico sia con virgola ',' che con punto '.'
 */
export function parseItalianNumber(val: string | number | undefined | null, defaultVal = 0): number {
  if (val === undefined || val === null || val === '') return defaultVal;
  if (typeof val === 'number') return isNaN(val) ? defaultVal : val;
  const clean = String(val).replace(/[^0-9.,\-]/g, '').replace(',', '.');
  const num = parseFloat(clean);
  return isNaN(num) ? defaultVal : num;
}

/**
 * Parser flessibile che riconosce sia il formato ISO (YYYY-MM-DD)
 * che quello italiano (DD/MM/YYYY o DD-MM-YYYY).
 */
export function parseDateFlexible(dateStr: string | null | undefined): Date | null {
  if (!dateStr || !dateStr.trim()) return null;
  const clean = dateStr.trim();
  
  // Formato ISO: YYYY-MM-DD
  if (/^\d{4}[-/]\d{1,2}[-/]\d{1,2}$/.test(clean)) {
    const parts = clean.split(/[-/]/);
    const y = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10) - 1;
    const d = parseInt(parts[2], 10);
    const dateObj = new Date(y, m, d);
    return isNaN(dateObj.getTime()) ? null : dateObj;
  }
  
  // Formato Italiano: DD/MM/YYYY o DD-MM-YYYY
  if (/^\d{1,2}[-/]\d{1,2}[-/]\d{4}$/.test(clean)) {
    const parts = clean.split(/[-/]/);
    const d = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10) - 1;
    const y = parseInt(parts[2], 10);
    const dateObj = new Date(y, m, d);
    return isNaN(dateObj.getTime()) ? null : dateObj;
  }
  
  const fallback = new Date(clean);
  return isNaN(fallback.getTime()) ? null : fallback;
}

/**
 * Calcola in modo dinamico se un immobile è AFFITTATO o LIBERO / SFITTO
 * confrontando le date del contratto con la data odierna (DATA_OGGI).
 * 
 * Regola richiesta tassativa:
 * - AFFITTATO: Se e solo se esiste un contratto per cui:
 *     Data Inizio Contratto <= DATA_OGGI AND Data Fine Contratto >= DATA_OGGI
 * - LIBERO / SFITTO: Se Data Fine Contratto < DATA_OGGI (scaduto/cessato)
 *     OPPURE Data Inizio Contratto > DATA_OGGI (futuro)
 *     OPPURE in assenza di contratti registrati.
 */
export function calcolaStatoDinamicoImmobile(
  codiceImmobile: string,
  inquiliniOrContratti: any[] = [],
  dataRiferimento: Date = new Date(),
  extraSource: any[] = []
): {
  stato: StatoImmobile;
  isAffittato: boolean;
  motivo: string;
  inquilinoNome?: string;
  dataScadenza?: string;
  contrattoAttivo?: ContrattoFitto;
} {
  if (!codiceImmobile || !codiceImmobile.trim()) {
    return {
      stato: 'sfitto',
      isAffittato: false,
      motivo: 'Codice immobile non specificato.'
    };
  }

  // Regola Tassativa P1: stabilmente sfitto (ggFitto=0, ggSfitti=100%)
  if (matchesImmobile(codiceImmobile, 'CASA MIA-P1')) {
    return {
      stato: 'permanentemente_sfitto',
      isAffittato: false,
      motivo: 'Stabilmente sfitto / Deposito proprio (P1 - 100% spese a carico proprietario)'
    };
  }

  const today = new Date(dataRiferimento);
  today.setHours(0, 0, 0, 0);

  const allRecords = [...inquiliniOrContratti, ...extraSource];
  const recordsImm = allRecords.filter(r => {
    if (!r) return false;
    const imm = r.immobile || r.immobileCodice;
    return matchesImmobile(imm, codiceImmobile);
  });

  if (recordsImm.length === 0) {
    return {
      stato: 'sfitto',
      isAffittato: false,
      motivo: 'Libero / Sfitto (Nessun contratto di locazione o soggiorno registrato)'
    };
  }

  // 1. Controllo CONTRATTI DI LOCAZIONE (Modulo Contratti: unico punto di locazione)
  for (const r of recordsImm) {
    if ('dataFineIniziale' in r || ('tipologia' in r && 'dataInizio' in r)) {
      const c = r as ContrattoFitto;
      if (c.stato === 'cessato') continue;

      const rawFine = c.dataFineIniziale || (c as any).dataFine;
      if (!rawFine || !rawFine.trim() || rawFine.toLowerCase().includes('corso')) {
        return {
          stato: 'affittato',
          isAffittato: true,
          motivo: `Affittato a ${c.inquilinoNome || 'inquilino'} (Contratto in corso)`,
          inquilinoNome: c.inquilinoNome,
          dataScadenza: 'In corso',
          contrattoAttivo: c
        };
      }

      const dFine = parseDateFlexible(rawFine);
      if (dFine) {
        dFine.setHours(23, 59, 59, 999);
        // Regola: dataFine >= DATA_OGGI => Affittato
        if (dFine >= today) {
          return {
            stato: 'affittato',
            isAffittato: true,
            motivo: `Affittato a ${c.inquilinoNome || 'inquilino'} (Scadenza: ${formatDateDDMMYYYY(dFine)})`,
            inquilinoNome: c.inquilinoNome,
            dataScadenza: formatDateDDMMYYYY(dFine),
            contrattoAttivo: c
          };
        }
      }
    }
  }

  // 2. Controllo SOGGIORNI & AFFITTI BREVI (checkOut >= DATA_OGGI)
  for (const r of recordsImm) {
    if ('checkIn' in r && 'checkOut' in r) {
      const s = r as any;
      const dOut = parseDateFlexible(s.checkOut);
      if (dOut) {
        dOut.setHours(23, 59, 59, 999);
        if (dOut >= today) {
          return {
            stato: 'affittato',
            isAffittato: true,
            motivo: `Soggiorno in corso (${s.tipologia || 'Affitto Breve'}): ${s.ospiteNome || 'Ospite'} (Fine: ${formatDateDDMMYYYY(dOut)})`,
            inquilinoNome: s.ospiteNome,
            dataScadenza: formatDateDDMMYYYY(dOut)
          };
        }
      }
    }
  }

  // Nessun contratto di locazione o soggiorno attivo: l'immobile è categoricamente Libero / Sfitto
  return {
    stato: 'sfitto',
    isAffittato: false,
    motivo: 'Libero / Sfitto (Nessun contratto di locazione o soggiorno attivo con scadenza futura o in corso)'
  };
}

/**
 * Parser sicuro delle date in formato italiano DD/MM/YYYY
 * Con fallback affidabile per evitare inversioni tra giorno e mese.
 */
export function parseDateDDMMYYYY(dateStr: string): Date {
  if (!dateStr) return new Date();
  const clean = dateStr.trim();
  if (clean.includes('/') || clean.includes('-')) {
    const parts = clean.split(/[\/-]/);
    if (parts.length === 3) {
      // YYYY/MM/DD
      if (parts[0].length === 4) {
        return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
      }
      // DD/MM/YYYY
      return new Date(parseInt(parts[2], 10), parseInt(parts[1], 10) - 1, parseInt(parts[0], 10));
    }
  }
  const fallback = new Date(clean);
  return isNaN(fallback.getTime()) ? new Date() : fallback;
}

/**
 * Formatta un oggetto Date o stringa in formato italiano rigoroso DD/MM/YYYY.
 */
export function formatDateDDMMYYYY(input: Date | string | null | undefined): string {
  if (!input) return '';
  if (typeof input === 'string') {
    const clean = input.trim();
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(clean)) {
      return clean;
    }
    const parsed = parseDateDDMMYYYY(clean);
    if (!isNaN(parsed.getTime())) {
      input = parsed;
    } else {
      return clean;
    }
  }
  const day = String(input.getDate()).padStart(2, '0');
  const month = String(input.getMonth() + 1).padStart(2, '0');
  const year = input.getFullYear();
  return `${day}/${month}/${year}`;
}

/**
 * Converte data in formato ISO 'YYYY-MM-DD' per input HTML type="date"
 */
export function toInputDateFormat(dateStr: string): string {
  if (!dateStr) return '';
  const parsed = parseDateDDMMYYYY(dateStr);
  if (isNaN(parsed.getTime())) return '';
  const y = parsed.getFullYear();
  const m = String(parsed.getMonth() + 1).padStart(2, '0');
  const d = String(parsed.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Converte data da input HTML 'YYYY-MM-DD' a formato italiano 'DD/MM/YYYY'
 */
export function fromInputDateFormat(isoStr: string): string {
  if (!isoStr) return '';
  const parts = isoStr.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return isoStr;
}

export interface OverlapResult {
  ggTotali: number;
  ggFitto: number;
  ggSfitti: number;
  inizioSovrapposizione?: Date;
  fineSovrapposizione?: Date;
}

/**
 * Algoritmo esatto di intersezione date (Overlap Fitto/Sfitto):
 * - ggTotali = Math.round((endBolletta - startBolletta) / (1000*60*60*24)) + 1
 * - inizioSovrapposizione = Max(startBolletta, dataEntrataInquilino)
 * - fineSovrapposizione = Min(endBolletta, dataUscitaInquilino)
 * - ggFitto = se inizioSovrapposizione <= fineSovrapposizione -> Math.round((fineSovrapposizione - inizioSovrapposizione)/(1000*60*60*24)) + 1, altrimenti 0.
 * - ggSfitti = Math.max(0, ggTotali - ggFitto)
 */
export function calculateOverlap(
  periodoDaStr: string,
  periodoAStr: string,
  dataEntrataStr?: string | null,
  dataUscitaStr?: string | null
): OverlapResult {
  const startBolletta = parseDateDDMMYYYY(periodoDaStr);
  const endBolletta = parseDateDDMMYYYY(periodoAStr);
  
  // Normalizzazione a mezzanotte pura per evitare sfasamenti orari
  startBolletta.setHours(0, 0, 0, 0);
  endBolletta.setHours(0, 0, 0, 0);

  const diffTime = endBolletta.getTime() - startBolletta.getTime();
  const ggTotali = Math.max(1, Math.round(diffTime / (1000 * 60 * 60 * 24)) + 1);

  // Se non c'è inquilino, immobile sfitto al 100%
  if (!dataEntrataStr || dataEntrataStr.trim() === '') {
    return {
      ggTotali,
      ggFitto: 0,
      ggSfitti: ggTotali,
    };
  }

  const startInquilino = parseDateDDMMYYYY(dataEntrataStr);
  startInquilino.setHours(0, 0, 0, 0);

  // Se dataUscita non è valorizzata, il contratto è attivo a tempo indeterminato (es. 31/12/2099)
  const endInquilino = dataUscitaStr && dataUscitaStr.trim() !== ''
    ? parseDateDDMMYYYY(dataUscitaStr)
    : new Date(2099, 11, 31);
  endInquilino.setHours(0, 0, 0, 0);

  const inizioSovrapposizione = new Date(Math.max(startBolletta.getTime(), startInquilino.getTime()));
  const fineSovrapposizione = new Date(Math.min(endBolletta.getTime(), endInquilino.getTime()));

  let ggFitto = 0;
  if (inizioSovrapposizione.getTime() <= fineSovrapposizione.getTime()) {
    ggFitto = Math.round((fineSovrapposizione.getTime() - inizioSovrapposizione.getTime()) / (1000 * 60 * 60 * 24)) + 1;
    // Vincolo di sicurezza: ggFitto non può eccedere i ggTotali della bolletta
    ggFitto = Math.min(ggTotali, Math.max(0, ggFitto));
  }

  const ggSfitti = Math.max(0, ggTotali - ggFitto);

  return {
    ggTotali,
    ggFitto,
    ggSfitti,
    inizioSovrapposizione: ggFitto > 0 ? inizioSovrapposizione : undefined,
    fineSovrapposizione: ggFitto > 0 ? fineSovrapposizione : undefined,
  };
}

/**
 * Genera un contract_id univoco e immutabile nel formato standard: CTR-YYYY-PROP_ID-00X
 */
export function generateContractId(
  immobile: string,
  dataInizio?: string,
  existingContratti: ContrattoFitto[] = []
): string {
  let year = new Date().getFullYear();
  if (dataInizio) {
    const parts = dataInizio.trim().split(/[\/-]/);
    if (parts.length === 3) {
      const y = parseInt(parts[2], 10);
      if (!isNaN(y) && y >= 1990 && y <= 2100) year = y;
    }
  }
  const cleanProp = (immobile || 'IMM').replace(/[^A-Za-z0-9]/g, '_').toUpperCase();
  const matching = existingContratti.filter(c => matchesImmobile(c.immobile, immobile));
  const seq = matching.length + 1;
  return `CTR-${year}-${cleanProp}-${String(seq).padStart(3, '0')}`;
}
