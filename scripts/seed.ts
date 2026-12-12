import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth, type UserRecord } from "firebase-admin/auth";
import { FieldValue, getFirestore } from "firebase-admin/firestore";

const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID;
const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, "\n");
const password = process.env.DEMO_PASSWORD;
if (!projectId || !clientEmail || !privateKey) {
  throw new Error("Set FIREBASE_ADMIN_PROJECT_ID, FIREBASE_ADMIN_CLIENT_EMAIL, and FIREBASE_ADMIN_PRIVATE_KEY.");
}
if (process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID !== projectId) {
  throw new Error("Firebase Admin and web project IDs must match.");
}
if (!password || password.length < 12) throw new Error("Set DEMO_PASSWORD to a password with at least 12 characters.");

const app = getApps()[0] ?? initializeApp({
  credential: cert({ projectId, clientEmail, privateKey }),
});
const auth = getAuth(app);
const db = getFirestore(app);

const demos = [
  {
    email: "demo-classic@example.com",
    username: "demo-classic",
    full_name: "Salma El Idrissi",
    job_title: "Architecte",
    company: "Atelier Atlas",
    bio: "Architecture durable et espaces qui rapprochent les gens.",
    plan: "free" as const,
    theme_template: "classic" as const,
    theme_color: "#0f766e",
    language: "fr" as const,
    work_category: "real_estate" as const,
    work_nature: "business" as const,
    services: [],
    links: [
      { kind: "call" as const, value: "+212600000001" },
      { kind: "email" as const, value: "salma@example.com" },
      { kind: "website" as const, value: "https://example.com" },
      { kind: "linkedin" as const, value: "salma-el-idrissi" },
    ],
  },
  {
    email: "demo-premium@example.com",
    username: "demo-premium",
    full_name: "Youssef Benali",
    job_title: "Créateur de produits",
    company: "Nour Studio",
    bio: "Design, artisanat marocain et objets du quotidien.",
    plan: "premium" as const,
    theme_template: "dark" as const,
    theme_color: "#d7a85a",
    language: "ar" as const,
    work_category: "creative" as const,
    work_nature: "business" as const,
    services: ["تصميم المنتجات", "استشارات العلامة التجارية"],
    links: [
      { kind: "call" as const, value: "+212600000002" },
      { kind: "whatsapp" as const, value: "+212600000002" },
      { kind: "instagram" as const, value: "@nour.studio" },
      { kind: "location" as const, value: "Marrakech, Morocco" },
    ],
  },
];

async function findOrCreateUser(email: string, fullName: string) {
  let user: UserRecord | undefined;
  try {
    user = await auth.getUserByEmail(email);
  } catch (reason) {
    const code =
      reason && typeof reason === "object" && "code" in reason && typeof reason.code === "string"
        ? reason.code
        : undefined;
    if (code !== "auth/user-not-found") throw reason;
  }

  if (user) {
    const updated = await auth.updateUser(user.uid, {
      password, emailVerified: true, displayName: fullName,
    });
    return updated.uid;
  }
  const created = await auth.createUser({
    email, password, emailVerified: true, displayName: fullName,
  });
  return created.uid;
}

for (const demo of demos) {
  const uid = await findOrCreateUser(demo.email, demo.full_name);
  const profileRef = db.collection("profiles").doc(uid);
  const usernameRef = db.collection("usernames").doc(demo.username);
  await db.runTransaction(async (transaction) => {
    const usernameSnapshot = await transaction.get(usernameRef);
    if (usernameSnapshot.exists && usernameSnapshot.get("uid") !== uid) {
      throw new Error(`Username ${demo.username} is already reserved by another account.`);
    }
    transaction.set(usernameRef, { uid, updated_at: FieldValue.serverTimestamp() });
    transaction.set(profileRef, {
      user_id: uid,
      username: demo.username,
      full_name: demo.full_name,
      job_title: demo.job_title,
      company: demo.company,
      bio: demo.bio,
      photo_url: null,
      logo_url: null,
      plan: demo.plan,
      theme_template: demo.theme_template,
      theme_color: demo.theme_color,
      language: demo.language,
      services: demo.services,
      is_published: true,
      work_category: demo.work_category,
      work_nature: demo.work_nature,
      updated_at: FieldValue.serverTimestamp(),
      created_at: FieldValue.serverTimestamp(),
    }, { merge: true });
  });

  const linksRef = profileRef.collection("links");
  const existingLinks = await linksRef.get();
  const batch = db.batch();
  existingLinks.docs.forEach((document) => batch.delete(document.ref));
  demo.links.forEach((link, sort_order) => {
    const linkRef = linksRef.doc(link.kind);
    batch.set(linkRef, { ...link, user_id: uid, sort_order });
  });
  await batch.commit();
}

console.log("Seeded two published demo profiles. Both accounts use DEMO_PASSWORD.");
