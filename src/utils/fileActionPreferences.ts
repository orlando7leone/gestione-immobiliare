/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type FileTypeCategory = 'pdf' | 'word' | 'excel' | 'image' | 'other';
export type FileOpenAction = 'share' | 'cloud' | 'native';

const PREF_PREFIX = 'app_pref_open_action_';

/**
 * Determina la categoria del file in base a estensione e tipo
 */
export function getFileTypeCategory(fileName: string = '', tipo?: string): FileTypeCategory {
  const lower = fileName.toLowerCase().trim();
  const lowerTipo = (tipo || '').toLowerCase();

  if (lowerTipo === 'pdf' || lower.endsWith('.pdf')) {
    return 'pdf';
  }
  if (lowerTipo === 'word' || lower.endsWith('.doc') || lower.endsWith('.docx')) {
    return 'word';
  }
  if (lowerTipo === 'excel' || lower.endsWith('.xls') || lower.endsWith('.xlsx') || lower.endsWith('.csv')) {
    return 'excel';
  }
  if (lowerTipo === 'image' || /\.(jpg|jpeg|png|webp|gif|heic|bmp|svg)$/i.test(lower)) {
    return 'image';
  }
  return 'other';
}

/**
 * Restituisce una descrizione leggibile della categoria di file
 */
export function getFileCategoryLabel(category: FileTypeCategory): string {
  switch (category) {
    case 'pdf':
      return 'PDF';
    case 'word':
      return 'Word (.docx/.doc)';
    case 'excel':
      return 'Excel (.xlsx/.xls)';
    case 'image':
      return 'Immagini e Foto';
    default:
      return 'Documenti';
  }
}

/**
 * Recupera l'azione memorizzata per la categoria specificata ('share' | 'cloud' | 'native' | null)
 */
export function getStoredFilePreference(category: FileTypeCategory): FileOpenAction | null {
  try {
    const val = localStorage.getItem(`${PREF_PREFIX}${category}`);
    if (val === 'share' || val === 'cloud' || val === 'native') {
      return val;
    }
  } catch (e) {
    console.warn(`[FilePreferences] Errore lettura preferenza per ${category}:`, e);
  }
  return null;
}

/**
 * Salva o aggiorna la preferenza dell'utente per una determinata categoria di file
 */
export function setStoredFilePreference(
  category: FileTypeCategory,
  action: FileOpenAction | null
): void {
  try {
    if (action) {
      localStorage.setItem(`${PREF_PREFIX}${category}`, action);
    } else {
      localStorage.removeItem(`${PREF_PREFIX}${category}`);
    }
  } catch (e) {
    console.warn(`[FilePreferences] Errore salvataggio preferenza per ${category}:`, e);
  }
}

/**
 * Rimuove la preferenza per una determinata categoria di file
 */
export function clearStoredFilePreference(category: FileTypeCategory): void {
  setStoredFilePreference(category, null);
}

/**
 * Restituisce tutte le preferenze attualmente memorizzate
 */
export function getAllStoredPreferences(): Record<FileTypeCategory, FileOpenAction | null> {
  return {
    pdf: getStoredFilePreference('pdf'),
    word: getStoredFilePreference('word'),
    excel: getStoredFilePreference('excel'),
    image: getStoredFilePreference('image'),
    other: getStoredFilePreference('other'),
  };
}
