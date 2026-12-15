import { verify } from "@node-rs/argon2";
import { and, eq, gt } from "drizzle-orm";
import { db } from "./db";
import { sessions, users } from "./schema";
import { step, throttle } from "./security";
import { actor } from "../auth";
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
// Session, role and TOTP replay counter are checked again inside the write transaction.
export async function ownerOperation(
  password: string,
  code: string,
  write: (tx: Tx, id: string) => Promise<Response>,
) {
  const owner = await actor();
  const deny = () => new Response(null, { status: 403 });
  if (!owner?.verified || owner.role !== "Super Admin") return deny();
  if (await throttle("owner-step:" + owner.id, 8))
    return new Response(null, { status: 429 });
  const [row] = await db
    .select({ digest: users.digest })
    .from(users)
    .where(eq(users.id, owner.id));
  if (!row || !(await verify(row.digest, password))) return deny();
  return db.transaction(async (tx) => {
    const [current] = await tx
      .select()
      .from(users)
      .where(eq(users.id, owner.id))
      .for("update");
    if (
      !current?.factor ||
      !current.verified ||
      current.role !== "Super Admin" ||
      row.digest !== current.digest
    )
      return deny();
    const [session] = await tx
      .select({ id: sessions.id })
      .from(sessions)
      .where(
        and(
          eq(sessions.id, owner.sid),
          eq(sessions.user, current.id),
          eq(sessions.role, current.role),
          gt(sessions.expires, new Date()),
        ),
      )
      .for("update");
    if (!session) return deny();
    const tick = step(current.email, current.factor, code);
    if (tick <= current.lastStep) return deny();
    await tx
      .update(users)
      .set({ lastStep: tick })
      .where(eq(users.id, current.id));
    return write(tx, current.id);
  });
}
