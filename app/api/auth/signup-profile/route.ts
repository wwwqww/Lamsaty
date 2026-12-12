import type { DecodedIdToken } from "firebase-admin/auth";
import { NextResponse, type NextRequest } from "next/server";
import { getFirebaseAdminAuth } from "@/lib/firebase/admin";
import { validateUsername } from "@/lib/username";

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
  if (
    !body ||
    typeof body !== "object" ||
    !("idToken" in body) ||
    typeof body.idToken !== "string" ||
    !("username" in body) ||
    typeof body.username !== "string" ||
    !("fullName" in body) ||
    typeof body.fullName !== "string"
  ) {
    return NextResponse.json({ error: "A token, username, and name are required." }, { status: 400 });
  }

  const username = body.username.trim().toLowerCase();
  const fullName = body.fullName.trim().slice(0, 100);
  const usernameError = validateUsername(username);
  if (usernameError) return NextResponse.json({ error: usernameError }, { status: 400 });
  if (!fullName) return NextResponse.json({ error: "Enter your name." }, { status: 400 });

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
  const record = await auth.getUser(decoded.uid);
  const claims = { ...(record.customClaims ?? {}) };
  claims.pendingUsername = username;
  claims.pendingFullName = fullName;
  await auth.setCustomUserClaims(decoded.uid, claims);

  return NextResponse.json({ ok: true });
}
