import sharp from "sharp";
import { permitted } from "@/auth";
import { db } from "@/lib/db";
import { assets, audit } from "@/lib/schema";
import { sameOrigin, throttle } from "@/lib/security";
export async function POST(req: Request) {
  if (!sameOrigin(req)) return new Response(null, { status: 403 });
  const u = await permitted("website.edit");
  if (!u) return new Response(null, { status: 403 });
  if (await throttle("media:" + u.id, 35))
    return new Response(null, { status: 429 });
  if (
    !Number(req.headers.get("content-length")) ||
    Number(req.headers.get("content-length")) > 4000000
  )
    return new Response(null, { status: 413 });
  try {
    const raw = Buffer.from(await req.arrayBuffer());
    const img = sharp(raw, { limitInputPixels: 16000000 });
    if (!["jpeg", "png", "webp"].includes((await img.metadata()).format))
      return new Response(null, { status: 415 });
    const webp = (
      await img
        .rotate()
        .resize({
          width: 1450,
          height: 1450,
          fit: "inside",
          withoutEnlargement: true,
        })
        .webp({ quality: 88 })
        .toBuffer()
    ).toString("base64");
    return await db.transaction(async (tx) => {
      const [a] = await tx
        .insert(assets)
        .values({ webp, user: u.id })
        .returning({ id: assets.id });
      await tx
        .insert(audit)
        .values({ user: u.id, event: "Uploaded public image" });
      return Response.json({ url: "/media/" + a.id });
    });
  } catch {
    return new Response(null, { status: 400 });
  }
}
