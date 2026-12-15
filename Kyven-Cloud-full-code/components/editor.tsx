"use client";
import { Picker, upload } from "./admin/media";
import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import {
  ArrowUp,
  ArrowDown,
  Copy,
  Trash2,
  Plus,
  ChevronDown,
  Monitor,
  Smartphone,
  ExternalLink,
  GripVertical,
  History,
  GalleryVertical,
  SlidersHorizontal,
  Palette,
  TableProperties,
  PanelTop,
  Layers,
  Menu,
  ShoppingBag,
  NotebookTabs,
  PanelBottom,
} from "lucide-react";
import type { Site } from "@/lib/content";
const tabs = [
  ["branding", "Brand & SEO", Palette],
  ["header", "Header options", PanelTop],
  ["navigation", "Menus & sidebar", Menu],
  ["hero", "Hero content", NotebookTabs],
  ["spotlight", "Moving cards", GalleryVertical],
  ["stats", "Statistics", TableProperties],
  ["categories", "Hosting services", ShoppingBag],
  ["catalog", "Catalog labels", SlidersHorizontal],
  ["sections", "Page sections", Layers],
  ["pages", "Custom pages", NotebookTabs],
  ["footerLinks", "Footer links", PanelBottom],
  ["history", "Version history", History],
] as const;
const templates: Record<string, object> = {
  pages: {
    slug: "new-page",
    title: "New page",
    seoTitle: "",
    description: "",
    badge: "",
    body: "",
    button: "",
    href: "/",
    image: "/sky.webp",
    showImage: false,
    published: false,
  },
  navigation: {
    label: "New menu",
    links: [{ label: "Home", href: "/", subtitle: "" }],
  },
  links: { label: "New link", href: "/", subtitle: "" },
  benefits: { label: "Benefit" },
  spotlight: { label: "New card", image: "/sky.webp", color: "#3b82f6" },
  stats: { value: "Value", label: "Label" },
  categories: {
    name: "New service",
    group: "Cloud",
    image: "/sky.webp",
    color: "#3b82f6",
    slug: "new-service",
    summary: "",
    BDT: "",
    INR: "",
    USD: "",
    published: false,
  },
  sections: {
    kind: "text",
    title: "New section",
    highlight: "",
    description: "",
    visible: true,
    desktop: true,
    mobile: true,
    showImage: false,
    image: "/sky.webp",
    background: "default",
    items: [],
    badge: "",
    href: "/",
    button: "",
  },
  items: { title: "New item", body: "" },
  footerLinks: { label: "New link", href: "/", subtitle: "" },
};
type Value = string | boolean | Value[] | { [k: string]: Value };
const titles: Record<string, string> = {
  href: "Destination",
  kind: "Section type",
  image: "Card image",
  logo: "Brand logo",
  favicon: "Browser icon (favicon)",
  BDT: "Monthly BDT",
  INR: "Monthly INR",
  USD: "Monthly USD",
  seoTitle: "SEO title",
  seoDescription: "SEO description",
  primary: "Primary color",
  accent: "Accent color",
};
function label(k: string) {
  return (
    titles[k] ||
    k[0].toUpperCase() +
      k.slice(1).replace(/[A-Z]/g, (m) => " " + m.toLowerCase())
  );
}
function Fields({
  name,
  value,
  update,
}: {
  name: string;
  value: Value;
  update: (next: Value) => void;
}) {
  const [feedback, note] = useState("");
  const drag = useRef(-1);
  if (Array.isArray(value)) {
    function move(i: number, j: number) {
      if (
        !Array.isArray(value) ||
        i === j ||
        i < 0 ||
        j < 0 ||
        j >= value.length
      )
        return;
      const next = [...value];
      next.splice(j, 0, ...next.splice(i, 1));
      update(next);
    }
    return (
      <div className="listedit">
        <h4>
          {label(name)} · {value.length}
        </h4>
        {value.map((v, i) => {
          const row = v as Record<string, string>;
          const title = row.title || row.name || row.label || "Item";
          return (
            <details
              key={i}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.stopPropagation();
                move(drag.current, i);
                drag.current = -1;
              }}
            >
              <summary
                draggable
                onDragStart={(e) => {
                  e.stopPropagation();
                  drag.current = i;
                }}
              >
                <GripVertical size={16} />
                <span>{title}</span>
                <ChevronDown size={15} />
              </summary>
              <div className="controls">
                <button
                  title="Move up"
                  disabled={!i}
                  onClick={() => move(i, i - 1)}
                >
                  <ArrowUp />
                </button>
                <button
                  title="Move down"
                  disabled={i === value.length - 1}
                  onClick={() => move(i, i + 1)}
                >
                  <ArrowDown />
                </button>
                <button
                  title="Duplicate"
                  onClick={() =>
                    update([
                      ...value.slice(0, i),
                      structuredClone(v),
                      ...value.slice(i),
                    ])
                  }
                >
                  <Copy />
                </button>
                <button
                  title="Remove"
                  onClick={() => {
                    if (confirm("Remove " + title + "?"))
                      update(value.filter((_, j) => j !== i));
                  }}
                >
                  <Trash2 />
                </button>
              </div>
              <Fields
                name="entry"
                value={v}
                update={(x) => update(value.map((y, j) => (i === j ? x : y)))}
              />
            </details>
          );
        })}
        <button
          className="additem"
          onClick={() =>
            update([...value, structuredClone(templates[name]) as Value])
          }
        >
          <Plus size={16} />
          Add item
        </button>
      </div>
    );
  }
  if (typeof value === "object")
    return (
      <div className="fields">
        {Object.entries(value).map(([k, v]) => (
          <Fields
            key={k}
            name={k}
            value={v}
            update={(x) => update({ ...value, [k]: x })}
          />
        ))}
      </div>
    );
  if (typeof value === "boolean")
    return (
      <label className="row">
        {label(name)}
        <input
          type="checkbox"
          checked={value}
          onChange={(e) => update(e.target.checked)}
        />
      </label>
    );
  const options =
    name === "background"
      ? ["default", "navy", "blue", "violet"]
      : name === "kind"
        ? [
            "features",
            "banner",
            "products",
            "services",
            "steps",
            "locations",
            "about",
            "reviews",
            "faq",
            "cta",
            "text",
          ]
        : name === "defaultCurrency"
          ? ["BDT", "INR", "USD"]
          : null;
  if (["logo", "image", "favicon"].includes(name))
    return (
      <div>
        <label>
          {label(name)}
          <Image
            src={value}
            alt=""
            width={95}
            height={65}
            className="my-2 max-h-20 object-contain"
            unoptimized
          />
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              note("Uploading…");
              try {
                update(await upload(f));
                note("Public image uploaded. Save your changes.");
              } catch {
                note("Upload failed. Use a PNG, JPEG or WebP below 4 MB.");
              }
            }}
          />
          <small>{feedback || "Public images only · up to 4 MB"}</small>
        </label>
        <Picker onSelect={update} />
      </div>
    );
  return (
    <label>
      {label(name)}
      {options ? (
        <select value={value} onChange={(e) => update(e.target.value)}>
          {options.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      ) : [
          "description",
          "body",
          "summary",
          "note",
          "seoDescription",
          "footer",
        ].includes(name) ? (
        <textarea
          value={value}
          rows={4}
          onChange={(e) => update(e.target.value)}
        />
      ) : (
        <input
          type={
            ["color", "primary", "accent"].includes(name) ? "color" : "text"
          }
          value={value}
          onChange={(e) => update(e.target.value)}
        />
      )}
    </label>
  );
}
export default function Editor(props: {
  initialTab?: string;
  section?: string;
  data: Site;
  token: string;
  versions: { id: string; date: string }[];
  unpublished: boolean;
}) {
  const [data, edit] = useState(props.data),
    [token, setToken] = useState(props.token),
    [index, tab] = useState(() => {
      const n = tabs.findIndex((t) => t[0] === props.initialTab);
      return n < 0 ? 3 : n;
    }),
    [busy, setBusy] = useState(false),
    [message, notify] = useState(
      props.unpublished ? "Saved draft" : "Published version",
    ),
    [mobile, setMobile] = useState(false),
    [revision, refresh] = useState(0),
    [dirty, mark] = useState(false);
  const [savedPages, setPages] = useState(props.data.pages),
    [slug, show] = useState("");
  const src =
    "/admin/preview" + (slug ? "?slug=" + encodeURIComponent(slug) : "");
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  useEffect(() => {
    if (!props.section) return;
    const n = props.data.sections.findIndex((s) => s.kind === props.section);
    const el = document.querySelectorAll<HTMLDetailsElement>(
      ".inspector > .listedit > details",
    )[n];
    if (el) {
      el.open = true;
      el.scrollIntoView({ block: "nearest" });
    }
  }, [props.section, props.data.sections]);
  const router = useRouter();
  const [key, title] = tabs[index];
  async function save(action: string, id?: string) {
    if (
      action !== "draft" &&
      !confirm(
        action === "publish"
          ? "Publish all changes to the public site?"
          : "Replace the draft? The live site will not change.",
      )
    )
      return;
    setBusy(true);
    notify("Saving…");
    try {
      const r = await fetch("/api/website", {
        method: "POST",
        body: JSON.stringify({
          token,
          action,
          id,
          data: ["restore", "discard"].includes(action) ? undefined : data,
        }),
      });
      const result = await r.json();
      if (!r.ok) {
        notify(result.message);
        return;
      }
      edit(result.data);
      setPages(result.data.pages);
      if (!result.data.pages.some((p: { slug: string }) => p.slug === slug))
        show("");
      setToken(result.token);
      mark(false);
      notify(action === "publish" ? "Published successfully" : "Draft saved");
      refresh(revision + 1);
      router.refresh();
    } catch {
      notify("Could not save. Retry.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="studio">
      <div className="studiohead">
        <a href="/admin">← Admin</a>
        <b>Website editor</b>
        <span role="status">{message}</span>
        <button disabled={busy} onClick={() => save("draft")}>
          Save draft
        </button>
        <button
          className="primary"
          disabled={busy}
          onClick={() => save("publish")}
        >
          Publish
        </button>
      </div>
      <aside>
        {tabs.map(([, name, Icon], i) => (
          <button key={name} aria-pressed={i === index} onClick={() => tab(i)}>
            <Icon size={17} />
            {name}
          </button>
        ))}
        <a href="/" target="_blank">
          View live site <ExternalLink size={16} />
        </a>
      </aside>
      <fieldset disabled={busy} className="inspector" key={key}>
        <h3>{title}</h3>
        {key === "pages" && (
          <p className="mb-5">
            Set a slug and enable Published. Link to it from your menus using
            /p/your-slug.
          </p>
        )}
        {key === "history" ? (
          <>
            <button onClick={() => save("discard")}>
              Reset draft to live version
            </button>
            {props.versions.length === 0 && (
              <p>Previous versions appear after publishing.</p>
            )}
            {props.versions.map((v) => (
              <button key={v.id} onClick={() => save("restore", v.id)}>
                Restore draft · {v.date}
              </button>
            ))}
          </>
        ) : (
          <Fields
            name={key}
            value={data[key]}
            update={(x) => {
              edit({ ...data, [key]: x });
              mark(true);
              notify("Unsaved changes");
            }}
          />
        )}
      </fieldset>
      <div className="viewer">
        <div className="row">
          <small>
            {dirty ? "Save draft to refresh preview" : "Draft preview"}
          </small>
          <div className="flex">
            <button title="Desktop" onClick={() => setMobile(false)}>
              <Monitor size={17} />
            </button>
            <button title="Mobile" onClick={() => setMobile(true)}>
              <Smartphone size={17} />
            </button>
            <a href={src} target="_blank">
              <ExternalLink size={17} />
            </a>
          </div>
        </div>
        <select
          aria-label="Preview page"
          value={slug}
          onChange={(e) => show(e.target.value)}
        >
          <option value="">Homepage</option>
          {savedPages.map((p) => (
            <option key={p.slug} value={p.slug}>
              {p.title} · /p/{p.slug}
            </option>
          ))}
        </select>
        <div className="viewport">
          <iframe
            title="Draft preview"
            key={revision}
            className={mobile ? "phone" : ""}
            src={src}
          />
        </div>
      </div>
    </main>
  );
}
