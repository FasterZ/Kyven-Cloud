import { permitted } from "@/auth";
import { redirect } from "next/navigation";
import { studio } from "@/lib/studio";
import Editor from "@/components/editor";
import "./studio.css";
export default async function Website({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; section?: string }>;
}) {
  if (!(await permitted("website.edit"))) redirect("/login");
  const params = await searchParams;
  return (
    <Editor
      {...await studio()}
      initialTab={params.tab}
      section={params.section}
    />
  );
}
