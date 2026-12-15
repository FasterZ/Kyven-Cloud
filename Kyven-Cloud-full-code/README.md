# Kyven Cloud development build

See DEVELOPMENT-STATUS.md before use. This repository is not a production release.

## Reproduce in isolation

Use Node 20.20+ and an empty, private PostgreSQL database with a restricted login. Do not use an exposed Supabase public schema. Install with `npm ci` and `npx playwright install chromium`. Inject server-only environment variables through the execution environment, including for migration tools:

- `DATABASE_URL` — dedicated Postgres connection; use TLS for remote environments. Tests require host 127.0.0.1.
- `AUTH_SECRET` — random 32 bytes or more, unique per environment. `MFA_KEY` — independent 32 random bytes represented as 64 hexadecimal characters. Never commit keys or pass through NEXT_PUBLIC variables.
- Local tests only: `TEST_ORIGIN=http://localhost:3000`. For a proxied sandbox use `PREVIEW_HOST` (hostname only). Production must remove both, set `AUTH_URL` to the exact HTTPS origin without trailing slash, and trust only a proxy that overwrites forwarded headers. HTTPS and cookies still require deployment testing.
- Leave mail disabled in local tests. Do not configure real provider keys before the vault and security review.

For a brand-new disposable database run `npm run migrate` then `npm run seed`; for an existing database, review/apply additive migrations without reseeding or resetting owner data. Run `npm run check`, `npm run build`, and `npm start`. Against a dedicated **throwaway** PostgreSQL database and local server at `http://localhost:3000`, run `npm test` and `npm run test:browser` with the same local environment. Browser tests temporarily change storefront settings, create and delete test owners, permissions, media and catalog rows, and consume rate-limit capacity; their `finally` blocks restore the saved content. Never run tests on preview, staging or production data.

`lib/owner.ts` is a privileged offline bootstrap command, not a public setup page. Only after independent ownership verification, an operator can inject `OWNER_EMAIL`, `OWNER_PASSWORD` (12–128 characters) and `OWNER_TOTP` (unique authenticator Base32 secret of at least 20 random bytes already enrolled via a private channel) for `npx tsx lib/owner.ts` only. It inserts a new owner, never upgrades an existing address. Clear those variables immediately. No default accounts or reusable credentials ship. Do not share passwords or MFA material in chat.

## Data safety

Keep the migration owner separate from the app role. Never point preview at production. Take encrypted PostgreSQL custom-format dumps before migrations, enable point-in-time recovery and store backup keys independently. Test restore to a fresh isolated instance and reconcile record counts, constraints and security controls. Roll back using the prior compatible build; for destructive schema changes stop writes, restore to a new database, reconcile new writes and switch only after verification. These are proposed operating steps, not configured backups. Preserve MFA keys separately; loss requires controlled reenrollment. Runtime and key administrators are inside the trust boundary.

## Storefront and CMS update

Run both migrations then seed. `storefront` and `draft` are JSONB records; the original `home` record is unused. New publications snapshot the previous storefront into `site_revisions`. CMS access requires the server-side `website.edit` grant. The preview-only one-use invitation utility (`npx tsx lib/preview-invite.ts`) requires a loopback database, PREVIEW_HOST and no existing super admin. It replaces pending invitations. Treat PRIVATE-INVITATION.txt as confidential and never deploy it. The preview bootstrap trusts possession of this invitation as owner identification, **not proof of email ownership**. Remove PREVIEW_HOST outside the sandbox. Test with `node tests/studio.mjs` on a disposable seeded instance BEFORE issuing any invitation. The test changes live site settings temporarily, then restores them. Never run on a real database.

Reference review assets under public/artwork came from the public StrengthCloud homepage (minecraft-hero.webp, hytale-hero.webp, palworld-card.webp, ark-hero.webp, vps-banner.png, bot-hosting-banner.png). No license verification performed. Replace before public commercial deployment or obtain permission.
