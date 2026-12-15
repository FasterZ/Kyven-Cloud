import { actor, permitted } from "@/auth";
import Frame from "@/components/admin/frame";
import { InvoiceStatusControl } from "@/components/admin/orders";
import { InvoiceSheet } from "@/components/invoice/sheet";
import { db, site } from "@/lib/db";
import { adminInvoice } from "@/lib/orders";
import { grants } from "@/lib/schema";
import { eq } from "drizzle-orm";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import "../../console.css";

export const dynamic = "force-dynamic";

export default async function AdminInvoicePage({
  params,
}: {
  params: Promise<{ invoiceNumber: string }>;
}) {
  const currentActor = await actor();
  if (
    !currentActor ||
    !currentActor.verified ||
    currentActor.role === "Customer"
  )
    redirect("/account");
  if (!(await permitted("invoices.read"))) redirect("/account");
  const { invoiceNumber } = await params;
  const [includeCustomer, canManage, store, roleGrants] = await Promise.all([
    permitted("accounts.read"),
    permitted("invoices.manage"),
    site(),
    db.select().from(grants).where(eq(grants.role, currentActor.role)),
  ]);
  const invoice = await adminInvoice(invoiceNumber, !!includeCustomer);
  if (!invoice) notFound();
  const rights = roleGrants.map((grant) => grant.action);
  if (currentActor.role === "Super Admin") rights.push("staff.manage");
  return (
    <Frame
      brand={store.branding.brand}
      logo={store.branding.logo}
      role={currentActor.role}
      name={currentActor.name}
      view="invoices"
      rights={rights}
    >
      <Link href="/admin?view=invoices" className="invoice-no-print">
        ← Invoices
      </Link>
      <InvoiceSheet invoice={invoice} />
      <section className="invoice-no-print">
        <h3>Invoice lifecycle</h3>
        <p>
          Only draft invoices may be issued or voided. Issuance does not record
          a payment.
        </p>
        <InvoiceStatusControl
          invoiceNumber={invoice.invoiceNumber}
          status={invoice.status as "draft" | "issued" | "overdue" | "void"}
          version={invoice.version}
          dueDate={invoice.dueDate}
          canManage={!!canManage}
        />
      </section>
      <section className="invoice-no-print">
        <h3>Invoice audit history</h3>
        <div className="history-list">
          {invoice.events.map((event, index) => (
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
          {!invoice.events.length && <p>No invoice events recorded.</p>}
        </div>
      </section>
    </Frame>
  );
}
