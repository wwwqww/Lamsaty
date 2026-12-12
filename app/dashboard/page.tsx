import { redirect } from "next/navigation";
import { getFirebaseAdminDb } from "@/lib/firebase/admin";
import { getCurrentUser } from "@/lib/firebase/session";
import { readProfile } from "@/lib/firebase/profiles";
import { DashboardEditor } from "@/components/dashboard/dashboard-editor";
import type { GalleryItem, ProfileLink } from "@/types/profile";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const db = getFirebaseAdminDb();
  const profileRef = db.collection("profiles").doc(user.uid);
  const profileSnapshot = await profileRef.get();
  if (!profileSnapshot.exists) throw new Error("Your profile could not be found. Please sign out and sign in again.");
  const profile = readProfile(profileSnapshot.data()!, user.uid);

  const [linksSnapshot, gallerySnapshot] = await Promise.all([
    profileRef.collection("links").orderBy("sort_order").get(),
    profileRef.collection("gallery").orderBy("sort_order").get(),
  ]);
  const links = linksSnapshot.docs.map((document) => {
    const data = document.data();
    return {
      id: document.id, user_id: user.uid, kind: data.kind, value: data.value, sort_order: data.sort_order,
    } as ProfileLink;
  });
  const gallery = gallerySnapshot.docs.map((document) => {
    const data = document.data();
    return {
      id: document.id, user_id: user.uid, image_url: data.image_url, alt_text: data.alt_text, sort_order: data.sort_order,
    } as GalleryItem;
  });

  const since = new Date();
  since.setDate(since.getDate() - 29);
  since.setHours(0, 0, 0, 0);
  const eventsSnapshot = profile.plan === "premium"
    ? await profileRef.collection("events").where("occurred_at", ">=", since).orderBy("occurred_at").get()
    : null;
  const events = eventsSnapshot?.docs.map((document) => {
    const data = document.data();
    return {
      event_type: data.event_type,
      target: data.target ?? null,
      occurred_at: data.occurred_at.toDate().toISOString(),
    };
  }) ?? [];

  return <DashboardEditor
    initialProfile={profile}
    initialLinks={links}
    initialGallery={gallery}
    events={events}
    isAdmin={user.admin === true}
  />;
}
