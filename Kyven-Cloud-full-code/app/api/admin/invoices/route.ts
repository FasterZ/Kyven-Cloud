import { permitted } from "@/auth";
import { adminInvoices, invoiceStatuses } from "@/lib/orders";

export async function GET(request: Request) {
  if (!(await permitted("invoices.read")))
    return new Response(null, { status: 403 });
  const url = new URL(request.url);
  const rawPage = Number.parseInt(url.searchParams.get("page") ?? "0", 10);
  const page = Number.isFinite(rawPage)
    ? Math.min(50_000, Math.max(0, rawPage))
    : 0;
  const rawStatus = (url.searchParams.get("status") ?? "").slice(0, 32);
  const status = invoiceStatuses.includes(
    rawStatus as (typeof invoiceStatuses)[number],
  )
    ? rawStatus
    : "";
  const includeCustomer = !!(await permitted("accounts.read"));
  const result = await adminInvoices({
    q: (url.searchParams.get("q") ?? "").slice(0, 100),
    status,
    page,
    includeCustomer,
  });
  return Response.json(result, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
