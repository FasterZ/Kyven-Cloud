import { permitted } from "@/auth";
import { adminOrder } from "@/lib/orders";

export async function GET(
  _request: Request,
  context: { params: Promise<{ orderNumber: string }> },
) {
  if (!(await permitted("orders.read")))
    return new Response(null, { status: 403 });
  const { orderNumber } = await context.params;
  if (orderNumber.length > 64) return new Response(null, { status: 404 });
  const includeCustomer = !!(await permitted("accounts.read"));
  const order = await adminOrder(orderNumber, includeCustomer);
  if (!order) return new Response(null, { status: 404 });
  return Response.json(
    { order },
    {
      headers: { "Cache-Control": "private, no-store" },
    },
  );
}
