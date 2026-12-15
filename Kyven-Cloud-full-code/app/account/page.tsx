import Security from "@/components/security";
import { mailReady } from "@/lib/mail";
import { actor, permitted } from "@/auth";
import { redirect } from "next/navigation";
import { db, site } from "@/lib/db";
import { interests, audit } from "@/lib/schema";
import { eq, desc } from "drizzle-orm";
import { Logout, Preferences } from "@/components/access";
import { ProfileEditor } from "@/components/account/profile";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { customerOrders } from "@/lib/orders";
import { formatMinor } from "@/lib/money";

export const dynamic = "force-dynamic";

export default async function Account() {
  const u = await actor();
  if (!u) redirect("/login");
  const [saved, activity, orders] = await Promise.all([
    db.select().from(interests).where(eq(interests.user, u.id)),
    db
      .select()
      .from(audit)
      .where(eq(audit.user, u.id))
      .orderBy(desc(audit.created))
      .limit(6),
    u.role === "Customer" ? customerOrders(u.id) : Promise.resolve([]),
  ]);
  const details = await site();
  return (
    <main className="workspace wrap account-home">
      <div className="row mb-7 account-heading">
        <div>
          <small>Kyven Cloud account</small>
          <h1>My account</h1>
        </div>
        {(await permitted("website.edit")) && (
          <Button asChild>
            <Link href="/admin/website">Edit website</Link>
          </Button>
        )}
        <div className="flex gap-3">
          {((await permitted("overview")) ||
            (await permitted("accounts.read")) ||
            (await permitted("audit.read")) ||
            (await permitted("catalog.edit")) ||
            (await permitted("orders.read")) ||
            (await permitted("invoices.read"))) && (
            <Button asChild>
              <Link href="/admin">Admin dashboard</Link>
            </Button>
          )}
          <Logout />
        </div>
      </div>
      <div className="account-grid">
        <section className="panel account-card">
          <small>{u.role}</small>
          <h2 className="mt-3">Profile & settings</h2>
          <ProfileEditor
            name={u.name}
            email={u.email}
            version={u.profileVersion}
          />
          <p className="text-sm mt-4">
            {u.verified ? "Email verified" : "Email not verified"} · Member
            since {u.created.toISOString().slice(0, 10)}
          </p>
          <Security purpose="change" />
          {!u.verified && mailReady() && (
            <Security purpose="verify" email={u.email} />
          )}
        </section>
        <div className="account-content">
          {u.role === "Customer" && (
            <section className="panel account-card">
              <div className="row">
                <div>
                  <small>Customer history</small>
                  <h2>Orders & invoices</h2>
                </div>
                <span className="status-pill">Checkout closed</span>
              </div>
              <p>
                This is a history view only. Checkout, payments and automatic
                service provisioning are not available.
              </p>
              {orders.length ? (
                <div className="account-orders" aria-label="Your order history">
                  {orders.map((order) => (
                    <article className="account-order" key={order.orderNumber}>
                      <div className="account-order-main">
                        <Link
                          href={`/account/orders/${encodeURIComponent(order.orderNumber)}`}
                        >
                          <b>{order.orderNumber}</b>
                        </Link>
                        <span className={`status-pill status-${order.status}`}>
                          {order.status.replaceAll("_", " ")}
                        </span>
                        <small>
                          {order.created.toISOString().slice(0, 10)}
                        </small>
                      </div>
                      <div className="account-order-side">
                        <strong>
                          {formatMinor(order.totalMinor, order.currency)}
                        </strong>
                        {order.invoiceNumber ? (
                          <Link
                            href={`/account/invoices/${encodeURIComponent(order.invoiceNumber)}`}
                          >
                            {order.invoiceNumber} · {order.invoiceStatus}
                          </Link>
                        ) : (
                          <small>No invoice record</small>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="empty-account-history">
                  <h3>No order history yet</h3>
                  <p>
                    Saved interests are not orders. No order has been placed
                    from this account.
                  </p>
                </div>
              )}
            </section>
          )}
          <section className="panel account-card">
            <h2>Hosting interests</h2>
            <p>
              Saving an interest does not create an order or reserve a service.
            </p>
            <Preferences
              items={details.categories.map((category) => category.name)}
              saved={saved.map((category) => category.category)}
            />
          </section>
          <section className="panel account-card">
            <h2>Recent account activity</h2>
            {activity.length ? (
              activity.map((entry) => (
                <p className="row account-activity" key={entry.id}>
                  {entry.event}
                  <span>{entry.created.toUTCString()}</span>
                </p>
              ))
            ) : (
              <p>No recent account events.</p>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
