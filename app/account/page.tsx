import Security from "@/components/security";
import { mailReady } from "@/lib/mail";
import { actor, permitted } from "@/auth";
import { redirect } from "next/navigation";
import { db, site } from "@/lib/db";
import { interests, audit } from "@/lib/schema";
import { eq, desc } from "drizzle-orm";
import { Logout, Preferences } from "@/components/access";
import Link from "next/link";
import { Button } from "@/components/ui/button";
export default async function Account() {
  const u = await actor();
  if (!u) redirect("/login");
  const saved = await db
    .select()
    .from(interests)
    .where(eq(interests.user, u.id));
  const activity = await db
    .select()
    .from(audit)
    .where(eq(audit.user, u.id))
    .orderBy(desc(audit.created))
    .limit(6);
  return (
    <main className="workspace wrap">
      <div className="row mb-7">
        <h3>Client area</h3>
        {(await permitted("website.edit")) && (
          <Button asChild>
            <Link href="/admin/website">Edit website</Link>
          </Button>
        )}
        <div className="flex gap-3">
          {(await permitted("overview")) && (
            <Button asChild>
              <Link href="/admin">Admin dashboard</Link>
            </Button>
          )}
          <Logout />
        </div>
      </div>
      <div className="grid md:grid-cols-[1fr_2fr] gap-5">
        <div>
          <section className="panel">
            <small>{u.role}</small>
            <h3 className="mt-3">{u.name}</h3>
            <p>{u.email}</p>
            <p className="text-sm">
              {u.verified ? "Email verified" : "Email not verified"}
            </p>
          </section>
        </div>
        <div>
          <section className="panel">
            <h3>Hosting interests</h3>
            <p>
              Ordering hasn’t opened yet. Save the services you’re interested
              in. This does not place an order.
            </p>
            <Preferences
              items={(await site()).categories.map((c) => c.name)}
              saved={saved.map((c) => c.category)}
            />
          </section>
          <section className="panel">
            <h3>Recent activity</h3>
            {activity.map((a) => (
              <p className="row text-sm" key={a.id}>
                {a.event}
                <span>{a.created.toUTCString()}</span>
              </p>
            ))}
          </section>
          {!u.verified && mailReady() && (
            <section>
              <Security purpose="verify" email={u.email} />
            </section>
          )}
          <Security purpose="change" />
        </div>
      </div>
    </main>
  );
}
