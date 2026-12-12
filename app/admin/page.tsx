import { permitted } from "@/auth";
import { report, directory } from "@/lib/report";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { Logout } from "@/components/access";
export default async function Admin({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const u = await permitted("overview");
  if (!u) redirect("/account");
  const { customers, active, signals } = await report();
  const params = await searchParams,
    q = String(params.q || "").slice(0, 100),
    page = Math.max(0, Math.min(parseInt(params.page || "0") || 0, 100000));
  const list = (await permitted("accounts.read"))
    ? await directory(q, page)
    : null;
  return (
    <main className="workspace wrap">
      <div className="row">
        <small>{u.role}</small>
        {(await permitted("website.edit")) && (
          <Button asChild>
            <Link href="/admin/website">Edit website</Link>
          </Button>
        )}
        <Logout />
      </div>
      <h2>Admin overview</h2>
      <div className="grid md:grid-cols-3 gap-5">
        {[
          ["Customers", customers],
          ["Active sessions", active],
          ["Saved interests", signals.reduce((s, x) => s + x.total, 0)],
        ].map(([label, value]) => (
          <section className="panel" key={label}>
            <small>{label}</small>
            <div className="mt-2 text-4xl font-bold">{value}</div>
          </section>
        ))}
      </div>
      {signals.length > 0 && (
        <section className="panel">
          <h3>Hosting interests</h3>
          {signals.map((s) => (
            <p key={s.category}>
              {s.category}: {s.total}
            </p>
          ))}
        </section>
      )}
      {list && (
        <section className="panel">
          <div className="row">
            <h3>Customers ({list.total})</h3>
            <form className="flex gap-2 items-end">
              <input
                placeholder="Name or email"
                aria-label="Customer"
                name="q"
                defaultValue={q}
              />
              <Button>Search</Button>
            </form>
          </div>
          {list.rows.map((r) => (
            <p key={r.email} className="row border-t border-white/10 pt-3">
              {r.name}
              <span>{r.email}</span>
              <small>{r.created.toISOString().slice(0, 10)}</small>
            </p>
          ))}
          {!list.rows.length && <p>No matching customers.</p>}
          <div className="row mt-5">
            {page > 0 && (
              <Link href={{ query: { q, page: page - 1 } }}>Previous</Link>
            )}
            {list.total > (page + 1) * 10 && (
              <Link href={{ query: { q, page: page + 1 } }}>Next</Link>
            )}
          </div>
        </section>
      )}
    </main>
  );
}
