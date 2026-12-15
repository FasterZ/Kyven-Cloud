import { actor } from "@/auth";
import { customerOrder } from "@/lib/orders";

export async function GET(
  _request: Request,
  context: { params: Promise<{ orderNumber: string }> },
) {
  const currentActor = await actor();
  if (!currentActor) return new Response(null, { status: 401 });
  const { orderNumber } = await context.params;
  if (orderNumber.length > 64) return new Response(null, { status: 404 });
  const order = await customerOrder(currentActor.id, orderNumber);
  if (!order) return new Response(null, { status: 404 });
  return Response.json(
    { order },
    {
      headers: { "Cache-Control": "private, no-store" },
    },
  );
}
