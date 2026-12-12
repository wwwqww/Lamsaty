# Lamsaty

Mobile-first digital business cards for the Moroccan market. Published free profiles use a permanent UID-based URL; Premium profiles can use a custom URL. Both can be opened from an NFC card or QR code.

The website uses Next.js on Vercel, Firebase Authentication, Cloud Firestore, and Cloud Storage. The Firebase project is intended to be shared with the Flutter app; this repository contains the website only. See [FIREBASE_MIGRATION_WEBSITE.md](./FIREBASE_MIGRATION_WEBSITE.md) for the Firestore contract and deployment steps.

## Local setup

Requirements: Node.js 20.9 or newer.

1. Install packages with `npm install`.
2. The public Firebase web configuration defaults to project `lamsaty-adb36`; set `NEXT_PUBLIC_FIREBASE_*` only when overriding that project. Set `NEXT_PUBLIC_SITE_URL` to the canonical site origin. Vercel requires `FIREBASE_ADMIN_PROJECT_ID`, `FIREBASE_ADMIN_CLIENT_EMAIL`, and `FIREBASE_ADMIN_PRIVATE_KEY` for server routes, pages, and actions. Never expose the Admin private key with a `NEXT_PUBLIC_` prefix.
3. In Firebase Console, enable Email/Password, add `lamsaty.vercel.app` (and any custom site domain) under Authentication > Settings > Authorized domains, configure the custom email action handler at `/auth/callback`, and create Firestore and Storage.
4. Start the website:

   ```sh
   npm run dev
   ```

5. Open `http://localhost:3000`, create an account, verify its email, log in, then edit and publish the card in `/dashboard`.

The website expects new Firebase Auth accounts. Existing Supabase users and data are not migrated automatically.

## Firebase administration

Deploy Firestore and Storage rules from this folder using Firebase CLI:

```sh
npx firebase-tools deploy --project lamsaty-adb36 --only firestore,storage
```

After creating and verifying the admin account, grant its Firebase UID the custom claim:

```sh
npm run set-admin -- <firebase-auth-uid>
```

Sign out and back in to refresh the ID token. Admin-only operations include managing orders and exporting CSV. Profile owners cannot change their own plan.

To create local demo profiles, set `DEMO_PASSWORD` (at least 12 characters) in `.env.local`, then run `npm run seed`. Do not run this against production data without reviewing the demo records first.

## Checks

```sh
npm run typecheck
npm run lint
npm run build
```

The website and Flutter app should use the same Firebase Auth UID and Firestore paths. The old `supabase/migrations/` files remain as historical schema references; they are not used by the website.
