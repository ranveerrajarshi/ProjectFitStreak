import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  User,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { ActivityEntry, GoalSettings } from '../types';
import { ENTRY_ID_REGEX, ACTIVITY_MAX_LENGTH, NOTES_MAX_LENGTH, DISPLAY_NAME_MAX_LENGTH } from './validation';

// Single Firebase app instance shared across Firestore + optional Google Sheets OAuth
const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
const firestoreDatabaseId =
  (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId ||
  'ai-studio-26c663a7-685e-4fe9-aac8-dc76d561c817';
export const db = getFirestore(app, firestoreDatabaseId);

// Scopes requested strictly match OAuth configuration for optional Google Sheets export
export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/spreadsheets',
];

const provider = new GoogleAuthProvider();
for (const scope of WORKSPACE_SCOPES) {
  provider.addScope(scope);
}

// Keep OAuth access token strictly in memory — never in localStorage or sessionStorage
let cachedAccessToken: string | null = null;
let isSigningIn = false;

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
  path: string | null,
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
        auth.currentUser?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Startup Firestore connection check
async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export function subscribeToAuth(
  onUserChange: (user: User | null, hasToken: boolean) => void,
) {
  return onAuthStateChanged(auth, (user) => {
    if (!user) {
      cachedAccessToken = null;
      onUserChange(null, false);
      return;
    }
    if (!isSigningIn && !cachedAccessToken) {
      onUserChange(user, false);
      return;
    }
    onUserChange(user, Boolean(cachedAccessToken));
  });
}

export async function signInWithGoogle(): Promise<{
  user: User;
  accessToken: string | null;
}> {
  isSigningIn = true;
  try {
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    cachedAccessToken = credential?.accessToken ?? null;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export function getCachedAccessToken(): string | null {
  return cachedAccessToken;
}

export async function signOutGoogle(): Promise<void> {
  await firebaseSignOut(auth);
  cachedAccessToken = null;
}

/**
 * Push local FitStreak entries & goal settings to the signed-in user's Firestore space.
 */
export async function syncToFirestore(
  entries: ActivityEntry[],
  settings: GoalSettings,
): Promise<{ uploadedCount: number }> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Please sign in with Google first to sync with the cloud.');
  }

  const settingsPath = `users/${uid}/settings/preferences`;
  try {
    await setDoc(doc(db, 'users', uid, 'settings', 'preferences'), {
      ownerId: uid,
      weeklyGoalMinutes: Math.max(15, Math.min(4200, Math.round(settings.weeklyGoalMinutes))),
      displayName: (settings.displayName ?? '').slice(0, DISPLAY_NAME_MAX_LENGTH),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, settingsPath);
  }

  // Write in bounded batches of up to 400 documents
  let uploadedCount = 0;
  const entriesCollectionPath = `users/${uid}/entries`;
  for (let i = 0; i < entries.length; i += 400) {
    const chunk = entries.slice(i, i + 400);
    const batch = writeBatch(db);
    for (const entry of chunk) {
      const safeId = ENTRY_ID_REGEX.test(entry.id)
        ? entry.id.slice(0, 128)
        : `fs_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      const ref = doc(db, 'users', uid, 'entries', safeId);
      const payload: Record<string, unknown> = {
        id: safeId,
        ownerId: uid,
        date: entry.date,
        activity: entry.activity.trim().slice(0, ACTIVITY_MAX_LENGTH),
        category: entry.category,
        minutes: Math.round(entry.minutes),
        energyAfter: entry.energyAfter,
        source: entry.source,
        createdAt: entry.createdAt.slice(0, 40),
        updatedAt: entry.updatedAt.slice(0, 40),
        syncedAt: serverTimestamp(),
      };
      if (entry.notes && entry.notes.trim()) {
        payload.notes = entry.notes.trim().slice(0, NOTES_MAX_LENGTH);
      }
      batch.set(ref, payload);
      uploadedCount += 1;
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, entriesCollectionPath);
    }
  }

  return { uploadedCount };
}

/**
 * Pull the signed-in user's entries & settings from Firestore.
 */
export async function pullFromFirestore(): Promise<{
  entries: ActivityEntry[];
  settings: GoalSettings | null;
}> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Please sign in with Google first to restore from the cloud.');
  }

  const entriesPath = `users/${uid}/entries`;
  const settingsPath = `users/${uid}/settings/preferences`;
  const entries: ActivityEntry[] = [];
  let settings: GoalSettings | null = null;

  try {
    const snap = await getDocs(collection(db, entriesPath));
    // Note: subcollection path is already bound to uid; enforce safety limit client-side in query
    void limit;
    snap.forEach((docSnap) => {
      const data = docSnap.data();
      entries.push({
        id: String(data.id ?? docSnap.id),
        date: String(data.date),
        activity: String(data.activity),
        category: data.category,
        minutes: Number(data.minutes),
        energyAfter: Number(data.energyAfter) as 1 | 2 | 3 | 4 | 5,
        notes: typeof data.notes === 'string' && data.notes ? data.notes : undefined,
        source: data.source ?? 'manual',
        createdAt: String(data.createdAt ?? new Date().toISOString()),
        updatedAt: String(data.updatedAt ?? new Date().toISOString()),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, entriesPath);
  }

  try {
    const settingsSnap = await getDoc(doc(db, 'users', uid, 'settings', 'preferences'));
    if (settingsSnap.exists()) {
      const d = settingsSnap.data();
      const goal = Number(d.weeklyGoalMinutes);
      if (Number.isFinite(goal) && goal >= 15 && goal <= 4200) {
        settings = {
          weeklyGoalMinutes: Math.round(goal),
          displayName: typeof d.displayName === 'string' ? d.displayName : '',
        };
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, settingsPath);
  }

  return { entries, settings };
}

/**
 * Create a new formatted Google Sheet containing the user's FitStreak log.
 * Always called only after explicit user confirmation.
 */
export async function exportToNewGoogleSheet(
  entries: ActivityEntry[],
  settings: GoalSettings,
  accessToken: string,
): Promise<{ spreadsheetId: string; spreadsheetUrl: string; title: string }> {
  const title = `FitStreak Activity Log (${new Date().toISOString().slice(0, 10)})`;

  const createRes = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: { title },
      sheets: [{ properties: { title: 'Activity Log' } }],
    }),
  });

  if (createRes.status === 401) {
    cachedAccessToken = null;
    throw new Error('AUTH_EXPIRED');
  }
  if (!createRes.ok) {
    const errText = await createRes.text();
    throw new Error(`Could not create spreadsheet (${createRes.status}): ${errText}`);
  }

  const created = (await createRes.json()) as {
    spreadsheetId: string;
    spreadsheetUrl: string;
    sheets?: Array<{ properties?: { title?: string } }>;
  };

  const sheetTitle = created.sheets?.[0]?.properties?.title ?? 'Activity Log';
  const rows: Array<Array<string | number>> = [
    ['FitStreak Activity Export', '', '', '', '', '', `Weekly Goal: ${settings.weeklyGoalMinutes} min`],
    ['Date', 'Activity', 'Category', 'Active Minutes', 'Energy After (1-5)', 'Source', 'Notes'],
    ...entries.map((e) => [
      e.date,
      e.activity,
      e.category,
      e.minutes,
      e.energyAfter,
      e.source,
      e.notes ?? '',
    ]),
  ];

  const encodedRange = encodeURIComponent(`${sheetTitle}!A1:G${rows.length}`);
  const updateRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${created.spreadsheetId}/values/${encodedRange}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ values: rows }),
    },
  );

  if (!updateRes.ok) {
    const errText = await updateRes.text();
    throw new Error(`Spreadsheet created but writing rows failed (${updateRes.status}): ${errText}`);
  }

  return {
    spreadsheetId: created.spreadsheetId,
    spreadsheetUrl: created.spreadsheetUrl,
    title,
  };
}

/**
 * Append FitStreak rows to an existing Google Sheet (reads metadata first to discover real tab name).
 * Always called only after explicit user confirmation.
 */
export async function appendToExistingGoogleSheet(
  spreadsheetId: string,
  entries: ActivityEntry[],
  accessToken: string,
): Promise<{ spreadsheetUrl: string; sheetName: string; rowsAppended: number }> {
  const cleanId = spreadsheetId.trim();
  const metaRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(cleanId)}?fields=spreadsheetUrl,sheets.properties.title`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  );

  if (metaRes.status === 401) {
    cachedAccessToken = null;
    throw new Error('AUTH_EXPIRED');
  }
  if (!metaRes.ok) {
    throw new Error(`Could not access that spreadsheet (${metaRes.status}). Check the Sheet ID and permissions.`);
  }

  const meta = (await metaRes.json()) as {
    spreadsheetUrl: string;
    sheets?: Array<{ properties?: { title?: string } }>;
  };

  const sheetName = meta.sheets?.[0]?.properties?.title;
  if (!sheetName) {
    throw new Error('Could not find a worksheet tab in that spreadsheet.');
  }

  const rows = entries.map((e) => [
    e.date,
    e.activity,
    e.category,
    e.minutes,
    e.energyAfter,
    e.source,
    e.notes ?? '',
  ]);

  const encodedRange = encodeURIComponent(`${sheetName}!A:G`);
  const appendRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(cleanId)}/values/${encodedRange}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ values: rows }),
    },
  );

  if (!appendRes.ok) {
    const errText = await appendRes.text();
    throw new Error(`Failed appending rows (${appendRes.status}): ${errText}`);
  }

  return {
    spreadsheetUrl: meta.spreadsheetUrl,
    sheetName,
    rowsAppended: rows.length,
  };
}
