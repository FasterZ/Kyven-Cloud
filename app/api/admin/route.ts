import { permitted } from "@/auth";
import { report } from "@/lib/report";
export async function GET() {
  if (!(await permitted("overview")))
    return new Response(null, { status: 403 });
  return Response.json(await report(), {
    headers: { "Cache-Control": "private,no-store" },
  });
}
