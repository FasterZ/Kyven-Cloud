import { hash } from "@node-rs/argon2";
import { db, client } from "./db";
import { users, audit } from "./schema";
import { credentials, options, seal } from "./security";
import { Secret } from "otpauth";
async function create() {
  const { email, password } = credentials.parse({
    email: process.env.OWNER_EMAIL,
    password: process.env.OWNER_PASSWORD,
  });
  if (password.length < 12) throw Error("Owner password must be at least 12 characters");
  const secret = Secret.fromBase32(process.env.OWNER_TOTP!);
  if (secret.bytes.length < 20) throw Error();
  const digest = await hash(password, options);
  await db.transaction(async (tx) => {
    const [u] = await tx
      .insert(users)
      .values({
        name: "Owner",
        role: "Super Admin",
        email,
        digest,
        verified: new Date(),
        factor: seal(email, secret.base32),
      })
      .returning({ id: users.id });
    await tx.insert(audit).values({ user: u.id, event: "Owner enrolled" });
  });
  await client.end();
}
create().catch(() => {
  console.error("Owner enrollment failed. Check inputs and unique email.");
  process.exit(1);
});
