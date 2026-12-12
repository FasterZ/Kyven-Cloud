import { permitted } from "@/auth";
import { redirect } from "next/navigation";
import { studio } from "@/lib/studio";
import { published } from "@/lib/content";
import Store from "@/components/store";
export default async function Preview() {
  if (!(await permitted("website.edit"))) redirect("/login");
  return <Store data={published((await studio()).data)} />;
}
