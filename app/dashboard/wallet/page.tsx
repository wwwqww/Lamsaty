import { redirect } from "next/navigation";
import { getFirebaseAdminDb } from "@/lib/firebase/admin";
import { getCurrentUser } from "@/lib/firebase/session";
import { ContactWallet } from "@/components/dashboard/contact-wallet";
import type { WalletContactView, WalletList } from "@/types/wallet";
import { readProfile } from "@/lib/firebase/profiles";

export const dynamic = "force-dynamic";

export default async function ContactWalletPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const db = getFirebaseAdminDb();
  const userRef = db.collection("users").doc(user.uid);
  const [listsSnapshot, contactsSnapshot] = await Promise.all([
    userRef.collection("contactLists").orderBy("created_at").get(),
    userRef.collection("contacts").orderBy("created_at", "desc").get(),
  ]);
  const lists: WalletList[] = listsSnapshot.docs.map((document) => ({
    id: document.id,
    name: document.get("name"),
  }));
  const contacts = await Promise.all(contactsSnapshot.docs.map(async (document) => {
    const data = document.data();
    const profileUid = document.id;
    const profileSnapshot = await db.collection("profiles").doc(profileUid).get();
    const profileData = profileSnapshot.data();
    const profile = profileData && profileData.is_published === true
      ? readProfile(profileData, profileUid)
      : null;
    const linksSnapshot = profile
      ? await db.collection("profiles").doc(profileUid).collection("links").orderBy("sort_order").get()
      : null;
    return {
      id: document.id,
      profile_user_id: profileUid,
      username: data.username,
      list_id: data.list_id ?? null,
      work_category: data.work_category,
      work_nature: data.work_nature,
      profile: profile
        ? {
            full_name: profile.full_name,
            job_title: profile.job_title,
            company: profile.company,
            bio: profile.bio,
            photo_url: profile.photo_url,
            is_published: profile.is_published,
          }
        : null,
      links: linksSnapshot?.docs.map((link) => ({
        kind: link.get("kind"),
        value: link.get("value"),
      })) ?? [],
    } satisfies WalletContactView;
  }));

  return <ContactWallet initialLists={lists} initialContacts={contacts} />;
}
