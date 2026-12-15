import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { verify, hash } from "@node-rs/argon2";
import { eq, and, gt } from "drizzle-orm";
import { randomBytes } from "crypto";
import { db } from "./lib/db";
import { users, sessions, audit, grants } from "./lib/schema";
import { credentials, step, throttle, options } from "./lib/security";
let dummy: Promise<string> | undefined;
export const { auth, handlers } = NextAuth({
  trustHost: true,
  session: { strategy: "jwt", maxAge: 28800 },
  pages: { signIn: "/login" },
  logger: {
    error(e) {
      if (e.name !== "CredentialsSignin")
        console.error(JSON.stringify({ event: "auth_error", type: e.name }));
    },
  },
  providers: [
    Credentials({
      async authorize(input) {
        const data = credentials.safeParse(input);
        if (!data.success) return null;
        const { email, password } = data.data;
        if (
          (await throttle("login:" + email)) ||
          (await throttle("globalLogin", 180))
        )
          return null;
        const [row] = await db
          .select()
          .from(users)
          .where(eq(users.email, email));
        dummy ??= hash(randomBytes(32), options);
        if (!(await verify(row?.digest ?? (await dummy), password)) || !row)
          return null;
        return db.transaction(async (tx) => {
          const [current] = await tx
            .select()
            .from(users)
            .where(eq(users.id, row.id))
            .for("update");
          if (!current || current.digest !== row.digest) return null;
          if (current.role !== "Customer") {
            if (!current.factor || !current.verified) return null;
            const tick = step(email, current.factor, String(input.code ?? ""));
            if (tick <= current.lastStep) return null;
            await tx
              .update(users)
              .set({ lastStep: tick })
              .where(eq(users.id, row.id));
          }
          const [session] = await tx
            .insert(sessions)
            .values({
              user: row.id,
              role: current.role,
              expires: new Date(Date.now() + 28800000),
            })
            .returning();
          await tx.insert(audit).values({ user: row.id, event: "Signed in" });
          return { id: session.id, email, name: current.name };
        });
      },
    }),
  ],
  callbacks: {
    async jwt({ token }) {
      if (!token.sub) return null;
      const [valid] = await db
        .select({ id: sessions.id })
        .from(sessions)
        .innerJoin(users, eq(users.id, sessions.user))
        .where(
          and(
            eq(sessions.id, token.sub),
            gt(sessions.expires, new Date()),
            eq(users.role, sessions.role),
          ),
        );
      return valid ? token : null;
    },
    session({ session, token }) {
      session.user.id = token.sub!;
      return session;
    },
    redirect({ baseUrl }) {
      return baseUrl + "/account";
    },
  },
  events: {
    async signOut(message) {
      if ("token" in message && message.token?.sub)
        await db.delete(sessions).where(eq(sessions.id, message.token.sub));
    },
  },
});
export async function actor() {
  const sid = (await auth())?.user?.id;
  if (!sid) return null;
  const [u] = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      verified: users.verified,
      profileVersion: users.profileVersion,
      created: users.created,
    })
    .from(users)
    .innerJoin(sessions, eq(sessions.user, users.id))
    .where(
      and(
        eq(sessions.id, sid),
        gt(sessions.expires, new Date()),
        eq(users.role, sessions.role),
      ),
    );
  return u ? { ...u, sid } : null;
}
export async function permitted(action: string) {
  const u = await actor();
  if (!u?.verified || u.role === "Customer") return null;
  const [grant] = await db
    .select()
    .from(grants)
    .where(and(eq(grants.role, u.role), eq(grants.action, action)));
  return grant ? u : null;
}
