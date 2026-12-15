"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";

export function ProfileEditor({
  name,
  email,
  version,
}: {
  name: string;
  email: string;
  version: number;
}) {
  const [value, setValue] = useState(name);
  const [currentVersion, setVersion] = useState(version);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="account-profile"
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        setMessage("");
        try {
          const response = await fetch("/api/account/profile", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name: value, version: currentVersion }),
          });
          if (response.status === 409) {
            setMessage(
              "Your profile changed in another session. Reload to review it.",
            );
            return;
          }
          if (!response.ok) {
            setMessage("Could not save profile changes. Please retry.");
            return;
          }
          const saved = (await response.json()) as {
            name: string;
            version: number;
          };
          setValue(saved.name);
          setVersion(saved.version);
          setMessage("Profile saved.");
        } catch {
          setMessage("Connection failed. Please retry.");
        } finally {
          setBusy(false);
        }
      }}
    >
      <label>
        Display name
        <input
          name="name"
          value={value}
          minLength={2}
          maxLength={60}
          required
          autoComplete="name"
          onChange={(event) => setValue(event.target.value)}
        />
      </label>
      <label>
        Email address
        <input value={email} readOnly aria-label="Email address (read only)" />
        <small>Email changes require a separately verified flow.</small>
      </label>
      <div className="row mt-4">
        <Button type="submit" disabled={busy}>
          {busy ? "Saving…" : "Save profile"}
        </Button>
        <small role="status">{message}</small>
      </div>
    </form>
  );
}
