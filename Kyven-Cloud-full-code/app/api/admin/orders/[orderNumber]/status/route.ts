import { permitted } from "@/auth";
import { changeOrderStatus } from "@/lib/orders";
import { sameOrigin, throttle } from "@/lib/security";
import { z } from "zod";

const change = z
  .object({
    status: z.enum(["pending_review", "cancelled"]),
    version: z.number().int().positive(),
  })
  .strict();

export async function POST(
  request: Request,
  context: { params: Promise<{ orderNumber: string }> },
) {
  if (!sameOrigin(request)) return new Response(null, { status: 403 });
  const manager = await permitted("orders.manage");
  if (!manager) return new Response(null, { status: 403 });
  if (await throttle(`orders:${manager.id}`, 60))
    return new Response(null, { status: 429 });
  if (Number(request.headers.get("content-length")) > 4096)
    return new Response(null, { status: 413 });
  const { orderNumber } = await context.params;
  if (orderNumber.length > 64) return new Response(null, { status: 404 });
  const parsed = change.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: 400 });
  const result = await changeOrderStatus({
    orderNumber,
    status: parsed.data.status,
    expectedVersion: parsed.data.version,
    actorId: manager.id,
  });
  if (result.kind === "not_found") return new Response(null, { status: 404 });
  if (result.kind === "stale") return new Response(null, { status: 409 });
  if (result.kind === "transition") return new Response(null, { status: 409 });
  return Response.json(result, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
