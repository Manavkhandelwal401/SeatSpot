import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import { AuthError, FirebaseConfigError } from "@/lib/server/errors";

function hasAdminCredentials(): boolean {
  if (process.env.FIRESTORE_EMULATOR_HOST) {
    return true;
  }
  if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    return true;
  }
  return Boolean(
    process.env.FIREBASE_PROJECT_ID &&
      process.env.FIREBASE_CLIENT_EMAIL &&
      process.env.FIREBASE_PRIVATE_KEY
  );
}

function getOrInitAdminApp(): App {
  if (getApps().length > 0) {
    return getApps()[0]!;
  }

  if (!hasAdminCredentials()) {
    throw new FirebaseConfigError();
  }

  if (process.env.FIRESTORE_EMULATOR_HOST) {
    const projectId =
      process.env.FIREBASE_PROJECT_ID ||
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
      "seatspot-local";
    return initializeApp({ projectId });
  }

  if (
    process.env.FIREBASE_PROJECT_ID &&
    process.env.FIREBASE_CLIENT_EMAIL &&
    process.env.FIREBASE_PRIVATE_KEY
  ) {
    return initializeApp({
      credential: cert({
        projectId: process.env.FIREBASE_PROJECT_ID,
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
        privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, "\n"),
      }),
    });
  }

  return initializeApp();
}

export function getAdminFirestore(): Firestore {
  const app = getOrInitAdminApp();
  const databaseId = process.env.FIREBASE_DATABASE_ID?.trim();
  return databaseId ? getFirestore(app, databaseId) : getFirestore(app);
}

export function getAdminAuth(): Auth {
  const app = getOrInitAdminApp();
  return getAuth(app);
}

export interface VerifiedUser {
  uid: string;
}

/**
 * Verifies the Firebase ID token from the Authorization Bearer header.
 * Returns null if no Authorization header is sent (guest session).
 * Throws AuthError(401) if a malformed or invalid token is supplied.
 */
export async function verifyOptionalBearerToken(
  authorizationHeader: string | null
): Promise<VerifiedUser | null> {
  if (!authorizationHeader) {
    return null;
  }

  const trimmed = authorizationHeader.trim();
  if (!trimmed) {
    return null;
  }

  if (!trimmed.startsWith("Bearer ")) {
    throw new AuthError("Invalid authorization header format.", 401, "INVALID_AUTH_HEADER");
  }

  const token = trimmed.slice("Bearer ".length).trim();
  if (!token) {
    throw new AuthError("Missing bearer token.", 401, "MISSING_TOKEN");
  }

  try {
    const auth = getAdminAuth();
    const decoded = await auth.verifyIdToken(token);
    return { uid: decoded.uid };
  } catch (err) {
    if (err instanceof FirebaseConfigError) {
      throw err;
    }
    throw new AuthError("Session token is invalid or expired. Please sign in again.", 401, "INVALID_TOKEN");
  }
}

export async function requireBearerToken(authorizationHeader: string | null): Promise<VerifiedUser> {
  const user = await verifyOptionalBearerToken(authorizationHeader);
  if (!user) {
    throw new AuthError("Authentication required.", 401, "AUTH_REQUIRED");
  }
  return user;
}
