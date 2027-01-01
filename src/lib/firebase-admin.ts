import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import { getMessaging, type Messaging } from "firebase-admin/messaging";

function cleanEnv(val: string | undefined): string | undefined {
  if (!val) return undefined;
  let v = val.trim();
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
    v = v.slice(1, -1);
  }
  return v || undefined;
}

function getAdminEnv() {
  const projectId = cleanEnv(process.env.FIREBASE_PROJECT_ID);
  const clientEmail = cleanEnv(process.env.FIREBASE_CLIENT_EMAIL);
  const privateKey = cleanEnv(process.env.FIREBASE_PRIVATE_KEY)?.replace(/\\n/g, "\n");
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

export function getAdminMessaging(): Messaging {
  return getMessaging(getAdminApp());
}

export function toInternalAuthEmail(identifier: string): string {
  const domain = process.env.INTERNAL_AUTH_DOMAIN || "internal.banksampah.local";
  const clean = identifier.trim().toLowerCase().replace(/[^a-z0-9._-]/g, "");
  return `${clean}@${domain}`;
}
