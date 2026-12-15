import { actor } from "@/auth";
import { z } from "zod";
import {
  changePassword,
  consume,
  issue,
  password,
  challenge,
} from "@/lib/identity";
import { deliver, mailReady } from "@/lib/mail";
import { sameOrigin, throttle } from "@/lib/security";
const body = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("request"),
    purpose: challenge,
    email: z.string().trim().email().max(254).toLowerCase(),
  }),
  z.object({
    action: z.literal("confirm"),
    purpose: challenge,
    code: z.string().regex(/^[a-f0-9]{48}$/),
    password: password.optional(),
  }),
  z.object({ action: z.literal("change"), old: password, password }),
]);
function status(status: number) {
  return new Response(null, { status });
}
export async function POST(req: Request) {
  if (!sameOrigin(req)) return status(403);
  if (Number(req.headers.get("content-length")) > 2048) return status(413);
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return status(400);
  const input = parsed.data;
  try {
    if (await throttle("identity", 100)) return status(429);
    if (input.action === "change") {
      const u = await actor();
      if (!u) return status(401);
      if (await throttle("password:" + u.id, 5)) return status(429);
      return status(
        (await changePassword(u.id, u.sid, input.old, input.password))
          ? 204
          : 400,
      );
    }
    if (input.action === "confirm") {
      if (input.purpose === "reset" && !input.password) return status(400);
      return status(
        (await consume(input.purpose, input.code, input.password)) ? 204 : 400,
      );
    }
    if (!mailReady()) return status(503);
    if (await throttle("mail:" + input.email, 3)) return status(429);
    if (input.purpose === "verify" && (await actor())?.email !== input.email)
      return status(403);
    await issue(input.email, input.purpose, deliver);
    return status(202);
  } catch {
    console.error(
      JSON.stringify({
        event: "identity_operation_failed",
        action: input.action,
      }),
    );
    return status(503);
  }
}
