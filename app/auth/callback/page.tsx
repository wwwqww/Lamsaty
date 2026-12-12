import Link from "next/link";
import { AuthActionHandler } from "@/components/auth/auth-action-handler";

export default async function AuthCallbackPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string; oobCode?: string }>;
}) {
  const { mode, oobCode } = await searchParams;
  return (
    <main className="grid min-h-screen place-items-center px-5 py-12">
      <section className="w-full max-w-md rounded-3xl bg-white p-7 shadow-sm sm:p-9">
        <Link href="/" className="text-sm font-bold uppercase tracking-[.2em] text-teal-700">Lamsaty</Link>
        <h1 className="mt-5 text-2xl font-bold">Account action</h1>
        <AuthActionHandler mode={mode} oobCode={oobCode} />
      </section>
    </main>
  );
}
