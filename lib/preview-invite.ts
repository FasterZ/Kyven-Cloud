import { randomBytes } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { client, db } from "./db";
import { users, enrollment } from "./schema";
import { fingerprint } from "./security";
import { eq } from "drizzle-orm";
async function issue() {
  const host = process.env.PREVIEW_HOST;
  if (
    !host?.match(/^3000-[a-z0-9]+\.e2b\.app$/) ||
    new URL(process.env.DATABASE_URL!).hostname !== "127.0.0.1"
  )
    throw Error();
  const code = randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + 86400000);
  await db.transaction(async (tx) => {
    if (await tx.$count(users, eq(users.role, "Super Admin"))) throw Error();
    await tx.delete(enrollment);
    await tx.insert(enrollment).values({ hash: fingerprint(code), expires });
    await writeFile(
      "PRIVATE-INVITATION.txt",
      `KYVEN CLOUD · Private development owner setup\n\nDo not share this file. Anyone with this code can claim the preview owner account until it is used or expires. Delete after enrollment.\n\nOpen the preview in a new browser tab: https://${host}/setup\n\nOne-time invitation code:\n${code}\n\nExpires: ${expires.toUTCString()} or sooner if the temporary environment is destroyed.\nUse a new email, unique test password and authenticator. After signup wait for the authenticator code to change before signing in. Then choose Edit website.\n`,
      { mode: 0o600 },
    );
  });
  await client.end();
}
issue().catch(() => {
  console.error(
    "Invitation not issued. Check the preview environment and owner status.",
  );
  process.exit(1);
});
