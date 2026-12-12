"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FirebaseError } from "firebase/app";
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  updateProfile,
} from "firebase/auth";
import { getFirebaseAuth } from "@/lib/firebase/client";
import { DEFAULT_SITE_URL } from "@/lib/firebase/config";

type AuthMode = "login" | "signup" | "reset";

class RequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function postJson(url: string, body: Record<string, string>) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.headers.get("content-type")?.includes("application/json")) {
    if (!response.ok) throw new RequestError(`The request failed (${response.status}).`, response.status);
    throw new Error("Authentication server returned an invalid response.");
  }
  const result = (await response.json()) as { error?: string };
  if (!response.ok) throw new RequestError(result.error || "The request could not be completed.", response.status);
}

function getAuthContinueUrl() {
  const configuredSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  const isLocalOrigin =
    window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1";
  const configuredLocalUrl =
    configuredSiteUrl?.includes("localhost") ||
    configuredSiteUrl?.includes("127.0.0.1");
  const baseUrl = configuredSiteUrl && !configuredLocalUrl
    ? configuredSiteUrl
    : isLocalOrigin
      ? window.location.origin
      : DEFAULT_SITE_URL;
  return new URL("/auth/callback", baseUrl).toString();
}

export function AuthForm() {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>("signup");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(formData: FormData) {
    setMessage("");
    const email = String(formData.get("email") ?? "").trim();
    const password = String(formData.get("password") ?? "");
    const fullName = String(formData.get("full_name") ?? "").trim();

    if (mode === "signup") {
      if (!fullName) {
        setMessage("Enter your name.");
        return;
      }
    }

    setBusy(true);
    try {
      const auth = getFirebaseAuth();
      const continueUrl = getAuthContinueUrl();
      if (mode === "reset") {
        await sendPasswordResetEmail(auth, email, {
          url: continueUrl,
        });
        setMessage("Check your email for a password reset link.");
        return;
      }

      if (mode === "signup") {
        const existingUser = auth.currentUser?.email === email ? auth.currentUser : null;
        const credential = existingUser
          ? { user: existingUser }
          : await createUserWithEmailAndPassword(auth, email, password);
        await updateProfile(credential.user, { displayName: fullName });
        const idToken = await credential.user.getIdToken(true);
        await postJson("/api/auth/signup-profile", { idToken, fullName });
        if (credential.user.emailVerified) {
          const verifiedToken = await credential.user.getIdToken(true);
          await postJson("/api/auth/session", { idToken: verifiedToken });
          router.push("/dashboard");
          router.refresh();
        } else {
          await sendEmailVerification(credential.user, {
            url: continueUrl,
          });
          setMessage("Check your email to verify your account, then log in.");
        }
      } else {
        const credential = await signInWithEmailAndPassword(auth, email, password);
        const idToken = await credential.user.getIdToken(true);
        const fullName = credential.user.displayName?.trim();
        if (fullName) {
          await postJson("/api/auth/signup-profile", { idToken, fullName });
        }
        if (!credential.user.emailVerified) {
          await sendEmailVerification(credential.user, { url: continueUrl });
          setMessage("Your email is not verified. A new verification email was sent.");
          return;
        }
        await postJson("/api/auth/session", { idToken });
        router.push("/dashboard");
        router.refresh();
      }
    } catch (reason) {
      if (
        reason instanceof FirebaseError &&
        reason.code === "auth/unauthorized-continue-uri"
      ) {
        setMessage(
          "The website domain must be added in Firebase Console under Authentication > Settings > Authorized domains.",
        );
      } else {
        setMessage(reason instanceof Error ? reason.message : "Authentication failed.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-7">
      {mode !== "reset" && (
        <div className="mb-5 grid grid-cols-2 rounded-xl bg-slate-100 p-1" role="tablist" aria-label="Account action">
          {(["signup", "login"] as const).map((item) => (
            <button key={item} role="tab" aria-selected={mode === item} disabled={busy} onClick={() => { setMode(item); setMessage(""); }}
              className={`rounded-lg py-2 text-sm font-semibold disabled:opacity-60 ${mode === item ? "bg-white shadow-sm" : "text-slate-500"}`}>
              {item === "signup" ? "Create account" : "Log in"}
            </button>
          ))}
        </div>
      )}
      <form action={(data) => void submit(data)} className="grid gap-4">
        {mode === "signup" && <>
          <label className="grid gap-1.5 text-sm font-medium">Name
            <input name="full_name" autoComplete="name" required className="rounded-xl border border-slate-200 px-3 py-3" />
          </label>
        </>}
        <label className="grid gap-1.5 text-sm font-medium">Email
          <input name="email" type="email" autoComplete="email" required className="rounded-xl border border-slate-200 px-3 py-3" />
        </label>
        {mode !== "reset" && (
          <label className="grid gap-1.5 text-sm font-medium">Password
            <input name="password" type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} minLength={8} required className="rounded-xl border border-slate-200 px-3 py-3" />
          </label>
        )}
        <button disabled={busy} className="mt-1 rounded-xl bg-teal-700 px-4 py-3 font-semibold text-white disabled:opacity-60">
          {busy ? "Please wait…" : mode === "signup" ? "Create account" : mode === "reset" ? "Send reset link" : "Log in"}
        </button>
      </form>
      {mode === "login" && (
        <button type="button" className="mt-3 text-sm font-semibold text-teal-800" onClick={() => { setMode("reset"); setMessage(""); }}>
          Forgot password?
        </button>
      )}
      {mode === "reset" && (
        <button type="button" className="mt-3 text-sm font-semibold text-teal-800" onClick={() => { setMode("login"); setMessage(""); }}>
          Back to log in
        </button>
      )}
      {message && <p role="status" className="mt-4 text-sm text-slate-700">{message}</p>}
    </div>
  );
}
