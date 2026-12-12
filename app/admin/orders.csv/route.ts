import { NextResponse } from "next/server";
import { getFirebaseAdminDb } from "@/lib/firebase/admin";
import { getCurrentUser } from "@/lib/firebase/session";

function csvCell(value: string | number) {
  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.admin !== true) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const db = getFirebaseAdminDb();
  const [ordersResult, profilesResult] = await Promise.all([
    db.collection("orders").orderBy("created_at", "desc").get(),
    db.collection("profiles").get(),
  ]);
  const customers = new Map(profilesResult.docs.map((profile) => [
    profile.id,
    { username: profile.get("username") as string, full_name: profile.get("full_name") as string },
  ]));
  const rows = [
    ["Order ID", "Customer", "Username", "Quantity", "Card type", "Status", "Created at"],
    ...ordersResult.docs.map((document) => {
      const order = document.data();
      const customer = customers.get(order.customer_id);
      return [
        document.id,
        customer?.full_name ?? "",
        customer?.username ?? "",
        order.quantity,
        order.card_type,
        order.status,
        order.created_at.toDate().toISOString(),
      ];
    }),
  ];
  const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="lamsaty-orders.csv"',
      "Cache-Control": "no-store",
    },
  });
}
