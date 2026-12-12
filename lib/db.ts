import { published } from "./content";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { settings } from "./schema";
import { eq } from "drizzle-orm";
import { cache } from "react";
export const client = postgres(process.env.DATABASE_URL!, {
  prepare: false,
  max: 5,
  onnotice: () => {},
});
export const db = drizzle(client);
export const site = cache(async () =>
  published(
    (await db.select().from(settings).where(eq(settings.key, "storefront")))[0]
      .value,
  ),
);
