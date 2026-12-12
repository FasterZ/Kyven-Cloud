"use client";
import { useState } from "react";
import { signIn, signOut } from "next-auth/react";
import Link from "next/link";
import { Button } from "./ui/button";
import { ArrowRight, LogOut } from "lucide-react";
export function Access({ register = false }: { register?: boolean }) {
  const [busy, set] = useState(false),
    [error, fail] = useState("");
  return (
    <main className="auth">
      <form
        className="panel grid gap-5"
        onSubmit={async (e) => {
          e.preventDefault();
          set(true);
          fail("");
          const input = Object.fromEntries(new FormData(e.currentTarget));
          try {
            if (register) {
              const r = await fetch("/api/register", {
                method: "POST",
                body: JSON.stringify(input),
              });
              if (!r.ok) {
                fail(
                  r.status === 409
                    ? "Email already registered. Sign in instead."
                    : r.status === 429
                      ? "Too many attempts. Try again in 10 minutes."
                      : "Could not register. Check your details and try again.",
                );
                return;
              }
            }
            const result = await signIn("credentials", {
              ...input,
              redirect: false,
            });
            if (result?.ok && !result.error) {
              window.location.replace("/account");
              return;
            }
            fail(
              "Sign-in failed. Check your details and authenticator code or try again later.",
            );
          } catch {
            fail("Connection failed. Please retry.");
          } finally {
            set(false);
          }
        }}
      >
        <h2>{register ? "Create account" : "Welcome back"}</h2>
        {register && (
          <label>
            Full name
            <input
              required
              autoComplete="name"
              minLength={2}
              maxLength={60}
              name="name"
            />
          </label>
        )}
        <label>
          Email address
          <input required type="email" name="email" autoComplete="email" />
        </label>
        <label>
          Password
          <input
            required
            type="password"
            name="password"
            minLength={12}
            maxLength={128}
            placeholder="At least 12 characters"
            autoComplete={register ? "new-password" : "current-password"}
          />
        </label>
        {!register && (
          <label>
            Authenticator code{" "}
            <span className="text-slate-400">(staff only)</span>
            <input
              name="code"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              inputMode="numeric"
            />
          </label>
        )}
        {error && (
          <div role="alert" className="text-rose-300 text-sm">
            {error}
          </div>
        )}
        <Button disabled={busy}>
          {busy ? "Please wait…" : register ? "Create account" : "Sign in"}
          <ArrowRight size={17} />
        </Button>
        <div className="text-sm text-center">
          {register ? "Already registered? " : "New here? "}
          <Link href={register ? "/login" : "/register"}>
            {register ? "Sign in" : "Create account"}
          </Link>
        </div>
        {!register && (
          <Link className="text-center text-sm" href="/recover">
            Password recovery
          </Link>
        )}
      </form>
    </main>
  );
}
export function Logout() {
  return (
    <Button
      variant="outline"
      onClick={async () => {
        await signOut({ redirect: false });
        window.location.replace("/");
      }}
    >
      Sign out <LogOut size={15} />
    </Button>
  );
}
export function Preferences({
  items,
  saved,
}: {
  items: string[];
  saved: string[];
}) {
  const [message, notify] = useState("");
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        notify("Saving…");
        try {
          const r = await fetch("/api/account", {
            method: "POST",
            body: JSON.stringify(
              new FormData(e.currentTarget).getAll("category"),
            ),
          });
          notify(
            r.ok ? "Preferences saved." : "Could not save. Sign in and retry.",
          );
        } catch {
          notify("Connection failed.");
        }
      }}
    >
      <div className="flex flex-wrap gap-6 my-6">
        {items.map((c) => (
          <label key={c}>
            <input
              type="checkbox"
              className="mr-2"
              name="category"
              value={c}
              defaultChecked={saved.includes(c)}
            />
            {c}
          </label>
        ))}
      </div>
      <Button disabled={message === "Saving…"}>Save interests</Button>{" "}
      <small role="status">{message}</small>
    </form>
  );
}
