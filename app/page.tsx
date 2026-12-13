import Store from "@/components/store";
import { site } from "@/lib/db";
import { published } from "@/lib/content";
import { initial } from "@/lib/initial";

export default async function Home() {
  const data = await site().catch(() => published(initial));
  return <Store data={data} />;
}
