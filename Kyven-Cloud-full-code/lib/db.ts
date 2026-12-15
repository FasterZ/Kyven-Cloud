import { getVercelOidcToken } from "@vercel/functions/oidc";
import { content, published } from "./content";
import { initial } from "./initial";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { settings } from "./schema";
import { eq } from "drizzle-orm";
import { cache } from "react";

const supabaseProjectRef = process.env.SUPABASE_PROJECT_REF;
const poolerHost = process.env.POSTGRES_POOLER_HOST;
const databaseName = process.env.POSTGRES_DATABASE;
const useVercelSupabaseToken =
  process.env.VERCEL === "1" &&
  Boolean(supabaseProjectRef && poolerHost && databaseName);

export const hasDatabaseConfiguration = Boolean(
  useVercelSupabaseToken ||
    process.env.POSTGRES_URL ||
    process.env.POSTGRES_PRISMA_URL ||
    process.env.POSTGRES_URL_NON_POOLING ||
    process.env.DATABASE_URL,
);

function supabasePoolerUrl() {
  if (!supabaseProjectRef || !poolerHost || !databaseName)
    throw new Error("Supabase Vercel database settings are incomplete");
  if (!/^[a-z0-9]+$/i.test(supabaseProjectRef))
    throw new Error("SUPABASE_PROJECT_REF has an invalid format");

  return `postgres://postgres.${supabaseProjectRef}@${poolerHost}:6543/${encodeURIComponent(databaseName)}?sslmode=require&options=-c%20jit%3Dtrue`;
}

async function supabaseDatabaseToken() {
  if (!supabaseProjectRef || !/^[a-z0-9]+$/i.test(supabaseProjectRef))
    throw new Error("SUPABASE_PROJECT_REF is missing or invalid");

  const oidcToken = await getVercelOidcToken();
  const response = await fetch(
    `https://api.vercel.com/v1/integrations/resources/${supabaseProjectRef}/token?role=postgres`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${oidcToken}` },
      cache: "no-store",
    },
  );

  if (!response.ok)
    throw new Error(`Supabase database token request failed (${response.status})`);

  const body = (await response.json()) as { token?: unknown };
  if (typeof body.token !== "string" || !body.token)
    throw new Error("Supabase database token response was invalid");
  return body.token;
}

const directDatabaseUrl =
  process.env.POSTGRES_URL ??
  process.env.POSTGRES_PRISMA_URL ??
  process.env.POSTGRES_URL_NON_POOLING ??
  process.env.DATABASE_URL;
const connectionString = useVercelSupabaseToken
  ? supabasePoolerUrl()
  : (directDatabaseUrl ??
    "postgres://unconfigured:unconfigured@127.0.0.1:1/unconfigured");

export const client = postgres(connectionString, {
  ...(useVercelSupabaseToken
    ? { password: supabaseDatabaseToken, ssl: "require" as const }
    : {}),
  prepare: false,
  max: 5,
  connect_timeout: 3,
  onnotice: () => {},
});
export const db = drizzle(client);

export function isMissingRelation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "42P01"
  );
}

export const site = cache(async () => {
  // Keep the public landing page available while a brand-new database is being connected.
  if (!hasDatabaseConfiguration) return published(initial);

  try {
    const [row] = await db
      .select()
      .from(settings)
      .where(eq(settings.key, "storefront"));
    return published(row ? content.parse(row.value) : initial);
  } catch (error) {
    // A missing CMS table is a setup problem, not a reason to return a blank 500 page.
    if (isMissingRelation(error)) return published(initial);
    throw error;
  }
});
