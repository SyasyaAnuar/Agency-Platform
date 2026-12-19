import { FirebaseError, initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  getAuth,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  setPersistence,
} from 'firebase/auth';
import {
  doc,
  Firestore,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.compose',
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/tasks',
] as const;

const app = initializeApp(firebaseConfig);
const cfg = firebaseConfig as typeof firebaseConfig & { firestoreDatabaseId?: string };
export const firestoreDatabaseId =
  cfg.firestoreDatabaseId || 'ai-studio-wayline-047ba7ca-4815-4b22-9635-cbb34a8620d5';

function createFirestoreClient(): Firestore {
  try {
    // Force long-polling transport so sandboxed iframe/proxy previews do not drop
    // initial WebChannel streaming handshakes with [code=unavailable].
    return initializeFirestore(
      app,
      {
        experimentalForceLongPolling: true,
      },
      firestoreDatabaseId
    );
  } catch {
    return getFirestore(app, firestoreDatabaseId);
  }
}

export const db: Firestore = createFirestoreClient();
export const auth = getAuth(app);
export const firebaseProjectId = firebaseConfig.projectId;

// Basic Firebase Auth provider for ANY Google account (owner, admin, or staff) — no restricted Workspace scopes
export const basicGoogleProvider = new GoogleAuthProvider();
basicGoogleProvider.setCustomParameters({
  prompt: 'select_account',
});

// Extended Google Workspace OAuth provider (Gmail, Calendar, Drive, Sheets, Tasks) used ONLY when explicitly connecting Pejabat Workspace
export const workspaceGoogleProvider = new GoogleAuthProvider();
WORKSPACE_SCOPES.forEach((scope) => {
  workspaceGoogleProvider.addScope(scope);
});
workspaceGoogleProvider.setCustomParameters({
  prompt: 'select_account',
});

export const googleProvider = basicGoogleProvider;

export async function ensureAuthPersistence(): Promise<void> {
  try {
    await setPersistence(auth, indexedDBLocalPersistence);
  } catch {
    try {
      await setPersistence(auth, browserLocalPersistence);
    } catch {
      try {
        await setPersistence(auth, browserSessionPersistence);
      } catch {
        // Fallback to default in-memory persistence if browser blocks all storage
      }
    }
  }
}

// Google Workspace OAuth access token is intentionally kept in memory ONLY (never localStorage/sessionStorage).
let cachedWorkspaceToken: string | null = null;

export function getWorkspaceToken(): string | null {
  return cachedWorkspaceToken;
}

export function setWorkspaceToken(token: string | null): void {
  cachedWorkspaceToken = token;
}

export function isFirestoreUnavailableError(error: unknown): boolean {
  if (error instanceof FirebaseError) {
    if (error.code === 'unavailable' || error.code === 'aborted') {
      return true;
    }
  }
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return (
    msg.includes('client is offline') ||
    msg.includes('could not reach cloud firestore') ||
    msg.includes('code=unavailable') ||
    msg.includes('failed to get document because the client is offline')
  );
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return;
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
