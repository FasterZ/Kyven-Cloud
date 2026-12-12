"use client";
import { usePathname } from "next/navigation";
import { Bar } from "./store";
import type { Site } from "@/lib/content";
export default function Shell({
  data,
  children,
}: {
  data: Site;
  children: React.ReactNode;
}) {
  const p = usePathname();
  if (p === "/" || p.startsWith("/admin/preview") || p === "/admin/website")
    return children;
  return (
    <>
      <Bar data={data} />
      <div style={{ paddingTop: 78 }}>{children}</div>
    </>
  );
}
