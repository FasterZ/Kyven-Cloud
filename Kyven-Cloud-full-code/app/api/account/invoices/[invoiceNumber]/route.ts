import { actor } from "@/auth";
import { customerInvoice } from "@/lib/orders";

export async function GET(
  _request: Request,
  context: { params: Promise<{ invoiceNumber: string }> },
) {
  const currentActor = await actor();
  if (!currentActor) return new Response(null, { status: 401 });
  const { invoiceNumber } = await context.params;
  if (invoiceNumber.length > 64) return new Response(null, { status: 404 });
  const invoice = await customerInvoice(currentActor.id, invoiceNumber);
  if (!invoice) return new Response(null, { status: 404 });
  return Response.json(
    { invoice },
    {
      headers: { "Cache-Control": "private, no-store" },
    },
  );
}
