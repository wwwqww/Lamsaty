import type { DecodedIdToken } from "firebase-admin/auth";
import { NextResponse, type NextRequest } from "next/server";
import {
  getFirebaseAdminAuth,
  getFirebaseAdminConfigurationError,
} from "@/lib/firebase/admin";
import { provisionPendingProfile } from "@/lib/firebase/profiles";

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
    console.error("[api/auth/signup-profile] Firebase operation failed", {
      name: reason.name,
      message: reason.message,
      code,
    });
    return;
  }
  console.error("[api/auth/signup-profile] Firebase operation failed", {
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
  if (
    !body ||
    typeof body !== "object" ||
    !("idToken" in body) ||
    typeof body.idToken !== "string" ||
    !("fullName" in body) ||
    typeof body.fullName !== "string"
  ) {
    return NextResponse.json({ error: "A token and name are required." }, { status: 400 });
  }

  const fullName = body.fullName.trim().slice(0, 100);
  if (!fullName) return NextResponse.json({ error: "Enter your name." }, { status: 400 });

  const configurationError = getFirebaseAdminConfigurationError();
  if (configurationError) {
    return NextResponse.json({ error: configurationError }, { status: 503 });
  }
  try {
    const auth = getFirebaseAdminAuth();
    const decoded: DecodedIdToken = await auth.verifyIdToken(body.idToken, true);
    await provisionPendingProfile(decoded, fullName);
    return NextResponse.json({ ok: true });
  } catch (reason) {
    if (isInvalidAuthToken(reason)) {
      return NextResponse.json({ error: "Your Firebase sign-in has expired. Please sign in again." }, { status: 401 });
    }
    logRouteError(reason);
    return NextResponse.json(
      { error: "The profile service is temporarily unavailable. Please try again." },
      { status: 503 },
    );
  }
}
