import "server-only";

import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { DEFAULT_FIREBASE_PROJECT_ID } from "@/lib/firebase/config";

type FirebaseAdminConfiguration =
  | { error: string }
  | { projectId: string; clientEmail: string; privateKey: string };

function readFirebaseAdminConfiguration(): FirebaseAdminConfiguration {
  const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (!projectId || !clientEmail || !privateKey) {
    return {
      error:
        "Firebase Admin is not configured. Set FIREBASE_ADMIN_PROJECT_ID, FIREBASE_ADMIN_CLIENT_EMAIL, and FIREBASE_ADMIN_PRIVATE_KEY in Vercel.",
    };
  }
  const webProjectId =
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || DEFAULT_FIREBASE_PROJECT_ID;
  if (webProjectId !== projectId) {
    return {
      error: "Firebase Admin and web project IDs must match.",
    };
  }
  return { projectId, clientEmail, privateKey };
}

export function getFirebaseAdminConfigurationError() {
  const configuration = readFirebaseAdminConfiguration();
  return "error" in configuration ? configuration.error : null;
}

function getFirebaseAdminApp() {
  const defaultApp = getApps().find((app) => app.name === "[DEFAULT]");
  if (defaultApp) return defaultApp;

  const configuration = readFirebaseAdminConfiguration();
  if ("error" in configuration) throw new Error(configuration.error);

  return initializeApp({
    credential: cert(configuration),
  });
}

export function getFirebaseAdminAuth() {
  return getAuth(getFirebaseAdminApp());
}

export function getFirebaseAdminDb() {
  return getFirestore(getFirebaseAdminApp());
}

