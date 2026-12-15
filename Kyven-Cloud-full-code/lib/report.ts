import { db } from "./db";
import { users, interests, sessions, audit } from "./schema";
import {
  count,
  eq,
  gt,
  desc,
  ilike,
  and,
  or,
  isNull,
  isNotNull,
  sql,
} from "drizzle-orm";
export async function report() {
  const [customers, active, signals, verified] = await Promise.all([
    db.$count(users, eq(users.role, "Customer")),
    db.$count(sessions, gt(sessions.expires, new Date())),
    db
      .select({ category: interests.category, total: count() })
      .from(interests)
      .groupBy(interests.category)
      .orderBy(desc(count())),
    db.$count(
      users,
      and(eq(users.role, "Customer"), isNotNull(users.verified)),
    ),
  ]);
  return { customers, active, signals, verified };
}
export async function directory(query: string, page: number, filter = "") {
  const where = and(
    eq(users.role, "Customer"),
    filter === "verified"
      ? isNotNull(users.verified)
      : filter === "unverified"
        ? isNull(users.verified)
        : undefined,
    or(
      ilike(users.name, "%" + query + "%"),
      ilike(users.email, "%" + query + "%"),
    ),
  );
  const rows = await db
    .select({
      name: users.name,
      email: users.email,
      created: users.created,
      verified: users.verified,
    })
    .from(users)
    .where(where)
    .orderBy(desc(users.created), desc(users.id))
    .limit(10)
    .offset(page * 10);
  return { rows, total: await db.$count(users, where) };
}
export async function activity(query: string, page: number, limit = 15) {
  const where = or(
    ilike(users.name, "%" + query + "%"),
    ilike(audit.event, "%" + query + "%"),
  );
  const base = db
    .select({
      id: audit.id,
      name: users.name,
      role: users.role,
      event: audit.event,
      time: audit.created,
    })
    .from(audit)
    .innerJoin(users, eq(users.id, audit.user))
    .where(where);
  const rows = await base
    .orderBy(desc(audit.created), desc(audit.id))
    .limit(limit)
    .offset(page * limit);
  const [result] = await db
    .select({ total: count() })
    .from(audit)
    .innerJoin(users, eq(users.id, audit.user))
    .where(where);
  return { rows, total: result.total };
}
export async function daily(days: number) {
  const day = sql<string>`to_char(${users.created} at time zone 'UTC','YYYY-MM-DD')`;
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  start.setUTCDate(start.getUTCDate() - days + 1);
  const data = await db
    .select({ day, total: count() })
    .from(users)
    .where(
      and(
        eq(users.role, "Customer"),
        sql`${users.created} >= ${start.toISOString()}::timestamptz`,
      ),
    )
    .groupBy(day);
  return Array.from({ length: days }, (_, i) => {
    const day = new Date(start.valueOf() + i * 86400000)
      .toISOString()
      .slice(0, 10);
    return { day, total: data.find((d) => d.day === day)?.total ?? 0 };
  });
}
