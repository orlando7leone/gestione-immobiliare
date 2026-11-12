/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type AttachmentActionType = 'preview' | 'download';
export type AttachmentCategory = 'pdf' | 'image' | 'word' | 'excel' | 'other';

export interface StoredAttachmentPreferences {
  global?: AttachmentActionType;
  byCategory?: Partial<Record<AttachmentCategory, AttachmentActionType>>;
  lastUpdated?: string;
}

const STORAGE_KEY = 'app_attachment_action_preferences';

/**
 * Rileva la categoria del file dal nome o dal mimeType
 */
export function detectAttachmentCategory(fileName?: string, mimeType?: string): AttachmentCategory {
  const name = (fileName || '').toLowerCase();
  const mime = (mimeType || '').toLowerCase();

  if (mime.includes('pdf') || name.endsWith('.pdf')) {
    return 'pdf';
  }
  if (
    mime.startsWith('image/') ||
    /\.(jpg|jpeg|png|webp|heic|bmp|gif|svg)$/i.test(name)
  ) {
    return 'image';
  }
  if (
    mime.includes('word') ||
    mime.includes('document') ||
    /\.(doc|docx)$/i.test(name)
  ) {
    return 'word';
  }
  if (
    mime.includes('sheet') ||
    mime.includes('excel') ||
    mime.includes('csv') ||
    /\.(xls|xlsx|csv)$/i.test(name)
  ) {
    return 'excel';
  }
  return 'other';
}

/**
 * Nome leggibile in italiano per la categoria
 */
export function getCategoryLabel(category: AttachmentCategory): string {
  switch (category) {
    case 'pdf':
      return 'PDF';
    case 'image':
      return 'Immagini e Foto';
    case 'word':
      return 'Documenti Word';
    case 'excel':
      return 'Fogli Excel';
    default:
      return 'Altri File';
  }
}

/**
 * Recupera l'oggetto preferenze salvato in localStorage
 */
export function getStoredPreferences(): StoredAttachmentPreferences {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

/**
 * Verifica se l'utente ha salvato una preferenza (per la categoria o globale)
 */
export function getSavedAttachmentAction(category: AttachmentCategory): AttachmentActionType | null {
  const prefs = getStoredPreferences();
  if (prefs.byCategory && prefs.byCategory[category]) {
    return prefs.byCategory[category]!;
  }
  if (prefs.global) {
    return prefs.global;
  }
  return null;
}

/**
 * Salva la preferenza dell'utente (per categoria o globale per tutti i tipi)
 */
export function saveAttachmentAction(
  action: AttachmentActionType,
  category: AttachmentCategory,
  applyToAllTypes = false
): void {
  try {
    const prefs = getStoredPreferences();
    if (applyToAllTypes) {
      prefs.global = action;
    } else {
      if (!prefs.byCategory) prefs.byCategory = {};
      prefs.byCategory[category] = action;
    }
    prefs.lastUpdated = new Date().toISOString();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch (err) {
    console.warn('[AttachmentPreferences] Errore salvataggio:', err);
  }
}

/**
 * Cancella le preferenze salvate in localStorage
 */
export function resetAttachmentPreferences(): boolean {
  try {
    localStorage.removeItem(STORAGE_KEY);
    return true;
  } catch (err) {
    console.warn('[AttachmentPreferences] Errore reset:', err);
    return false;
  }
}

/**
 * Ritorna true se ci sono preferenze memorizzate
 */
export function hasSavedAttachmentPreferences(): boolean {
  const prefs = getStoredPreferences();
  return Boolean(prefs.global || (prefs.byCategory && Object.keys(prefs.byCategory).length > 0));
}
