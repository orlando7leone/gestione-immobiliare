/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ContrattoFitto, Immobile, Inquilino, RipartizioneDettaglio, SpesaBolletta } from '../types';
import { calculateOverlap, matchesImmobile, normalizeImmobile, parseDateDDMMYYYY } from './dateCalculations';

/**
 * Calcola la ripartizione dinamica di una singola bolletta tenendo conto:
 * - Se l'immobile è permanentemente sfitto (es. CASA MIA-P1) -> 0% inquilino, 100% proprietario.
 * - Tipo di spesa:
 *   * ACQUA: consumiAcquaInquilino * tariffaAcquaUnitario
 *   * TARI: quotaTariFissa
 *   * Quota fissa P1 se specificata su CASA MIA-P1
 *   * LUCE e altre utenze proporzionali a giorni: (importoTotale * ggFitto) / denominatoreTotale
 * - Contratti Storici (v4.08): include inquilini sia con contratti attivi che cessati per l'immobile
 * - Formula sicura contro NaN e divisioni per zero.
 */
export function calcolaRipartizioneBolletta(
  bolletta: SpesaBolletta,
  immobili: Immobile[],
  inquilini: Inquilino[],
  contratti?: ContrattoFitto[]
): RipartizioneDettaglio {
  const normCodiceBolletta = normalizeImmobile(bolletta.immobile);
  
  // Trova l'immobile corrispondente
  const immobileObj = immobili.find(imm => matchesImmobile(imm.codice, bolletta.immobile));
  const isPermanentlyVacant = 
    immobileObj?.stato === 'permanentemente_sfitto' || 
    normCodiceBolletta === 'casa mia-p1';

  // Calcola gg totali del periodo bolletta
  const startBolletta = parseDateDDMMYYYY(bolletta.periodoDa);
  const endBolletta = parseDateDDMMYYYY(bolletta.periodoA);
  startBolletta.setHours(0, 0, 0, 0);
  endBolletta.setHours(0, 0, 0, 0);
  const diffTime = endBolletta.getTime() - startBolletta.getTime();
  const ggTotali = Math.max(1, Math.round(diffTime / (1000 * 60 * 60 * 24)) + 1);

  // CASO 1: Unità permanentemente sfitto
  if (isPermanentlyVacant) {
    return {
      bolletta,
      immobile: bolletta.immobile,
      ggTotali,
      ggFitto: 0,
      ggSfitti: ggTotali,
      percentualeFitto: 0,
      percentualeSfitto: 100,
      importoInquilino: 0,
      importoProprietario: round2(bolletta.importoTotale),
      dettagliInquilini: [],
      formulaDescrizione: 'Unità permanentemente sfitto: 100% spesa a carico proprietario',
      isPermanentlyVacant: true,
    };
  }

  // CASO 1-BIS: Spesa non ripartibile / Esclusiva del Proprietario
  if (bolletta.destinazioneSpesa === 'proprietario_non_ripartibile' || bolletta.nonRipartibile === true) {
    return {
      bolletta,
      immobile: bolletta.immobile,
      ggTotali,
      ggFitto: 0,
      ggSfitti: ggTotali,
      percentualeFitto: 0,
      percentualeSfitto: 100,
      importoInquilino: 0,
      importoProprietario: round2(bolletta.importoTotale),
      dettagliInquilini: [],
      formulaDescrizione: 'Spesa di proprietà non ripartibile: 100% a carico proprietario',
      isPermanentlyVacant: false,
    };
  }

  // Costruisce la lista di periodi contrattuali effettivi per questo immobile (v5.01)
  interface ContrattoTarget {
    contrattoId?: string;
    contract_id?: string;
    inquilinoId?: string;
    inquilinoNome: string;
    dataInizio: string;
    dataFine?: string;
    consumiAcquaInquilino?: number;
    quotaTariFissa?: number;
  }

  const targets: ContrattoTarget[] = [];

  if (contratti && contratti.length > 0) {
    const contrattiPerImmobile = contratti.filter(c => matchesImmobile(c.immobile, bolletta.immobile));
    for (const c of contrattiPerImmobile) {
      const inqMatched = inquilini.find(i => 
        (c.inquilinoId && i.id === c.inquilinoId) ||
        (c.inquilinoNome && i.nome.trim().toLowerCase() === c.inquilinoNome.trim().toLowerCase())
      );
      // Priorità assoluta alla cessazione effettiva (dataFineEffettiva) rispetto alla scadenza iniziale
      const dataFine = (c.dataFineEffettiva && c.dataFineEffettiva.trim()) || 
                       (c.dataFineIniziale && c.dataFineIniziale.trim()) || 
                       inqMatched?.dataUscita;
      const dInizio = (c.dataInizio && c.dataInizio.trim()) || inqMatched?.dataEntrata || '01/01/2000';
      const cId = c.contract_id || c.id;

      targets.push({
        contrattoId: c.id,
        contract_id: cId,
        inquilinoId: c.inquilinoId || inqMatched?.id,
        inquilinoNome: c.inquilinoNome || inqMatched?.nome || 'Inquilino',
        dataInizio: dInizio,
        dataFine: dataFine,
        consumiAcquaInquilino: inqMatched?.consumiAcquaInquilino,
        quotaTariFissa: inqMatched?.quotaTariFissa,
      });
    }
  }

  // Inquilini assegnati direttamente all'immobile nell'anagrafica che non hanno contratti già censiti
  for (const inq of inquilini) {
    if (matchesImmobile(inq.immobile, bolletta.immobile)) {
      const alreadyCovered = targets.some(t => 
        (t.inquilinoId && t.inquilinoId === inq.id) ||
        t.inquilinoNome.trim().toLowerCase() === inq.nome.trim().toLowerCase()
      );
      if (!alreadyCovered) {
        targets.push({
          inquilinoId: inq.id,
          inquilinoNome: inq.nome,
          dataInizio: inq.dataEntrata || '01/01/2000',
          dataFine: inq.dataUscita,
          consumiAcquaInquilino: inq.consumiAcquaInquilino,
          quotaTariFissa: inq.quotaTariFissa,
        });
      }
    }
  }

  // CASO 2: Nessun contratto o inquilino censito
  if (targets.length === 0) {
    return {
      bolletta,
      immobile: bolletta.immobile,
      ggTotali,
      ggFitto: 0,
      ggSfitti: ggTotali,
      percentualeFitto: 0,
      percentualeSfitto: 100,
      importoInquilino: 0,
      importoProprietario: round2(bolletta.importoTotale),
      dettagliInquilini: [],
      formulaDescrizione: 'Nessun contratto o inquilino registrato: 100% a carico proprietario',
      isPermanentlyVacant: false,
    };
  }

  const tipo = (bolletta.tipoUtenza || '').toUpperCase();
  const dettagliInquilini: RipartizioneDettaglio['dettagliInquilini'] = [];
  let sommaGgFitto = 0;
  let formulaDescGenerale = '';

  for (const target of targets) {
    const overlap = calculateOverlap(bolletta.periodoDa, bolletta.periodoA, target.dataInizio, target.dataFine);
    if (overlap.ggFitto > 0) {
      sommaGgFitto += overlap.ggFitto;
      let quotaInq = 0;
      let formulaItem = '';

      if ((tipo === 'ACQUA' || tipo === 'GAS') && bolletta.metodoRipartizione === 'consumi') {
        // Opzione 2: Ripartizione basata su Consumi Effettivi (Letture Contatore)
        const letIniz = bolletta.letturaIniziale ?? (bolletta.lettureFasce?.inizialeA1?.valore);
        const letFin = bolletta.letturaFinale ?? (bolletta.lettureFasce?.finaleA1?.valore);
        const diff = (letFin !== undefined && letIniz !== undefined) ? Math.max(0, letFin - letIniz) : undefined;
        const consumo = bolletta.consumoCalcolato ?? diff ?? (Number(bolletta.consumoAcquaLuce) || 0);
        const costoUnit = bolletta.costoUnitario || (tipo === 'ACQUA' ? (immobileObj?.tariffaAcquaUnitario || 2.20) : 1.05);
        const unitaMisura = tipo === 'ACQUA' ? 'm³' : 'Smc';
        const quotaConsumiTot = round2(consumo * costoUnit);

        const isDirectContract = Boolean(
          (bolletta.contract_id && (target.contract_id === bolletta.contract_id || target.contrattoId === bolletta.contract_id)) ||
          (bolletta.contrattoId && (target.contrattoId === bolletta.contrattoId || target.contract_id === bolletta.contrattoId))
        );

        let quotaCalcolata = quotaConsumiTot;
        if (!isDirectContract && targets.length > 1) {
          const sommaGgContratti = targets.reduce((sum, t) => {
            const ov = calculateOverlap(bolletta.periodoDa, bolletta.periodoA, t.dataInizio, t.dataFine);
            return sum + ov.ggFitto;
          }, 0);
          if (sommaGgContratti > 0) {
            quotaCalcolata = round2((quotaConsumiTot * overlap.ggFitto) / sommaGgContratti);
          }
        }
        quotaInq = Math.min(bolletta.importoTotale, quotaCalcolata);
        formulaItem = `Consumi effettivi ${tipo}: (${consumo} ${unitaMisura} × € ${costoUnit.toFixed(2)}) = € ${quotaInq.toFixed(2)}`;
        formulaDescGenerale = `${tipo} ripartita su consumi effettivi (${consumo} ${unitaMisura} a € ${costoUnit.toFixed(2)}/${unitaMisura})`;
      } else if (tipo === 'ACQUA' || tipo === 'TARI' || tipo === 'GAS') {
        // REGOLA UNICA E IDENTICA PER ACQUA E TARI (v5.01) - Opzione 1 DEFAULT:
        // Quota_Inquilino = (Totale_Fattura / Giorni_Totali_Bolletta) * Giorni_Locazione_Effettivi_Del_Contratto
        quotaInq = round2((bolletta.importoTotale * overlap.ggFitto) / ggTotali);
        formulaItem = `Pro-quota giorni ${tipo}: (€ ${bolletta.importoTotale.toFixed(2)} × ${overlap.ggFitto} gg) / ${ggTotali} gg = € ${quotaInq.toFixed(2)}`;
        formulaDescGenerale = `${tipo} con ripartizione proporzionale sui giorni di locazione effettivi (${ggTotali} gg totali)`;
      } else if (normCodiceBolletta === 'casa mia-p1' && (bolletta.quotaP1Fissa || immobileObj?.quotaP1Fissa)) {
        const quotaP1 = bolletta.quotaP1Fissa ?? immobileObj?.quotaP1Fissa ?? 0;
        quotaInq = round2((quotaP1 * overlap.ggFitto) / ggTotali);
        formulaItem = `Quota fissa CASA MIA-P1: (€ ${quotaP1.toFixed(2)} × ${overlap.ggFitto} gg) / ${ggTotali} gg = € ${quotaInq.toFixed(2)}`;
        formulaDescGenerale = `Quota fissa prefissata per CASA MIA-P1 (€ ${quotaP1.toFixed(2)})`;
      } else {
        // LUCE, CONDOMINIO e altre utenze proporzionali a giorni
        quotaInq = round2((bolletta.importoTotale * overlap.ggFitto) / ggTotali);
        formulaItem = `Pro-quota giorni: (€ ${bolletta.importoTotale.toFixed(2)} × ${overlap.ggFitto} gg) / ${ggTotali} gg = € ${quotaInq.toFixed(2)}`;
        formulaDescGenerale = `Proporzione giorni fitto: (€ ${bolletta.importoTotale.toFixed(2)} × ggFitto) / ${ggTotali} gg`;
      }

      dettagliInquilini.push({
        inquilinoId: target.inquilinoId,
        tenant_id: target.inquilinoId,
        contrattoId: target.contrattoId,
        contract_id: target.contract_id,
        inquilinoNome: target.inquilinoNome,
        ggFitto: overlap.ggFitto,
        quotaInquilino: quotaInq,
        quotaCalcolataOriginale: quotaInq,
        formulaApplicata: target.contract_id ? `${formulaItem} [${target.contract_id}]` : formulaItem,
      });
    }
  }

  // Applicazione eventuali override manuali specifici per inquilino / contratto
  if (bolletta.overrideQuoteInquilini) {
    for (const d of dettagliInquilini) {
      const ov = (d.inquilinoId && bolletta.overrideQuoteInquilini[d.inquilinoId]) ||
                 (d.contract_id && bolletta.overrideQuoteInquilini[d.contract_id]) ||
                 bolletta.overrideQuoteInquilini[d.inquilinoNome.trim().toLowerCase()];
      if (ov) {
        if (ov.esclusoDaEstrattoConto) {
          d.quotaInquilino = 0;
          d.esclusoDaEstrattoConto = true;
          d.formulaApplicata = 'Escluso manualmente da estratto conto';
        } else if (typeof ov.quotaInquilino === 'number') {
          d.quotaInquilino = ov.quotaInquilino;
          d.esclusoDaEstrattoConto = false;
          d.formulaApplicata = `Quota personalizzata con override manuale: € ${ov.quotaInquilino.toFixed(2)}`;
        }
      }
    }
  }

  // Normalizza totale inquilini in modo che non superi mai l'importo totale della bolletta
  let importoInquilinoTotale = dettagliInquilini.reduce((sum, d) => sum + d.quotaInquilino, 0);
  importoInquilinoTotale = Math.min(bolletta.importoTotale, Math.max(0, round2(importoInquilinoTotale)));
  
  // ggSfitti = ggTotali - somma dei gg di locazione effettiva di tutti i contratti nel periodo
  const ggFittoEffettivi = Math.min(ggTotali, sommaGgFitto);
  const ggSfittiEffettivi = Math.max(0, ggTotali - ggFittoEffettivi);

  // Quota proprietario = importoTotaleBolletta - sommaQuoteInquilini (comprensivo dei giorni sfitti)
  const importoProprietario = Math.max(0, round2(bolletta.importoTotale - importoInquilinoTotale));

  const percentualeFitto = ggTotali > 0 ? round1((ggFittoEffettivi / ggTotali) * 100) : 0;
  const percentualeSfitto = ggTotali > 0 ? round1((ggSfittiEffettivi / ggTotali) * 100) : 100;

  return {
    bolletta,
    immobile: bolletta.immobile,
    ggTotali,
    ggFitto: ggFittoEffettivi,
    ggSfitti: ggSfittiEffettivi,
    percentualeFitto,
    percentualeSfitto,
    importoInquilino: importoInquilinoTotale,
    importoProprietario,
    dettagliInquilini,
    formulaDescrizione: formulaDescGenerale || `Ripartizione giorni fitto/sfitti: ${ggFittoEffettivi} gg locati su ${ggTotali} gg`,
    isPermanentlyVacant: false,
  };
}

export function round2(num: number): number {
  if (isNaN(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

export function round1(num: number): number {
  if (isNaN(num)) return 0;
  return Math.round((num + Number.EPSILON) * 10) / 10;
}
