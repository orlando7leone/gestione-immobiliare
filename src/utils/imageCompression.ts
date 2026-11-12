/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Utility per la compressione lato client delle immagini tramite HTML Canvas (anti-crash/anti-schermo nero)
 * e validazione/limite dimensione file (PDF max 2MB).
 */

export interface CompressedFileResult {
  nome: string;
  tipo: string;
  dimensione: number;
  dataUrl: string;
}

export const MAX_PDF_SIZE_BYTES = 2 * 1024 * 1024; // 2MB
export const MAX_IMAGE_DIMENSION = 1200; // max width/height in px
export const JPEG_QUALITY = 0.70; // 70% quality

/**
 * Ridimensiona e comprime un'immagine usando un Canvas HTML
 */
export async function compressImageToJpegDataUrl(
  fileOrBlob: File | Blob,
  maxDim = MAX_IMAGE_DIMENSION,
  quality = JPEG_QUALITY
): Promise<{ dataUrl: string; size: number }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Errore durante la lettura del file per la compressione.'));
    reader.onload = (e) => {
      const srcUrl = e.target?.result as string;
      const img = new Image();
      img.onerror = () => reject(new Error('Impossibile elaborare l\'immagine selezionata.'));
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ dataUrl: srcUrl, size: fileOrBlob.size });
          return;
        }

        // Sfondo bianco per JPEG (gestisce trasparenti PNG)
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        const base64Len = dataUrl.length - (dataUrl.indexOf(',') + 1);
        const estBytes = Math.round((base64Len * 3) / 4);
        resolve({ dataUrl, size: estBytes });
      };
      img.src = srcUrl;
    };
    reader.readAsDataURL(fileOrBlob);
  });
}

/**
 * Elabora qualsiasi file applicando compressione Canvas (immagini) o verifica limite 2MB (PDF/altri)
 */
export async function processFileWithCompression(
  file: File
): Promise<CompressedFileResult> {
  const isImage = file.type.startsWith('image/') || /\.(jpg|jpeg|png|webp|heic|bmp)$/i.test(file.name);
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);

  if (isPdf) {
    if (file.size > MAX_PDF_SIZE_BYTES) {
      throw new Error(`Il documento PDF "${file.name}" supera il limite consentito di 2MB (${(file.size / (1024 * 1024)).toFixed(1)} MB). Seleziona un file compresso o più leggero.`);
    }
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error(`Errore nella lettura del file PDF "${file.name}"`));
      reader.onload = () => {
        resolve({
          nome: file.name,
          tipo: 'application/pdf',
          dimensione: file.size,
          dataUrl: reader.result as string,
        });
      };
      reader.readAsDataURL(file);
    });
  }

  if (isImage) {
    try {
      const { dataUrl, size } = await compressImageToJpegDataUrl(file);
      const cleanName = file.name.replace(/\.[^/.]+$/, '') + '.jpg';
      return {
        nome: cleanName,
        tipo: 'image/jpeg',
        dimensione: size,
        dataUrl,
      };
    } catch {
      // Fallback sicuro
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error(`Errore nella lettura dell'immagine "${file.name}"`));
        reader.onload = () => {
          resolve({
            nome: file.name,
            tipo: file.type || 'image/jpeg',
            dimensione: file.size,
            dataUrl: reader.result as string,
          });
        };
        reader.readAsDataURL(file);
      });
    }
  }

  // Altro file generico
  if (file.size > MAX_PDF_SIZE_BYTES) {
    throw new Error(`Il file "${file.name}" supera il limite massimo consentito di 2MB.`);
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`Errore nella lettura del file "${file.name}"`));
    reader.onload = () => {
      resolve({
        nome: file.name,
        tipo: file.type || 'application/octet-stream',
        dimensione: file.size,
        dataUrl: reader.result as string,
      });
    };
    reader.readAsDataURL(file);
  });
}

export const MAX_DOC_SIZE_BYTES = 15 * 1024 * 1024; // 15MB

import { generateUUID } from './uuid';

/**
 * Converte un file in Blob (con compressione Canvas per le immagini) e lo memorizza direttamente in IndexedDB.
 * Restituisce i metadati da salvare nello stato dell'applicazione SENZA trattenere stringhe Base64 pesanti in RAM/LocalStorage.
 * Supporta Immagini (JPEG/PNG/WEBP), PDF (.pdf), Word (.doc/.docx) ed Excel (.xls/.xlsx).
 */
export async function processFileForIndexedDB(
  file: File,
  explicitId?: string
): Promise<{ id: string; nome: string; tipo: 'pdf' | 'image' | 'word' | 'excel' | string; dimensione: string; dataCaricamento: string; dataUrl?: string; url?: string }> {
  const id = explicitId || generateUUID();
  const { saveFileToIndexedDB } = await import('./indexedDBStorage');
  
  const isImage = file.type.startsWith('image/') || /\.(jpg|jpeg|png|webp|heic|bmp|gif)$/i.test(file.name);
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  const isWord = file.type === 'application/msword' || 
                 file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' || 
                 /\.(doc|docx)$/i.test(file.name);
  const isExcel = file.type === 'application/vnd.ms-excel' || 
                  file.type === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' || 
                  /\.(xls|xlsx|csv)$/i.test(file.name);

  let finalBlob: Blob = file;
  let finalName = file.name;
  let finalMime = file.type || 'application/octet-stream';
  let tipoCat: 'pdf' | 'image' | 'word' | 'excel' | string = 'file';

  if (isImage) {
    tipoCat = 'image';
    try {
      const { dataUrl } = await compressImageToJpegDataUrl(file);
      finalName = file.name.replace(/\.[^/.]+$/, '') + '.jpg';
      finalMime = 'image/jpeg';
      const parts = dataUrl.split(',');
      const binary = atob(parts[1]);
      const array = [];
      for (let i = 0; i < binary.length; i++) {
        array.push(binary.charCodeAt(i));
      }
      finalBlob = new Blob([new Uint8Array(array)], { type: 'image/jpeg' });
    } catch {
      finalBlob = file;
    }
  } else if (isPdf) {
    tipoCat = 'pdf';
    finalMime = 'application/pdf';
    if (file.size > MAX_DOC_SIZE_BYTES) {
      throw new Error(`Il documento PDF "${file.name}" supera il limite consentito di 15MB.`);
    }
  } else if (isWord) {
    tipoCat = 'word';
    finalMime = file.type || 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    if (file.size > MAX_DOC_SIZE_BYTES) {
      throw new Error(`Il file Word "${file.name}" supera il limite consentito di 15MB.`);
    }
  } else if (isExcel) {
    tipoCat = 'excel';
    finalMime = file.type || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    if (file.size > MAX_DOC_SIZE_BYTES) {
      throw new Error(`Il file Excel "${file.name}" supera il limite consentito di 15MB.`);
    }
  } else {
    tipoCat = 'file';
    if (file.size > MAX_DOC_SIZE_BYTES) {
      throw new Error(`Il file "${file.name}" supera il limite consentito di 15MB.`);
    }
  }

  const formatSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const dataUrl = await new Promise<string>((resolve) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result as string);
    reader.readAsDataURL(finalBlob);
  });

  const objectUrl = typeof window !== 'undefined' && window.URL ? URL.createObjectURL(finalBlob) : undefined;

  // Salva il file come oggetto binario isolato in IndexedDB (db_immobili_files)
  try {
    const { cacheAttachmentDataUrl } = await import('./attachmentIntegrity');
    cacheAttachmentDataUrl(id, dataUrl);
    await saveFileToIndexedDB(id, finalName, finalMime, finalBlob, dataUrl);
  } catch (err) {
    console.warn(`[processFileForIndexedDB] Salvataggio in IndexedDB per "${id}" (${finalName}) non riuscito:`, err);
  }

  return {
    id,
    nome: finalName,
    tipo: tipoCat,
    dimensione: formatSize(finalBlob.size),
    dataCaricamento: new Date().toLocaleDateString('it-IT'),
    dataUrl,
    url: objectUrl,
  };
}

