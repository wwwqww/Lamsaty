"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { applyActionCode, confirmPasswordReset, verifyPasswordResetCode } from "firebase/auth";
import { getFirebaseAuth } from "@/lib/firebase/client";

export function AuthActionHandler({ mode, oobCode }: { mode: string | undefined; oobCode: string | undefined }) {
  const router = useRouter();
  const [message, setMessage] = useState("Verifying your link…");
  const [accountEmail, setAccountEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!oobCode) {
      setMessage("This action link is incomplete. Request a new link and try again.");
      return;
    }
    if (mode !== "verifyEmail") {
      if (mode !== "resetPassword") setMessage("This action link is invalid or unsupported.");
      return;
    }
    applyActionCode(getFirebaseAuth(), oobCode)
      .then(() => setMessage("Email verified. You can now log in."))
      .catch((reason: unknown) => setMessage(reason instanceof Error ? reason.message : "Could not verify this email link."));
  }, [mode, oobCode]);

  useEffect(() => {
    if (mode !== "resetPassword" || !oobCode) return;
    verifyPasswordResetCode(getFirebaseAuth(), oobCode)
      .then((email) => {
        setAccountEmail(email);
        setMessage("Enter a new password.");
      })
      .catch((reason: unknown) => setMessage(reason instanceof Error ? reason.message : "This password reset link is invalid or expired."));
  }, [mode, oobCode]);

  async function resetPassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!oobCode || !accountEmail) return;
    setBusy(true);
    try {
      await confirmPasswordReset(getFirebaseAuth(), oobCode, password);
      setMessage("Password updated. You can now log in.");
      setAccountEmail("");
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : "Could not update your password.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-6">
      {mode === "resetPassword" && accountEmail && (
        <form onSubmit={resetPassword} className="grid gap-4">
          <p className="text-sm text-slate-600">Resetting password for {accountEmail}.</p>
          <label className="grid gap-1.5 text-sm font-medium">New password
            <input type="password" minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} className="rounded-xl border border-slate-200 px-3 py-3" />
          </label>
          <button disabled={busy} className="rounded-xl bg-teal-700 px-4 py-3 font-semibold text-white disabled:opacity-60">
            {busy ? "Please wait…" : "Update password"}
          </button>
        </form>
      )}
      <p role="status" className="text-sm text-slate-700">{message}</p>
      <button type="button" className="mt-4 text-sm font-semibold text-teal-800" onClick={() => router.replace("/login")}>Go to log in</button>
    </div>
  );
}
