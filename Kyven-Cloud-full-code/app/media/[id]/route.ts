import { assets } from "@/lib/schema";
import { db } from "@/lib/db";
import { eq } from "drizzle-orm";
import { z } from "zod";
export async function GET(
  _: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const [a] = z.uuid().safeParse(id).success
    ? await db.select().from(assets).where(eq(assets.id, id))
    : [];
  return a
    ? new Response(new Uint8Array(Buffer.from(a.webp, "base64")), {
        headers: {
          "Content-Type": "image/webp",
          "Cache-Control": "public,max-age=31536000,immutable",
        },
      })
    : new Response(null, { status: 404 });
}
