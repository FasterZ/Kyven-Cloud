import { actor } from "@/auth";
import { InvoiceSheet } from "@/components/invoice/sheet";
import { customerInvoice } from "@/lib/orders";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function AccountInvoicePage({
  params,
}: {
  params: Promise<{ invoiceNumber: string }>;
}) {
  const currentActor = await actor();
  if (!currentActor) redirect("/login");
  const { invoiceNumber } = await params;
  const invoice = await customerInvoice(currentActor.id, invoiceNumber);
  if (!invoice) notFound();
  return (
    <main className="workspace wrap invoice-page">
      <Link
        className="invoice-no-print"
        href={`/account/orders/${encodeURIComponent(invoice.orderNumber)}`}
      >
        ← Back to order
      </Link>
      <InvoiceSheet invoice={invoice} />
    </main>
  );
}
