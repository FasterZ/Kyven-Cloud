import type { Site } from "@/lib/content";
import Image from "next/image";
export function PageContent({ p, d }: { p: Site["pages"][number]; d: Site }) {
  return (
    <main
      className="bound subpage"
      style={{ "--blue": d.branding.primary } as React.CSSProperties}
    >
      <div>
        <small>{p.badge}</small>
        <h1>{p.title}</h1>
        <p>{p.description}</p>
        <p>{p.body}</p>
        {p.button && (
          <a
            className="maincta"
            href={p.href.startsWith("#") ? "/" + p.href : p.href}
          >
            {p.button}
          </a>
        )}
      </div>
      {p.showImage && (
        <Image width={500} height={440} src={p.image} alt="" unoptimized />
      )}
    </main>
  );
}
