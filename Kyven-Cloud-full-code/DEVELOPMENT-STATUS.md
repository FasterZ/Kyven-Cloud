# Kyven Cloud — source package status

This is a source snapshot of the local working tree, prepared for re-upload to Git. It includes local, uncommitted catalog/order/invoice work and the requested six-character customer password minimum. It is not a Git repository export and contains no Git history.

## Scope and readiness
- Includes the storefront/CMS, catalog and plan-management code, and local order/invoice foundation present in this working tree.
- Does not include configured live payment processing/manual payment verification or automatic service provisioning. Do not mark an order paid without verified payment or provision a service without an explicitly configured workflow.
- No real product inventory, provider credentials, production customer database, private invitation, or production database secret is included.
- This package is not a production release. Verify the target database, backups, migrations, payment configuration, and security settings before production use.
- Customer password minimum is six characters as requested; longer unique passwords are safer. Privileged staff/owner step-up and offline bootstrap retain stricter requirements.

## Validation in this packaging pass
- `npm run check` passed (TypeScript, ESLint, Drizzle check).
- Focused password-policy test passed (6–128 characters).
- Full database/browser suites and a production build were not rerun while preparing this ZIP.

## Exclusions
The archive omits `.git` history, dependency/build caches, environment files, private invitations, key/token-looking files, internal operational status history, local uploads/screenshots, old ZIPs/patches, and generated outputs. It includes application source, migrations, tests, public assets, and ordinary project documentation.

Some bundled reference artwork may require license review before commercial use.
