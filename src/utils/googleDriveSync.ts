/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AppDataBackup, ContrattoFitto, Immobile, Inquilino, Proprietario, RicevutaFitto, SoggiornoBreve, SpesaBolletta, SpesaManutenzione } from '../types';
import { localDB, resolveAttachmentBlob, getFileBlobFromIndexedDB, saveFileToIndexedDB, dataURItoBlobSafe } from './indexedDBStorage';
import { showToast } from '../components/ToastNotification';
import { APP_VERSION } from '../constants/version';
import { getAccessToken } from './firebaseAuth';
import { normalizeImmobile } from './dateCalculations';
import { sanitizeEntityDeep } from './attachmentIntegrity';

export interface SyncProgressCallback {
  (step: string, percentage: number): void;
}

export interface CloudSyncOptions {
  /** Se true non mostra toast di esito: la sincronizzazione automatica aggiorna solo lo stato. */
  silent?: boolean;
}

export interface DriveSyncResult {
  success: boolean;
  mainFolderId?: string;
  mainFolderUrl?: string;
  masterFileId?: string;
  filesSyncedCount: number;
  tenantsSyncedCount: number;
  cloudIsNewer?: boolean;
  cloudModifiedTime?: string;
  error?: string;
}

/**
 * Cerca o crea una cartella su Google Drive
 */
export async function findOrCreateFolder(
  name: string,
  parentId: string | null,
  accessToken: string
): Promise<string> {
  let query = `mimeType = 'application/vnd.google-apps.folder' and name = '${name.replace(/'/g, "\\'")}' and trashed = false`;
  if (parentId) {
    query += ` and '${parentId}' in parents`;
  }

  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&fields=files(id, name)&pageSize=1`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (!searchRes.ok) {
    const err = await searchRes.text();
    if (searchRes.status === 403 || err.includes('ACCESS_TOKEN_SCOPE_INSUFFICIENT') || err.includes('insufficientPermissions')) {
      throw new Error('Permessi Google Drive insufficienti (403): Clicca su "Riconnetti Google Drive" per concedere l\'accesso completo in lettura/scrittura.');
    }
    throw new Error(`Errore ricerca cartella "${name}": ${err}`);
  }

  const searchData = await searchRes.json();
  if (searchData.files && searchData.files.length > 0) {
    return searchData.files[0].id;
  }

  // Creazione cartella
  const metadata: Record<string, any> = {
    name,
    mimeType: 'application/vnd.google-apps.folder',
  };
  if (parentId) {
    metadata.parents = [parentId];
  }

  const createRes = await fetch('https://www.googleapis.com/drive/v3/files', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(metadata),
  });

  if (!createRes.ok) {
    const err = await createRes.text();
    if (createRes.status === 403 || err.includes('ACCESS_TOKEN_SCOPE_INSUFFICIENT') || err.includes('insufficientPermissions')) {
      throw new Error('Permessi Google Drive insufficienti (403): Clicca su "Riconnetti Google Drive" per concedere l\'accesso completo in lettura/scrittura.');
    }
    throw new Error(`Errore creazione cartella "${name}": ${err}`);
  }

  const createData = await createRes.json();
  return createData.id;
}

/**
 * Mappatura universale delle estensioni file ai rispettivi mimeType per Google Drive.
 * Consente l'apertura e l'anteprima nativa di qualsiasi formato (PDF, foto contatori, Excel di riepilogo,
 * contratti Word, ecc.) da browser web, smartphone e tablet.
 */
export function getMimeType(filename: string, fallback: string = 'application/octet-stream'): string {
  if (!filename) return fallback;
  const clean = filename.toLowerCase().trim();
  const ext = clean.includes('.') ? clean.slice(clean.lastIndexOf('.')) : '';

  switch (ext) {
    // PDF
    case '.pdf':
      return 'application/pdf';

    // Immagini e Foto
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.png':
      return 'image/png';
    case '.heic':
      return 'image/heic';
    case '.webp':
      return 'image/webp';
    case '.gif':
      return 'image/gif';
    case '.svg':
      return 'image/svg+xml';

    // Excel / Fogli di calcolo
    case '.xlsx':
      return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    case '.xls':
      return 'application/vnd.ms-excel';
    case '.csv':
      return 'text/csv';

    // Word / Documenti
    case '.docx':
      return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    case '.doc':
      return 'application/msword';

    // Formati strutturati e testo
    case '.json':
      return 'application/json';
    case '.txt':
      return 'text/plain';
    case '.zip':
      return 'application/zip';

    // Fallback universale sicuro
    default:
      return fallback;
  }
}

/**
 * Rileva il mimeType corretto in base all'estensione del nome file o al tipo fornito.
 * Se l'estensione individua un tipo noto (PDF, immagini, Excel, Word, ecc.) usa la mappatura universale,
 * altrimenti rispetta l'explicitType o ricorre al fallback.
 */
export function inferMimeType(
  fileName: string,
  explicitType?: string,
  defaultFallback: string = 'application/octet-stream'
): string {
  const mapped = getMimeType(fileName, '');
  if (mapped) {
    return mapped;
  }
  if (explicitType && explicitType !== 'application/octet-stream' && explicitType !== '') {
    return explicitType;
  }
  return defaultFallback;
}

/**
 * Carica o aggiorna un file testuale, JSON o binario (Blob nativo) su Google Drive con multipart upload.
 * IMPORTANTE: Utilizza Blob nativi senza conversioni intermedie a stringa (evita .text() o decode UTF-8),
 * garantendo che file PDF e immagini mantengano la loro integrità binaria ed eliminando definitivamente
 * il problema dei file vuoti o corrotti da 1 kB.
 */
export async function uploadOrUpdateFile(
  name: string,
  content: string | Blob,
  contentType: string,
  parentId: string,
  accessToken: string
): Promise<string> {
  const effectiveContentType = getMimeType(name, inferMimeType(name, contentType, 'application/octet-stream'));

  // 1. Cerca se il file esiste già nella cartella genitore
  const query = `name = '${name.replace(/'/g, "\\'")}' and '${parentId}' in parents and trashed = false`;
  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&fields=files(id, name)&pageSize=1`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  let existingId: string | null = null;
  if (searchRes.ok) {
    const data = await searchRes.json();
    if (data.files && data.files.length > 0) {
      existingId = data.files[0].id;
    }
  }

  // 2. Prepara i metadati del file
  const metadata: Record<string, any> = {
    name,
    mimeType: effectiveContentType,
  };
  if (!existingId) {
    metadata.parents = [parentId];
  }

  // 3. Assembla il multipart/related nativo usando Blob (senza conversione a stringa UTF-8)
  const boundary = '-------GoogleDriveMultipartBoundary' + Math.random().toString(36).substring(2);
  const delimiter = `--${boundary}`;
  const closeDelimiter = `--${boundary}--`;

  const metaHeader = `${delimiter}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n`;
  const dataHeader = `${delimiter}\r\nContent-Type: ${effectiveContentType}\r\n\r\n`;
  const footer = `\r\n${closeDelimiter}`;

  let binaryBlob: Blob;
  if (typeof content === 'string') {
    binaryBlob = new Blob([content], { type: effectiveContentType });
  } else {
    binaryBlob = content;
  }

  const multipartBlob = new Blob(
    [metaHeader, dataHeader, binaryBlob, footer],
    { type: `multipart/related; boundary=${boundary}` }
  );

  const url = existingId
    ? `https://www.googleapis.com/upload/drive/v3/files/${existingId}?uploadType=multipart`
    : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart';

  const method = existingId ? 'PATCH' : 'POST';

  const uploadRes = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body: multipartBlob,
  });

  if (!uploadRes.ok) {
    const err = await uploadRes.text();
    if (uploadRes.status === 403 || err.includes('ACCESS_TOKEN_SCOPE_INSUFFICIENT') || err.includes('insufficientPermissions')) {
      throw new Error('Permessi Google Drive insufficienti (403): Clicca su "Riconnetti Google Drive" per concedere l\'accesso completo in lettura/scrittura.');
    }
    throw new Error(`Errore caricamento file "${name}": ${err}`);
  }

  const result = await uploadRes.json();
  return result.id;
}

/**
 * Converte base64 dataURI in Blob per il caricamento binario (es. PDF o Foto allegati)
 */
export function dataURItoBlob(dataURI: string): Blob {
  const parts = dataURI.split(',');
  const mime = parts[0].match(/:(.*?);/)?.[1] || 'application/octet-stream';
  const binary = atob(parts[1]);
  const array = [];
  for (let i = 0; i < binary.length; i++) {
    array.push(binary.charCodeAt(i));
  }
  return new Blob([new Uint8Array(array)], { type: mime });
}

/**
 * Crea o recupera una cartella su Google Drive
 */
export async function getOrCreateFolder(
  name: string,
  parentId: string | null = null,
  accessToken?: string
): Promise<string> {
  const token = accessToken || localStorage.getItem('gdrive_access_token') || '';
  return findOrCreateFolder(name, parentId, token);
}

/**
 * Carica o aggiorna un file testuale o JSON su Google Drive
 */
export async function uploadFileToDrive(
  name: string,
  content: string | Blob,
  contentType: string,
  parentId: string,
  accessToken?: string
): Promise<string> {
  const token = accessToken || localStorage.getItem('gdrive_access_token') || '';
  return uploadOrUpdateFile(name, content, contentType, parentId, token);
}



/**
 * Controlla il timestamp dell'ultimo salvataggio del file master sul Cloud Drive
 */
export async function checkCloudMasterTimestamp(accessToken?: string): Promise<number> {
  const token = accessToken || localStorage.getItem('gdrive_access_token') || '';
  if (!token) return 0;
  try {
    const meta = await getCloudMasterMetadata(token);
    return meta?.modifiedTime ? new Date(meta.modifiedTime).getTime() : 0;
  } catch (err) {
    console.warn('Controllo timestamp cloud non riuscito:', err);
    return 0;
  }
}

/**
 * Genera l'errore di conflitto di versione se il Cloud ha un timestamp più recente
 */
export function throwconflictingTimestampError(cloudTimestamp: number): never {
  const dateStr = cloudTimestamp ? new Date(cloudTimestamp).toLocaleString('it-IT') : 'recente';
  throw new Error(`Conflitto di versione rilevato: il file master su Google Drive è più recente (modificato il ${dateStr}). Ricarica i dati dal Cloud prima di sincronizzare per evitare perdite.`);
}

/**
 * Notifica a video un banner/toast di errore
 */
export function showErrorBanner(message: string): void {
  showToast(message, 'error');
}

/**
 * Converte un Blob in Base64 Data URL
 */
export function blobToDataURL(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

/**
 * Prepara il database completo JSON-Centric:
 * Serializza l'intero stato dell'applicazione e arricchisce ogni allegato
 * (PDF, Word, Excel, Foto) con la stringa persistente Base64 (dataUrl) recuperata da IndexedDB se mancante.
 */
export async function prepareJsonCentricDatabase(providedData?: any): Promise<AppDataBackup> {
  const baseMaster = await localDB.getWorkspaceMasterData();
  const masterData: AppDataBackup = providedData
    ? {
        ...baseMaster,
        ...providedData,
        proprietari: (providedData.proprietari && providedData.proprietari.length > 0)
          ? providedData.proprietari
          : (baseMaster.proprietari || []),
      }
    : baseMaster;

  // Helper per garantire il payload binario Base64 dataUrl ed eliminare ID / link remoti fittizi
  const ensureAttachmentDataUrl = async (att: any) => {
    if (!att) return;
    delete att.webViewLink;
    delete att.driveId;
    delete att.driveFileId;
    // Se fileId era uguale ad att.id (un ID locale fittizio generato in precedenza), rimuovilo
    if (att.fileId && att.fileId === att.id) {
      delete att.fileId;
    }
    if (att.dataUrl && typeof att.dataUrl === 'string' && att.dataUrl.startsWith('data:')) return;
    const id = att.id || att.uuid || att.fileId;
    if (!id) return;
    try {
      let blob = await localDB.getFileByUUID(id);
      if (!blob) {
        blob = await resolveAttachmentBlob(att);
      }
      if (blob && blob.size > 0) {
        att.dataUrl = await blobToDataURL(blob);
      }
    } catch (e) {
      console.warn(`[JSON-Centric] Recupero blob per allegato ${id} fallito:`, e);
    }
  };

  // 1. Immobili
  for (const imm of (masterData.immobili || [])) {
    for (const att of (imm.allegati || [])) {
      await ensureAttachmentDataUrl(att);
    }
  }

  // 2. Inquilini
  for (const inq of (masterData.inquilini || [])) {
    for (const att of (inq.allegati || [])) {
      await ensureAttachmentDataUrl(att);
    }
  }

  // 3. Contratti
  for (const ctr of (masterData.contratti || [])) {
    for (const att of (ctr.allegati || [])) {
      await ensureAttachmentDataUrl(att);
    }
  }

  // 4. Proprietari
  for (const prop of (masterData.proprietari || [])) {
    for (const att of (prop.allegati || [])) {
      await ensureAttachmentDataUrl(att);
    }
  }

  // 5. Spese Bollette & Foto Contatori Utenze
  for (const spesa of (masterData.spese || [])) {
    for (const att of (spesa.allegati || [])) {
      await ensureAttachmentDataUrl(att);
    }
    if (spesa.lettureFasce) {
      const fasceKeys = ['inizialeA1', 'finaleA1', 'inizialeA2', 'finaleA2', 'inizialeA3', 'finaleA3'] as const;
      for (const fKey of fasceKeys) {
        const item = (spesa.lettureFasce as any)[fKey];
        if (item && item.fotoId && (!item.fotoUrl || !item.fotoUrl.startsWith('data:'))) {
          try {
            const blob = await localDB.getFileByUUID(item.fotoId);
            if (blob && blob.size > 0) {
              item.fotoUrl = await blobToDataURL(blob);
            }
          } catch {}
        }
      }
    }
  }

  // 6. Spese Manutenzioni
  for (const man of (masterData.manutenzioni || [])) {
    for (const att of (man.allegati || [])) {
      await ensureAttachmentDataUrl(att);
    }
  }

  // 7. Ricevute Fitto
  for (const ric of (masterData.ricevute || [])) {
    for (const att of ((ric as any).allegati || [])) {
      await ensureAttachmentDataUrl(att);
    }
    if ((ric as any).allegatoId && !(ric as any).dataUrl) {
      const b = await resolveAttachmentBlob({ id: (ric as any).allegatoId, nome: (ric as any).allegatoNome || 'ricevuta.pdf' });
      if (b) (ric as any).dataUrl = await blobToDataURL(b);
    }
  }

  // 8. Soggiorni Brevi & Foto Contatori
  for (const sog of (masterData.soggiorni || [])) {
    for (const att of (sog.allegati || [])) {
      await ensureAttachmentDataUrl(att);
    }
    for (const letU of (sog.lettureUtenze || [])) {
      const checkReadingPhoto = async (photoIdKey: string, photoUrlKey: string) => {
        const photoId = (letU as any)[photoIdKey];
        const photoUrl = (letU as any)[photoUrlKey];
        if (photoId && (!photoUrl || !photoUrl.startsWith('data:'))) {
          try {
            const blob = await localDB.getFileByUUID(photoId);
            if (blob && blob.size > 0) {
              (letU as any)[photoUrlKey] = await blobToDataURL(blob);
            }
          } catch {}
        }
      };
      await checkReadingPhoto('a1FotoInizioId', 'a1FotoInizioUrl');
      await checkReadingPhoto('a1FotoFineId', 'a1FotoFineUrl');
      await checkReadingPhoto('a2FotoInizioId', 'a2FotoInizioUrl');
      await checkReadingPhoto('a2FotoFineId', 'a2FotoFineUrl');
      await checkReadingPhoto('a3FotoInizioId', 'a3FotoInizioUrl');
      await checkReadingPhoto('a3FotoFineId', 'a3FotoFineUrl');
      await checkReadingPhoto('fotoInizialeId', 'fotoInizialeUrl');
      await checkReadingPhoto('fotoFinaleId', 'fotoFinaleUrl');
    }
  }

  return masterData;
}

/**
 * Sincronizzazione Cloud JSON-Centric:
 * L'intero stato dell'applicazione (anagrafiche, proprietà, contratti, bollette e relativi allegati)
 * viene serializzato e salvato all'interno di un unico file di database JSON centralizzato su Google Drive
 * ("gestione_immobili_db.json" e master replica).
 */
export async function syncToGoogleDriveCloud(
  dataOrForce?: any,
  tokenOrProgress?: string | SyncProgressCallback,
  progressOrForce?: SyncProgressCallback | boolean,
  forceOverwriteParam: boolean = false,
  options?: CloudSyncOptions
): Promise<DriveSyncResult> {
  let forceOverwrite = false;
  let token = localStorage.getItem('gdrive_access_token') || '';
  let onProgress: SyncProgressCallback | undefined = undefined;
  let providedData: any = null;

  if (typeof dataOrForce === 'boolean') {
    forceOverwrite = dataOrForce;
  } else if (typeof dataOrForce === 'object' && dataOrForce !== null) {
    providedData = dataOrForce;
  }

  if (typeof tokenOrProgress === 'string') {
    token = tokenOrProgress;
  } else if (typeof tokenOrProgress === 'function') {
    onProgress = tokenOrProgress;
  }

  if (typeof progressOrForce === 'function') {
    onProgress = progressOrForce;
  } else if (typeof progressOrForce === 'boolean') {
    forceOverwrite = progressOrForce;
  }

  if (typeof forceOverwriteParam === 'boolean' && forceOverwriteParam) {
    forceOverwrite = true;
  }

  try {
    console.log('================================================================');
    console.log('[Sync Drive] 🚀 Avvio sincronizzazione Proprietario-Centric...');
    onProgress?.("Avvio sincronizzazione cloud con architettura Proprietario-Centric...", 5);

    // 1. Verifica token di autenticazione Google Drive OAuth
    console.log('[Sync Drive] 🔑 1. Verifica token di autenticazione Google Drive OAuth...');
    if (!token) {
      console.log('[Sync Drive] Token non passato come parametro. Ricerca in sessione o localStorage...');
      token = (await getAccessToken()) || localStorage.getItem('gdrive_access_token') || '';
    }

    if (!token) {
      console.error('[Sync Drive] ❌ Nessun token OAuth Google Drive valido trovato.');
      throw new Error('Nessun token Google Drive trovato. Clicca su "Connetti Google Drive" o effettua l\'accesso prima di sincronizzare.');
    }
    console.log('[Sync Drive] ✅ Token OAuth Google Drive verificato e pronto all\'uso.');

    // 2. Serializzazione e embedding completo degli allegati binari in Base64 (dataUrl)
    onProgress?.("Elaborazione e serializzazione allegati (PDF, Word, Foto)...", 20);
    const fullMasterData = await prepareJsonCentricDatabase(providedData);
    const jsonContent = JSON.stringify(fullMasterData, null, 2);

    // Controllo conflitti di timestamp se non forzato
    if (!forceOverwrite) {
      console.log('[Sync Drive] Controllo timestamp file master sul Cloud...');
      onProgress?.("Verifica versione del database sul Cloud...", 35);
      const cloudTimestamp = await checkCloudMasterTimestamp(token);
      const localTimestamp = localDB.getLastSaveTimestamp();

      if (cloudTimestamp > 0 && localTimestamp > 0 && cloudTimestamp > (localTimestamp + 20000)) {
        console.warn(`[Sync Drive] Conflitto timestamp: cloud=${cloudTimestamp}, locale=${localTimestamp}`);
        throwconflictingTimestampError(cloudTimestamp);
      }
    }

    // 3. Creazione o recupero della cartella radice "Gestione_Immobile" su Google Drive
    onProgress?.("Verifica cartella principale 'Gestione_Immobile' su Google Drive...", 50);
    const masterFolderId = await getOrCreateFolder('Gestione_Immobile', null, token);
    try { localStorage.setItem('gdrive_folder_Gestione_Immobile', masterFolderId); } catch {}

    // 4. Salvataggio atomico del file Database JSON unico: gestione_immobili_db.json
    onProgress?.("Salvataggio atomico del database 'gestione_immobili_db.json'...", 70);
    const masterFileId = await uploadFileToDrive('gestione_immobili_db.json', jsonContent, 'application/json', masterFolderId, token);

    // 5. Calcolo statistiche e persistenza locale dello stato aggiornato
    let filesCount = 0;
    const countAttachments = (items?: any[]) => {
      if (!Array.isArray(items)) return;
      for (const item of items) {
        if (!item) continue;
        ['documenti', 'allegati', 'foto', 'ricevuta', 'fattura', 'visura', 'planimetria', 'contrattiAllegati', 'ricevuteAllegati', 'bolletteUtenzeAllegati', 'documentiOspite', 'ricevuteSoggiorno', 'fotoContatori'].forEach(k => {
          if (Array.isArray(item[k])) filesCount += item[k].length;
          else if (item[k]) filesCount += 1;
        });
      }
    };
    countAttachments(fullMasterData.immobili);
    countAttachments(fullMasterData.inquilini);
    countAttachments(fullMasterData.contratti);
    countAttachments(fullMasterData.proprietari);
    countAttachments(fullMasterData.spese);
    countAttachments(fullMasterData.manutenzioni);
    countAttachments(fullMasterData.ricevute);
    countAttachments(fullMasterData.soggiorni);

    try {
      const saveClean = (k3: string, kLeg: string, val: any) => {
        if (!val) return;
        const cleaned = sanitizeEntityDeep(val);
        const s = JSON.stringify(cleaned);
        try { localStorage.setItem(k3, s); } catch {}
        // Rimuovi la chiave legacy duplicate per non raddoppiare l'uso di memoria
        try { localStorage.removeItem(kLeg); } catch {}
      };
      saveClean('app_contratti_v3', 'app_contratti', fullMasterData.contratti);
      saveClean('app_spese_v3', 'app_spese', fullMasterData.spese);
      saveClean('app_inquilini_v3', 'app_inquilini', fullMasterData.inquilini);
      saveClean('app_immobili_v3', 'app_immobili', fullMasterData.immobili);
      saveClean('app_proprietari_v3', 'app_proprietari', fullMasterData.proprietari);
      saveClean('app_soggiorni_v3', 'app_soggiorni', fullMasterData.soggiorni);
      saveClean('app_ricevute_v3', 'app_ricevute', fullMasterData.ricevute);
      saveClean('app_manutenzioni_v3', 'app_manutenzioni', fullMasterData.manutenzioni);
    } catch (persistErr) {
      console.warn('[Sync Drive] Salvataggio master data:', persistErr);
    }

    const tenantsCount = fullMasterData.inquilini?.length || 0;
    onProgress?.("Sincronizzazione completata con successo!", 100);
    console.log(`[Sync Drive] 🏁 Sincronizzazione JSON-Centric completata con successo! Totale allegati nel DB: ${filesCount}`);
    if (!options?.silent) {
      showToast(`✅ Sincronizzazione completata! (${filesCount} allegati serializzati nel DB)`, 'success');
    }

    return {
      success: true,
      mainFolderId: masterFolderId,
      mainFolderUrl: `https://drive.google.com/drive/folders/${masterFolderId}`,
      masterFileId,
      filesSyncedCount: filesCount,
      tenantsSyncedCount: tenantsCount,
    };
  } catch (error: any) {
    console.error("[Sync Drive] ❌ Errore critico durante la sincronizzazione cloud:", error);
    if (!options?.silent) {
      showErrorBanner("Errore di sincronizzazione Google Drive: " + (error?.message || error));
    }

    const isConflict = error?.message && error.message.includes('Conflitto di versione rilevato');
    return {
      success: false,
      filesSyncedCount: 0,
      tenantsSyncedCount: 0,
      cloudIsNewer: Boolean(isConflict),
      error: error?.message || 'Errore durante la sincronizzazione cloud',
    };
  }
}

export const syncToGoogleDriveHierarchy = syncToGoogleDriveCloud;

export interface CloudMasterFileInfo {
  fileId: string;
  name: string;
  modifiedTime: string;
}

/**
 * Cerca e legge i metadati del file database JSON unico ("gestione_immobili_db.json")
 */
export async function getCloudMasterMetadata(accessToken: string): Promise<CloudMasterFileInfo | null> {
  const mainFolderId = await findOrCreateFolder('Gestione_Immobile', null, accessToken);
  const query = `name = 'gestione_immobili_db.json' and '${mainFolderId}' in parents and trashed = false`;

  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&orderBy=modifiedTime desc&fields=files(id, name, modifiedTime)&pageSize=10`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (!searchRes.ok) {
    const err = await searchRes.text();
    if (searchRes.status === 403 || err.includes('ACCESS_TOKEN_SCOPE_INSUFFICIENT')) {
      throw new Error('Permessi Google Drive insufficienti (403): Clicca su "Riconnetti Google Drive".');
    }
    return null;
  }

  const data = await searchRes.json();
  if (!data.files || data.files.length === 0) {
    return null;
  }

  // Preferisci gestione_immobili_db.json se presente, altrimenti il più recente
  const preferred = data.files.find((f: any) => f.name === 'gestione_immobili_db.json') || data.files[0];

  return {
    fileId: preferred.id,
    name: preferred.name,
    modifiedTime: preferred.modifiedTime,
  };
}

/**
 * Scarica direttamente il file database JSON ("gestione_immobili_db.json") da Google Drive,
 * reidrata automaticamente IndexedDB con tutti i file Base64 e restituisce lo stato completo.
 */
export async function restoreFromGoogleDriveCloud(
  accessToken: string,
  onProgress?: SyncProgressCallback
): Promise<{ success: boolean; data?: AppDataBackup; error?: string; modifiedTime?: string }> {
  try {
    onProgress?.('Accesso alla cartella "Gestione_Immobile" su Google Drive...', 15);
    const mainFolderId = await findOrCreateFolder('Gestione_Immobile', null, accessToken);

    onProgress?.('Ricerca del file database JSON ("gestione_immobili_db.json")...', 35);
    const query = `name = 'gestione_immobili_db.json' and '${mainFolderId}' in parents and trashed = false`;
    const searchRes = await fetch(
      `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&orderBy=modifiedTime desc&fields=files(id, name, modifiedTime)&pageSize=10`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );

    if (!searchRes.ok) {
      const err = await searchRes.text();
      if (searchRes.status === 403 || err.includes('ACCESS_TOKEN_SCOPE_INSUFFICIENT')) {
        throw new Error('Permessi Google Drive insufficienti (403): Clicca su "Riconnetti Google Drive".');
      }
      throw new Error(`Errore ricerca file database su Drive: ${err}`);
    }

    const searchData = await searchRes.json();
    if (!searchData.files || searchData.files.length === 0) {
      throw new Error('Nessun database ("gestione_immobili_db.json") trovato su Google Drive. Effettua prima una sincronizzazione dal dispositivo principale.');
    }

    const masterFile = searchData.files.find((f: any) => f.name === 'gestione_immobili_db.json') || searchData.files[0];
    onProgress?.(`Download del file database "${masterFile.name}" da Google Drive...`, 55);

    const downloadRes = await fetch(
      `https://www.googleapis.com/drive/v3/files/${masterFile.id}?alt=media`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );

    if (!downloadRes.ok) {
      const err = await downloadRes.text();
      throw new Error(`Errore durante il download del database: ${err}`);
    }

    onProgress?.('Elaborazione e reidratazione database...', 75);
    const parsedData: AppDataBackup = await downloadRes.json();

    if (!parsedData.immobili || !Array.isArray(parsedData.immobili)) {
      throw new Error('Il file scaricato non contiene una struttura valida di Gestione Immobili.');
    }
    parsedData.soggiorni = Array.isArray(parsedData.soggiorni) ? parsedData.soggiorni : [];

    // Reidratazione automatica di IndexedDB da tutti i file con Base64 dataUrl
    onProgress?.('Reidratazione file e allegati in memoria locale (IndexedDB)...', 85);
    let rehydratedCount = 0;

    const restoreAttachmentToIndexedDB = async (att: any) => {
      if (!att) return;
      const attId = att.id || att.uuid;
      const dataUrl = att.dataUrl || (typeof att.url === 'string' && att.url.startsWith('data:') ? att.url : null);
      if (attId && dataUrl) {
        try {
          const blob = dataURItoBlobSafe(dataUrl);
          if (blob && blob.size > 0) {
            await saveFileToIndexedDB(attId, att.name || att.nome || 'allegato', att.mimeType || blob.type || 'application/octet-stream', blob);
            rehydratedCount++;
          }
        } catch (e) {
          console.warn('[Restore] Errore salvataggio allegato in IndexedDB:', attId, e);
        }
      }
    };

    const rehydrateCollection = async (items: any[] | undefined, attKeys: string[]) => {
      if (!Array.isArray(items)) return;
      for (const item of items) {
        if (!item) continue;
        for (const k of attKeys) {
          if (Array.isArray(item[k])) {
            for (const sub of item[k]) await restoreAttachmentToIndexedDB(sub);
          } else if (item[k] && typeof item[k] === 'object') {
            await restoreAttachmentToIndexedDB(item[k]);
          }
        }
        // Foto contatori / inline photos soggiorni (sia a livello item che dentro lettureUtenze)
        const inlineKeys = [
          { idKey: 'fotoInizialeId', dataKey: 'fotoInizialeDataUrl', urlKey: 'fotoInizialeUrl' },
          { idKey: 'fotoFinaleId', dataKey: 'fotoFinaleDataUrl', urlKey: 'fotoFinaleUrl' },
          { idKey: 'a1FotoInizioId', dataKey: 'a1FotoInizioDataUrl', urlKey: 'a1FotoInizioUrl' },
          { idKey: 'a1FotoFineId', dataKey: 'a1FotoFineDataUrl', urlKey: 'a1FotoFineUrl' },
          { idKey: 'a2FotoInizioId', dataKey: 'a2FotoInizioDataUrl', urlKey: 'a2FotoInizioUrl' },
          { idKey: 'a2FotoFineId', dataKey: 'a2FotoFineDataUrl', urlKey: 'a2FotoFineUrl' },
          { idKey: 'a3FotoInizioId', dataKey: 'a3FotoInizioDataUrl', urlKey: 'a3FotoInizioUrl' },
          { idKey: 'a3FotoFineId', dataKey: 'a3FotoFineDataUrl', urlKey: 'a3FotoFineUrl' },
        ];
        const rehydrateInlineKeys = async (targetObj: any) => {
          if (!targetObj) return;
          for (const ik of inlineKeys) {
            const rawData = targetObj[ik.dataKey] || (typeof targetObj[ik.urlKey] === 'string' && targetObj[ik.urlKey].startsWith('data:') ? targetObj[ik.urlKey] : null);
            if (targetObj[ik.idKey] && rawData) {
              try {
                const blob = dataURItoBlobSafe(rawData);
                if (blob && blob.size > 0) {
                  await saveFileToIndexedDB(targetObj[ik.idKey], `${ik.idKey}.jpg`, 'image/jpeg', blob);
                  rehydratedCount++;
                }
              } catch {}
            }
          }
        };

        await rehydrateInlineKeys(item);
        if (Array.isArray(item.lettureUtenze)) {
          for (const lu of item.lettureUtenze) {
            await rehydrateInlineKeys(lu);
          }
        }

        // Foto contatori bollette (lettureFasce)
        if (item.lettureFasce) {
          const fasceKeys = ['inizialeA1', 'finaleA1', 'inizialeA2', 'finaleA2', 'inizialeA3', 'finaleA3'];
          for (const fKey of fasceKeys) {
            const fObj = item.lettureFasce[fKey];
            if (fObj && fObj.fotoId && fObj.fotoUrl && typeof fObj.fotoUrl === 'string' && fObj.fotoUrl.startsWith('data:')) {
              try {
                const blob = dataURItoBlobSafe(fObj.fotoUrl);
                if (blob && blob.size > 0) {
                  await saveFileToIndexedDB(fObj.fotoId, fObj.fotoNome || `${fKey}.jpg`, 'image/jpeg', blob);
                  rehydratedCount++;
                }
              } catch {}
            }
          }
        }
      }
    };

    await rehydrateCollection(parsedData.immobili, ['documenti', 'allegati', 'foto', 'visura', 'planimetria']);
    await rehydrateCollection(parsedData.inquilini, ['documenti', 'allegati', 'contrattiAllegati', 'ricevuteAllegati', 'bolletteUtenzeAllegati']);
    await rehydrateCollection(parsedData.contratti, ['documenti', 'allegati']);
    await rehydrateCollection(parsedData.proprietari, ['documenti', 'allegati']);
    await rehydrateCollection(parsedData.spese, ['documenti', 'allegati', 'ricevuta', 'fattura']);
    await rehydrateCollection((parsedData as any).manutenzioni, ['documenti', 'allegati', 'ricevuta', 'fattura', 'foto']);
    await rehydrateCollection(parsedData.ricevute, ['documenti', 'allegati', 'ricevuta', 'pdf']);
    await rehydrateCollection(parsedData.soggiorni, ['documenti', 'allegati', 'documentiOspite', 'ricevuteSoggiorno', 'fotoContatori']);

    console.log(`[Restore Drive] Reidratati ${rehydratedCount} allegati in IndexedDB`);

    // Sincronizza localStorage locale in modo sicuro e compatto (privo di Base64)
    try {
      const saveClean = (k3: string, kLeg: string, val: any) => {
        if (!val) return;
        const cleaned = sanitizeEntityDeep(val);
        const s = JSON.stringify(cleaned);
        try { localStorage.setItem(k3, s); } catch {}
        try { localStorage.removeItem(kLeg); } catch {}
      };
      saveClean('app_immobili_v3', 'app_immobili', parsedData.immobili);
      saveClean('app_inquilini_v3', 'app_inquilini', parsedData.inquilini);
      saveClean('app_contratti_v3', 'app_contratti', parsedData.contratti);
      saveClean('app_proprietari_v3', 'app_proprietari', parsedData.proprietari);
      saveClean('app_spese_v3', 'app_spese', parsedData.spese);
      saveClean('app_manutenzioni_v3', 'app_manutenzioni', (parsedData as any).manutenzioni);
      saveClean('app_ricevute_v3', 'app_ricevute', parsedData.ricevute);
      saveClean('app_soggiorni_v3', 'app_soggiorni', parsedData.soggiorni);
    } catch (lsErr) {
      console.warn('[Restore Drive] Errore salvataggio localStorage:', lsErr);
    }

    // Registra timestamp di ripristino locale
    localStorage.setItem('app_last_local_save_timestamp', String(Date.now()));

    onProgress?.('Ripristino dati completato con successo!', 100);
    return {
      success: true,
      data: parsedData,
      modifiedTime: masterFile.modifiedTime,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err.message || 'Errore durante il ripristino da Google Drive.',
    };
  }
}

/**
 * Rileva se il client corrente è un dispositivo mobile (smartphone / tablet)
 */
export function isMobileDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const isTouch = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
  const isSmallScreen = window.innerWidth <= 768;
  const isMobileUA = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
  return (isTouch && isSmallScreen) || isMobileUA;
}



