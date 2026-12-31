import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";
import { getFirestore, type Firestore } from "firebase-admin/firestore";

function getAdminEnv() {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
  return { projectId, clientEmail, privateKey };
}

export function isFirebaseAdminConfigured(): boolean {
  const { projectId, clientEmail, privateKey } = getAdminEnv();
  return Boolean(projectId && clientEmail && privateKey);
}

function getAdminApp(): App {
  if (getApps().length > 0) return getApps()[0];
  const { projectId, clientEmail, privateKey } = getAdminEnv();
  if (!projectId || !clientEmail || !privateKey) {
    throw new Error("Konfigurasi Firebase Admin SDK belum lengkap di environment variables.");
  }
  return initializeApp({
    credential: cert({ projectId, clientEmail, privateKey }),
  });
}

export function getAdminAuth(): Auth {
  return getAuth(getAdminApp());
}

export function getAdminDb(): Firestore {
  return getFirestore(getAdminApp());
}

export function toInternalAuthEmail(identifier: string): string {
  const domain = process.env.INTERNAL_AUTH_DOMAIN || "internal.banksampah.local";
  const clean = identifier.trim().toLowerCase().replace(/[^a-z0-9._-]/g, "");
  return `${clean}@${domain}`;
}
