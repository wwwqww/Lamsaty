"use server";

import { FieldValue } from "firebase-admin/firestore";
import { revalidatePath } from "next/cache";
import { getFirebaseAdminDb } from "@/lib/firebase/admin";
import { requireAdmin } from "@/lib/firebase/session";

export async function createOrder(input: { customer_id: string; quantity: number; card_type: "pvc" | "metal" | "wood" }) {
  await requireAdmin();
  if (!input.customer_id || input.customer_id.includes("/") || input.customer_id.length > 1500 ||
      !Number.isInteger(input.quantity) || input.quantity < 1 || input.quantity > 10000) {
    throw new Error("Choose a customer and a quantity between 1 and 10,000.");
  }
  if (!["pvc", "metal", "wood"].includes(input.card_type)) throw new Error("Choose a valid card type.");

  const db = getFirebaseAdminDb();
  const customer = await db.collection("profiles").doc(input.customer_id).get();
  if (!customer.exists) throw new Error("The selected customer does not exist.");
  const orderRef = db.collection("orders").doc();
  await orderRef.set({
    customer_id: input.customer_id,
    quantity: input.quantity,
    card_type: input.card_type,
    status: "new",
    created_at: FieldValue.serverTimestamp(),
    updated_at: FieldValue.serverTimestamp(),
  });
  revalidatePath("/admin");
}

export async function updateOrderStatus(orderId: string, status: "new" | "printing" | "shipped" | "delivered") {
  await requireAdmin();
  if (!/^[A-Za-z0-9_-]+$/.test(orderId)) throw new Error("Invalid order.");
  if (!["new", "printing", "shipped", "delivered"].includes(status)) throw new Error("Choose a valid order status.");

  const orderRef = getFirebaseAdminDb().collection("orders").doc(orderId);
  const order = await orderRef.get();
  if (!order.exists) throw new Error("Order not found.");
  await orderRef.update({ status, updated_at: FieldValue.serverTimestamp() });
  revalidatePath("/admin");
}
