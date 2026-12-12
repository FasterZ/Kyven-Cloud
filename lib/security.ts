import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
} from "node:crypto";
import { TOTP, Secret } from "otpauth";
import { z } from "zod";
import { db } from "./db";
import { attempts } from "./schema";
import { sql } from "drizzle-orm";
export const credentials = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(12).max(128),
});
export const options = { memoryCost: 65536, timeCost: 3, parallelism: 1 };
export function sameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  return (
    !!origin &&
    [
      process.env.AUTH_URL,
      process.env.PREVIEW_HOST && `https://${process.env.PREVIEW_HOST}`,
      process.env.TEST_ORIGIN,
    ].includes(origin)
  );
}
export function fingerprint(s: string) {
  return createHmac("sha256", process.env.AUTH_SECRET!).update(s).digest("hex");
}
export async function throttle(key: string, max = 10) {
  const [row] = await db
    .insert(attempts)
    .values({ key: fingerprint(key), hits: 1 })
    .onConflictDoUpdate({
      target: attempts.key,
      set: {
        hits: sql`case when attempts.created < now()-interval '10 minutes' then 1 else attempts.hits+1 end`,
        created: sql`case when attempts.created < now()-interval '10 minutes' then now() else attempts.created end`,
      },
    })
    .returning();
  return row.hits > max;
}
export function seal(email: string, secret: string) {
  const iv = randomBytes(12),
    cipher = createCipheriv(
      "aes-256-gcm",
      Buffer.from(process.env.MFA_KEY!, "hex"),
      iv,
    );
  cipher.setAAD(Buffer.from(email));
  return Buffer.concat([
    iv,
    cipher.update(secret),
    cipher.final(),
    cipher.getAuthTag(),
  ]).toString("base64");
}
export function step(email: string, sealed: string, code: string) {
  const b = Buffer.from(sealed, "base64"),
    cipher = createDecipheriv(
      "aes-256-gcm",
      Buffer.from(process.env.MFA_KEY!, "hex"),
      b.subarray(0, 12),
    );
  cipher.setAAD(Buffer.from(email));
  cipher.setAuthTag(b.subarray(-16));
  const secret = Secret.fromBase32(
    Buffer.concat([
      cipher.update(b.subarray(12, -16)),
      cipher.final(),
    ]).toString(),
  );
  const now = Date.now();
  const delta = new TOTP({ secret }).validate({
    token: code,
    timestamp: now,
    window: 1,
  });
  return delta === null ? 0 : Math.floor(now / 30000) + delta;
}
