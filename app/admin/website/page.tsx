import { permitted } from "@/auth";
import { redirect } from "next/navigation";
import { studio } from "@/lib/studio";
import Editor from "@/components/editor";
import "./studio.css";
export default async function Website() {
  if (!(await permitted("website.edit"))) redirect("/login");
  return <Editor {...await studio()} />;
}
