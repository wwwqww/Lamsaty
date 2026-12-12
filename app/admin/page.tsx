import { redirect } from "next/navigation";
import Link from "next/link";
import { getFirebaseAdminDb } from "@/lib/firebase/admin";
import { getCurrentUser } from "@/lib/firebase/session";
import { AdminPanel, type AdminOrder, type AdminUser } from "@/components/admin/admin-panel";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.admin !== true) redirect("/dashboard");
  const db = getFirebaseAdminDb();
  const [profilesResult, ordersResult] = await Promise.all([
    db.collection("profiles").orderBy("created_at", "desc").get(),
    db.collection("orders").orderBy("created_at", "desc").get(),
  ]);
  const profiles = profilesResult.docs.map((document) => {
    const data = document.data();
    return {
      user_id: document.id,
      username: data.username,
      full_name: data.full_name,
      plan: data.plan,
      created_at: data.created_at.toDate().toISOString(),
    } as AdminUser;
  });
  const names = new Map(profiles.map((profile) => [profile.user_id, profile]));
  const orders = ordersResult.docs.map((document) => {
    const order = document.data();
    return {
      id: document.id,
      ...order,
      created_at: order.created_at.toDate().toISOString(),
      username: names.get(order.customer_id)?.username ?? "Unknown",
      customer_name: names.get(order.customer_id)?.full_name ?? "",
    } as AdminOrder;
  });

  return (
    <main className="min-h-screen px-4 py-6 sm:px-8">
      <div className="mx-auto max-w-7xl">
        <header className="mb-7 flex items-center justify-between">
          <div><Link href="/" className="text-sm font-bold uppercase tracking-[.18em] text-teal-700">Lamsaty</Link><h1 className="mt-1 text-2xl font-bold">Admin panel</h1></div>
          <Link href="/dashboard" className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold">Dashboard</Link>
        </header>
        <AdminPanel profiles={profiles} orders={orders} />
      </div>
    </main>
  );
}
