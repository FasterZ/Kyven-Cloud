import { permitted } from "@/auth";
import { sameOrigin, throttle } from "@/lib/security";
import { product } from "@/lib/product";
import { CatalogConflict, saveProduct } from "@/lib/catalog";
export async function POST(req: Request) {
  if (!sameOrigin(req)) return new Response(null, { status: 403 });
  const u = await permitted("catalog.edit");
  if (!u) return new Response(null, { status: 403 });
  if (await throttle("catalog:" + u.id, 80))
    return new Response(null, { status: 429 });
  if (Number(req.headers.get("content-length")) > 240000)
    return new Response(null, { status: 413 });
  const parsed = product.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return Response.json(
      { message: issue.path.join(" › ") + ": " + issue.message },
      { status: 400 },
    );
  }
  try {
    return Response.json(await saveProduct(parsed.data, u.id));
  } catch (error) {
    if (error instanceof CatalogConflict)
      return Response.json({ message: error.message }, { status: 409 });
    return Response.json(
      { message: "Nothing saved. Please retry." },
      { status: 503 },
    );
  }
}
