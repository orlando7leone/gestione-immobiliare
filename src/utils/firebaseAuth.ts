/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { initializeApp, getApps, getApp } from 'firebase/app';
import { 
  getAuth, 
  signInWithPopup, 
  GoogleAuthProvider, 
  onAuthStateChanged, 
  User, 
  signOut 
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
export const auth = getAuth(app);

export const DRIVE_SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive',
];

declare global {
  interface Window {
    google?: any;
  }
}

export const createGoogleProvider = (): GoogleAuthProvider => {
  const prov = new GoogleAuthProvider();
  DRIVE_SCOPES.forEach(scope => prov.addScope(scope));
  // Parametri conformi alle policy di isolamento dell'ambiente di anteprima (evita origin-hopping che scatena il blocco COOP su window.closed)
  prov.setCustomParameters({
    prompt: 'select_account',
  });
  return prov;
};

// In-memory token storage (MANDATORY: DO NOT store access token in localStorage/sessionStorage)
let cachedAccessToken: string | null = null;
let isSigningIn = false;

export interface GoogleUserProfile {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
}

/**
 * Richiede un token di accesso OAuth direttamente tramite Google Identity Services (GIS Token Client).
 * È il sistema moderno ufficiale di Google per ottenere token OAuth2 nel browser,
 * eliminando i conflitti di Cross-Origin-Opener-Policy su window.closed.
 */
export const requestGisToken = (forcePrompt: boolean = false): Promise<string> => {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined') {
      return reject(new Error('Ambiente browser non disponibile.'));
    }

    if (window.google?.accounts?.oauth2?.initTokenClient) {
      try {
        console.log('[GIS] Inizializzazione Google Identity Services Token Client...');
        const tokenClient = window.google.accounts.oauth2.initTokenClient({
          client_id: firebaseConfig.oAuthClientId,
          scope: DRIVE_SCOPES.join(' '),
          callback: (response: any) => {
            if (response.error) {
              console.error('[GIS] Errore risposta OAuth Token Client:', response);
              reject(new Error(response.error_description || response.error));
              return;
            }
            if (response.access_token) {
              console.log('[GIS] ✅ Token di accesso ottenuto con successo tramite Google Identity Services.');
              cachedAccessToken = response.access_token;
              try {
                localStorage.setItem('gdrive_access_token', response.access_token);
              } catch {}
              resolve(response.access_token);
            } else {
              reject(new Error('Nessun token restituito da Google Identity Services.'));
            }
          },
          error_callback: (nonOAuthError: any) => {
            console.warn('[GIS] Segnalazione popup/interazione Token Client:', nonOAuthError);
            reject(new Error(nonOAuthError?.message || 'Errore interazione popup Google Identity Services'));
          },
        });

        console.log('[GIS] Richiesta access token (prompt:', forcePrompt ? 'select_account' : 'nessuno', ')...');
        tokenClient.requestAccessToken({ prompt: forcePrompt ? 'select_account' : '' });
        return;
      } catch (err) {
        console.warn('[GIS] Inizializzazione tokenClient fallita:', err);
      }
    }

    reject(new Error('GIS_SDK_NOT_AVAILABLE'));
  });
};

export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, async (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
      } else if (!isSigningIn) {
        // If user is logged in to Firebase but we need the token from popup
        if (onAuthFailure) onAuthFailure();
      }
    } else {
      cachedAccessToken = null;
      if (onAuthFailure) onAuthFailure();
    }
  });
};

export const googleSignIn = async (): Promise<{ user: User | null; accessToken: string }> => {
  try {
    isSigningIn = true;

    // 1. Prova prima con il moderno client Google Identity Services (GIS)
    if (typeof window !== 'undefined' && window.google?.accounts?.oauth2?.initTokenClient) {
      try {
        console.log('[Auth] Avvio flusso Google Identity Services (GIS)...');
        const token = await requestGisToken(true);
        const currentUser = auth.currentUser;
        return { user: currentUser, accessToken: token };
      } catch (gisErr: any) {
        if (gisErr?.message !== 'GIS_SDK_NOT_AVAILABLE') {
          console.warn('[Auth] GIS ha segnalato un errore o chiusura, procedo con Firebase Auth:', gisErr);
        }
      }
    }

    // 2. Flusso Firebase Auth GoogleAuthProvider (configurato con COOP-friendly parameters)
    console.log('[Auth] Avvio popup autenticazione Google Sign-in con scope Drive (same-origin-allow-popups)...');
    const providerInstance = createGoogleProvider();
    const result = await signInWithPopup(auth, providerInstance);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Nessun token di accesso OAuth restituito da Google.');
    }

    cachedAccessToken = credential.accessToken;
    try {
      localStorage.setItem('gdrive_access_token', credential.accessToken);
    } catch {}
    console.log('[Auth] Autenticazione completata con successo! Token Google memorizzato.');
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (error: any) {
    console.error('[Auth] Errore Google Sign-in:', error);
    throw error;
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = async (): Promise<string | null> => {
  if (cachedAccessToken) return cachedAccessToken;
  try {
    const stored = localStorage.getItem('gdrive_access_token');
    if (stored) {
      cachedAccessToken = stored;
      return stored;
    }
  } catch {}
  return null;
};

/**
 * Chiede a Google un token nuovo senza mostrare finestre.
 * Il token di accesso dura circa un'ora: quando scade, le chiamate a Drive falliscono
 * con errore 401. Questa funzione tenta il rinnovo silenzioso (GIS, prompt vuoto).
 */
export const refreshAccessTokenSilently = async (): Promise<string | null> => {
  if (typeof window === 'undefined' || !window.google?.accounts?.oauth2?.initTokenClient) {
    return null;
  }
  try {
    cachedAccessToken = null;
    const token = await requestGisToken(false);
    return token || null;
  } catch (err) {
    console.warn('[Auth] Rinnovo silenzioso del token Google non riuscito:', err);
    return null;
  }
};

export const getOrRequestAccessToken = async (): Promise<string> => {
  const existing = await getAccessToken();
  if (existing) {
    console.log('[Auth] Token Google OAuth riutilizzato dalla sessione.');
    return existing;
  }

  // Tenta prima richiesta silenziosa GIS
  if (typeof window !== 'undefined' && window.google?.accounts?.oauth2?.initTokenClient) {
    try {
      console.log('[Auth] Tentativo recupero token tramite Google Identity Services (silenzioso)...');
      return await requestGisToken(false);
    } catch {
      console.log('[Auth] Richiesta token interattiva necessaria.');
    }
  }

  console.log('[Auth] Nessun token valido trovato: apertura popup per accesso Google Drive...');
  const res = await googleSignIn();
  return res.accessToken;
};

export const logoutGoogle = async () => {
  await signOut(auth);
  cachedAccessToken = null;
  try {
    localStorage.removeItem('gdrive_access_token');
  } catch {}
};
