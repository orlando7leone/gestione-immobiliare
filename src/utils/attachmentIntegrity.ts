/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ContrattoAllegato } from '../types';
import { getFileBlobFromIndexedDB, saveFileToIndexedDB, dataURItoBlobSafe } from './indexedDBStorage';

/**
 * Cache in memoria per le stringhe Base64 (dataUrl) degli allegati.
 * Mantiene integri i dati binari anche in caso di ricaricamento o serializzazioni parziali.
 */
const memoryDataUrlCache = new Map<string, string>();

/**
 * Registra o aggiorna un dataUrl nella cache in memoria
 */
export function cacheAttachmentDataUrl(idOrFileId: string | undefined, dataUrl: string | undefined): void {
  if (!idOrFileId || !dataUrl) return;
  if (typeof dataUrl === 'string' && dataUrl.startsWith('data:') && dataUrl.length > 50) {
    memoryDataUrlCache.set(idOrFileId, dataUrl);
  }
}

/**
 * Recupera un dataUrl dalla cache in memoria
 */
export function getCachedAttachmentDataUrl(idOrFileId: string | undefined): string | undefined {
  if (!idOrFileId) return undefined;
  return memoryDataUrlCache.get(idOrFileId);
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
 * Verifica l'integrità di un allegato e ne ripristina la stringa Base64 dataUrl se mancante,
 * interrogando la cache in memoria e IndexedDB.
 */
export async function rehydrateAttachment(att: ContrattoAllegato): Promise<ContrattoAllegato> {
  if (!att) return att;
  const id = att.id || att.fileId || (att as any).uuid;
  console.log(`[AttachmentIntegrity:REHYDRATE] START -> ID: "${id}", Nome: "${att.nome}", hasDataUrl: ${Boolean(att.dataUrl && att.dataUrl.length > 50)}`);

  // 1. Se già provvisto di dataUrl valido, memorizza in cache e restituisci
  if (att.dataUrl && typeof att.dataUrl === 'string' && att.dataUrl.startsWith('data:') && att.dataUrl.length > 50) {
    if (id) memoryDataUrlCache.set(id, att.dataUrl);
    if (att.fileId) memoryDataUrlCache.set(att.fileId, att.dataUrl);
    console.log(`[AttachmentIntegrity:REHYDRATE] ID "${id}" ha già dataUrl valido (${att.dataUrl.length} car.). Salvato in memory cache.`);
    return att;
  }

  // 2. Controllo cache rapida in memoria
  const cachedFromMemory = (id ? memoryDataUrlCache.get(id) : undefined) || (att.fileId ? memoryDataUrlCache.get(att.fileId) : undefined);
  if (cachedFromMemory && cachedFromMemory.startsWith('data:')) {
    console.log(`[AttachmentIntegrity:REHYDRATE] ID "${id}" recuperato con successo da MEMORY CACHE.`);
    return { ...att, dataUrl: cachedFromMemory };
  }

  // 3. Ricerca profonda in IndexedDB (Blob binario o dataUrl)
  if (id) {
    try {
      const blob = await getFileBlobFromIndexedDB(id, att.nome, att.driveId || att.fileId);
      if (blob && blob.size > 0) {
        const generatedDataUrl = await blobToDataURL(blob);
        if (generatedDataUrl && generatedDataUrl.startsWith('data:')) {
          memoryDataUrlCache.set(id, generatedDataUrl);
          if (att.fileId) memoryDataUrlCache.set(att.fileId, generatedDataUrl);
          console.log(`[AttachmentIntegrity:REHYDRATE] ID "${id}" ("${att.nome}") recuperato con successo da INDEXEDDB (${blob.size} bytes).`);
          return {
            ...att,
            dataUrl: generatedDataUrl,
            dimensione: att.dimensione || `${Math.round(blob.size / 1024)} KB`,
            tipo: att.tipo || (blob.type.includes('pdf') ? 'pdf' : blob.type.startsWith('image/') ? 'image' : 'file'),
          };
        }
      }
    } catch (e) {
      console.error(`[AttachmentIntegrity:REHYDRATE] Errore recupero IndexedDB per ID ${id}:`, e);
    }
  }

  console.warn(`[AttachmentIntegrity:REHYDRATE] Impossibile reidratare dataUrl per ID "${id}" ("${att.nome}").`);
  return att;
}

/**
 * Controllo di Integrità Pre-Salvataggio e Preservazione Base64:
 * Traccia passo-passo cosa succede all'oggetto allegato (fileData, blob, id)
 */
export async function validateAndPreserveAttachments(
  newAllegati?: ContrattoAllegato[],
  existingAllegati?: ContrattoAllegato[]
): Promise<ContrattoAllegato[]> {
  console.log('[AttachmentIntegrity:VALIDATE] START', {
    newAllegatiCount: newAllegati?.length,
    newAllegati: newAllegati?.map(a => ({ id: a?.id, fileId: a?.fileId, nome: a?.nome, hasDataUrl: Boolean(a?.dataUrl && a?.dataUrl.length > 50) })),
    existingAllegatiCount: existingAllegati?.length,
    existingAllegati: existingAllegati?.map(a => ({ id: a?.id, fileId: a?.fileId, nome: a?.nome, hasDataUrl: Boolean(a?.dataUrl && a?.dataUrl.length > 50) })),
  });

  // Se la nuova lista non è stata fornita (undefined), preserva la lista precedente
  if (newAllegati === undefined) {
    if (existingAllegati && existingAllegati.length > 0) {
      console.log('[AttachmentIntegrity:VALIDATE] newAllegati è undefined: preservo existingAllegati');
      return Promise.all(existingAllegati.map(rehydrateAttachment));
    }
    return [];
  }

  // Se l'utente ha svuotato gli allegati nel form (array vuoto []), rispetta la cancellazione
  if (newAllegati.length === 0) {
    console.log('[AttachmentIntegrity:VALIDATE] newAllegati è vuoto []: confermata cancellazione allegati.');
    return [];
  }

  // Mappa di lookup degli allegati preesistenti
  const existingMap = new Map<string, ContrattoAllegato>();
  if (existingAllegati && Array.isArray(existingAllegati)) {
    existingAllegati.forEach(ea => {
      if (ea.id) existingMap.set(ea.id, ea);
      if (ea.fileId) existingMap.set(ea.fileId, ea);
      if (ea.nome) existingMap.set(ea.nome.toLowerCase().trim(), ea);
    });
  }

  const result: ContrattoAllegato[] = [];

  for (const att of newAllegati) {
    if (!att) continue;
    const id = att.id || att.fileId;
    const prevMatch: ContrattoAllegato | undefined = 
      (id ? existingMap.get(id) : undefined) || 
      (att.nome ? existingMap.get(att.nome.toLowerCase().trim()) : undefined);

    let finalDataUrl = att.dataUrl;

    // Se l'allegato nel form ha perso dataUrl ma quello precedente lo conteneva:
    const isCurrentValid = typeof finalDataUrl === 'string' && finalDataUrl.startsWith('data:') && finalDataUrl.length > 50;
    if (!isCurrentValid && prevMatch?.dataUrl && prevMatch.dataUrl.startsWith('data:')) {
      finalDataUrl = prevMatch.dataUrl;
      console.log(`[AttachmentIntegrity:VALIDATE] Ripristinato dataUrl pre-esistente per allegato "${att.nome}".`);
    }

    const assignedId = att.id || prevMatch?.id || `all-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const assignedFileId = att.fileId || assignedId || prevMatch?.fileId || prevMatch?.id;

    let preserved: ContrattoAllegato = {
      ...att,
      id: assignedId,
      fileId: assignedFileId,
      nome: att.nome || prevMatch?.nome || 'allegato',
      tipo: att.tipo || prevMatch?.tipo || 'file',
      dimensione: att.dimensione || prevMatch?.dimensione || 'N/D',
      dataCaricamento: att.dataCaricamento || prevMatch?.dataCaricamento || new Date().toLocaleDateString('it-IT'),
      dataUrl: finalDataUrl,
    };

    // Reidrata da memoria o IndexedDB se ancora privo di dataUrl
    preserved = await rehydrateAttachment(preserved);

    // Se abbiamo una stringa Base64 valida, sincronizza in IndexedDB e in memoria sotto tutte le chiavi
    if (preserved.dataUrl && preserved.dataUrl.startsWith('data:')) {
      cacheAttachmentDataUrl(preserved.id, preserved.dataUrl);
      if (preserved.fileId) cacheAttachmentDataUrl(preserved.fileId, preserved.dataUrl);

      try {
        const blob = dataURItoBlobSafe(preserved.dataUrl);
        if (blob && blob.size > 0) {
          console.log(`[AttachmentIntegrity:VALIDATE] Scrittura Blob su IndexedDB per ID "${preserved.id}" (${blob.size} bytes)...`);
          await saveFileToIndexedDB(preserved.id, preserved.nome, preserved.tipo, blob, preserved.dataUrl);
          if (preserved.fileId && preserved.fileId !== preserved.id) {
            await saveFileToIndexedDB(preserved.fileId, preserved.nome, preserved.tipo, blob, preserved.dataUrl);
          }
          console.log(`[AttachmentIntegrity:VALIDATE] Scrittura completata per "${preserved.id}".`);
        }
      } catch (err) {
        console.error(`[AttachmentIntegrity:VALIDATE] Salvataggio preventivo fallito per ${preserved.id}:`, err);
      }
    }

    // STRIP RIGOROSO DI BASE64/DATAURL DALLO STATO E DA LOCALSTORAGE (v5.63):
    // Come da architettura blindata: LocalStorage e State globale contengono SOLO i metadati testuali e l'ID di collegamento (fileId).
    // I file binari (Blob e DataUrl) risiedono ESCLUSIVAMENTE all'interno di IndexedDB.
    const lightweightAttachment: ContrattoAllegato = {
      id: preserved.id,
      fileId: preserved.fileId,
      nome: preserved.nome,
      tipo: preserved.tipo,
      dimensione: preserved.dimensione,
      dataCaricamento: preserved.dataCaricamento,
      syncStatus: 'synced',
    };

    result.push(lightweightAttachment);
  }

  console.log('[AttachmentIntegrity:VALIDATE] END -> Allegati validati e alleggeriti finali:', result.length);
  return result;
}

/**
 * Reidrata in blocco tutti gli allegati di una collezione (contratti, spese, soggiorni, etc.)
 */
export async function rehydrateCollectionAttachments<T extends { allegati?: ContrattoAllegato[] }>(
  items: T[]
): Promise<T[]> {
  if (!items || !Array.isArray(items)) return items;

  const updated: T[] = [];
  for (const item of items) {
    if (!item.allegati || item.allegati.length === 0) {
      updated.push(item);
      continue;
    }

    const rehydratedAllegati = await Promise.all(item.allegati.map(rehydrateAttachment));
    updated.push({
      ...item,
      allegati: rehydratedAllegati,
    });
  }

  return updated;
}

/**
 * Sanitizza rigorosamente qualsiasi entità o collezione prima della scrittura nello State React o nel LocalStorage:
 * Rimuove ed azzera ricorsivamente qualsiasi stringa Base64, dataUrl, Blob, fileData o fotoUrl Base64.
 * Garantisce che nel LocalStorage e nello state risiedano ESCLUSIVAMENTE metadati testuali leggeri (<100KB),
 * mentre tutti i dati binari risiedono al 100% in IndexedDB.
 */
export function sanitizeEntityDeep<T>(obj: T): T {
  if (obj === null || obj === undefined) return obj;
  if (typeof obj === 'string') {
    if (obj.startsWith('data:') && obj.length > 50) return undefined as any;
    return obj;
  }
  if (typeof obj !== 'object') return obj;

  if (Array.isArray(obj)) {
    return (obj as any[]).map(item => sanitizeEntityDeep(item)) as any;
  }

  const cleaned: any = {};
  for (const [key, value] of Object.entries(obj)) {
    // Rimuovi proprietà binarie pesanti
    if (key === 'dataUrl' || key === 'fileData' || key === 'blob' || key === 'base64' || key === 'content' || key === 'fileContent' || key === 'buffer') {
      continue;
    }
    // Rimuovi fotoUrl se Base64 (la foto è già registrata in IndexedDB sotto fotoId)
    if (key === 'fotoUrl' && typeof value === 'string' && (value.startsWith('data:') || value.length > 200)) {
      continue;
    }
    // Rimuovi qualsiasi stringa base64 o dataUrl residua
    if (typeof value === 'string') {
      if (value.startsWith('data:') && value.length > 50) continue;
      if (value.length > 500 && /^[A-Za-z0-9+/=]+$/.test(value.slice(0, 100))) continue;
    }
    // Ricorsione per oggetti nidificati (es. allegati, lettureFasce, etc.)
    if (typeof value === 'object' && value !== null) {
      cleaned[key] = sanitizeEntityDeep(value);
    } else {
      cleaned[key] = value;
    }
  }
  return cleaned as T;
}
