/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type TipoUtenza = 'LUCE' | 'ACQUA' | 'GAS' | 'TARI' | 'CONDOMINIO' | 'ALTRE SPESE' | 'MANUTENZIONE';

export type StatoImmobile = 'affittato' | 'sfitto' | 'in_manutenzione' | 'permanentemente_sfitto';

export type StatoContratto = 'attivo' | 'rinnovato' | 'cessato';

export interface Immobile {
  id: string;
  codice: string; // "CASA MIA-PT", "CASA MIA-P1", "CASA CRICHI", "PICCOLO", "GRANDE"
  nome: string;
  indirizzo: string;
  descrizione?: string;
  stato: StatoImmobile;
  proprietarioId?: string;
  // Codici Utenze e Forniture
  podLuce?: string;
  matricolaAcqua?: string;
  pdrGas?: string;
  codiceTari?: string;
  // Dati Catastali
  foglio?: string;
  particella?: string;
  subalterno?: string;
  categoriaCatastale?: string;
  renditaCatastale?: number;
  // Allegati (es. visure catastali, planimetrie)
  allegati?: ContrattoAllegato[];
  quotaP1Fissa?: number; // Quota forfettaria se applicabile
  quotaTariFissa?: number; // Retained for backward-compat
  tariffaAcquaUnitario?: number; // Retained for backward-compat
  note?: string;
}

export interface Inquilino {
  id: string;
  tenant_id?: string; // Alias di integrità relazionale univoca
  nome: string;
  // Dati Anagrafici Puri
  natoIl?: string; // Formato DD/MM/YYYY
  natoA?: string;  // Comune o Stato estero di nascita
  residenteIn?: string; // Indirizzo di residenza
  citta?: string; // Città di residenza
  codiceFiscale?: string;
  telefono?: string;
  email?: string;
  allegati?: ContrattoAllegato[]; // Documento di Identità, patente, CF (PDF o foto)
  note?: string;

  // Campi di collegamento storico/contrattuale (gestiti unicamente in Contratti e Soggiorni)
  immobile?: string; // Codice immobile associato (opzionale)
  dataEntrata?: string; // Formato DD/MM/YYYY
  dataUscita?: string;  // Formato DD/MM/YYYY (o vuoto se in corso)
  canoneMensile?: number;
  depositoCauzionale?: number;
  consumiAcquaInquilino?: number;
  quotaTariFissa?: number;
  attivo?: boolean;
}

export interface ContrattoAllegato {
  id: string;
  nome: string;
  tipo: 'pdf' | 'image' | 'word' | 'excel' | 'file' | string;
  dimensione: string;
  dataCaricamento: string;
  dataUrl?: string; // Base64 data URL per fallback locale
  driveId?: string; // ID univoco file Google Drive
  fileId?: string;  // Alias univoco Drive ID
  fileUrl?: string; // Link diretto visualizzazione a schermo intero
  url?: string;     // Alias URL visualizzazione
  webViewLink?: string; // Link anteprima Google Drive
  downloadUrl?: string; // Link diretto download cloud
  syncStatus?: 'synced' | 'pending'; // 'pending' = in attesa di upload/coda offline
}

export interface ContrattoFitto {
  id: string;
  contract_id?: string; // Codice univoco e immutabile (es. CTR-2024-PROP_ID-00X)
  immobile: string; // Codice immobile
  inquilinoId: string;
  tenant_id?: string; // ID unico relazionale
  inquilinoNome: string;
  stato: StatoContratto;
  tipologia: string; // "4+4 Libero", "3+2 Concordato", "Transitorio", "Studenti"
  dataInizio: string; // Formato DD/MM/YYYY
  dataFineIniziale: string; // Formato DD/MM/YYYY
  dataFineEffettiva?: string; // Formato DD/MM/YYYY (chiusura anticipata o cessazione effettiva)
  canoneMensile: number;
  deposito: number;
  giornoScadenzaPagamento: number; // es. 5 del mese
  allegati: ContrattoAllegato[];
  note?: string;
  // Scomputo Deposito Cauzionale a Fine Contratto (v6.10)
  scomputoCauzioneFineLocazione?: boolean;
  mesiScomputoCauzione?: number;
  importoScomputatoCauzione?: number;
}

export interface Proprietario {
  id: string;
  nome: string;
  codiceFiscale: string;
  indirizzo?: string; // Indirizzo residenza/domicilio
  citta?: string;     // Città
  telefono: string;
  email: string;
  iban: string;
  immobiliAssegnati: string[]; // array di codici immobile
  allegati?: ContrattoAllegato[]; // Documenti identità / visure / atti
  note?: string;
}

export type DestinazioneSpesaBolletta = 'inquilino' | 'proprietario_non_ripartibile';

export interface LetturaFasciaDettaglio {
  valore?: number;
  valoreStr?: string;
  fotoUrl?: string; // Blob URL o data url dell'immagine del contatore
  fotoNome?: string;
  fotoId?: string; // UUID immutabile memorizzato in IndexedDB (Blob nativo)
}

export interface LettureContatoriFasce {
  inizialeA1?: LetturaFasciaDettaglio;
  inizialeA2?: LetturaFasciaDettaglio;
  inizialeA3?: LetturaFasciaDettaglio;
  finaleA1?: LetturaFasciaDettaglio;
  finaleA2?: LetturaFasciaDettaglio;
  finaleA3?: LetturaFasciaDettaglio;
}

export interface OverrideQuotaInquilino {
  quotaInquilino: number;
  quotaProprietario: number;
  esclusoDaEstrattoConto?: boolean;
}

export interface DettaglioSpesaRicevuta {
  categoria: 'LUCE' | 'ACQUA' | 'GAS' | 'TARI' | 'MANUTENZIONE' | 'ALTRE SPESE';
  importo: number;
  riferimenti: string;
}

export interface SpesaBolletta {
  id: string;
  numeroBolletta: string; // Mappato su `n°Bollet`
  immobile: string;       // Mappato su `Ripartizione spesa`
  tipoUtenza: TipoUtenza; // Mappato su `Bollet` (LUCE, ACQUA, TARI, ALTRE SPESE)
  destinazioneSpesa?: DestinazioneSpesaBolletta; // 'inquilino' (default ripartizione) o 'proprietario_non_ripartibile'
  proprietarioId?: string; // ID del proprietario dell'immobile associato
  nonRipartibile?: boolean; // Flag isolamento spesa proprietario esclusiva
  fornitore: string;
  periodoDa: string;      // Mappato su `da` (DD/MM/YYYY)
  periodoA: string;       // Mappato su `a` (DD/MM/YYYY)
  importoTotale: number;  // Mappato su `importo`
  ggTotali?: number;      // Mappato su `gg_totali`
  emessa?: string;        // Mappato su `emessa` (DD/MM/YYYY)
  dataEmissione?: string; // Data di emissione bolletta (DD/MM/YYYY) - usata per matching ricevute
  pod?: string;           // Mappato su `POD`
  indirizzoFornitura?: string; // Mappato su `INDIRIZZO DI FORNITURA`
  consumoAcquaLuce?: number | string; // Mappato su `CONSUMO ACQUA/LUCE`
  inquilinoNome?: string; // Mappato su `INQUILINO`
  conduttoreAssociato?: string; // Alias conduttore associato
  inquilinoId?: string;   // ID unico del conduttore collegato (Single Source of Truth)
  tenant_id?: string;     // Alias per integrità relazionale univoca
  contrattoId?: string;   // ID univoco del contratto collegato
  contract_id?: string;   // Alias per integrità relazionale univoca
  // Letture dettagliate contatori fasce A1, A2, A3 (iniziali e finali) con relative foto
  lettureFasce?: LettureContatoriFasce;
  consumiAcquaInquilino?: number;
  tariffaAcquaUnitario?: number;
  quotaTariFissa?: number;
  quotaP1Fissa?: number;
  quotaInquilino?: number;
  note?: string;
  allegati?: ContrattoAllegato[];
  dataScadenza?: string;
  pagata: boolean;
  // Override manuale quote per inquilino e rimozione da estratto conto
  overrideQuoteInquilini?: Record<string, OverrideQuotaInquilino>;
  // Prevenzione re-imputazione in ricevute successive
  quietanziata?: boolean;
  quietanzataInquilini?: string[];
  // Metodo di ripartizione e letture volumetriche per Acqua e Gas (v5.01)
  metodoRipartizione?: 'giorni' | 'consumi';
  costoUnitario?: number;
  letturaIniziale?: number;
  letturaFinale?: number;
  consumoCalcolato?: number;
}

export type MacroInterventoManutenzione = 
  | 'ordinaria' 
  | 'straordinaria' 
  | 'servizi_consumo' 
  | 'condominio'
  | 'altro';

export type CausaGuastoManutenzione = 
  | 'normale_usura' 
  | 'controllo_periodico' 
  | 'rottura_improvvisa' 
  | 'danno_accidentale' 
  | 'altro';

export interface SpesaManutenzione {
  id: string;
  numeroIntervento: string;
  immobile: string;
  tipoIntervento: 'ordinaria' | 'straordinaria' | 'urgente' | string;
  macroIntervento?: MacroInterventoManutenzione;
  macroInterventoAltro?: string;
  causaGuasto?: CausaGuastoManutenzione;
  causaGuastoAltro?: string;
  descrizione: string;
  fornitore: string; // es. "Idraulica Catanzaro", "Elettricista Mario"
  data: string; // DD/MM/YYYY
  importo: number;
  aCaricoDi: 'proprietario' | 'inquilino' | 'ripartito';
  pagata: boolean;
  fatturaRif?: string;
  allegati?: ContrattoAllegato[];
  note?: string;
  inquilinoId?: string;
  inquilinoNome?: string;
}

export interface RicevutaFitto {
  id: string;
  numeroRicevuta: string; // es. "RIC-2024-001"
  anno: number;
  mese: string; // es. "Marzo 2024"
  immobile: string;
  inquilinoNome: string;
  inquilinoId?: string;
  tenant_id?: string;
  contrattoId?: string;
  contract_id?: string;
  dataEmissione: string; // DD/MM/YYYY
  periodoDa?: string;
  periodoA?: string;
  canoneMensile: number;
  speseAccessorie: number;
  totale: number;
  marcaDaBollo: boolean; // True se totale > € 77,47 (marca da bollo € 2,00)
  metodoPagamento: 'Bonifico Bancario' | 'Contanti' | 'Assegno' | 'Altro' | 'Scomputo Deposito Cauzionale';
  stato: 'emessa' | 'pagata';
  note?: string;
  // Dettagli analitici spese per la stampa bimatrice
  dettaglioSpeseAnalitico?: DettaglioSpesaRicevuta[];
  quotaLuce?: number;
  riferimentiLuce?: string;
  quotaAcqua?: number;
  riferimentiAcqua?: string;
  quotaTari?: number;
  riferimentiTari?: string;
  quotaGas?: number;
  riferimentiGas?: string;
  quotaManutenzioni?: number;
  riferimentiManutenzioni?: string;
  // IDs delle bollette/spese collegate incluse in questa ricevuta
  speseCollegateIds?: string[];
  // Tipo Documento: Ricevuta canone o Quietanza autonoma utenze (v6.10)
  tipoDocumento?: 'canone_fitto' | 'quietanza_utenze' | 'scomputo_cauzione';
}

export interface RipartizioneDettaglio {
  bolletta: SpesaBolletta;
  immobile: string;
  ggTotali: number;
  ggFitto: number;
  ggSfitti: number;
  percentualeFitto: number;
  percentualeSfitto: number;
  importoInquilino: number;
  importoProprietario: number;
  dettagliInquilini: {
    inquilinoId?: string;
    tenant_id?: string;
    contrattoId?: string;
    contract_id?: string;
    inquilinoNome: string;
    ggFitto: number;
    quotaInquilino: number;
    formulaApplicata: string;
    esclusoDaEstrattoConto?: boolean;
    quotaCalcolataOriginale?: number;
  }[];
  formulaDescrizione: string;
  isPermanentlyVacant: boolean;
}

export type TipologiaSoggiorno = 'Affitto Breve' | 'Turistico' | 'Transitorio' | 'Studenti' | 'Comodato';

export interface LetturaUtenzaSoggiorno {
  tipo: TipoUtenza | 'TARI'; // 'LUCE' | 'ACQUA' | 'GAS' | 'TARI' | ...
  modalitaTariffa?: 'archivio_bollette' | 'manuale';
  bollettaRiferimentoId?: string; // ID bolletta collegata
  bollettaRiferimentoNumero?: string;
  importoBollettaRif?: number;
  // Ripartizione con Calcolo Automatico Costo Unitario
  importoFattura?: number; // Importo Fattura (€)
  consumoFattura?: number; // Consumo Fattura (kWh, m³, smc, gg)
  consumoTotaleBollettaRif?: number; // Compatibilità archivio storico
  costoUnitario?: number; // Calcolato: Importo Fattura / Consumo Fattura (Readonly)

  // Fasce A1, A2, A3 per Energia Elettrica / Luce
  a1Inizio?: number;
  a1Fine?: number;
  a1FotoInizioUrl?: string;
  a1FotoFineUrl?: string;

  a2Inizio?: number;
  a2Fine?: number;
  a2FotoInizioUrl?: string;
  a2FotoFineUrl?: string;

  a1FotoInizioId?: string;
  a1FotoFineId?: string;
  a2FotoInizioId?: string;
  a2FotoFineId?: string;
  a3Inizio?: number;
  a3Fine?: number;
  a3FotoInizioUrl?: string;
  a3FotoFineUrl?: string;
  a3FotoInizioId?: string;
  a3FotoFineId?: string;

  // Lettura Standard Acqua / Gas
  letturaIniziale?: number;
  fotoInizialeUrl?: string; // Blob URL o data URL
  fotoInizialeNome?: string;
  fotoInizialeId?: string; // UUID immutabile in IndexedDB
  letturaFinale?: number;
  fotoFinaleUrl?: string; // Blob URL o data URL
  fotoFinaleNome?: string;
  fotoFinaleId?: string; // UUID immutabile in IndexedDB

  // TARI (giorni effettivi soggiorno)
  giorniTari?: number;

  // Calcolo Consumi & Importo
  consumoEffettivo?: number; // Sum fasce per Luce, delta per Acqua/Gas, o giorni per TARI
  importoCalcolato?: number; // Quota Ospite = consumoEffettivo * costoUnitario
  quotaProprietarioScoperta?: number; // Eventuali consumi scoperti assegnati a Quota Proprietario
  note?: string;
}

export interface SoggiornoBreve {
  id: string;
  immobileCodice: string; // Immobile (che deve risultare Libero / Sfitto)
  ospiteId?: string; // ID se collegato ad anagrafica inquilino
  ospiteNome: string;
  ospiteCodiceFiscale?: string;
  ospiteTelefono?: string;
  ospiteEmail?: string;
  tipologia: TipologiaSoggiorno;
  checkIn: string; // DD/MM/YYYY o YYYY-MM-DD
  checkOut: string; // DD/MM/YYYY o YYYY-MM-DD
  giorniTotali: number;
  canoneTotale?: number;
  depositoCauzionale?: number;
  // Rilevazione Letture Parziali Utenze
  lettureUtenze: LetturaUtenzaSoggiorno[];
  totaleSpeseUtenze: number;
  quotaProprietarioScoperta?: number;
  metodoCalcoloUtenze: 'letture_effettive' | 'prorata_giorni';
  statoPagamento: 'saldato' | 'in_attesa' | 'acconto';
  allegati?: ContrattoAllegato[];
  note?: string;
}

export interface OspiteSoggiorno {
  id: string;
  nome: string;
  codiceFiscale?: string;
  telefono?: string;
  email?: string;
  documentoIdentita?: string;
  immobileCodice?: string;
  note?: string;
  allegati?: ContrattoAllegato[];
}

export interface AppDataBackup {
  app: string;
  version: string;
  dataEsportazione: string;
  immobili: Immobile[];
  inquilini: Inquilino[];
  contratti?: ContrattoFitto[];
  proprietari?: Proprietario[];
  spese: SpesaBolletta[];
  manutenzioni?: SpesaManutenzione[];
  ricevute?: RicevutaFitto[];
  soggiorni?: SoggiornoBreve[];
  ospitiSoggiorni?: OspiteSoggiorno[];
}

export type SezioneMenu = 
  | 'panoramica' 
  | 'soggiorni_brevi'
  | 'proprietari' 
  | 'immobili' 
  | 'inquilini' 
  | 'fitto_ripartizioni' 
  | 'manutenzione' 
  | 'ricevute' 
  | 'backup_export';

export type SubTabFitto = 'storico_spese_inquilino' | 'spese_manutenzione' | 'storico_inquilini' | 'visualizza_ripartizione' | 'tabella_spese' | 'ricevute_fitto_tab' | 'bollette_oneri_tab';
