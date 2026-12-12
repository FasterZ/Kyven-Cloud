import {
  pgTable,
  text,
  integer,
  uuid,
  timestamp,
  jsonb,
  primaryKey,
  index,
} from "drizzle-orm/pg-core";
const id = () => uuid("id").defaultRandom().primaryKey();
const created = () =>
  timestamp("created", { withTimezone: true }).defaultNow().notNull();
const ref = () =>
  uuid("user_id")
    .references(() => users.id)
    .notNull();
export const roles = pgTable("roles", { name: text().primaryKey() });
export const grants = pgTable(
  "permissions",
  {
    role: text()
      .references(() => roles.name)
      .notNull(),
    action: text().notNull(),
  },
  (t) => [primaryKey({ columns: [t.role, t.action] })],
);
export const users = pgTable("users", {
  id: id(),
  name: text().notNull(),
  email: text().unique().notNull(),
  digest: text().notNull(),
  role: text()
    .notNull()
    .default("Customer")
    .references(() => roles.name),
  verified: timestamp({ withTimezone: true }),
  factor: text(),
  lastStep: integer().default(0).notNull(),
  created: created(),
});
export const sessions = pgTable(
  "sessions",
  {
    id: id(),
    user: ref(),
    expires: timestamp({ withTimezone: true }).notNull(),
    role: text().notNull(),
    created: created(),
  },
  (t) => [index().on(t.user)],
);
export const audit = pgTable(
  "audit_logs",
  { id: id(), user: ref(), event: text().notNull(), created: created() },
  (t) => [index().on(t.user, t.created)],
);
export const attempts = pgTable("attempts", {
  key: text().primaryKey(),
  hits: integer().notNull(),
  created: created(),
});
export const tokens = pgTable(
  "tokens",
  {
    hash: text().primaryKey(),
    user: ref(),
    purpose: text().notNull(),
    created: created(),
  },
  (t) => [index().on(t.user)],
);
export const interests = pgTable(
  "interests",
  { user: ref(), category: text().notNull(), created: created() },
  (t) => [primaryKey({ columns: [t.user, t.category] })],
);
import type { Site } from "./content";
export const settings = pgTable("site_settings", {
  key: text().primaryKey(),
  value: jsonb().$type<Site>().notNull(),
});
export const revisions = pgTable("site_revisions", {
  id: id(),
  user: ref(),
  created: created(),
  snapshot: jsonb().$type<Site>().notNull(),
});
export const assets = pgTable("media_assets", {
  id: id(),
  user: ref(),
  created: created(),
  webp: text().notNull(),
});
export const enrollment = pgTable("owner_invites", {
  hash: text().primaryKey(),
  expires: timestamp({ withTimezone: true }).notNull(),
});
