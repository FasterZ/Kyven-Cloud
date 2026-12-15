import { storefront } from "@/lib/catalog";
import { permitted } from "@/auth";
import { redirect, notFound } from "next/navigation";
import { studio } from "@/lib/studio";
import { published } from "@/lib/content";
import Store, { Bar } from "@/components/store";
import { PageContent } from "@/components/page-content";
export default async function Preview({
  searchParams,
}: {
  searchParams: Promise<{ slug?: string }>;
}) {
  if (!(await permitted("website.edit"))) redirect("/login");
  const { data } = await studio();
  const { slug } = await searchParams;
  if (!slug) return <Store {...await storefront(published(data))} />;
  const page = data.pages.find((p) => p.slug === slug);
  if (!page) notFound();
  return (
    <>
      <Bar data={data} />
      <div style={{ paddingTop: 78 }}>
        <PageContent d={data} p={page} />
      </div>
    </>
  );
}
