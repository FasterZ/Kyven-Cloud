import { permitted } from "@/auth";
import { changeInvoiceStatus } from "@/lib/orders";
import { sameOrigin, throttle } from "@/lib/security";
import { z } from "zod";

const calendarDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return (
      !Number.isNaN(parsed.valueOf()) &&
      parsed.toISOString().slice(0, 10) === value
    );
  });
const change = z
  .object({
    status: z.enum(["issued", "overdue", "void"]),
    version: z.number().int().positive(),
    dueDate: calendarDate.optional(),
  })
  .strict()
  .refine((value) => value.status === "issued" || value.dueDate === undefined);

export async function POST(
  request: Request,
  context: { params: Promise<{ invoiceNumber: string }> },
) {
  if (!sameOrigin(request)) return new Response(null, { status: 403 });
  const manager = await permitted("invoices.manage");
  if (!manager) return new Response(null, { status: 403 });
  if (await throttle(`invoices:${manager.id}`, 60))
    return new Response(null, { status: 429 });
  if (Number(request.headers.get("content-length")) > 4096)
    return new Response(null, { status: 413 });
  const { invoiceNumber } = await context.params;
  if (invoiceNumber.length > 64) return new Response(null, { status: 404 });
  const parsed = change.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: 400 });
  const today = new Date().toISOString().slice(0, 10);
  if (parsed.data.dueDate && parsed.data.dueDate < today)
    return new Response(null, { status: 400 });
  const result = await changeInvoiceStatus({
    invoiceNumber,
    status: parsed.data.status,
    expectedVersion: parsed.data.version,
    dueDate: parsed.data.dueDate,
    actorId: manager.id,
  });
  if (result.kind === "not_found") return new Response(null, { status: 404 });
  if (result.kind === "stale") return new Response(null, { status: 409 });
  if (result.kind === "transition") return new Response(null, { status: 409 });
  return Response.json(result, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
