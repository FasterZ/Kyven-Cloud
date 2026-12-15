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
        .values({
          webp,
          user: u.id,
          label:
            new URL(req.url).searchParams.get("label")?.trim().slice(0, 100) ||
            "Image",
        })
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
import { and, desc, eq, ilike, isNull, isNotNull } from "drizzle-orm";
import { z } from "zod";
export async function GET(req: Request) {
  if (!(await permitted("website.edit")))
    return new Response(null, { status: 403 });
  const params = new URL(req.url).searchParams;
  const page = Math.max(
    0,
    Math.min(100000, Number.parseInt(params.get("page") || "0") || 0),
  );
  const filter = and(
    params.get("archived") === "1"
      ? isNotNull(assets.archived)
      : isNull(assets.archived),
    ilike(assets.label, "%" + (params.get("q") || "").slice(0, 100) + "%"),
  );
  const rows = await db
    .select({ id: assets.id, label: assets.label, created: assets.created })
    .from(assets)
    .where(filter)
    .orderBy(desc(assets.created), desc(assets.id))
    .limit(12)
    .offset(page * 12);
  return Response.json(
    { rows, total: await db.$count(assets, filter) },
    { headers: { "Cache-Control": "private,no-store" } },
  );
}
export async function PATCH(req: Request) {
  if (!sameOrigin(req)) return new Response(null, { status: 403 });
  const u = await permitted("website.edit");
  if (!u) return new Response(null, { status: 403 });
  if (await throttle("mediaEdit:" + u.id, 90))
    return new Response(null, { status: 429 });
  const body = z
    .union([
      z
        .object({ id: z.uuid(), label: z.string().trim().min(1).max(100) })
        .strict(),
      z.object({ id: z.uuid(), archived: z.boolean() }).strict(),
    ])
    .safeParse(await req.json().catch(() => null));
  if (!body.success) return new Response(null, { status: 400 });
  const d = body.data;
  return db.transaction(async (tx) => {
    const [row] = await tx
      .update(assets)
      .set(
        "label" in d
          ? { label: d.label }
          : { archived: d.archived ? new Date() : null },
      )
      .where(eq(assets.id, d.id))
      .returning({ id: assets.id });
    if (!row) return new Response(null, { status: 404 });
    await tx
      .insert(audit)
      .values({
        user: u.id,
        event: `Media ${"label" in d ? "renamed" : d.archived ? "archived" : "restored"}: ${row.id}`,
      });
    return new Response(null, { status: 204 });
  });
}
