import { db } from "./db";
import { settings, revisions } from "./schema";
import { desc, eq } from "drizzle-orm";
import { createHash } from "crypto";
import {content,type Site } from "./content";
export function tag(value: Site) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}
export async function studio() {
  const [live] = await db
    .select()
    .from(settings)
    .where(eq(settings.key, "storefront"));
  const [draft] = await db
    .select()
    .from(settings)
    .where(eq(settings.key, "draft"));
  const data = draft?.value ?? live.value;
  const versions = await db
    .select({ id: revisions.id, created: revisions.created })
    .from(revisions)
    .orderBy(desc(revisions.created))
    .limit(25);
  return {
    data:content.parse(data),
    token: tag(data),
    versions: versions.map((v) => ({
      id: v.id,
      date: v.created.toUTCString(),
    })),
    unpublished: tag(live.value) !== tag(data),
  };
}
