"use client";
import { useState } from "react";
import { Button } from "./ui/button";
export default function Security({
  purpose,
  email,
}: {
  purpose: "reset" | "verify" | "change";
  email?: string;
}) {
  const [pending, setPending] = useState(false),
    [sent, setSent] = useState(false),
    [error, fail] = useState("");
  const action = purpose === "change" ? "change" : sent ? "confirm" : "request";
  return (
    <form
      className="panel grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setPending(true);
        fail("");
        try {
          const r = await fetch("/api/identity", {
            method: "POST",
            body: JSON.stringify({
              action,
              purpose,
              email,
              ...Object.fromEntries(new FormData(e.currentTarget)),
            }),
          });
          if (!r.ok) {
            fail(
              r.status === 503
                ? "This service is unavailable. Please try later."
                : r.status === 429
                  ? "Please wait 10 minutes and retry."
                  : purpose === "change"
                    ? "Check your current password and choose a different new password."
                    : "Check the details and try again. Codes expire in 15 minutes.",
            );
            return;
          }
          if (action === "request") {
            setSent(true);
            return;
          }
          window.location.replace("/login");
        } catch {
          fail("Check your connection and try again.");
        } finally {
          setPending(false);
        }
      }}
    >
      <h3>
        {purpose === "reset"
          ? "Reset password"
          : purpose === "change"
            ? "Change password"
            : "Verify your email"}
      </h3>
      {action === "request" && purpose === "reset" && (
        <label>
          Email address
          <input name="email" type="email" autoComplete="email" required />
        </label>
      )}
      {action === "change" && (
        <label>
          Current password
          <input
            type="password"
            name="old"
            required
            autoComplete="current-password"
          />
        </label>
      )}
      {sent && (
        <label>
          If your account is eligible, check your email for a one-time code.
          <input
            name="code"
            required
            autoComplete="one-time-code"
            placeholder="Paste code"
          />
        </label>
      )}
      {purpose !== "verify" && action !== "request" && (
        <label>
          New password
          <input
            type="password"
            name="password"
            required
            autoComplete="new-password"
            minLength={12}
            maxLength={128}
            placeholder="12–128 characters"
          />
        </label>
      )}
      {action !== "request" && (
        <small>You’ll be signed out on all devices.</small>
      )}
      {error && (
        <div role="alert" className="text-rose-300 text-sm">
          {error}
        </div>
      )}
      <Button disabled={pending}>
        {pending
          ? "Please wait…"
          : action === "request"
            ? "Request code"
            : action === "change"
              ? "Update password"
              : "Confirm"}
      </Button>
    </form>
  );
}
