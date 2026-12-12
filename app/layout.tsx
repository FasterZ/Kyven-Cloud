import "@fontsource-variable/inter";
import "@fontsource-variable/bricolage-grotesque";
import "./style.css";
import "./store.css";
import { site } from "@/lib/db";
import Shell from "@/components/shell";
export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const { branding: b } = await site();
  return { title: b.seoTitle, description: b.seoDescription };
}
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <Shell data={await site()}>{children}</Shell>
      </body>
    </html>
  );
}
