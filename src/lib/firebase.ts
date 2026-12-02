import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type Auth } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const PRODUCTION_STORE_ORIGIN = 'https://affordable-wears.vercel.app';
export const PRODUCTION_STORE_HOST = 'affordable-wears.vercel.app';

export function isTemporaryVercelPreviewHost(hostname: string): boolean {
  const normalized = hostname.trim().toLowerCase();
  return (
    Boolean(normalized) &&
    normalized !== PRODUCTION_STORE_HOST &&
    normalized.endsWith('.vercel.app')
  );
}

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let googleAuthProvider: GoogleAuthProvider | null = null;

try {
  if (firebaseConfig && firebaseConfig.apiKey && firebaseConfig.projectId) {
    const existingApp = getApps().find(
      (candidate) => candidate.name === '[DEFAULT]'
    );
    if (
      existingApp &&
      existingApp.options.projectId === firebaseConfig.projectId
    ) {
      app = existingApp;
    } else if (!existingApp) {
      app = initializeApp(firebaseConfig);
    } else {
      app = getApp();
    }

    auth = getAuth(app);
    googleAuthProvider = new GoogleAuthProvider();
    googleAuthProvider.addScope('email');
    googleAuthProvider.addScope('profile');
    googleAuthProvider.setCustomParameters({ prompt: 'select_account' });
  }
} catch {
  app = null;
  auth = null;
  googleAuthProvider = null;
}

export const isFirebaseConfigured = Boolean(auth && googleAuthProvider);
export { app, auth, googleAuthProvider, firebaseConfig };
