import { actor, permitted } from "@/auth";
import Frame from "@/components/admin/frame";
import { OrderStatusControl } from "@/components/admin/orders";
import { db, site } from "@/lib/db";
import { grants } from "@/lib/schema";
import { adminOrder } from "@/lib/orders";
import { formatMinor } from "@/lib/money";
import { periods } from "@/lib/product";
import { eq } from "drizzle-orm";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import "../../console.css";

export const dynamic = "force-dynamic";

export default async function AdminOrderPage({
  params,
}: {
  params: Promise<{ orderNumber: string }>;
}) {
  const currentActor = await actor();
  if (
    !currentActor ||
    !currentActor.verified ||
    currentActor.role === "Customer"
  )
    redirect("/account");
  if (!(await permitted("orders.read"))) redirect("/account");
  const { orderNumber } = await params;
  const [includeCustomer, canManage, store, roleGrants] = await Promise.all([
    permitted("accounts.read"),
    permitted("orders.manage"),
    site(),
    db.select().from(grants).where(eq(grants.role, currentActor.role)),
  ]);
  const order = await adminOrder(orderNumber, !!includeCustomer);
  if (!order) notFound();
  const rights = roleGrants.map((grant) => grant.action);
  if (currentActor.role === "Super Admin") rights.push("staff.manage");
  return (
    <Frame
      brand={store.branding.brand}
      logo={store.branding.logo}
      role={currentActor.role}
      name={currentActor.name}
      view="orders"
      rights={rights}
    >
      <div className="row titleline">
        <div>
          <Link href="/admin?view=orders">← Orders</Link>
          <h1 className="mt-3">{order.orderNumber}</h1>
          <p>Order details and immutable catalog snapshot.</p>
        </div>
        <span className={`status-pill status-${order.status}`}>
          {order.status.replaceAll("_", " ")}
        </span>
      </div>
      <div className="admin-detail-grid">
        <section>
          <h3>Items captured at order time</h3>
          {order.items.map((item) => (
            <article className="snapshot-line" key={item.id}>
              <div className="row">
                <div>
                  <b>{item.productName}</b>
                  <p>
                    {item.planName} · {periods[item.billingMonths]}
                  </p>
                </div>
                <strong>{formatMinor(item.totalMinor, item.currency)}</strong>
              </div>
              <dl>
                {Object.entries(item.planSpecs).map(([name, value]) => (
                  <div key={name}>
                    <dt>{name}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
                <div>
                  <dt>Quantity</dt>
                  <dd>{item.quantity}</dd>
                </div>
                <div>
                  <dt>Currency</dt>
                  <dd>{item.currency}</dd>
                </div>
                <div>
                  <dt>Unit price, minor-unit snapshot</dt>
                  <dd>{formatMinor(item.unitAmountMinor, item.currency)}</dd>
                </div>
              </dl>
            </article>
          ))}
          <div className="invoice-totals order-totals">
            <p>
              <span>Subtotal</span>
              <span>{formatMinor(order.subtotalMinor, order.currency)}</span>
            </p>
            <p>
              <span>Discount</span>
              <span>{formatMinor(order.discountMinor, order.currency)}</span>
            </p>
            <p>
              <span>Tax</span>
              <span>{formatMinor(order.taxMinor, order.currency)}</span>
            </p>
            <strong>
              <span>Total</span>
              <span>{formatMinor(order.totalMinor, order.currency)}</span>
            </strong>
          </div>
        </section>
        <section>
          <h3>Customer</h3>
          {order.customerName ? (
            <>
              <p>{order.customerName}</p>
              <p>{order.customerEmail}</p>
              <small>Customer ID {order.customerId}</small>
            </>
          ) : (
            <p>Customer details are hidden by the accounts.read permission.</p>
          )}
          <p>Created {order.created.toISOString()}</p>
          <p>Updated {order.updated.toISOString()}</p>
          <h3 className="mt-6">Permitted status changes</h3>
          <OrderStatusControl
            orderNumber={order.orderNumber}
            status={order.status as "draft" | "pending_review" | "cancelled"}
            version={order.version}
            canManage={!!canManage}
          />
          <div className="mt-6">
            <h3>Invoice</h3>
            {order.invoice ? (
              <Link
                href={`/admin/invoices/${encodeURIComponent(order.invoice.invoiceNumber)}`}
              >
                {order.invoice.invoiceNumber} · {order.invoice.status}
              </Link>
            ) : (
              <p>No invoice record.</p>
            )}
          </div>
        </section>
      </div>
      <section>
        <h3>Order audit history</h3>
        <div className="history-list">
          {order.events.map((event, index) => (
            <article
              className="history-entry"
              key={`${event.created.toISOString()}-${index}`}
            >
              <b>{event.event}</b>
              <small>
                {event.actorName} · {event.actorRole} ·{" "}
                {event.created.toISOString()}
              </small>
            </article>
          ))}
          {!order.events.length && <p>No order events recorded.</p>}
        </div>
      </section>
      <p className="mt-6">
        Checkout, payment collection and automatic provisioning are disabled.
      </p>
    </Frame>
  );
}
