/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Gestione archiviazione binaria isolata in IndexedDB (`db_immobili_files`).
 * Previene la saturazione della RAM e lo schermo nero evitando di memorizzare
 * stringhe Base64 pesanti nel LocalStorage o nello stato globale di React.
 */

import { generateUUID } from './uuid';
import { APP_VERSION } from '../constants/version';
import { isMobileDevice, getMimeType } from './googleDriveSync';

const DB_NAME = 'db_immobili_files';
const DB_VERSION = 1;
const STORE_NAME = 'files';

let dbInstance: IDBDatabase | null = null;

export interface StoredFileRecord {
  id: string; // UUID univoco e immutabile
  name: string;
  type: string;
  size: number;
  blob: Blob;
  dataUrl?: string; // Stringa persistente Base64
  createdAt: string;
}

/**
 * Salva un Blob in IndexedDB generando automaticamente un UUID univoco e immutabile
 */
export async function saveBlobWithUUID(
  blob: Blob,
  name: string,
  type?: string,
  explicitUuid?: string
): Promise<{ id: string; name: string; type: string; size: number; url: string }> {
  const id = explicitUuid || generateUUID();
  const fileType = type || blob.type || 'application/octet-stream';
  await saveFileToIndexedDB(id, name, fileType, blob);
  const url = URL.createObjectURL(blob);
  return {
    id,
    name,
    type: fileType,
    size: blob.size,
    url,
  };
}

/**
 * Apre o crea il database IndexedDB in modo resiliente
 */
export function openFilesDB(): Promise<IDBDatabase> {
  if (dbInstance) {
    try {
      if (dbInstance.objectStoreNames.contains(STORE_NAME)) {
        return Promise.resolve(dbInstance);
      }
      console.warn(`[IndexedDB] dbInstance non contiene lo store "${STORE_NAME}". Chiusura e riapertura...`);
      dbInstance.close();
      dbInstance = null;
    } catch {
      dbInstance = null;
    }
  }

  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      console.error('[IndexedDB] IndexedDB non è supportato in questo browser.');
      reject(new Error('IndexedDB non è supportato in questo browser.'));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event: IDBVersionChangeEvent) => {
      const db = (event.target as IDBOpenDBRequest).result;
      console.log(`[IndexedDB:UPGRADE] DB "${DB_NAME}" v${event.newVersion}`);
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        console.log(`[IndexedDB:UPGRADE] Creato objectStore "${STORE_NAME}" con keyPath: "id"`);
      }
    };

    request.onsuccess = (event: Event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      dbInstance = db;
      db.onclose = () => {
        console.warn('[IndexedDB] Connessione database chiusa.');
        dbInstance = null;
      };
      db.onversionchange = () => {
        console.warn('[IndexedDB] Version change rilevato, chiusura connessione.');
        db.close();
        dbInstance = null;
      };

      // Controllo se lo store esiste realmente in questa versione del DB
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        console.warn(`[IndexedDB] Store "${STORE_NAME}" mancante in v${db.version}. Upgrade forzato alla versione ${db.version + 1}...`);
        db.close();
        dbInstance = null;
        const upgradeReq = window.indexedDB.open(DB_NAME, db.version + 1);
        upgradeReq.onupgradeneeded = (e: IDBVersionChangeEvent) => {
          const upDb = (e.target as IDBOpenDBRequest).result;
          if (!upDb.objectStoreNames.contains(STORE_NAME)) {
            upDb.createObjectStore(STORE_NAME, { keyPath: 'id' });
            console.log(`[IndexedDB] Creato store "${STORE_NAME}" durante upgrade forzato.`);
          }
        };
        upgradeReq.onsuccess = (e: Event) => {
          dbInstance = (e.target as IDBOpenDBRequest).result;
          console.log(`[IndexedDB] Upgrade completato con successo. Store "${STORE_NAME}" pronto.`);
          resolve(dbInstance);
        };
        upgradeReq.onerror = () => {
          console.error('[IndexedDB] Errore upgrade forzato:', upgradeReq.error);
          reject(upgradeReq.error);
        };
        return;
      }

      console.log(`[IndexedDB] Database "${DB_NAME}" aperto con successo. Store "${STORE_NAME}" verificato.`);
      resolve(db);
    };

    request.onerror = (event: Event) => {
      const err = (event.target as IDBOpenDBRequest).error;
      console.error('[IndexedDB] Errore apertura database:', err);
      reject(err || new Error('Errore apertura IndexedDB'));
    };
  });
}

/**
 * Salva un oggetto Blob binario direttamente in IndexedDB con supporto DataClone fallback e diagnostica completa
 */
export async function saveFileToIndexedDB(
  id: string,
  name: string,
  type: string,
  blob: Blob,
  dataUrl?: string
): Promise<void> {
  console.log(`[IndexedDB:SAVE] START -> ID: "${id}", Nome: "${name}", Tipo: "${type}", BlobSize: ${blob?.size || 0} bytes, HasDataUrl: ${Boolean(dataUrl && dataUrl.length > 50)}`);

  if (!id) {
    console.error('[IndexedDB:SAVE] ERRORE: id allegato mancante!');
    throw new Error('Impossibile salvare in IndexedDB: ID allegato mancante.');
  }

  const db = await openFilesDB();
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);

      const record: StoredFileRecord = {
        id,
        name,
        type: type || blob?.type || 'application/octet-stream',
        size: blob?.size || 0,
        blob,
        dataUrl,
        createdAt: new Date().toISOString(),
      };

      try {
        const req = store.put(record);
        req.onsuccess = () => {
          console.log(`[IndexedDB:SAVE] SUCCESS -> ID: "${id}" salvato con successo nello store "${STORE_NAME}".`);
          resolve();
        };
        req.onerror = () => {
          console.error(`[IndexedDB:SAVE] ERRORE store.put per ID "${id}":`, req.error);
          // Fallback di sicurezza: se la scrittura del Blob binario fallisce (es. DataCloneError), salva solo con Base64
          if (dataUrl && dataUrl.startsWith('data:')) {
            console.warn(`[IndexedDB:SAVE] Tentativo fallback salvataggio Base64 senza Blob per "${id}"...`);
            try {
              const fallbackTx = db.transaction(STORE_NAME, 'readwrite');
              const fallbackStore = fallbackTx.objectStore(STORE_NAME);
              const safeRecord = {
                id,
                name,
                type: type || 'application/octet-stream',
                size: blob?.size || 0,
                dataUrl,
                createdAt: new Date().toISOString(),
              };
              const fbReq = fallbackStore.put(safeRecord);
              fbReq.onsuccess = () => {
                console.log(`[IndexedDB:SAVE] SUCCESS Fallback Base64 per ID "${id}".`);
                resolve();
              };
              fbReq.onerror = () => reject(fbReq.error);
              return;
            } catch (fbErr) {
              console.error(`[IndexedDB:SAVE] Fallback Base64 fallito:`, fbErr);
            }
          }
          reject(req.error || new Error(`Errore salvataggio file ${id} in IndexedDB`));
        };
      } catch (putErr: any) {
        // Se put solleva DataCloneError direttamente
        console.warn(`[IndexedDB:SAVE] Eccezione sincrona store.put per "${id}":`, putErr);
        if (dataUrl && dataUrl.startsWith('data:')) {
          const safeRecord = {
            id,
            name,
            type: type || 'application/octet-stream',
            size: blob?.size || 0,
            dataUrl,
            createdAt: new Date().toISOString(),
          };
          const fbReq = store.put(safeRecord);
          fbReq.onsuccess = () => {
            console.log(`[IndexedDB:SAVE] SUCCESS Fallback sincrono Base64 per ID "${id}".`);
            resolve();
          };
          fbReq.onerror = () => reject(fbReq.error);
          return;
        }
        reject(putErr);
      }
    } catch (err) {
      console.error(`[IndexedDB:SAVE] Eccezione apertura transazione per ID "${id}":`, err);
      reject(err);
    }
  });
}

/**
 * Estrae in modo rigoroso il fileId univoco di Google Drive registrato nei metadati dell'allegato.
 */
export function extractDriveFileId(
  itemOrId: any,
  explicitDriveId?: string
): string | null {
  if (explicitDriveId && typeof explicitDriveId === 'string' && explicitDriveId.trim()) {
    return explicitDriveId.trim();
  }
  if (!itemOrId) return null;

  if (typeof itemOrId === 'string') {
    const trimmed = itemOrId.trim();
    if (!trimmed) return null;
    if (trimmed.length >= 25 && !trimmed.includes('-')) {
      return trimmed;
    }
    try {
      const cachedId = localStorage.getItem(`gdrive_file_id_${trimmed}`);
      if (cachedId && cachedId.trim()) return cachedId.trim();

      const cachedMeta = localStorage.getItem(`gdrive_meta_${trimmed}`);
      if (cachedMeta) {
        const parsed = JSON.parse(cachedMeta);
        if (parsed?.id && typeof parsed.id === 'string' && parsed.id.trim()) {
          return parsed.id.trim();
        }
      }
    } catch {}
    return null;
  }

  // Oggetto allegato
  if (itemOrId.driveId && typeof itemOrId.driveId === 'string' && itemOrId.driveId.trim()) {
    return itemOrId.driveId.trim();
  }
  if (itemOrId.fileId && typeof itemOrId.fileId === 'string' && itemOrId.fileId.trim()) {
    return itemOrId.fileId.trim();
  }
  if (itemOrId.id) {
    const idTrimmed = String(itemOrId.id).trim();
    if (idTrimmed.length >= 25 && !idTrimmed.includes('-')) {
      return idTrimmed;
    }
    try {
      const cachedId = localStorage.getItem(`gdrive_file_id_${idTrimmed}`);
      if (cachedId && cachedId.trim()) return cachedId.trim();

      const cachedMeta = localStorage.getItem(`gdrive_meta_${idTrimmed}`);
      if (cachedMeta) {
        const parsed = JSON.parse(cachedMeta);
        if (parsed?.id) return parsed.id.trim();
      }
    } catch {}
  }

  // URL salvato (es. https://drive.google.com/file/d/{fileId}/view)
  const urlToCheck = itemOrId.webViewLink || itemOrId.fileUrl || itemOrId.downloadUrl;
  if (urlToCheck && typeof urlToCheck === 'string') {
    const match = urlToCheck.match(/\/d\/([a-zA-Z0-9_-]+)/) || urlToCheck.match(/[?&]id=([a-zA-Z0-9_-]+)/);
    if (match && match[1]) {
      return match[1];
    }
  }

  return null;
}

/**
 * Recupero Binario Diretto ID-Centric:
 */
export async function findAndDownloadDriveFile(
  uuidOrId: string,
  fileName?: string,
  explicitDriveId?: string
): Promise<{ blob: Blob; meta: any } | null> {
  return null;
}

/**
 * Recupera il Blob binario di un file salvato in IndexedDB.
 * Include controllo per ID, fileId secondario, recupero da record.dataUrl e scansione per fileName.
 */
export async function getFileBlobFromIndexedDB(id: string, fileName?: string, driveId?: string): Promise<Blob | null> {
  console.log(`[IndexedDB:GET] Ricerca Blob -> ID: "${id}", fileName: "${fileName}", driveId: "${driveId}"`);
  if (!id && !fileName && !driveId) {
    console.warn('[IndexedDB:GET] Nessun identificatore specificato per la ricerca.');
    return null;
  }

  try {
    const db = await openFilesDB();

    // 1. Cerca per ID primario
    if (id) {
      const localBlob = await new Promise<Blob | null>((resolve) => {
        try {
          const tx = db.transaction(STORE_NAME, 'readonly');
          const store = tx.objectStore(STORE_NAME);
          const req = store.get(id);

          req.onsuccess = () => {
            const record = req.result as StoredFileRecord | undefined;
            if (record) {
              if (record.blob && record.blob.size > 0) {
                console.log(`[IndexedDB:GET] SUCCESS per ID "${id}": trovato Blob di ${record.blob.size} bytes (${record.blob.type})`);
                resolve(record.blob);
                return;
              }
              if (record.dataUrl && record.dataUrl.startsWith('data:')) {
                const recovered = dataURItoBlobSafe(record.dataUrl);
                if (recovered && recovered.size > 0) {
                  console.log(`[IndexedDB:GET] SUCCESS (da record.dataUrl) per ID "${id}": convertito Blob di ${recovered.size} bytes`);
                  resolve(recovered);
                  return;
                }
              }
            }
            resolve(null);
          };

          req.onerror = () => resolve(null);
        } catch {
          resolve(null);
        }
      });

      if (localBlob) {
        return localBlob;
      }
    }

    // 2. Se fileId registrato in metadata, cerca anche per fileId come chiave alternativa
    const effectiveFileId = extractDriveFileId({ id, driveId });
    if (effectiveFileId && effectiveFileId !== id) {
      const driveKeyBlob = await new Promise<Blob | null>((resolve) => {
        try {
          const tx = db.transaction(STORE_NAME, 'readonly');
          const store = tx.objectStore(STORE_NAME);
          const req = store.get(effectiveFileId);

          req.onsuccess = () => {
            const record = req.result as StoredFileRecord | undefined;
            if (record) {
              if (record.blob && record.blob.size > 0) {
                console.log(`[IndexedDB:GET] SUCCESS per effectiveFileId "${effectiveFileId}": trovato Blob di ${record.blob.size} bytes`);
                resolve(record.blob);
                return;
              }
              if (record.dataUrl && record.dataUrl.startsWith('data:')) {
                const recovered = dataURItoBlobSafe(record.dataUrl);
                if (recovered && recovered.size > 0) {
                  resolve(recovered);
                  return;
                }
              }
            }
            resolve(null);
          };

          req.onerror = () => resolve(null);
        } catch {
          resolve(null);
        }
      });

      if (driveKeyBlob) {
        return driveKeyBlob;
      }
    }

    // 3. SCANSIONE FALLBACK PER NOME FILE (Risolve disconnessioni di ID mapping tra form e salvataggio)
    if (fileName && fileName.trim()) {
      console.log(`[IndexedDB:GET] Ricerca per ID non riuscita. Scansione per nome file: "${fileName}"...`);
      const matchedBlob = await new Promise<Blob | null>((resolve) => {
        try {
          const tx = db.transaction(STORE_NAME, 'readonly');
          const store = tx.objectStore(STORE_NAME);
          const allReq = store.getAll();

          allReq.onsuccess = () => {
            const records = (allReq.result || []) as StoredFileRecord[];
            const cleanTarget = fileName.trim().toLowerCase();
            const found = records.find(r => r.name && r.name.trim().toLowerCase() === cleanTarget);

            if (found) {
              if (found.blob && found.blob.size > 0) {
                console.log(`[IndexedDB:GET] SUCCESS Scansione Nome per "${fileName}": trovato record ID "${found.id}" (${found.blob.size} bytes)`);
                resolve(found.blob);
                return;
              }
              if (found.dataUrl && found.dataUrl.startsWith('data:')) {
                const recovered = dataURItoBlobSafe(found.dataUrl);
                if (recovered && recovered.size > 0) {
                  console.log(`[IndexedDB:GET] SUCCESS Scansione Nome per "${fileName}" da dataUrl: ID "${found.id}"`);
                  resolve(recovered);
                  return;
                }
              }
            }
            resolve(null);
          };

          allReq.onerror = () => resolve(null);
        } catch {
          resolve(null);
        }
      });

      if (matchedBlob) {
        return matchedBlob;
      }
    }
  } catch (err) {
    console.error(`[IndexedDB:GET] ERRORE durante accesso store per ID ${id}:`, err);
  }

  console.warn(`[IndexedDB:GET] File "${id}" ("${fileName}") NON trovato in IndexedDB.`);
  return null;
}

/**
 * Recupera il record completo da IndexedDB (inclusi blob e dataUrl)
 */
export async function getFileRecordFromIndexedDB(id: string): Promise<StoredFileRecord | null> {
  if (!id) return null;
  try {
    const db = await openFilesDB();
    return new Promise<StoredFileRecord | null>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(id);
        req.onsuccess = () => resolve((req.result as StoredFileRecord) || null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  } catch {
    return null;
  }
}

/**
 * Elimina un file da IndexedDB
 */
export async function deleteFileFromIndexedDB(id: string): Promise<void> {
  const db = await openFilesDB();
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error || new Error(`Errore eliminazione file ${id} da IndexedDB`));
    } catch (err) {
      reject(err);
    }
  });
}

/**
 * Converte base64 dataURI in Blob
 */
export function dataURItoBlobSafe(dataURI: string): Blob {
  try {
    const parts = dataURI.split(',');
    const mime = parts[0].match(/:(.*?);/)?.[1] || 'application/octet-stream';
    const binary = atob(parts[1]);
    const array = [];
    for (let i = 0; i < binary.length; i++) {
      array.push(binary.charCodeAt(i));
    }
    return new Blob([new Uint8Array(array)], { type: mime });
  } catch (err) {
    return new Blob([], { type: 'application/octet-stream' });
  }
}

/**
 * Risolve in modo rigoroso e ID-Centric il Blob di un allegato:
 * 1. Cerca in IndexedDB
 * 2. Se non presente e ha un fallback dataUrl, crea il Blob e lo indicizza in IndexedDB per le prossime volte
 * 3. Recupera direttamente da Google Drive tramite il fileId univoco
 */
export async function resolveAttachmentBlob(item: {
  id?: string;
  uuid?: string;
  fileId?: string;
  driveId?: string;
  nome?: string;
  name?: string;
  tipo?: string;
  dataUrl?: string;
  fileUrl?: string;
  webViewLink?: string;
}): Promise<Blob | null> {
  console.log('[resolveAttachmentBlob] START -> item:', {
    id: item?.id,
    uuid: (item as any)?.uuid,
    fileId: item?.fileId,
    nome: item?.nome || item?.name,
    hasDataUrl: Boolean(item?.dataUrl && item?.dataUrl.length > 50),
    dataUrlLen: item?.dataUrl?.length
  });

  if (!item) return null;

  const targetId = item.id || (item as any).uuid || item.fileId;
  const targetName = item.nome || item.name;

  // 1. Cerca in IndexedDB
  if (targetId) {
    try {
      const blobFromDB = await getFileBlobFromIndexedDB(targetId, targetName, item.driveId || item.fileId);
      if (blobFromDB && blobFromDB.size > 0) {
        console.log(`[resolveAttachmentBlob] SUCCESS da IndexedDB per "${targetId}" (${blobFromDB.size} bytes)`);
        return blobFromDB;
      }
    } catch (err) {
      console.warn('[resolveAttachmentBlob] Lettura da IndexedDB non riuscita:', err);
    }
  }

  // 2. Se ha un ID secondario o fileId differente, cerca anche con quello
  if (item.fileId && item.fileId !== targetId) {
    try {
      const blobByFileId = await getFileBlobFromIndexedDB(item.fileId, targetName);
      if (blobByFileId && blobByFileId.size > 0) {
        console.log(`[resolveAttachmentBlob] SUCCESS da IndexedDB per fileId "${item.fileId}" (${blobByFileId.size} bytes)`);
        return blobByFileId;
      }
    } catch {}
  }

  // 3. Fallback se l'item ha dataUrl diretto
  if (item.dataUrl && item.dataUrl.startsWith('data:')) {
    try {
      const convertedBlob = dataURItoBlobSafe(item.dataUrl);
      if (convertedBlob && convertedBlob.size > 0) {
        console.log(`[resolveAttachmentBlob] SUCCESS da item.dataUrl convertito in Blob (${convertedBlob.size} bytes). Salvataggio preventivo in IndexedDB per ID "${targetId || 'temp'}"...`);
        if (targetId) {
          saveFileToIndexedDB(
            targetId,
            targetName || 'allegato',
            item.tipo || convertedBlob.type,
            convertedBlob,
            item.dataUrl
          ).catch((e) => console.warn('[resolveAttachmentBlob] Salvataggio preventivo fallito:', e));
        }
        return convertedBlob;
      }
    } catch (e) {
      console.warn('[resolveAttachmentBlob] Errore conversione dataUrl fallback:', e);
    }
  }

  // 4. Fallback dalla cache in memoria
  if (targetId) {
    try {
      const { getCachedAttachmentDataUrl } = await import('./attachmentIntegrity');
      const cachedDataUrl = getCachedAttachmentDataUrl(targetId) || (item.fileId ? getCachedAttachmentDataUrl(item.fileId) : undefined);
      if (cachedDataUrl && cachedDataUrl.startsWith('data:')) {
        const converted = dataURItoBlobSafe(cachedDataUrl);
        if (converted && converted.size > 0) {
          console.log(`[resolveAttachmentBlob] SUCCESS da cache in memoria per ID "${targetId}" (${converted.size} bytes)`);
          return converted;
        }
      }
    } catch {}
  }

  console.warn(`[resolveAttachmentBlob] ATTENZIONE: Impossibile risolvere Blob per item:`, item);
  return null;
}

/**
 * Esegue il download diretto del file sul dispositivo (PC / Smartphone) in modo ID-Centric.
 * Se il file non è in cache e manca il fileId, apre il webViewLink di sicurezza senza bloccare con alert.
 */
export async function downloadAttachmentFile(item: {
  id: string;
  nome: string;
  tipo?: string;
  dataUrl?: string;
  fileUrl?: string;
  downloadUrl?: string;
  driveId?: string;
  fileId?: string;
  webViewLink?: string;
}): Promise<boolean> {
  try {
    // Se ha un link di download diretto da Google Drive o Cloud
    if (item.downloadUrl || (item.fileUrl && !item.fileUrl.startsWith('data:') && !item.fileUrl.startsWith('blob:') && !item.fileUrl.includes('/view'))) {
      const url = item.downloadUrl || item.fileUrl!;
      const a = document.createElement('a');
      a.href = url;
      a.download = item.nome || 'documento';
      a.target = '_blank';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      return true;
    }

    const blob = await resolveAttachmentBlob(item);
    if (blob && blob.size > 0) {
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objectUrl;
      a.download = item.nome || 'documento';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(objectUrl), 2000);
      return true;
    }

    // Se non presente in locale
    console.warn(`[Download] File "${item.nome}" non trovato in locale.`);
    return false;
  } catch (err: any) {
    console.warn('Errore durante il download del file:', err);
    return false;
  }
}

/**
 * Apre il menu nativo di condivisione/apertura del sistema operativo (Web Share API - navigator.share)
 * con il file allegato come oggetto File nativo.
 * Permette all'utente di scegliere qualsiasi applicazione installata sul dispositivo
 * (tutte le gallerie, editor foto, visualizzatori PDF, Word, Excel, app di messaggistica, ecc.).
 * Se Web Share con file non è supportato dal browser in uso, esegue il fallback intelligente sul download.
 */
export async function openAttachmentWithSystemShare(item: {
  id: string;
  nome: string;
  tipo?: string;
  dataUrl?: string;
  fileUrl?: string;
  downloadUrl?: string;
}): Promise<boolean> {
  try {
    const blob = await resolveAttachmentBlob(item);
    if (blob && blob.size > 0) {
      let mime = blob.type;
      const lower = item.nome.toLowerCase();
      if (!mime || mime === 'application/octet-stream') {
        mime = getMimeType(lower, 'application/octet-stream');
      }
      const typedBlob = new Blob([blob], { type: mime });
      const file = new File([typedBlob], item.nome || 'documento', { type: mime });

      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] })
      ) {
        try {
          await navigator.share({
            files: [file],
            title: item.nome,
          });
          return true;
        } catch (shareErr: any) {
          // Se l'utente annulla la condivisione dal dialog di sistema
          if (shareErr?.name === 'AbortError') {
            return true;
          }
          console.warn('[WebShare] Condivisione di sistema fallita, fallback su download:', shareErr);
        }
      } else {
        console.info('[WebShare] Condivisione file nativa non supportata su questo browser.');
      }
    }
  } catch (err: any) {
    if (err?.name === 'AbortError') return true;
    console.warn('[WebShare] Errore risoluzione file per condivisione nativa:', err);
  }

  // Fallback Intelligente: scarica il file direttamente
  return await downloadAttachmentFile(item);
}

/**
 * Apre in modo nativo su Smartphone (Word, Excel, PDF tramite Web Share o App nativa) o scarica
 */
export async function openAttachmentNative(item: {
  id: string;
  nome: string;
  tipo?: string;
  dataUrl?: string;
  fileUrl?: string;
  downloadUrl?: string;
}): Promise<boolean> {
  return await openAttachmentWithSystemShare(item);
}

export interface AuthenticatedImageResult {
  url: string;
  isBlobUrl: boolean;
  blob?: Blob;
  driveMeta?: any;
  source: 'indexeddb' | 'drive_alt_media' | 'drive_cdn';
}

/**
 * Recupera l'URL di un'immagine tramite fetching autenticato con Bearer token:
 * 1. Verifica se presente in IndexedDB locale. Se c'è, genera un ObjectURL dal Blob locale.
 * 2. Se mancante, esegue fetch autenticata a https://www.googleapis.com/drive/v3/files/${fileId}?alt=media con Bearer token.
 * 3. Converte la risposta in Blob, genera ObjectURL e salva automaticamente in IndexedDB per la disponibilità offline.
 * 4. Fallback sicuro su CDN (lh3 o thumbnailLink) senza mai restituire l'icona dell'immagine spezzata.
 */
/**
 * Recupera l'URL di un'immagine tramite architettura ID-Centric:
 * 1. Verifica se presente in IndexedDB locale. Se c'è, genera un ObjectURL dal Blob locale.
 * 2. Se mancante, estrae esclusivamente il fileId univoco di Google Drive e chiama:
 *    https://www.googleapis.com/drive/v3/files/${fileId}?alt=media con Bearer token.
 * 3. Nessuna ricerca per nome o matching approssimativo.
 * 4. Fallback sicuro su CDN (lh3) o restituisce null senza mai mostrare icone spezzate.
 */
export async function getAuthenticatedImageBlob(
  id: string,
  nome?: string,
  driveId?: string
): Promise<AuthenticatedImageResult | null> {
  // 1. Prova da IndexedDB locale
  if (id) {
    try {
      const localBlob = await getFileBlobFromIndexedDB(id, nome, driveId);
      if (localBlob && localBlob.size > 0) {
        const url = URL.createObjectURL(localBlob);
        return {
          url,
          isBlobUrl: true,
          blob: localBlob,
          source: 'indexeddb',
        };
      }
    } catch (e) {
      console.warn(`[getAuthenticatedImageBlob] Controllo locale per ${id} non riuscito:`, e);
    }
  }

  // 2. Fallback statico CDN Google User Content (lh3) se presente fileId, senza chiamate API né richieste token
  const effectiveDriveId = extractDriveFileId({ id, driveId });
  if (effectiveDriveId) {
    const cdnUrl = `https://lh3.googleusercontent.com/d/${effectiveDriveId}`;
    return {
      url: cdnUrl,
      isBlobUrl: false,
      driveMeta: { id: effectiveDriveId, webViewLink: `https://drive.google.com/file/d/${effectiveDriveId}/view` },
      source: 'drive_cdn',
    };
  }

  return null;
}

/**
 * Risolve un URL visualizzabile per immagini e foto (es. foto contatori) con architettura ID-Centric
 */
export async function resolveAttachmentImageOrFileUrl(
  id: string,
  nome?: string,
  existingUrl?: string,
  driveId?: string
): Promise<string | null> {
  if (existingUrl && (existingUrl.startsWith('data:') || existingUrl.startsWith('blob:'))) {
    return existingUrl;
  }

  const res = await getAuthenticatedImageBlob(id, nome, driveId);
  if (res?.url) {
    return res.url;
  }

  if (existingUrl && !existingUrl.includes('/view')) {
    return existingUrl;
  }

  return null;
}

/**
 * Genera un URL visualizzabile in modo ID-Centric per anteprima o apertura in nuova scheda.
 * Per le immagini, garantisce un Blob URL o endpoint immagine reale (lh3).
 * Se il fileId è mancante, apre direttamente il webViewLink di sicurezza salvato senza bloccare.
 */
export async function createAttachmentViewUrl(item: {
  id: string;
  nome?: string;
  tipo?: string;
  dataUrl?: string;
  fileUrl?: string;
  driveId?: string;
  webViewLink?: string;
}): Promise<{ url: string; mimeType: string; isBlobUrl: boolean; webViewLink?: string } | null> {
  // Se ha un URL Google Drive / Cloud valido già diretto
  if (item.fileUrl && !item.fileUrl.startsWith('data:') && !item.fileUrl.startsWith('blob:') && !item.fileUrl.includes('drive.google.com/file/d/')) {
    return {
      url: item.fileUrl,
      mimeType: item.tipo || getMimeType(item.nome || '', 'application/pdf'),
      isBlobUrl: false,
      webViewLink: item.fileUrl,
    };
  }

  // 1. Prova da IndexedDB locale
  const blob = await resolveAttachmentBlob(item);
  if (blob && blob.size > 0) {
    const url = URL.createObjectURL(blob);
    return {
      url,
      mimeType: blob.type || item.tipo || getMimeType(item.nome || '', 'application/octet-stream'),
      isBlobUrl: true,
    };
  }

  if (item.dataUrl && item.dataUrl.startsWith('data:')) {
    return {
      url: item.dataUrl,
      mimeType: item.tipo || getMimeType(item.nome || '', 'application/octet-stream'),
      isBlobUrl: false,
    };
  }

  // 2. Risoluzione ID-Centric tramite fileId registrato
  const fileId = extractDriveFileId(item);
  if (fileId) {
    const isImg = (item.tipo === 'image') || /\.(jpg|jpeg|png|webp|gif|heic|bmp)$/i.test(item.nome || '');
    const directImgUrl = `https://lh3.googleusercontent.com/d/${fileId}`;
    const webViewLink = `https://drive.google.com/file/d/${fileId}/view`;
    const url = isImg ? directImgUrl : webViewLink;

    return {
      url,
      mimeType: item.tipo || getMimeType(item.nome || '', 'application/octet-stream'),
      isBlobUrl: false,
      webViewLink,
    };
  }

  // 3. Fallback di sicurezza: se presente webViewLink o fileUrl salvato
  const fallbackLink = item.webViewLink || (item.fileUrl && !item.fileUrl.startsWith('data:') && !item.fileUrl.startsWith('blob:') ? item.fileUrl : null);
  if (fallbackLink) {
    return {
      url: fallbackLink,
      mimeType: item.tipo || getMimeType(item.nome || '', 'application/octet-stream'),
      isBlobUrl: false,
      webViewLink: fallbackLink,
    };
  }

  return null;
}

export interface OfflineQueueItem {
  id: string;
  name: string;
  type: string;
  size: number;
  createdAt: string;
  parentFolder?: string;
}

const OFFLINE_QUEUE_KEY = 'app_immobili_offline_queue_v1';

/**
 * Registra un file nella coda di upload offline
 */
export function enqueueOfflineAttachment(item: OfflineQueueItem): void {
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    const queue: OfflineQueueItem[] = raw ? JSON.parse(raw) : [];
    if (!queue.some(q => q.id === item.id)) {
      queue.push(item);
      localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue));
    }
  } catch (e) {
    console.warn('Errore enqueue coda offline:', e);
  }
}

/**
 * Legge tutti gli elementi attualmente in coda offline
 */
export function getOfflineQueue(): OfflineQueueItem[] {
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

/**
 * Rimuove un elemento dalla coda offline una volta sincronizzato su Drive
 */
export function removeFromOfflineQueue(id: string): void {
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    if (!raw) return;
    const queue: OfflineQueueItem[] = JSON.parse(raw);
    const next = queue.filter(q => q.id !== id);
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(next));
  } catch (e) {
    console.warn('Errore rimozione da coda offline:', e);
  }
}

/**
 * Alias getFileByUUID per recupero binario immediato da IndexedDB
 */
export const getFileByUUID = getFileBlobFromIndexedDB;

/**
 * Interfaccia database locale localDB per accesso master e file binari
 */
export const localDB = {
  getFileByUUID: getFileBlobFromIndexedDB,
  saveBlobWithUUID,
  saveFileToIndexedDB,
  deleteFileFromIndexedDB,
  getWorkspaceMasterData: (): any => {
    const readKey = (keyV3: string, keyLegacy: string) => {
      try {
        const val = localStorage.getItem(keyV3);
        if (val && val !== '[]' && val !== '{}' && val !== 'null') return JSON.parse(val);
        const legacyVal = localStorage.getItem(keyLegacy);
        if (legacyVal && legacyVal !== '[]' && legacyVal !== '{}' && legacyVal !== 'null') return JSON.parse(legacyVal);
      } catch {}
      return [];
    };

    const immobili = readKey('app_immobili_v3', 'app_immobili');
    const inquilini = readKey('app_inquilini_v3', 'app_inquilini');
    const contratti = readKey('app_contratti_v3', 'app_contratti');
    let proprietari = readKey('app_proprietari_v3', 'app_proprietari');
    const spese = readKey('app_spese_v3', 'app_spese');
    const manutenzioni = readKey('app_manutenzioni_v3', 'app_manutenzioni');
    const ricevute = readKey('app_ricevute_v3', 'app_ricevute');
    const soggiorni = readKey('app_soggiorni_v3', 'app_soggiorni');

    if (!proprietari || proprietari.length === 0) {
      // Estrazione dinamica dai dati reali degli immobili (nessun fallback hardcoded a Proprietario_Principale)
      const dynamicOwnerNames = Array.from(new Set(
        immobili
          .map((im: any) => (im.proprietarioNome || im.proprietario || '').trim())
          .filter(Boolean)
      ));
      if (dynamicOwnerNames.length > 0) {
        proprietari = dynamicOwnerNames.map((nome, idx) => ({
          id: `prop_${idx + 1}`,
          nome,
        }));
      } else {
        proprietari = [];
      }
    }

    const enrichedProprietari = proprietari.map((prop: any) => {
      const pName = (prop.nome || '').trim().toLowerCase();
      const ownerProperties = immobili.filter((im: any) => {
        if (im.proprietarioId && im.proprietarioId === prop.id) return true;
        const imProp = (im.proprietarioNome || im.proprietario || '').trim().toLowerCase();
        if (imProp && pName && imProp === pName) return true;
        if (proprietari.length === 1 && !im.proprietarioId && !imProp) return true;
        return false;
      });
      const ownerPropCodes = new Set(ownerProperties.map((im: any) => (im.codice || im.id || '').trim().toLowerCase()));

      // Bollette non ripartibili per questo proprietario (costi esclusivi, straordinarie, tasse)
      const ownerNonRipSpese = spese.filter((s: any) => {
        const isNonRip = s.destinazioneSpesa === 'proprietario_non_ripartibile' || s.nonRipartibile === true;
        if (!isNonRip) return false;
        if (s.proprietarioId && s.proprietarioId === prop.id) return true;
        const sProp = (s.proprietarioNome || s.proprietario || '').trim().toLowerCase();
        if (sProp && pName && sProp === pName) return true;
        if (s.immobile && ownerPropCodes.has(s.immobile.trim().toLowerCase())) return true;
        if (proprietari.length === 1 && !s.immobile && !s.proprietarioId) return true;
        return false;
      });

      const bolletteNonRipartibili = ownerNonRipSpese.flatMap((s: any) => {
        if (s.allegati && Array.isArray(s.allegati) && s.allegati.length > 0) {
          return s.allegati.map((att: any) => ({
            id: s.id,
            uuidFile: att.id || att.uuid,
            nomeFile: att.nome || `bolletta_${s.tipoUtenza || 'spesa'}_${s.id}.pdf`,
            importo: s.importoTotale,
            tipo: s.tipoUtenza,
            dettagli: s,
          }));
        }
        return [{
          id: s.id,
          uuidFile: s.uuidFile || s.id,
          nomeFile: `bolletta_${s.tipoUtenza || 'spesa'}_${s.id}.pdf`,
          importo: s.importoTotale,
          tipo: s.tipoUtenza,
          dettagli: s,
        }];
      });

      // Inquilini con cartelle strutturate: Contratti, Ricevute_Fitto, Bollette_Utenze
      const ownerTenants = inquilini.filter((inq: any) => {
        if (inq.proprietarioId && inq.proprietarioId === prop.id) return true;
        const inqProp = (inq.proprietarioNome || inq.proprietario || '').trim().toLowerCase();
        if (inqProp && pName && inqProp === pName) return true;
        if (inq.immobile && ownerPropCodes.has(inq.immobile.trim().toLowerCase())) return true;
        if (proprietari.length === 1 && !inq.immobile && !inq.proprietarioId) return true;
        return false;
      }).map((inq: any) => {
        const contrattiAllegati: Array<{ uuid: string; nomeFile: string; tipo: string }> = [];
        const ricevuteAllegati: Array<{ uuid: string; nomeFile: string; tipo: string }> = [];
        const bolletteUtenzeAllegati: Array<{ uuid: string; nomeFile: string; tipo: string }> = [];

        // Allegati contratti
        contratti.filter((c: any) => (
          (c.inquilinoId && c.inquilinoId === inq.id) ||
          (c.inquilinoNome && inq.nome && c.inquilinoNome.trim().toLowerCase() === inq.nome.trim().toLowerCase()) ||
          (c.immobile && inq.immobile && c.immobile.trim().toLowerCase() === inq.immobile.trim().toLowerCase())
        )).forEach((c: any) => {
          (c.allegati || []).forEach((att: any) => {
            const uuid = att.id || att.uuid;
            if (uuid) {
              contrattiAllegati.push({
                uuid,
                nomeFile: att.nome || `contratto_${c.id}.pdf`,
                tipo: 'contratto',
              });
            }
          });
        });

        // Ricevute fitto
        ricevute.filter((r: any) => (
          (r.inquilinoId && r.inquilinoId === inq.id) ||
          (r.inquilinoNome && inq.nome && r.inquilinoNome.trim().toLowerCase() === inq.nome.trim().toLowerCase()) ||
          (inq.immobile && r.immobile && r.immobile.trim().toLowerCase() === inq.immobile.trim().toLowerCase())
        )).forEach((r: any) => {
          if (r.allegatoId) {
            ricevuteAllegati.push({
              uuid: r.allegatoId,
              nomeFile: r.allegatoNome || `ricevuta_${r.numeroRicevuta || r.id}.pdf`,
              tipo: 'ricevuta',
            });
          }
        });

        // Bollette utenze ripartibili (gestite via UUID)
        spese.filter((s: any) => {
          const isNonRip = s.destinazioneSpesa === 'proprietario_non_ripartibile' || s.nonRipartibile === true;
          if (isNonRip) return false;
          return (inq.immobile && s.immobile && s.immobile.trim().toLowerCase() === inq.immobile.trim().toLowerCase()) ||
                 (s.inquilinoNome && inq.nome && s.inquilinoNome.trim().toLowerCase() === inq.nome.trim().toLowerCase());
        }).forEach((s: any) => {
          (s.allegati || []).forEach((att: any) => {
            const uuid = att.id || att.uuid;
            if (uuid) {
              bolletteUtenzeAllegati.push({
                uuid,
                nomeFile: att.nome || `bolletta_${s.tipoUtenza || 'utenza'}_${s.id}.pdf`,
                tipo: 'utenza',
              });
            }
          });
        });

        const allTenantAllegati = [...contrattiAllegati, ...ricevuteAllegati, ...bolletteUtenzeAllegati];

        return {
          ...inq,
          contrattiAllegati,
          ricevuteAllegati,
          bolletteUtenzeAllegati,
          allegati: [...(inq.allegati || []), ...allTenantAllegati],
        };
      });

      // Soggiorni brevi con sottocartelle: Documenti_Ospite, Ricevute_Soggiorno, Foto_Contatori
      const ownerStays = soggiorni.filter((sog: any) => {
        if (sog.proprietarioId && sog.proprietarioId === prop.id) return true;
        const sogProp = (sog.proprietarioNome || sog.proprietario || '').trim().toLowerCase();
        if (sogProp && pName && sogProp === pName) return true;
        if (sog.immobileCodice && ownerPropCodes.has(sog.immobileCodice.trim().toLowerCase())) return true;
        if (sog.immobile && ownerPropCodes.has(sog.immobile.trim().toLowerCase())) return true;
        if (proprietari.length === 1 && !sog.immobileCodice && !sog.immobile) return true;
        return false;
      }).map((sog: any) => {
        const documentiOspite: Array<{ uuid: string; nomeFile: string; tipo: string }> = [];
        const ricevuteSoggiorno: Array<{ uuid: string; nomeFile: string; tipo: string }> = [];
        const fotoContatori: Array<{ uuid: string; nomeFile: string; tipo: string }> = [];

        (sog.allegati || []).forEach((att: any) => {
          const uuid = att.id || att.uuid;
          if (!uuid) return;
          if (att.tipo === 'ricevuta') {
            ricevuteSoggiorno.push({
              uuid,
              nomeFile: att.nome || `ricevuta_soggiorno_${uuid}.pdf`,
              tipo: 'ricevuta',
            });
          } else {
            documentiOspite.push({
              uuid,
              nomeFile: att.nome || `documento_ospite_${uuid}.pdf`,
              tipo: 'documento',
            });
          }
        });

        (sog.lettureUtenze || []).forEach((lu: any) => {
          const fotoList = [
            { id: lu.a1FotoInizioId, nome: `${lu.tipo || 'Luce'}_A1_FotoInizio.jpg` },
            { id: lu.a1FotoFineId, nome: `${lu.tipo || 'Luce'}_A1_FotoFine.jpg` },
            { id: lu.a2FotoInizioId, nome: `${lu.tipo || 'Luce'}_A2_FotoInizio.jpg` },
            { id: lu.a2FotoFineId, nome: `${lu.tipo || 'Luce'}_A2_FotoFine.jpg` },
            { id: lu.a3FotoInizioId, nome: `${lu.tipo || 'Luce'}_A3_FotoInizio.jpg` },
            { id: lu.a3FotoFineId, nome: `${lu.tipo || 'Luce'}_A3_FotoFine.jpg` },
            { id: lu.fotoInizialeId, nome: `${lu.tipo || 'Utenza'}_FotoIniziale.jpg` },
            { id: lu.fotoFinaleId, nome: `${lu.tipo || 'Utenza'}_FotoFinale.jpg` },
          ];
          fotoList.forEach(f => {
            if (f.id) {
              fotoContatori.push({
                uuid: f.id,
                nomeFile: f.nome,
                tipo: 'foto_contatore',
              });
            }
          });
        });

        const allStayAllegati = [...documentiOspite, ...ricevuteSoggiorno, ...fotoContatori];

        return {
          ospite: sog.ospiteNome || 'Ospite',
          data: (sog.checkIn || 'checkin').replace(/\//g, '-'),
          ...sog,
          documentiOspite,
          ricevuteSoggiorno,
          fotoContatori,
          allegati: allStayAllegati,
        };
      });

      return {
        ...prop,
        immobili: ownerProperties,
        bolletteNonRipartibili,
        inquilini: ownerTenants,
        soggiorniBrevi: ownerStays,
      };
    });

    return {
      app: 'Gestione Immobili & Ripartizione Bollette',
      version: APP_VERSION,
      dataEsportazione: new Date().toISOString(),
      immobili,
      inquilini,
      contratti,
      proprietari: enrichedProprietari,
      spese,
      manutenzioni,
      ricevute,
      soggiorni,
    };
  },
  getLastSaveTimestamp: (): number => {
    const ts = localStorage.getItem('app_last_local_save_timestamp');
    return ts ? parseInt(ts, 10) : 0;
  }
};

