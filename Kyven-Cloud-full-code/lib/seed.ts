import { syncCategories } from "./catalog";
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
    const [fresh] = await tx
      .insert(settings)
      .values({ key: "storefront", value: initial })
      .onConflictDoNothing()
      .returning();
    if (!fresh) return;
    await tx
      .insert(grants)
      .values(
        ["Super Admin", "Admin"].flatMap((role) =>
          [
            "overview",
            "accounts.read",
            "audit.read",
            "catalog.edit",
            "orders.read",
            "orders.manage",
            "invoices.read",
            "invoices.manage",
          ].map((action) => ({
            role,
            action,
          })),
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
    await syncCategories(tx, initial.categories);
  });
  await client.end();
}
seed().catch(() => {
  console.error("Seed failed");
  process.exit(1);
});
