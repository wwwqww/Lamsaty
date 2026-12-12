import type { DecodedIdToken } from "firebase-admin/auth";
import { NextResponse, type NextRequest } from "next/server";
import {
  getFirebaseAdminAuth,
  getFirebaseAdminConfigurationError,
} from "@/lib/firebase/admin";
import { provisionPendingProfile } from "@/lib/firebase/profiles";
import { SESSION_COOKIE_NAME, SESSION_DURATION_MS } from "@/lib/firebase/session";

function isInvalidAuthToken(reason: unknown) {
  const code =
    reason && typeof reason === "object" && "code" in reason && typeof reason.code === "string"
      ? reason.code
      : "";
  return [
    "auth/argument-error",
    "auth/id-token-expired",
    "auth/invalid-id-token",
    "auth/id-token-revoked",
    "auth/user-disabled",
    "auth/user-not-found",
  ].includes(code);
}

export async function POST(request: NextRequest) {
  const body: unknown = await request.json();
  if (!body || typeof body !== "object" || !("idToken" in body) || typeof body.idToken !== "string") {
    return NextResponse.json({ error: "A Firebase ID token is required." }, { status: 400 });
  }

  const configurationError = getFirebaseAdminConfigurationError();
  if (configurationError) {
    return NextResponse.json({ error: configurationError }, { status: 503 });
  }
  const auth = getFirebaseAdminAuth();
  let decoded: DecodedIdToken;
  try {
    decoded = await auth.verifyIdToken(body.idToken, true);
  } catch (reason) {
    if (isInvalidAuthToken(reason)) {
      return NextResponse.json({ error: "Your Firebase sign-in has expired. Please sign in again." }, { status: 401 });
    }
    throw reason;
  }
  if (!decoded.email_verified) {
    return NextResponse.json({ error: "Verify your email address before signing in." }, { status: 403 });
  }
  try {
    await provisionPendingProfile(decoded);
  } catch (reason) {
    if (reason instanceof Error && reason.message === "That username is already taken.") {
      return NextResponse.json({ error: reason.message }, { status: 409 });
    }
    throw reason;
  }

  const sessionCookie = await auth.createSessionCookie(body.idToken, {
    expiresIn: SESSION_DURATION_MS,
  });
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE_NAME, sessionCookie, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DURATION_MS / 1000,
  });
  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return response;
}
