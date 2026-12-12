import { AuthActionHandler } from "@/components/auth/auth-action-handler";
import { BrandLogo } from "@/components/brand-logo";

export default async function AuthCallbackPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string; oobCode?: string }>;
}) {
  const { mode, oobCode } = await searchParams;
  return (
    <main className="grid min-h-screen place-items-center px-5 py-12">
      <section className="w-full max-w-md rounded-3xl bg-white p-7 shadow-sm sm:p-9">
        <BrandLogo />
        <h1 className="mt-5 text-2xl font-bold">Account action</h1>
        <AuthActionHandler mode={mode} oobCode={oobCode} />
      </section>
    </main>
  );
}
