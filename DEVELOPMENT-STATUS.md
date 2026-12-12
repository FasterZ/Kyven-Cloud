# Kyven Cloud · Development status

**12 December 2026 · Milestone 1 in progress · Not approved for production**

This is a running pre-launch application, not an order-taking site. No customer payment, invoice, provisioned server, external connection, or revenue has been simulated. No external projects changed. Use disposable information and a unique test password in the preview.

## Storefront revision — current status

The website editor was prioritized at the owner’s request. This is not a billing release. The following updates supersede the initial milestone notes below.

- Public storefront now follows the observed StrengthCloud homepage layout, menus and mobile drawer. Original implementation with Kyven content; not certified pixel-identical. Six reference illustrations are for review; obtain permission or replace before commercial use. Other games and server types are informational, not orderable. Commercial policies must be supplied before launch.
- `/admin/website` controls branding, logo, SEO, promo text, header, nested navigation, mobile links, animated cards, hero, statistics, service details and monthly display amounts by currency, content blocks, simple custom pages and footer links. Drag/reorder, duplicate, add and delete, drafts, publish, desktop/mobile home preview and last 25 version selection. Not an arbitrary page builder. Custom pages use `/p/slug`. Some layout, auth screens, system labels and actions are fixed. No exchange rate conversion or billing prices. Links require maintenance after changing targets.
- PostgreSQL migration 0001 applied (12 tables total). Added site revisions, preview owner invitations and public re-encoded CMS images in PostgreSQL. R2 and private file storage are **not** implemented. No production migration or deployment. No production owner or default password. Single-use preview setup only.
- Optimized build, TypeScript, lint, migration check, identity and browser suites passed. Tested desktop dropdowns, 390px drawer, theme, currency selection, service search, setup QR rendering, owner enrollment API and replay rejection, anonymous/customer CMS rejection, editor draft preview and isolation, heading/menu/custom page updates, publication and restoration, valid media retrieval and invalid media rejection. Temporary test writes restored. Unknown page renders Next.js not-found UI but streamed response returned HTTP 200 rather than 404. Not all permutations, editor controls, concurrency, proxy authentication or browser devices tested. No external provider tests performed.

## Initial foundation record (historical)

- Original responsive landing page, hosting descriptions, features and FAQs. Content, navigation and brand name are read from a seeded PostgreSQL settings record; this is not a visual CMS. Illustrations are bundled assets.
- Customer registration, Auth.js credentials login, sign-out, profile display, recent account events, saving hosting interests, password change and session invalidation. Interests are not orders.
- Staff access requires a verified staff record plus password and authenticator code. Server checks database role, access grants and session validity. A protected overview displays database counts, saved interests and a searchable customer list, with pagination implemented. Only disposable test owners were enrolled and removed; **the business owner has not been enrolled**. Public registration never assigns a staff role.
- Verification and recovery services issue expiring codes, persist only keyed hashes, enforce purpose and single use, and revoke sessions. **Email delivery is not configured**. Password recovery is unavailable and verification is not offered in the preview. An unverified user can sign in and save preferences; this must not convey commercial privileges.

## Milestone register

| # | Status | Remaining work |
|---|---|---|
| 1 Authentication | Partial | Connect and test authenticated delivery and rejected credentials, owner onboarding, account recovery UX, production cookie/proxy policy and security review. |
| 2 Database and roles | Foundation only | Five staff roles plus Customer seeded. Two read grants implemented. Add role/permission management, staff enrollment, revocation tests, indexes/constraints and remaining domain migrations. |
| 3 CMS | Partial — see revision above | Visual editor, all block types, drafts, restore, publishing, reusable content, media, global settings, legal pages, blog, SEO, navigation and footer controls. |
| 4 Products | Storefront display only | Normalized catalog, stock, specifications, badges, ordering, all billing periods, price management and promotions. |
| 5 Client dashboard | Account shell only | All commercial, support, renewal and notification pages. |
| 6 Orders and invoices | Not built | Transactional order flow, coupons, immutable snapshots, minor-unit amounts, PDFs, refunds and reports. |
| 7 Manual payments | Not built | Method manager, private R2 proof uploads and validation, review, reconciliation, idempotency and audit. |
| 8 Services | Not built | Manual assignment, history, panel access and expiry controls; no automatic provisioning. |
| 9 Integrations and Vault | Not built | Per-adapter schemas, permission controls, step-up auth, KMS, encrypted storage, rotation, revocation, audit and outbound controls. |
| 10 Pterodactyl | Not built | Read-only server lookup, resources, assignment, connection/error testing. |
| 11 WHM | Not built | Read-only account lookup, assignment and connection/error testing. |
| 12 Renewals and notifications | Not built | Inngest jobs, configurable reminders, expiry, templates, Resend events and retries. |
| 13 Support | Not built | Tickets, private notes, staff assignment, replies and private files. |
| 14 Security | Partial checks only | Independent review, full authorization matrix, adversarial and concurrency tests, audit retention, recovery drills, monitoring and load testing. |
| 15 Deployment | Not deployed | Isolated managed databases, restricted runtime role, preview and production environments, Vercel, Cloudflare, TLS, DNS, backups, rollback drill and acceptance. |

## Test record

- Next.js optimized build, strict TypeScript, ESLint and Drizzle migration check passed. Production dependency audit reported zero known advisories at run time; not a security guarantee.
- Migration `0000_silly_marten_broadcloak.sql` applied to a real isolated PostgreSQL 19 instance; repeat migration passed. Nine tables: users, sessions, roles, permissions, attempts, tokens, audit_logs, interests, site_settings. Not applied to Supabase. Database is temporary and will not survive destruction of the development sandbox.
- Chromium: 1440×960 and 375×812 landing captures inspected; mobile overflow, category dialog, registration loading state, password-only staff failure, successful staff MFA, replay rejection, customer and anonymous admin API denial, invalid registration origin, customer preferences after reload and database inspection, logout revocation passed. Temporary users removed. Other browsers, proxy cookies, full pagination and full mobile coverage remain untested.
- Identity tests: rejected delivery cleanup, missing transport (503), keyed token storage, purpose mismatch, expiry, concurrent consumption, password change, revocation and throttling passed. Service tests capture codes in memory **without sending email**.
- Security sample: tested admin HTML, session response and overview JSON for generated MFA seed, encrypted seed, password, hash and server keys; no matches. Observed generic auth error logs. Not a comprehensive log/bundle audit or a vault test. No API secret has been connected or tested. No assurance against runtime or key-owner compromise.

## Integrations and known limitations

Auth.js and PostgreSQL are used. A fixed-destination Resend transport exists in source but is disabled, untested with Resend and not vault-backed. No live success or failed authentication verified for any external provider. R2, Inngest, Cloudflare, Pterodactyl, WHM, payment providers, DirectAdmin, Proxmox, Virtualizor, SMTP, webhooks, monitoring and custom adapters are not connected.

Registration initially failed due to an ambiguous SQL column; fixed and retested. Development watcher exhausted sandbox resources; the preview uses `next build` and `next start`. Cross-site iframe cookie restrictions may require opening the preview in a new tab. Registration exposes duplicate-email status; global throttles can be exhausted, expired rows need cleanup, and audit storage is not immutable. Current mail configuration is transitional. No real billing or production data should be entered. None of the 30 owner acceptance criteria has been signed off.
