"use client";
import { QRCodeSVG } from "qrcode.react";
import { useState } from "react";
import { Secret, TOTP } from "otpauth";
import { Button } from "@/components/ui/button";
export default function Setup() {
  const [secret, set] = useState(""),
    [msg, notify] = useState(""),
    [busy, wait] = useState(false);
  return (
    <main className="auth">
      <form
        className="panel grid gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          wait(true);
          try {
            const r = await fetch("/api/setup", {
              method: "POST",
              body: JSON.stringify({
                ...Object.fromEntries(new FormData(e.currentTarget)),
                secret,
              }),
            });
            if (r.ok) {
              window.location.replace("/login?enrolled=1");
              return;
            }
            notify(
              r.status === 409
                ? "An owner already exists or this email is registered."
                : "Check the invitation, password and authenticator code. Invitations expire after 24 hours.",
            );
          } catch {
            notify("Connection failed.");
          } finally {
            wait(false);
          }
        }}
      >
        <h3>Set up preview owner</h3>
        <label>
          Private invitation code
          <input type="password" name="invite" required autoComplete="off" />
        </label>
        <label>
          New owner email
          <input type="email" name="email" required />
        </label>
        <label>
          New password
          <input
            type="password"
            minLength={12}
            maxLength={128}
            required
            name="password"
            autoComplete="new-password"
            placeholder="At least 12 characters"
          />
        </label>
        {!secret ? (
          <Button
            type="button"
            onClick={() => set(new Secret({ size: 20 }).base32)}
          >
            Set up authenticator
          </Button>
        ) : (
          <>
            <p>
              Scan this private QR with your authenticator app. Use the next
              fresh code when you sign in.
            </p>
            <QRCodeSVG
              className="bg-white p-2 mx-auto"
              size={164}
              value={new TOTP({
                issuer: "Kyven Cloud",
                label: "Preview owner",
                secret: Secret.fromBase32(secret),
              }).toString()}
            />
            <label>
              Authenticator code
              <input
                name="code"
                required
                inputMode="numeric"
                pattern="[0-9]{6}"
              />
            </label>
            <Button disabled={busy}>
              {busy ? "Creating…" : "Create owner"}
            </Button>
          </>
        )}
        <small role="alert">{msg}</small>
      </form>
    </main>
  );
}
