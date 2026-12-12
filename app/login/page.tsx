import { AuthForm } from "@/components/auth/auth-form";
import { BrandLogo } from "@/components/brand-logo";

export default function LoginPage() {
  return (
    <main className="grid min-h-screen place-items-center px-5 py-12">
      <section className="w-full max-w-md rounded-3xl bg-white p-7 shadow-sm sm:p-9">
        <BrandLogo />
        <h1 className="mt-5 text-3xl font-bold">Your digital card</h1>
        <p className="mt-2 text-sm text-slate-600">Create a card or sign in to manage your profile.</p>
        <AuthForm />
      </section>
    </main>
  );
}
