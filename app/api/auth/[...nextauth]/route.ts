import { handlers } from "@/auth";
import { sameOrigin } from "@/lib/security";
import type { NextRequest } from "next/server";
export const GET = handlers.GET;
export function POST(r: NextRequest) {
  return sameOrigin(r) ? handlers.POST(r) : new Response(null, { status: 403 });
}
