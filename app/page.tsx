import Store from "@/components/store";
import { site } from "@/lib/db";
export default async function Home() {
  return <Store data={await site()} />;
}
