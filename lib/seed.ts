import { initial } from "./initial";
import { db, client } from "./db";
import { settings, roles, grants } from "./schema";
async function seed() {
  await db.transaction(async (tx) => {
    await tx
      .insert(roles)
      .values(
        [
          "Customer",
          "Super Admin",
          "Admin",
          "Billing Manager",
          "Support Staff",
          "Content Manager",
        ].map((name) => ({ name })),
      )
      .onConflictDoNothing();
    await tx
      .insert(grants)
      .values(
        ["Super Admin", "Admin"].flatMap((role) =>
          ["overview", "accounts.read"].map((action) => ({ role, action })),
        ),
      )
      .onConflictDoNothing();
    await tx
      .insert(grants)
      .values(
        ["Super Admin", "Admin", "Content Manager"].map((role) => ({
          role,
          action: "website.edit",
        })),
      )
      .onConflictDoNothing();
    await tx
      .insert(settings)
      .values({ key: "storefront", value: initial })
      .onConflictDoNothing();
  });
  await client.end();
}
seed().catch(() => {
  console.error("Seed failed");
  process.exit(1);
});
