import { db, hasDatabaseConfiguration, isMissingRelation } from "./db";
import {
  categories,
  products,
  plans,
  features,
  prices,
  audit,
  settings,
} from "./schema";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import type { Site } from "./content";
import { minor, decimal, type Product } from "./product";
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
// Catalogue writes and CMS publication lock the same settings row before touching category links.
export async function syncCategories(tx: Tx, entries: Site["categories"]) {
  await tx.update(categories).set({ retired: true, published: false });
  for (const { name, slug, published } of entries)
    await tx
      .insert(categories)
      .values({ name, slug, published })
      .onConflictDoUpdate({
        target: categories.slug,
        set: { name, published, retired: false },
      });
}
export async function catalog(publicOnly: boolean): Promise<Product[]> {
  if (!hasDatabaseConfiguration) return [];
  try {
    return await db.transaction(
    async (tx) => {
      const rows = await tx
        .select({ item: products })
        .from(products)
        .innerJoin(categories, eq(categories.slug, products.category))
        .where(
          publicOnly
            ? and(
                eq(products.status, "published"),
                eq(categories.published, true),
                eq(categories.retired, false),
              )
            : undefined,
        )
        .orderBy(
          desc(products.featured),
          asc(products.position),
          asc(products.name),
          asc(products.id),
        );
      if (!rows.length) return [];
      const tiers = await tx
        .select()
        .from(plans)
        .where(
          and(
            inArray(
              plans.product,
              rows.map((x) => x.item.id),
            ),
            eq(plans.retired, false),
          ),
        )
        .orderBy(asc(plans.position));
      const ids = tiers.map((x) => x.id);
      if (!ids.length) return [];
      const costs = await tx
        .select()
        .from(prices)
        .where(inArray(prices.plan, ids));
      const extras = await tx
        .select()
        .from(features)
        .where(inArray(features.plan, ids))
        .orderBy(asc(features.position));
      const groups = new Map<string, Product["plans"]>();
      const byId = new Map<string, Product["plans"][number]>();
      for (const p of tiers) {
        const tier = {
          id: p.id,
          name: p.name,
          stock: p.stock,
          specs: p.specs,
          features: [],
          rates: {},
        };
        byId.set(p.id, tier);
        if (!groups.has(p.product)) groups.set(p.product, []);
        groups.get(p.product)!.push(tier);
      }
      for (const x of costs)
        byId.get(x.plan)!.rates[x.currency + "-" + x.months] = decimal(
          x.amount,
        );
      for (const e of extras) byId.get(e.plan)!.features.push(e.label);
      return rows.map(({ item: x }) => ({
        id: x.id,
        name: x.name,
        slug: x.slug,
        category: x.category,
        description: x.description,
        featured: x.featured,
        position: x.position,
        image: x.image,
        badge: x.badge,
        version: x.version,
        status: x.status as Product["status"],
        plans: groups.get(x.id) ?? [],
      }));
    },
      { isolationLevel: "repeatable read", accessMode: "read only" },
    );
  } catch (error) {
    if (isMissingRelation(error)) return [];
    throw error;
  }
}
export class CatalogConflict extends Error {}
export async function saveProduct(input: Product, user: string) {
  return db.transaction(async (tx) => {
    await tx
      .select({ key: settings.key })
      .from(settings)
      .where(eq(settings.key, "storefront"))
      .for("update");
    const { plans: tiers, id, version, ...fields } = input;
    const [old] = id
      ? await tx
          .select()
          .from(products)
          .where(eq(products.id, id))
          .for("update")
      : [];
    if (id && (!old || version !== old.version))
      throw new CatalogConflict("The product changed. Reload and try again.");
    const [category] = await tx
      .select()
      .from(categories)
      .where(eq(categories.slug, input.category));
    if (!category || (category.retired && input.status !== "archived"))
      throw new CatalogConflict("Select an existing category.");
    if (input.status === "published" && !category.published)
      throw new CatalogConflict(
        "Publish the category before publishing this product.",
      );
    const [match] = await tx
      .select({ id: products.id })
      .from(products)
      .where(eq(products.slug, fields.slug));
    if (match && match.id !== id)
      throw new CatalogConflict("This product slug is taken.");
    const [item] = id
      ? await tx
          .update(products)
          .set({ ...fields, version: old.version + 1 })
          .where(eq(products.id, id))
          .returning()
      : await tx.insert(products).values(fields).returning();
    const current = await tx
      .update(plans)
      .set({ retired: true })
      .where(and(eq(plans.product, item.id), eq(plans.retired, false)))
      .returning({ id: plans.id });
    const left = new Set(current.map((x) => x.id));
    for (const [position, p] of tiers.entries()) {
      if (p.id && !left.delete(p.id))
        throw new CatalogConflict("Invalid or outdated plan. Reload the page.");
      const values = {
        name: p.name,
        stock: p.stock,
        specs: p.specs,
        position,
        retired: false,
      };
      const [tier] = p.id
        ? await tx
            .update(plans)
            .set(values)
            .where(and(eq(plans.id, p.id), eq(plans.product, item.id)))
            .returning()
        : await tx
            .insert(plans)
            .values({ ...values, product: item.id })
            .returning();
      await tx.delete(prices).where(eq(prices.plan, tier.id));
      await tx.delete(features).where(eq(features.plan, tier.id));
      await tx.insert(prices).values(
        Object.entries(p.rates).map(([key, price]) => {
          const [currency, months] = key.split("-");
          return {
            plan: tier.id,
            currency,
            months: Number(months),
            amount: minor(price),
          };
        }),
      );
      if (p.features.length)
        await tx
          .insert(features)
          .values(
            p.features.map((label, position) => ({
              plan: tier.id,
              label,
              position,
            })),
          );
    }
    await tx
      .insert(audit)
      .values({
        user,
        event: `Product ${id ? "updated" : "created"} · ${item.status} · ${item.id} · v${item.version}`,
      });
    return { id: item.id, version: item.version };
  });
}
import { codes } from "./product";
// A configured monthly plan supersedes the pre-launch CMS price label; never convert currencies.
export async function storefront(data: Site) {
  const items = (await catalog(true)).filter((p) =>
    data.categories.some((c) => c.slug === p.category),
  );
  const groups = data.categories.map((c) => {
    const list = items.filter((x) => x.category === c.slug);
    if (!list.length) return c;
    const result = { ...c };
    for (const code of codes) {
      const rates = list
        .flatMap((x) => x.plans)
        .filter((t) => t.stock !== 0)
        .map((t) => t.rates[code + "-1"])
        .filter(Boolean)
        .map(minor);
      result[code] = rates.length
        ? decimal(rates.reduce((a, b) => Math.min(a, b)))
        : "";
    }
    return result;
  });
  return { data: { ...data, categories: groups }, items };
}
