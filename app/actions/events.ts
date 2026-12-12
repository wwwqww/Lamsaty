"use server";

import { FieldValue } from "firebase-admin/firestore";
import { getFirebaseAdminDb } from "@/lib/firebase/admin";
import type { LinkKind } from "@/types/profile";
import { LINK_KINDS } from "@/types/profile";

type EventType = "page_view" | "contact_save" | "button_click";
type DeviceType = "mobile" | "tablet" | "desktop" | "unknown";

export async function recordProfileEvent(
  username: string,
  eventType: EventType,
  deviceType: DeviceType,
  target: LinkKind | null = null,
) {
  if (typeof username !== "string" || !["page_view", "contact_save", "button_click"].includes(eventType)) {
    throw new Error("Invalid profile event.");
  }
  if (!["mobile", "tablet", "desktop", "unknown"].includes(deviceType)) throw new Error("Invalid device type.");
  if (target !== null && !LINK_KINDS.includes(target)) throw new Error("Invalid event target.");
  if ((eventType === "button_click") !== (target !== null)) throw new Error("Invalid event target for event type.");

  const db = getFirebaseAdminDb();
  const reservation = await db.collection("usernames").doc(username.toLowerCase()).get();
  const uid = reservation.get("uid");
  if (!reservation.exists || typeof uid !== "string") throw new Error("Published profile not found.");
  const profileRef = db.collection("profiles").doc(uid);
  const eventRef = profileRef.collection("events").doc();
  await db.runTransaction(async (transaction) => {
    const profile = await transaction.get(profileRef);
    if (!profile.exists || !profile.get("is_published")) throw new Error("Published profile not found.");
    transaction.create(eventRef, {
      event_type: eventType,
      device_type: deviceType,
      target,
      occurred_at: FieldValue.serverTimestamp(),
    });
  });
}
