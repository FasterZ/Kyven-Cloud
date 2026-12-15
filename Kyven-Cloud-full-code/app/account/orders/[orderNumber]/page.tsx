import { actor } from "@/auth";
import { customerOrder } from "@/lib/orders";
import { formatMinor } from "@/lib/money";
import { periods } from "@/lib/product";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function AccountOrderPage({
  params,
}: {
  params: Promise<{ orderNumber: string }>;
}) {
  const currentActor = await actor();
  if (!currentActor) redirect("/login");
  const { orderNumber } = await params;
  const order = await customerOrder(currentActor.id, orderNumber);
  if (!order) notFound();
  return (
    <main className="workspace wrap account-detail">
      <Link href="/account">← Back to account</Link>
      <section className="panel mt-5">
        <div className="row">
          <div>
            <small>Customer order</small>
            <h1>{order.orderNumber}</h1>
          </div>
          <span className={`status-pill status-${order.status}`}>
            {order.status.replaceAll("_", " ")}
          </span>
        </div>
        <p>Created {order.created.toISOString().slice(0, 10)}</p>
        <h2 className="mt-7">Order snapshot</h2>
        {order.items.map((item) => (
          <article className="account-order-detail" key={item.id}>
            <div className="row">
              <div>
                <h3>{item.productName}</h3>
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
                <dt>Selected currency</dt>
                <dd>{item.currency}</dd>
              </div>
              <div>
                <dt>Price at order time</dt>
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
        {order.invoice && (
          <p className="mt-6">
            Invoice:{" "}
            <Link
              href={`/account/invoices/${encodeURIComponent(order.invoice.invoiceNumber)}`}
            >
              {order.invoice.invoiceNumber} ({order.invoice.status})
            </Link>
          </p>
        )}
        <p className="mt-6">
          Checkout, payment collection and automatic provisioning remain
          disabled.
        </p>
      </section>
    </main>
  );
}
