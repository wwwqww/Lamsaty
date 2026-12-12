import "server-only";

import { cookies } from "next/headers";
import type { DecodedIdToken } from "firebase-admin/auth";
import { getFirebaseAdminAuth } from "@/lib/firebase/admin";

export const SESSION_COOKIE_NAME = "__session";
export const SESSION_DURATION_MS = 5 * 24 * 60 * 60 * 1000;

export async function getCurrentUser(): Promise<DecodedIdToken | null> {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!sessionCookie) return null;

  try {
    return await getFirebaseAdminAuth().verifySessionCookie(sessionCookie, true);
  } catch (reason) {
    const code =
      reason && typeof reason === "object" && "code" in reason && typeof reason.code === "string"
        ? reason.code
        : undefined;
    if (
      code === "auth/argument-error" ||
      code === "auth/invalid-session-cookie" ||
      code === "auth/session-cookie-expired" ||
      code === "auth/session-cookie-revoked"
    ) {
      return null;
    }
    throw reason;
  }
}

export async function requireCurrentUser() {
  const user = await getCurrentUser();
  if (!user) throw new Error("Please sign in again.");
  return user;
}

export async function requireAdmin() {
  const user = await requireCurrentUser();
  if (user.admin !== true) throw new Error("Administrator access is required.");
  return user;
}
