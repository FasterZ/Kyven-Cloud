import { PrintInvoiceButton } from "./print-button";
import { formatMinor } from "@/lib/money";
import { periods } from "@/lib/product";

type InvoiceLine = {
  productName: string;
  planName: string;
  planSpecs: Record<string, string>;
  billingMonths: number;
  currency: string;
  quantity: number;
  unitAmountMinor: number;
  subtotalMinor: number;
  discountMinor: number;
  taxMinor: number;
  totalMinor: number;
};
type InvoiceDocument = {
  invoiceNumber: string;
  orderNumber: string;
  status: string;
  currency: string;
  subtotalMinor: number;
  discountMinor: number;
  taxMinor: number;
  totalMinor: number;
  issueDate: Date | null;
  dueDate: string | null;
  created: Date;
  customerName: string | null;
  customerEmail: string | null;
  items: InvoiceLine[];
};
function date(value: Date | string | null) {
  if (!value) return "Not set";
  const parsed =
    value instanceof Date ? value : new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(parsed.valueOf())
    ? "Not set"
    : parsed.toISOString().slice(0, 10);
}

export function InvoiceSheet({ invoice }: { invoice: InvoiceDocument }) {
  return (
    <>
      <div className="invoice-actions invoice-no-print">
        <PrintInvoiceButton />
      </div>
      <article
        className="invoice-doc"
        aria-label={`Invoice ${invoice.invoiceNumber}`}
      >
        <header className="invoice-topline">
          <div>
            <small>KYVEN CLOUD</small>
            <h1>Invoice</h1>
            <p>{invoice.invoiceNumber}</p>
          </div>
          <span className={`status-pill status-${invoice.status}`}>
            {invoice.status.replaceAll("_", " ")}
          </span>
        </header>
        <div className="invoice-meta">
          <section>
            <h2>Bill to</h2>
            {invoice.customerName ? (
              <>
                <b>{invoice.customerName}</b>
                <p>{invoice.customerEmail}</p>
              </>
            ) : (
              <p>Customer details are restricted for this staff role.</p>
            )}
          </section>
          <section>
            <h2>Invoice details</h2>
            <p>Invoice: {invoice.invoiceNumber}</p>
            <p>Order: {invoice.orderNumber}</p>
            <p>Created: {date(invoice.created)}</p>
            <p>Issue date: {date(invoice.issueDate)}</p>
            <p>Due date: {date(invoice.dueDate)}</p>
          </section>
        </div>
        <table className="invoice-table">
          <thead>
            <tr>
              <th>Product / plan</th>
              <th>Cycle</th>
              <th>Qty</th>
              <th>Unit price</th>
              <th>Line total</th>
            </tr>
          </thead>
          <tbody>
            {invoice.items.map((item, index) => (
              <tr key={`${item.productName}-${item.planName}-${index}`}>
                <td>
                  <b>{item.productName}</b>
                  <small>{item.planName}</small>
                  {Object.entries(item.planSpecs).length > 0 && (
                    <small>
                      {Object.entries(item.planSpecs)
                        .map(([key, value]) => `${key}: ${value}`)
                        .join(" · ")}
                    </small>
                  )}
                </td>
                <td>
                  {periods[item.billingMonths] ??
                    `${item.billingMonths} months`}
                </td>
                <td>{item.quantity}</td>
                <td>{formatMinor(item.unitAmountMinor, item.currency)}</td>
                <td>{formatMinor(item.totalMinor, item.currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="invoice-totals" aria-label="Invoice totals">
          <p>
            <span>Subtotal</span>
            <span>{formatMinor(invoice.subtotalMinor, invoice.currency)}</span>
          </p>
          <p>
            <span>Discount</span>
            <span>{formatMinor(invoice.discountMinor, invoice.currency)}</span>
          </p>
          <p>
            <span>Tax</span>
            <span>{formatMinor(invoice.taxMinor, invoice.currency)}</span>
          </p>
          <strong>
            <span>Total</span>
            <span>{formatMinor(invoice.totalMinor, invoice.currency)}</span>
          </strong>
        </div>
        <p className="invoice-footnote">
          This invoice record is a historical snapshot. Checkout, payment
          collection and automatic service provisioning are disabled.
        </p>
      </article>
    </>
  );
}
