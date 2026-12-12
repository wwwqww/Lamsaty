import type { DecodedIdToken } from "firebase-admin/auth";
import { NextResponse, type NextRequest } from "next/server";
import {
  getFirebaseAdminAuth,
  getFirebaseAdminConfigurationError,
} from "@/lib/firebase/admin";
import { provisionPendingProfile } from "@/lib/firebase/profiles";
import { SESSION_COOKIE_NAME, SESSION_DURATION_MS } from "@/lib/firebase/session";

export const runtime = "nodejs";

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

function logRouteError(reason: unknown) {
  if (reason instanceof Error) {
    const code =
      "code" in reason && typeof reason.code === "string" ? reason.code : undefined;
    console.error("[api/auth/session] Firebase operation failed", {
      name: reason.name,
      message: reason.message,
      code,
    });
    return;
  }
  console.error("[api/auth/session] Firebase operation failed", {
    reasonType: typeof reason,
  });
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "The request body must be valid JSON." }, { status: 400 });
  }
  if (!body || typeof body !== "object" || !("idToken" in body) || typeof body.idToken !== "string") {
    return NextResponse.json({ error: "A Firebase ID token is required." }, { status: 400 });
  }

  const configurationError = getFirebaseAdminConfigurationError();
  if (configurationError) {
    return NextResponse.json({ error: configurationError }, { status: 503 });
  }
  try {
    const auth = getFirebaseAdminAuth();
    const decoded: DecodedIdToken = await auth.verifyIdToken(body.idToken, true);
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
  } catch (reason) {
    if (isInvalidAuthToken(reason)) {
      return NextResponse.json({ error: "Your Firebase sign-in has expired. Please sign in again." }, { status: 401 });
    }
    logRouteError(reason);
    return NextResponse.json(
      { error: "The authentication service is temporarily unavailable. Please try again." },
      { status: 503 },
    );
  }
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
