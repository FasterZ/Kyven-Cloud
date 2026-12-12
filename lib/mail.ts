import type { Deliver } from "./identity";
// Auth delivery transport. No arbitrary URLs or redirects. Vault wiring pending.
export function mailReady() {
  return !!(
    process.env.RESEND_SEALED &&
    process.env.RESEND_FROM &&
    process.env.MAIL_KEK
  );
}
import { createDecipheriv } from "node:crypto";
export const deliver: Deliver = async (to, purpose, code) => {
  if (!mailReady()) throw Error("Delivery unavailable");
  const bytes = Buffer.from(process.env.RESEND_SEALED!, "base64");
  const cipher = createDecipheriv(
    "aes-256-gcm",
    Buffer.from(process.env.MAIL_KEK!, "hex"),
    bytes.subarray(0, 12),
  );
  cipher.setAAD(Buffer.from("resend:identity"));
  cipher.setAuthTag(bytes.subarray(-16));
  const key = Buffer.concat([
    cipher.update(bytes.subarray(12, -16)),
    cipher.final(),
  ]);
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
      headers: {
        Authorization: `Bearer ${key.toString()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: process.env.RESEND_FROM,
        to: [to],
        subject:
          purpose === "verify"
            ? "Verify your email address"
            : "Reset your password",
        text: `Enter this one-time code in the requesting browser within 15 minutes:\n\n${code}\n\nIf you didn't request this, ignore this message. Never share this code.`,
      }),
    });
    if (!response.ok) throw Error("Delivery rejected");
  } finally {
    key.fill(0);
  }
};
