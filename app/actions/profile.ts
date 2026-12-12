"use server";

import { revalidatePath } from "next/cache";
import { FieldValue } from "firebase-admin/firestore";
import { getFirebaseAdminDb } from "@/lib/firebase/admin";
import { requireCurrentUser } from "@/lib/firebase/session";
import { validateUsername } from "@/lib/username";
import { LINK_KINDS, type GalleryItem, type LinkKind, type Profile } from "@/types/profile";
import { workCategories, workNatures } from "@/lib/work-taxonomy";

export type ProfileFormData = Pick<Profile,
  "username" | "full_name" | "job_title" | "company" | "bio" |
  "photo_url" | "logo_url" | "theme_template" | "theme_color" | "language" |
  "services" | "is_published" | "work_category" | "work_nature"
> & { links: Partial<Record<LinkKind, string>> };

function validateStorageUrl(url: string, uid: string, folder: "profile" | "gallery") {
  const bucketName = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;
  const parsed = new URL(url);
  const objectPrefix = `/v0/b/${bucketName}/o/`;
  const objectName = parsed.protocol === "https:" &&
    parsed.hostname === "firebasestorage.googleapis.com" &&
    parsed.pathname.startsWith(objectPrefix)
    ? decodeURIComponent(parsed.pathname.slice(objectPrefix.length))
    : "";
  if (!objectName.startsWith(`${uid}/${folder}/`)) {
    throw new Error("Images must be stored in your own Firebase profile.");
  }
}

export async function saveProfile(input: ProfileFormData) {
  const user = await requireCurrentUser();
  if (!input || typeof input !== "object" || typeof input.username !== "string") {
    throw new Error("Profile details are invalid.");
  }
  if (!/^#[0-9A-Fa-f]{6}$/.test(input.theme_color)) throw new Error("Choose a valid six-digit theme color.");
  if (!["classic", "modern", "dark"].includes(input.theme_template)) throw new Error("Choose a valid template.");
  if (input.language !== null && !["ar", "fr", "en"].includes(input.language)) throw new Error("Choose a valid language.");
  if (!Array.isArray(input.services) || input.services.some((item) => typeof item !== "string")) {
    throw new Error("Services must be a list of text values.");
  }
  if (!workCategories.some(({ id }) => id === input.work_category)) throw new Error("Choose a valid work category.");
  if (!workNatures.some(({ id }) => id === input.work_nature)) throw new Error("Choose a valid work nature.");
  if (typeof input.is_published !== "boolean") throw new Error("Choose a valid publication setting.");
  for (const value of [input.full_name, input.job_title, input.company, input.bio]) {
    if (typeof value !== "string") throw new Error("Profile text fields must be text.");
  }
  for (const value of [input.photo_url, input.logo_url]) {
    if (value !== null && typeof value !== "string") throw new Error("Profile image URLs are invalid.");
    if (typeof value === "string") validateStorageUrl(value, user.uid, "profile");
  }
  if (!input.links || typeof input.links !== "object") throw new Error("Profile links are invalid.");

  const db = getFirebaseAdminDb();
  const profileRef = db.collection("profiles").doc(user.uid);
  const currentProfile = await profileRef.get();
  if (!currentProfile.exists) throw new Error("Your profile could not be found.");
  const currentUsername = currentProfile.get("username");
  if (typeof currentUsername !== "string") throw new Error("Your profile has no valid username.");
  const plan = currentProfile.get("plan");
  if (plan !== "free" && plan !== "premium") throw new Error("Your profile plan is invalid.");
  const publicId = currentProfile.get("public_id") ?? user.uid;
  if (typeof publicId !== "string" || publicId !== user.uid) {
    throw new Error("Your public profile ID is invalid.");
  }
  const submittedUsername = input.username.trim().toLowerCase();
  const username = plan === "premium" ? submittedUsername : publicId;
  if (plan === "premium") {
    const usernameError = validateUsername(username);
    if (usernameError) throw new Error(usernameError);
  } else if (submittedUsername !== publicId) {
    throw new Error("Custom profile URLs are available on the Premium plan.");
  }

  const profileUpdate = {
    public_id: publicId,
    username,
    full_name: input.full_name.trim().slice(0, 100),
    job_title: input.job_title.trim().slice(0, 100),
    company: input.company.trim().slice(0, 100),
    bio: input.bio.trim().slice(0, 400),
    photo_url: input.photo_url || null,
    logo_url: input.logo_url || null,
    theme_template: input.theme_template,
    theme_color: input.theme_color,
    language: input.language,
    is_published: input.is_published,
    work_category: input.work_category,
    work_nature: input.work_nature,
    updated_at: FieldValue.serverTimestamp(),
  };
  const submittedLinks = LINK_KINDS.flatMap((kind) => {
    const rawValue = input.links[kind];
    if (rawValue !== undefined && typeof rawValue !== "string") throw new Error("Profile links must be text.");
    const value = rawValue?.trim().slice(0, 2048);
    return value ? [{ kind, value, sort_order: LINK_KINDS.indexOf(kind) }] : [];
  });
  if (profileUpdate.is_published && (!profileUpdate.work_category || !profileUpdate.work_nature)) {
    throw new Error("Choose a work category and work nature before publishing your profile.");
  }

  const linksRef = profileRef.collection("links");
  const newUsernameRef = username === publicId
    ? null
    : db.collection("usernames").doc(username);
  const usernameProfileRef = username === publicId
    ? null
    : db.collection("profiles").doc(username);

  await db.runTransaction(async (transaction) => {
    const [profileSnapshot, usernameSnapshot, usernameProfileSnapshot, existingLinks] = await Promise.all([
      transaction.get(profileRef),
      newUsernameRef ? transaction.get(newUsernameRef) : Promise.resolve(null),
      usernameProfileRef ? transaction.get(usernameProfileRef) : Promise.resolve(null),
      transaction.get(linksRef),
    ]);
    if (!profileSnapshot.exists || profileSnapshot.get("username") !== currentUsername) {
      throw new Error("Your profile changed while saving. Refresh the page and try again.");
    }
    if (profileSnapshot.get("public_id") && profileSnapshot.get("public_id") !== publicId) {
      throw new Error("Your profile ID changed while saving. Refresh the page and try again.");
    }
    if (newUsernameRef && profileSnapshot.get("plan") !== "premium") {
      throw new Error("Custom profile URLs are available on the Premium plan.");
    }
    if (usernameSnapshot?.exists && usernameSnapshot.get("uid") !== user.uid) {
      throw new Error("That username is already taken.");
    }
    if (usernameProfileSnapshot?.exists) {
      throw new Error("That profile URL is reserved for a unique profile ID.");
    }

    const services = profileSnapshot.get("plan") === "premium"
      ? input.services.map((service) => service.trim()).filter(Boolean).slice(0, 20)
      : profileSnapshot.get("services") ?? [];
    transaction.set(profileRef, { ...profileUpdate, services }, { merge: true });
    if (newUsernameRef && (!usernameSnapshot?.exists || username !== currentUsername)) {
      transaction.set(newUsernameRef, { uid: user.uid, updated_at: FieldValue.serverTimestamp() });
    }
    for (const link of existingLinks.docs) transaction.delete(link.ref);
    for (const link of submittedLinks) {
      transaction.set(linksRef.doc(link.kind), { ...link, user_id: user.uid });
    }
  });

  revalidatePath("/dashboard");
  revalidatePath(`/${currentUsername}`);
  revalidatePath(`/${publicId}`);
  revalidatePath(`/${username}`);
  return { username };
}

export async function addGalleryItem(imageUrl: string, altText: string) {
  const user = await requireCurrentUser();
  if (typeof imageUrl !== "string" || typeof altText !== "string") throw new Error("Gallery image details are invalid.");

  const db = getFirebaseAdminDb();
  const profileRef = db.collection("profiles").doc(user.uid);
  const profile = await profileRef.get();
  if (!profile.exists || profile.get("plan") !== "premium") throw new Error("Gallery uploads require the Premium plan.");

  validateStorageUrl(imageUrl, user.uid, "gallery");

  const galleryRef = profileRef.collection("gallery").doc();
  const item: GalleryItem = {
    id: galleryRef.id,
    user_id: user.uid,
    image_url: imageUrl,
    alt_text: altText.slice(0, 200),
    sort_order: Date.now(),
  };
  await db.runTransaction(async (transaction) => {
    const currentProfile = await transaction.get(profileRef);
    if (!currentProfile.exists || currentProfile.get("plan") !== "premium") {
      throw new Error("Gallery uploads require the Premium plan.");
    }
    transaction.create(galleryRef, { ...item, created_at: FieldValue.serverTimestamp() });
  });
  revalidatePath("/dashboard");
  return item;
}

export async function deleteGalleryItem(itemId: string) {
  const user = await requireCurrentUser();
  if (!/^[A-Za-z0-9_-]+$/.test(itemId)) throw new Error("Invalid gallery item.");
  const itemRef = getFirebaseAdminDb().collection("profiles").doc(user.uid).collection("gallery").doc(itemId);
  const item = await itemRef.get();
  if (!item.exists) throw new Error("Gallery image not found.");
  await itemRef.delete();
  revalidatePath("/dashboard");
}
