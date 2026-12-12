import { db } from "./db";
import { users, interests, sessions } from "./schema";
import { count, eq, gt, desc, ilike, and, or } from "drizzle-orm";
export async function report() {
  const [customers, active, signals] = await Promise.all([
    db.$count(users, eq(users.role, "Customer")),
    db.$count(sessions, gt(sessions.expires, new Date())),
    db
      .select({ category: interests.category, total: count() })
      .from(interests)
      .groupBy(interests.category),
  ]);
  return { customers, active, signals };
}
export async function directory(query: string, page: number) {
  const where = and(
    eq(users.role, "Customer"),
    or(
      ilike(users.name, "%" + query + "%"),
      ilike(users.email, "%" + query + "%"),
    ),
  );
  const rows = await db
    .select({ name: users.name, email: users.email, created: users.created })
    .from(users)
    .where(where)
    .orderBy(desc(users.created))
    .limit(10)
    .offset(page * 10);
  return { rows, total: await db.$count(users, where) };
}
