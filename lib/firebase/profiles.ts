import "server-only";

import type { DecodedIdToken } from "firebase-admin/auth";
import { FieldValue } from "firebase-admin/firestore";
import { workCategories, workNatures } from "@/lib/work-taxonomy";
import type { GalleryItem, Profile, ProfileLink } from "@/types/profile";
import { getFirebaseAdminAuth, getFirebaseAdminDb } from "@/lib/firebase/admin";

function stringField(
  data: FirebaseFirestore.DocumentData,
  field: string,
  legacyField: string,
  fallback = "",
): string {
  const value = data[field] ?? data[legacyField];
  if (value == null) return fallback;
  if (typeof value !== "string") {
    throw new Error(`Invalid ${field} value in profile document.`);
  }
  return value;
}

function nullableStringField(
  data: FirebaseFirestore.DocumentData,
  field: string,
  legacyField: string,
): string | null {
  const value = data[field] ?? data[legacyField] ?? null;
  if (value !== null && typeof value !== "string") {
    throw new Error(`Invalid ${field} value in profile document.`);
  }
  return value;
}

function profilePlan(value: unknown, uid: string): Profile["plan"] {
  const plan = value ?? "free";
  if (plan === "free" || plan === "premium") return plan;
  throw new Error(`Invalid profile plan for user ${uid}.`);
}

function profileTheme(value: unknown, uid: string): Profile["theme_template"] {
  const theme = value ?? "classic";
  if (theme === "classic" || theme === "modern" || theme === "dark") {
    return theme;
  }
  throw new Error(`Invalid profile theme for user ${uid}.`);
}

function profileLanguage(value: unknown, uid: string): Profile["language"] {
  const language = value ?? null;
  if (language === null || language === "ar" || language === "fr" || language === "en") {
    return language;
  }
  throw new Error(`Invalid profile language for user ${uid}.`);
}

function profileServices(value: unknown, uid: string): string[] {
  const services = value ?? [];
  if (!Array.isArray(services) || !services.every((service) => typeof service === "string")) {
    throw new Error(`Invalid profile services for user ${uid}.`);
  }
  return services;
}

function profileWorkCategory(
  data: FirebaseFirestore.DocumentData,
  uid: string,
): Profile["work_category"] {
  const value = stringField(data, "work_category", "workCategory");
  if (isWorkCategory(value)) {
    return value;
  }
  console.warn("[public-profile] Unknown work category", { uid });
  return "";
}

function profileWorkNature(
  data: FirebaseFirestore.DocumentData,
  uid: string,
): Profile["work_nature"] {
  const value = stringField(data, "work_nature", "workNature");
  if (isWorkNature(value)) {
    return value;
  }
  console.warn("[public-profile] Unknown work nature", { uid });
  return "";
}

function isWorkCategory(value: string): value is Profile["work_category"] {
  return value === "" || workCategories.some((category) => category.id === value);
}

function isWorkNature(value: string): value is Profile["work_nature"] {
  return value === "" || workNatures.some((nature) => nature.id === value);
}

export function isProfilePublished(data: FirebaseFirestore.DocumentData) {
  for (const field of ["is_published", "isPublished", "published"]) {
    if (typeof data[field] === "boolean") return data[field];
  }
  return data.status === "published";
}

export function readProfile(data: FirebaseFirestore.DocumentData, uid: string): Profile {
  const plan = profilePlan(data.plan, uid);
  const publicId = stringField(data, "public_id", "publicId", uid);
  const username = plan === "premium"
    ? stringField(data, "username", "slug", publicId)
    : publicId;
  const profile: Profile = {
    user_id: uid,
    username,
    public_id: publicId,
    full_name: stringField(data, "full_name", "fullName"),
    job_title: stringField(data, "job_title", "jobTitle"),
    company: stringField(data, "company", "companyName"),
    bio: stringField(data, "bio", "description"),
    photo_url: nullableStringField(data, "photo_url", "photoUrl"),
    logo_url: nullableStringField(data, "logo_url", "logoUrl"),
    theme_template: profileTheme(data.theme_template ?? data.themeTemplate, uid),
    theme_color: stringField(data, "theme_color", "themeColor", "#0F766E"),
    language: profileLanguage(data.language, uid),
    services: profileServices(data.services, uid),
    plan,
    is_published: isProfilePublished(data),
    work_category: profileWorkCategory(data, uid),
    work_nature: profileWorkNature(data, uid),
  };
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
    if (usernameDoc.exists) {
      const uid = usernameDoc.get("uid");
      if (typeof uid !== "string") {
        console.warn("[public-profile] Invalid username reservation", { username: normalized });
        return null;
      }
      profileDoc = await db.collection("profiles").doc(uid).get();
      if (!profileDoc.exists) {
        console.warn("[public-profile] Username reservation has no profile", {
          username: normalized,
          uid,
        });
        return null;
      }
    } else {
      for (const field of ["username", "slug"]) {
        const matches = await db
          .collection("profiles")
          .where(field, "==", normalized)
          .limit(1)
          .get();
        if (matches.empty) continue;
        profileDoc = matches.docs[0];
        break;
      }
      if (!profileDoc.exists) return null;
    }
  }

  const uid = profileDoc.id;
  const data = profileDoc.data();
  if (!data) return null;
  const profile = readProfile(data, uid);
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
