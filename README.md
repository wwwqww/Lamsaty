# Lamsaty

Mobile-first digital business cards for the Moroccan market. Each published profile is available at `/{username}` and can be opened from an NFC NTAG215 card or its QR code without an app.

## Requirements

- Node.js 20.9 or newer
- A Supabase project
- Google OAuth credentials if Google sign-in is enabled

## Local setup

1. Install dependencies:

   ```sh
   npm install
   ```

2. Use the same Supabase project configured in the Flutter app. In its SQL Editor, run the migrations in order:
   [`202611120001_initial_schema.sql`](./supabase/migrations/202611120001_initial_schema.sql),
   [`202612110001_contact_wallet.sql`](./supabase/migrations/202612110001_contact_wallet.sql),
   [`202612110002_shared_identity_contract.sql`](./supabase/migrations/202612110002_shared_identity_contract.sql), then
   [`202612120001_auth_signup_reliability.sql`](./supabase/migrations/202612120001_auth_signup_reliability.sql).
3. Create `.env.local` and set:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or `NEXT_PUBLIC_SUPABASE_ANON_KEY`)
   - `NEXT_PUBLIC_SITE_URL` (for local development, `http://localhost:3000`)
   - `NEXT_PUBLIC_GOOGLE_SIGN_IN_ENABLED=true` only after enabling Google in Supabase
   - `DEMO_PASSWORD` (at least 12 characters, for demo seed accounts)
   - `SUPABASE_SERVICE_ROLE_KEY` only when running the local seed script; never expose it with a `NEXT_PUBLIC_` prefix or include it in Flutter.
4. In Supabase Authentication, enable email/password and allow both `http://localhost:3000/auth/callback` and `https://lamsaty.vercel.app/auth/callback` as redirect URLs. Email confirmation is enabled for the current project; users must confirm their email before signing in. Google is optional; configure its client ID and secret before setting the Google sign-in flag. To expose phone OTP in Flutter, enable the phone provider and SMS delivery, then build with `--dart-define=PHONE_OTP_ENABLED=true`.
5. Start the app:

   ```sh
   npm run dev
   ```

6. Open `http://localhost:3000`, create an account, and edit/publish the card in `/dashboard`.

The website and Flutter app use one Supabase database. `profiles.user_id` is the stable identity key; names are display data and usernames are only unique public URL slugs. Links, gallery items, events, orders, lists, and wallet contacts are associated by UUIDs. Both clients use the same work-category and work-nature IDs. A profile must have both classifications before it can be published.

The migrations create the profile, link, gallery, event, order, and contact-wallet tables; row-level policies; ID-based event-recording RPCs; the `profile-media` Storage bucket and its policies; and a trigger that creates a profile for email and Google sign-ups. A newly created profile is unpublished until its owner publishes it. Media uploads are resized/compressed in the browser and are limited to 5 MB after compression.

## Admin access and plans

Admin authorization uses a trusted Supabase `app_metadata.role` claim (not user-editable metadata). After creating the account that should administer the project, set its claim in the Supabase SQL Editor:

```sql
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin"}'::jsonb
where email = 'your-admin-email@example.com';
```

Sign out and back in so the updated claim is present in the session. `/admin` then lists profiles and card orders, creates orders (PVC, metal, or wood), updates order status, and exports CSV. Premium plan assignment is restricted to admins at the database layer; set `profiles.plan` to `premium` from a trusted admin environment/SQL Editor. The database prevents profile owners from changing their own plan.

## Demo profiles

Set `DEMO_PASSWORD` in `.env.local`, then run:

```sh
npm run seed
```

The script creates or updates two published example profiles: `/demo-classic` and `/demo-premium`. Both demo accounts use the configured `DEMO_PASSWORD`.

## Checks

```sh
npm run typecheck
npm run lint
npm run build
```

## Deploy to Vercel

1. Push the project to a Git provider and import it into Vercel. If the repository root also contains the Flutter app, set Vercel's **Root Directory** to `lamsaty.ma`; if this website folder is the repository root, use `.`. Use the Next.js framework preset and Node.js 20.9 or newer.
2. Add `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or `NEXT_PUBLIC_SUPABASE_ANON_KEY`), and `NEXT_PUBLIC_SITE_URL` to Vercel's environment variables for the target environments. Use the same Supabase URL and publishable key as the Flutter app. Set `NEXT_PUBLIC_GOOGLE_SIGN_IN_ENABLED=true` only after Google is enabled in Supabase. `NEXT_PUBLIC_SITE_URL` should be the production site origin.
3. Do not configure `SUPABASE_SERVICE_ROLE_KEY` on the deployed frontend; it is only required by the local seed script.
4. In Supabase Authentication, set the production Site URL and allow `https://your-domain/auth/callback`. Configure Google OAuth's callback URL using the Supabase URL shown in Authentication → Providers.
5. Deploy. Supabase remains responsible for authentication, Postgres, and public profile media; Vercel runs the Next.js application.

## Product behavior

- Public profile reads are limited to published profiles. Gallery reads are also limited to published Premium profiles.
- The signed-in dashboard's `/dashboard/wallet` and Flutter contact wallet read and update the same contact lists and contacts. New contacts are paired by scanning their QR/NFC profile in the Flutter app.
- Profile work category and work nature use the same fixed IDs in the website, app, and Supabase; the database blocks publishing until both are selected.
- Event rows record only the profile owner, event type, coarse device type, optional button kind, and timestamp. They do not store IP addresses or raw user-agent values.
- Free profiles show the Lamsaty badge. Premium profiles have 30-day stats and can publish services and gallery images.
- Arabic switches the profile layout to RTL. Profiles set to “Browser default” choose Arabic, French, or English from the visitor's browser language.
- Username syntax, uniqueness, and reserved names are checked in the UI/server and enforced by a database constraint.
