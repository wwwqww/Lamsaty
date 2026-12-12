"use server";

import { FieldValue } from "firebase-admin/firestore";
import { getFirebaseAdminDb } from "@/lib/firebase/admin";
import { requireCurrentUser } from "@/lib/firebase/session";

export async function createContactList(name: string) {
  const user = await requireCurrentUser();
  const normalizedName = name.trim().slice(0, 60);
  if (!normalizedName) throw new Error("Enter a list name.");

  const listRef = getFirebaseAdminDb().collection("users").doc(user.uid).collection("contactLists").doc();
  await listRef.set({ name: normalizedName, created_at: FieldValue.serverTimestamp() });
  return { id: listRef.id, name: normalizedName };
}

export async function moveContact(contactId: string, listId: string) {
  const user = await requireCurrentUser();
  if (!/^[A-Za-z0-9_-]+$/.test(contactId)) throw new Error("Invalid contact.");

  const db = getFirebaseAdminDb();
  const contactRef = db.collection("users").doc(user.uid).collection("contacts").doc(contactId);
  const contact = await contactRef.get();
  if (!contact.exists) throw new Error("Contact not found in your wallet.");

  if (listId) {
    if (!/^[A-Za-z0-9_-]+$/.test(listId)) throw new Error("Invalid contact list.");
    const list = await db.collection("users").doc(user.uid).collection("contactLists").doc(listId).get();
    if (!list.exists) throw new Error("Contact list not found.");
  }
  await contactRef.update({ list_id: listId || null });
}

export async function removeContact(contactId: string) {
  const user = await requireCurrentUser();
  if (!/^[A-Za-z0-9_-]+$/.test(contactId)) throw new Error("Invalid contact.");
  const contactRef = getFirebaseAdminDb().collection("users").doc(user.uid).collection("contacts").doc(contactId);
  const contact = await contactRef.get();
  if (!contact.exists) throw new Error("Contact not found in your wallet.");
  await contactRef.delete();
}
