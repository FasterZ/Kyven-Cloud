import { db } from "@/lib/db";
import { credentials, throttle, sameOrigin, options } from "@/lib/security";
import { users, audit } from "@/lib/schema";
import { z } from "zod";
import { hash } from "@node-rs/argon2";
export async function POST(req: Request) {
  if (!sameOrigin(req)) return new Response(null, { status: 403 });
  if (Number(req.headers.get("content-length")) > 2048)
    return new Response(null, { status: 413 });
  const data = credentials
    .extend({ name: z.string().trim().min(2).max(60) })
    .strict()
    .safeParse(await req.json().catch(() => null));
  if (!data.success) return new Response(null, { status: 400 });
  const { email, name, password } = data.data;
  try {
    if (
      (await throttle("register:" + email, 4)) ||
      (await throttle("globalRegister", 60))
    )
      return new Response(null, { status: 429 });
    const digest = await hash(password, options);
    return await db.transaction(async (tx) => {
      const [u] = await tx
        .insert(users)
        .values({ name, email, digest })
        .onConflictDoNothing()
        .returning({ id: users.id });
      if (!u) return new Response(null, { status: 409 });
      await tx.insert(audit).values({ user: u.id, event: "Account created" });
      return new Response(null, { status: 201 });
    });
  } catch {
    return new Response(null, { status: 503 });
  }
}
