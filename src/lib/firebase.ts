import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type Auth,
  type Unsubscribe,
  type User as FirebaseUser,
} from "firebase/auth";
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  type Firestore,
} from "firebase/firestore";
import firebaseConfig from "../../firebase-applet-config.json";
import type { Profile } from "@/lib/pings";
import {
  buildFirebaseProfileFields,
  isFirebaseWebPreviewAuthAllowed,
  isValidFirebaseUid,
  mapFirebaseProfileToPingProfile,
  type FirebaseProfileFields,
} from "@/lib/google-oauth-helpers";

export enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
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

const hasFirebaseConfig = Boolean(
  firebaseConfig &&
  typeof firebaseConfig.apiKey === "string" &&
  firebaseConfig.apiKey.length > 0 &&
  typeof firebaseConfig.projectId === "string" &&
  firebaseConfig.projectId.length > 0 &&
  firebaseConfig.projectId !== "remixed-project-id",
);

let firebaseApp: FirebaseApp | null = null;
let firebaseAuth: Auth | null = null;
let firestoreDb: Firestore | null = null;
let connectionChecked = false;

function ensureFirebaseClient(): { app: FirebaseApp; auth: Auth; db: Firestore } | null {
  if (
    typeof window === "undefined" ||
    !hasFirebaseConfig ||
    !isFirebaseWebPreviewAuthAllowed(window.location.hostname)
  ) {
    return null;
  }
  if (!firebaseApp) {
    firebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  }
  if (!firestoreDb) {
    firestoreDb = getFirestore(firebaseApp, firebaseConfig.firestoreDatabaseId);
  }
  if (!firebaseAuth) {
    firebaseAuth = getAuth(firebaseApp);
  }
  if (!connectionChecked) {
    connectionChecked = true;
    void testConnection(firestoreDb);
  }
  return { app: firebaseApp, auth: firebaseAuth, db: firestoreDb };
}

async function testConnection(db: Firestore): Promise<void> {
  try {
    await getDocFromServer(doc(db, "test", "connection"));
  } catch (error) {
    if (error instanceof Error && error.message.includes("the client is offline")) {
      console.error("Please check your Firebase configuration.");
    }
  }
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const currentUser = firebaseAuth?.currentUser ?? null;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid ?? null,
      email: currentUser?.email ?? null,
      emailVerified: currentUser?.emailVerified ?? null,
      isAnonymous: currentUser?.isAnonymous ?? null,
      tenantId: currentUser?.tenantId ?? null,
      providerInfo:
        currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId ?? null,
          email: provider.email ?? null,
        })) || [],
    },
    operationType,
    path,
  };
  console.error("Firestore Error: ", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function isFirebaseGoogleAuthConfigured(): boolean {
  return (
    hasFirebaseConfig &&
    typeof window !== "undefined" &&
    isFirebaseWebPreviewAuthAllowed(window.location.hostname)
  );
}

export function getFirebaseAuthInstance(): Auth | null {
  return ensureFirebaseClient()?.auth ?? null;
}

export function getFirestoreInstance(): Firestore | null {
  return ensureFirebaseClient()?.db ?? null;
}

function timestampToIso(value: unknown, fallback?: string): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === "string" && value.length > 0) {
    return value;
  }
  return fallback || new Date().toISOString();
}

/**
 * Loads the authenticated Google user's public Ping profile from Firestore,
 * creating split public + private records on first sign-in.
 */
export async function loadOrCreateFirebaseUserProfile(fbUser: FirebaseUser): Promise<Profile> {
  const fallbackFields = buildFirebaseProfileFields(fbUser);
  const fallbackProfile = mapFirebaseProfileToPingProfile(
    fallbackFields,
    fbUser.metadata?.creationTime
      ? new Date(fbUser.metadata.creationTime).toISOString()
      : undefined,
  );

  const client = ensureFirebaseClient();
  if (!client || !isValidFirebaseUid(fbUser.uid)) {
    return fallbackProfile;
  }

  const publicPath = `users/${fbUser.uid}/public/profile`;
  const privatePath = `users/${fbUser.uid}/private/account`;
  const publicRef = doc(client.db, "users", fbUser.uid, "public", "profile");
  const privateRef = doc(client.db, "users", fbUser.uid, "private", "account");

  let existingSnap;
  try {
    existingSnap = await getDoc(publicRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, publicPath);
  }

  if (existingSnap.exists()) {
    const data = existingSnap.data() as Partial<FirebaseProfileFields> & {
      createdAt?: unknown;
    };
    const merged = buildFirebaseProfileFields(fbUser, {
      ...(typeof data.username === "string" ? { username: data.username } : {}),
      ...(typeof data.display_name === "string" ? { display_name: data.display_name } : {}),
      bio: typeof data.bio === "string" ? data.bio : "",
      ...(typeof data.avatar_url === "string" ? { avatar_url: data.avatar_url } : {}),
      country: typeof data.country === "string" ? data.country : "",
      interests: Array.isArray(data.interests) ? data.interests : [],
      participation_pathways: Array.isArray(data.participation_pathways)
        ? data.participation_pathways
        : [],
      onboarding_completed_at:
        typeof data.onboarding_completed_at === "string" ? data.onboarding_completed_at : "",
    });
    return mapFirebaseProfileToPingProfile(merged, timestampToIso(data.createdAt));
  }

  if (!fbUser.emailVerified) {
    return fallbackProfile;
  }

  try {
    await setDoc(publicRef, {
      ...fallbackFields,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, publicPath);
  }

  if (fbUser.email) {
    try {
      await setDoc(privateRef, {
        uid: fbUser.uid,
        email: fbUser.email.trim().slice(0, 254),
        provider: "google",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, privatePath);
    }
  }

  return fallbackProfile;
}

/**
 * Updates the authenticated Firebase Google user's public profile in Firestore
 * while strictly adhering to blueprint bounds and immutable field guards.
 */
export async function updateFirebaseUserProfile(
  uid: string,
  updates: Partial<Omit<FirebaseProfileFields, "uid">>,
): Promise<Profile | null> {
  const client = ensureFirebaseClient();
  const currentUser = client?.auth.currentUser;
  if (!client || !currentUser || currentUser.uid !== uid || !isValidFirebaseUid(uid)) {
    return null;
  }

  const publicPath = `users/${uid}/public/profile`;
  const publicRef = doc(client.db, "users", uid, "public", "profile");

  let existingData: (Partial<FirebaseProfileFields> & { createdAt?: unknown }) | null = null;
  try {
    const snap = await getDoc(publicRef);
    if (snap.exists()) {
      existingData = snap.data() as Partial<FirebaseProfileFields> & { createdAt?: unknown };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, publicPath);
  }

  const resolvedUsername =
    updates.username !== undefined
      ? updates.username
      : typeof existingData?.username === "string"
        ? existingData.username
        : undefined;
  const resolvedDisplayName =
    updates.display_name !== undefined
      ? updates.display_name
      : typeof existingData?.display_name === "string"
        ? existingData.display_name
        : undefined;
  const resolvedAvatarUrl =
    updates.avatar_url !== undefined
      ? updates.avatar_url
      : typeof existingData?.avatar_url === "string"
        ? existingData.avatar_url
        : undefined;

  const sanitized = buildFirebaseProfileFields(currentUser, {
    ...(resolvedUsername !== undefined ? { username: resolvedUsername } : {}),
    ...(resolvedDisplayName !== undefined ? { display_name: resolvedDisplayName } : {}),
    bio:
      updates.bio !== undefined
        ? updates.bio
        : typeof existingData?.bio === "string"
          ? existingData.bio
          : "",
    ...(resolvedAvatarUrl !== undefined ? { avatar_url: resolvedAvatarUrl } : {}),
    country:
      updates.country !== undefined
        ? updates.country
        : typeof existingData?.country === "string"
          ? existingData.country
          : "",
    interests:
      updates.interests !== undefined
        ? updates.interests
        : Array.isArray(existingData?.interests)
          ? existingData.interests
          : [],
    participation_pathways:
      updates.participation_pathways !== undefined
        ? updates.participation_pathways
        : Array.isArray(existingData?.participation_pathways)
          ? existingData.participation_pathways
          : [],
    onboarding_completed_at:
      updates.onboarding_completed_at !== undefined
        ? updates.onboarding_completed_at
        : typeof existingData?.onboarding_completed_at === "string"
          ? existingData.onboarding_completed_at
          : "",
  });

  if (existingData) {
    try {
      await updateDoc(publicRef, {
        username: sanitized.username,
        display_name: sanitized.display_name,
        bio: sanitized.bio,
        avatar_url: sanitized.avatar_url,
        country: sanitized.country,
        interests: sanitized.interests,
        participation_pathways: sanitized.participation_pathways,
        onboarding_completed_at: sanitized.onboarding_completed_at,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, publicPath);
    }
  } else {
    try {
      await setDoc(publicRef, {
        ...sanitized,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, publicPath);
    }
  }

  return mapFirebaseProfileToPingProfile(sanitized, timestampToIso(existingData?.createdAt));
}

export interface GooglePopupSignInResult {
  firebaseUser: FirebaseUser;
  idToken: string | null;
  profile: Profile;
}

/**
 * Performs effortless popup-based Google OAuth via Firebase Authentication
 * (iframe-safe; never uses signInWithRedirect).
 */
export async function signInWithGooglePopup(): Promise<GooglePopupSignInResult> {
  const client = ensureFirebaseClient();
  if (!client) {
    throw new Error("Google sign-in is not configured in this environment.");
  }

  const provider = new GoogleAuthProvider();
  provider.addScope("email");
  provider.addScope("profile");
  provider.setCustomParameters({ prompt: "select_account" });

  const result = await signInWithPopup(client.auth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  const idToken = credential?.idToken ?? null;

  let profile: Profile;
  try {
    profile = await loadOrCreateFirebaseUserProfile(result.user);
  } catch {
    profile = mapFirebaseProfileToPingProfile(buildFirebaseProfileFields(result.user));
  }

  return {
    firebaseUser: result.user,
    idToken,
    profile,
  };
}

export function subscribeFirebaseAuth(
  onUserChange: (user: FirebaseUser | null) => void,
): Unsubscribe {
  const client = ensureFirebaseClient();
  if (!client) {
    onUserChange(null);
    return () => {};
  }
  return onAuthStateChanged(client.auth, (fbUser) => {
    onUserChange(fbUser);
  });
}

export async function signOutFirebase(): Promise<void> {
  if (!firebaseAuth) return;
  try {
    await firebaseSignOut(firebaseAuth);
  } catch {
    // Best-effort sign-out
  }
}
