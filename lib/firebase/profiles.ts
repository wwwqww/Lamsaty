import "server-only";

import type { DecodedIdToken } from "firebase-admin/auth";
import { FieldValue } from "firebase-admin/firestore";
import type { GalleryItem, Profile, ProfileLink } from "@/types/profile";
import { getFirebaseAdminAuth, getFirebaseAdminDb } from "@/lib/firebase/admin";

export function readProfile(data: FirebaseFirestore.DocumentData, uid: string): Profile {
  const plan = data.plan;
  const publicId = typeof data.public_id === "string" ? data.public_id : uid;
  if (plan !== "free" && plan !== "premium") {
    throw new Error(`Invalid profile plan for user ${uid}.`);
  }
  const profile: Profile = {
    user_id: uid,
    username: plan === "premium" && typeof data.username === "string"
      ? data.username
      : publicId,
    public_id: publicId,
    full_name: data.full_name,
    job_title: data.job_title,
    company: data.company,
    bio: data.bio,
    photo_url: data.photo_url,
    logo_url: data.logo_url,
    theme_template: data.theme_template,
    theme_color: data.theme_color,
    language: data.language,
    services: data.services,
    plan,
    is_published: data.is_published,
    work_category: data.work_category,
    work_nature: data.work_nature,
  };
  if (
    typeof profile.username !== "string" ||
    typeof profile.public_id !== "string" ||
    typeof profile.full_name !== "string" ||
    typeof profile.job_title !== "string" ||
    typeof profile.company !== "string" ||
    typeof profile.bio !== "string" ||
    (profile.photo_url !== null && typeof profile.photo_url !== "string") ||
    (profile.logo_url !== null && typeof profile.logo_url !== "string") ||
    !["classic", "modern", "dark"].includes(profile.theme_template) ||
    typeof profile.theme_color !== "string" ||
    (profile.language !== null && !["ar", "fr", "en"].includes(profile.language)) ||
    !Array.isArray(profile.services) ||
    profile.services.some((service) => typeof service !== "string") ||
    !["free", "premium"].includes(profile.plan) ||
    typeof profile.is_published !== "boolean" ||
    typeof profile.work_category !== "string" ||
    typeof profile.work_nature !== "string"
  ) {
    throw new Error(`Invalid profile document for user ${uid}.`);
  }
  return profile;
}

export async function provisionPendingProfile(
  user: DecodedIdToken,
  requestedFullName?: string,
) {
  const fullName = requestedFullName ?? user.pendingFullName;
  if (typeof fullName !== "string") return;

  const db = getFirebaseAdminDb();
  const profileRef = db.collection("profiles").doc(user.uid);
  await db.runTransaction(async (transaction) => {
    const profileSnapshot = await transaction.get(profileRef);
    if (profileSnapshot.exists) return;

    transaction.create(profileRef, {
      user_id: user.uid,
      public_id: user.uid,
      username: user.uid,
      full_name: fullName,
      job_title: "",
      company: "",
      bio: "",
      photo_url: null,
      logo_url: null,
      theme_template: "classic",
      theme_color: "#0F766E",
      language: null,
      services: [],
      plan: "free",
      is_published: false,
      work_category: "",
      work_nature: "",
      created_at: FieldValue.serverTimestamp(),
      updated_at: FieldValue.serverTimestamp(),
    });
  });

  const auth = getFirebaseAdminAuth();
  const record = await auth.getUser(user.uid);
  const claims = { ...(record.customClaims ?? {}) };
  delete claims.pendingUsername;
  delete claims.pendingFullName;
  await auth.setCustomUserClaims(user.uid, claims);
}

export async function getPublishedProfile(identifier: string) {
  const db = getFirebaseAdminDb();
  const profileRef = db.collection("profiles").doc(identifier);
  let profileDoc = await profileRef.get();
  if (!profileDoc.exists) {
    const normalized = identifier.toLowerCase();
    const usernameDoc = await db.collection("usernames").doc(normalized).get();
    if (!usernameDoc.exists) return null;
    const uid = usernameDoc.get("uid");
    if (typeof uid !== "string") {
      throw new Error(`Invalid username reservation for ${normalized}.`);
    }
    profileDoc = await db.collection("profiles").doc(uid).get();
    if (!profileDoc.exists) throw new Error(`Profile document missing for ${normalized}.`);
  }

  const uid = profileDoc.id;
  const profile = readProfile(profileDoc.data()!, uid);
  if (!profile.is_published) return null;

  const [linkSnapshot, gallerySnapshot] = await Promise.all([
    db.collection("profiles").doc(uid).collection("links").orderBy("sort_order").get(),
    profile.plan === "premium"
      ? db.collection("profiles").doc(uid).collection("gallery").orderBy("sort_order").get()
      : Promise.resolve(null),
  ]);
  return {
    profile,
    links: linkSnapshot.docs.map((document) => {
      const data = document.data();
      return {
        id: document.id,
        user_id: uid,
        kind: data.kind,
        value: data.value,
        sort_order: data.sort_order,
      } as ProfileLink;
    }),
    gallery: gallerySnapshot
      ? gallerySnapshot.docs.map((document) => {
          const data = document.data();
          return {
            id: document.id,
            user_id: uid,
            image_url: data.image_url,
            alt_text: data.alt_text,
            sort_order: data.sort_order,
          } as GalleryItem;
        })
      : [],
  };
}
