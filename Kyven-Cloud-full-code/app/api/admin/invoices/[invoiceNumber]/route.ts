import { permitted } from "@/auth";
import { adminInvoice } from "@/lib/orders";

export async function GET(
  _request: Request,
  context: { params: Promise<{ invoiceNumber: string }> },
) {
  if (!(await permitted("invoices.read")))
    return new Response(null, { status: 403 });
  const { invoiceNumber } = await context.params;
  if (invoiceNumber.length > 64) return new Response(null, { status: 404 });
  const includeCustomer = !!(await permitted("accounts.read"));
  const invoice = await adminInvoice(invoiceNumber, includeCustomer);
  if (!invoice) return new Response(null, { status: 404 });
  return Response.json(
    { invoice },
    {
      headers: { "Cache-Control": "private, no-store" },
    },
  );
}
