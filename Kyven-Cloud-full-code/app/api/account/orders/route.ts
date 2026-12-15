import { actor } from "@/auth";
import { customerOrders } from "@/lib/orders";

export async function GET() {
  const currentActor = await actor();
  if (!currentActor) return new Response(null, { status: 401 });
  const rows = await customerOrders(currentActor.id);
  return Response.json(
    { orders: rows },
    {
      headers: { "Cache-Control": "private, no-store" },
    },
  );
}
