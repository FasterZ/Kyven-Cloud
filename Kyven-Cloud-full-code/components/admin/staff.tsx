"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  actions,
  allowed,
  names,
  staffRoles,
  type StaffRole,
} from "@/lib/roles";
import { ShieldCheck } from "lucide-react";
export function Staff({
  permissions,
  members,
}: {
  permissions: { role: string; action: string }[];
  members: { id: string; name: string; email: string; role: string }[];
}) {
  const [selected, choose] = useState<StaffRole>("Admin"),
    [member, setMember] = useState(""),
    [pending, start] = useTransition(),
    [busy, toggle] = useState(false),
    [msg, note] = useState("");
  const router = useRouter();
  const prior = actions.filter((a) =>
    permissions.some((p) => p.role === selected && p.action === a),
  );
  const target = members.find((m) => m.id === member);
  return (
    <div className="dual staff">
      <section>
        <h3>Staff accounts</h3>
        <p>
          Only enrolled staff can change roles. Customer accounts and owner
          access are protected.
        </p>
        {members.map((x) => (
          <div className="event" key={x.id}>
            <ShieldCheck />
            <div>
              <b>{x.name}</b>
              <small>{x.email}</small>
              <small>{x.role}</small>
            </div>
            {x.role !== "Super Admin" && (
              <button
                className="bluebtn"
                onClick={() => {
                  setMember(x.id);
                  note("");
                }}
              >
                Manage
              </button>
            )}
          </div>
        ))}
      </section>
      <section>
        <h3>{target ? "Manage " + target.name : "Role permissions"}</h3>
        <form
          key={target?.id ?? selected + prior.join()}
          onSubmit={async (e) => {
            e.preventDefault();
            if (
              !confirm(
                target
                  ? "Apply this role and end this staff member’s sessions?"
                  : "Save this role and sign out everyone with this role?",
              )
            )
              return;
            const form = e.currentTarget,
              d = new FormData(form);
            const request = target
              ? {
                  action: "access",
                  id: target.id,
                  role: d.get("role"),
                  prior: target.role,
                }
              : {
                  action: "grants",
                  role: selected,
                  prior,
                  selected: d.getAll("grant"),
                };
            toggle(true);
            note("Saving…");
            try {
              const r = await fetch("/api/staff", {
                method: "POST",
                body: JSON.stringify({
                  request,
                  password: d.get("password"),
                  code: d.get("code"),
                }),
              });
              if (!r.ok) {
                note(
                  r.status === 409
                    ? "Access changed. Reload before retrying."
                    : r.status === 429
                      ? "Too many attempts. Wait 10 minutes."
                      : "Not saved. Check your password and use a fresh code.",
                );
                return;
              }
              note("Saved. Affected sessions have been revoked.");
              setMember("");
              start(() => router.refresh());
            } catch {
              note("Could not confirm changes. Reload to check.");
            } finally {
              toggle(false);
              form
                .querySelectorAll<HTMLInputElement>(
                  "input:not([type=checkbox])",
                )
                .forEach((el) => (el.value = ""));
            }
          }}
        >
          <fieldset disabled={pending || busy}>
            {target ? (
              <>
                <label>
                  Staff role
                  <select defaultValue={target.role} name="role">
                    {staffRoles.map((r) => (
                      <option key={r}>{r}</option>
                    ))}
                  </select>
                </label>
                <p>
                  Choose the existing role to revoke sessions without changing
                  permissions.
                </p>
                <button
                  className="bluebtn"
                  type="button"
                  onClick={() => setMember("")}
                >
                  Back to permissions
                </button>
              </>
            ) : (
              <>
                <label>
                  Role
                  <select
                    aria-label="Staff role"
                    value={selected}
                    onChange={(e) => {
                      choose(e.target.value as StaffRole);
                      note("");
                    }}
                  >
                    {staffRoles.map((r) => (
                      <option key={r}>{r}</option>
                    ))}
                  </select>
                </label>
                {allowed[selected].map((a) => (
                  <label key={a}>
                    <input
                      type="checkbox"
                      name="grant"
                      value={a}
                      defaultChecked={prior.includes(a)}
                    />{" "}
                    {names[a]}
                  </label>
                ))}
              </>
            )}
            <p>
              Confirm with your password and a new authenticator code. A code
              used to sign in cannot be reused.
            </p>
            <label>
              Current password
              <input
                type="password"
                name="password"
                autoComplete="current-password"
                required
              />
            </label>
            <label>
              Authenticator code
              <input
                name="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                required
              />
            </label>
            <button className="bluebtn">
              {target ? "Apply and sign out staff" : "Save permissions"}
            </button>
          </fieldset>
        </form>
        <small role="status">{msg}</small>
      </section>
    </div>
  );
}
