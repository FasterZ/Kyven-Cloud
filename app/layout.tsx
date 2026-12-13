import "@fontsource-variable/inter";
import "@fontsource-variable/bricolage-grotesque";
import "./style.css";
import "./store.css";
import { site } from "@/lib/db";
import Shell from "@/components/shell";
import { published } from "@/lib/content";
import { initial } from "@/lib/initial";
export const dynamic = "force-dynamic";

async function safeSite() {
  return site().catch(() => published(initial));
}

export async function generateMetadata() {
  const { branding: b } = await safeSite();
  return {
    title: b.seoTitle,
    description: b.seoDescription,
    icons: { icon: b.favicon },
  };
}
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <Shell data={await safeSite()}>{children}</Shell>
      </body>
    </html>
  );
}
