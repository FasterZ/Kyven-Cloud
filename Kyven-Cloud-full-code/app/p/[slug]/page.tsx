import { site } from "@/lib/db";
import { notFound } from "next/navigation";
import { PageContent } from "@/components/page-content";
type Params = { params: Promise<{ slug: string }> };
async function find({ params }: Params) {
  const { slug } = await params;
  const d = await site();
  const page = d.pages.find((p) => p.slug === slug);
  if (!page) notFound();
  return { page, d };
}
export async function generateMetadata(props: Params) {
  const { page, d } = await find(props);
  return {
    title: page.seoTitle || page.title + " — " + d.branding.brand,
    description: page.description,
  };
}
export default async function Page(props: Params) {
  const { page: p, d } = await find(props);
  return <PageContent p={p} d={d} />;
}
