import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

const uid = process.argv[2];
if (!uid || uid.includes("/") || uid.length > 128) {
  throw new Error("Usage: npm run set-admin -- <firebase-auth-uid>");
}

const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID;
const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, "\n");
if (!projectId || !clientEmail || !privateKey) {
  throw new Error("Set FIREBASE_ADMIN_PROJECT_ID, FIREBASE_ADMIN_CLIENT_EMAIL, and FIREBASE_ADMIN_PRIVATE_KEY.");
}
if (process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID !== projectId) {
  throw new Error("Firebase Admin and web project IDs must match.");
}

const app = getApps()[0] ?? initializeApp({
  credential: cert({ projectId, clientEmail, privateKey }),
});
const auth = getAuth(app);
const user = await auth.getUser(uid);
if (!user.emailVerified) throw new Error("Verify the admin account email before granting admin access.");
await auth.setCustomUserClaims(uid, { ...(user.customClaims ?? {}), admin: true });
console.log(`Granted admin access to Firebase user ${uid}. Ask them to sign in again to refresh their token.`);
