"use client";
import Link from "next/link";
import { useState, useEffect, useRef } from "react";
import Image from "next/image";
import {
  ArrowRight,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  Headphones,
  Menu,
  Moon,
  Sun,
  X,
  Search,
  Server,
  Box,
  Gamepad2,
  Layers3,
  ShieldCheck,
  Activity,
  Globe,
  MessageCircle,
} from "lucide-react";
import { Offers, ProductsSection } from "./plans";
import type { Product } from "@/lib/product";
import type { Site } from "@/lib/content";
type Currency = Site["header"]["defaultCurrency"];
const currencies = { BDT: "৳", INR: "₹", USD: "$" };
const path = (s: string) => (s.startsWith("#") ? "/" + s : s);
function Picture({ src }: { src: string }) {
  return <Image src={src} width={480} height={660} unoptimized alt="" />;
}
export function Bar({
  data,
  currency,
  change,
  toggle,
  light,
}: {
  data: Site;
  currency?: Currency;
  change?: (s: Currency) => void;
  toggle?: () => void;
  light?: boolean;
}) {
  const { branding: b, header: h } = data;
  const [open, set] = useState(-1),
    drawer = useRef<HTMLDialogElement>(null),
    bar = useRef<HTMLDivElement>(null);
  const close = () => {
    set(-1);
    drawer.current?.close();
  };
  useEffect(() => {
    function outside(e: Event) {
      if (!bar.current?.contains(e.target as Node)) set(-1);
    }
    window.addEventListener("pointerdown", outside);
    return () => window.removeEventListener("pointerdown", outside);
  }, []);
  const brand = (
    <Link href="/" className="wordmark">
      <Image src={b.logo} width={35} height={35} alt="" unoptimized />
      <span>
        {b.brand.split(" ")[0]}
        <em>{b.brand.split(" ").slice(1).join(" ")}</em>
      </span>
    </Link>
  );
  const menus = (mobile: boolean) =>
    data.navigation.map((g, i) => (
      <div
        className="grouping"
        key={i}
        onMouseEnter={() => {
          if (!mobile && matchMedia("(hover:hover)").matches) set(i);
        }}
        onMouseLeave={() => {
          if (!mobile) set(-1);
        }}
      >
        <button
          aria-expanded={open === i}
          onClick={() => set(open === i && mobile ? -1 : i)}
        >
          {g.label}
          <ChevronDown size={14} />
        </button>
        {open === i && (
          <div className="fly">
            {g.links.map((l, j) => {
              const Icon = [Box, Server, Gamepad2, Globe][i % 4];
              return (
                <a key={j} href={path(l.href)} onClick={close}>
                  <Icon size={19} />
                  <span>
                    {l.label}
                    {l.subtitle && <small>{l.subtitle}</small>}
                  </span>
                </a>
              );
            })}
          </div>
        )}
      </div>
    ));
  const client = (
      <a className="client" href="/account">
        {h.client}
      </a>
    ),
    support = (
      <a className="support" href={path(h.supportLink)} onClick={close}>
        <Headphones size={16} />
        {h.support}
      </a>
    );
  return (
    <div
      className="topbox"
      ref={bar}
      onKeyDown={(e) => {
        if (e.key === "Escape") close();
      }}
    >
      {brand}
      <div className="desktopMenus">{menus(false)}</div>
      <div className="tools">
        {currency && h.currencySelector && (
          <div className="grouping">
            <button
              className="cur"
              onClick={() => set(open === 100 ? -1 : 100)}
            >
              {currencies[currency]} {currency} <ChevronDown size={13} />
            </button>
            {open === 100 && (
              <div className="fly currencies">
                {(Object.keys(currencies) as Currency[]).map((k) => (
                  <button
                    key={k}
                    onClick={() => {
                      change?.(k);
                      close();
                    }}
                  >
                    {currencies[k]} {k}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        {toggle && h.themeToggle && (
          <button className="theme" aria-label="Toggle theme" onClick={toggle}>
            {light ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        )}
        {support}
        {client}
        <button
          aria-label="Open menu"
          className="hamb"
          onClick={() => {
            set(-1);
            drawer.current?.showModal();
          }}
        >
          <Menu size={23} />
        </button>
      </div>
      <dialog
        className="side"
        ref={drawer}
        onClose={() => set(-1)}
        onClick={(e) => {
          if (e.target === drawer.current) close();
        }}
      >
        <div className="drawerinner">
          <div className="row">
            {brand}
            <button aria-label="Close menu" onClick={close}>
              <X />
            </button>
          </div>
          <Link onClick={close} href="/">
            {h.home}
          </Link>
          {menus(true)}
          <a href="/register">{h.register}</a>
          {support}
          {client}
        </div>
      </dialog>
    </div>
  );
}
function Deck({ data: d }: { data: Site }) {
  return (
    <div className="stage" aria-hidden>
      <div className="perspective">
        {[0, 1, 2].map((i) => {
          const images = d.spotlight.filter((_, n) => n % 3 === i);
          const stack = Array.from(
            { length: Math.max(1, Math.ceil(3 / images.length)) },
            () => images,
          ).flat();
          return (
            <div className="column" key={i}>
              <div className={d.hero.animate ? "track rolling" : "track"}>
                {[...stack, ...stack].map((c, k) => (
                  <div
                    className="tile"
                    style={{ "--tone": c.color } as React.CSSProperties}
                    key={k}
                  >
                    <Picture src={c.image} />
                    <span>{c.label}</span>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
function Catalog({
  items,
  d,
  currency,
  onSelect,
}: {
  items: Product[];
  d: Site;
  currency: Currency;
  onSelect: (i: number) => void;
}) {
  const [group, filter] = useState(""),
    [query, search] = useState(""),
    c = d.catalog;
  const list = d.categories.filter(
    (x) =>
      (!group || group === x.group) &&
      [
        x.name,
        x.summary,
        x.group,
        ...items
          .filter((p) => p.category === x.slug)
          .flatMap((p) => [
            p.name,
            p.description,
            ...p.plans.map((t) => t.name),
          ]),
      ]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  return (
    <>
      <div className="row filters">
        <div>
          {["", ...new Set(d.categories.map((x) => x.group))].map((s) => (
            <button
              key={s}
              aria-pressed={group === s}
              onClick={() => filter(s)}
            >
              {s || c.all}
            </button>
          ))}
        </div>
        <label>
          <Search size={17} />
          <input
            placeholder={c.search}
            aria-label={c.search}
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
      </div>
      <div className="productset">
        {list.map((x) => (
          <button
            key={x.slug}
            className="category"
            style={{ "--category": x.color } as React.CSSProperties}
            onClick={() => onSelect(d.categories.indexOf(x))}
          >
            <Picture src={x.image} />
            <div>
              <small>{x.group}</small>
              <h3>{x.name}</h3>
              <span>
                {x[currency]
                  ? `${c.from} ${currencies[currency]}${x[currency]} ${c.period}`
                  : c.details}
                <ArrowRight size={18} />
              </span>
            </div>
          </button>
        ))}
        {!list.length && <p>{c.empty}</p>}
      </div>
    </>
  );
}
export default function Store({
  data: d,
  items,
}: {
  data: Site;
  items: Product[];
}) {
  const b = d.branding,
    h = d.hero;
  const [light, theme] = useState(false),
    [currency, curr] = useState<Currency>(d.header.defaultCurrency),
    [index, select] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const item = d.categories[index];
  const offers = items.filter((p) => p.category === item?.slug);
  function show(i: number) {
    select(i);
    dialog.current?.showModal();
  }
  useEffect(() => {
    function follow() {
      const idx = d.categories.findIndex(
        (x) => "#service-" + x.slug === location.hash,
      );
      if (idx >= 0) show(idx);
    }
    follow();
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, [d]);
  return (
    <div
      className={"store " + (light ? "day" : "")}
      style={{ "--blue": b.primary, "--cyan": b.accent } as React.CSSProperties}
    >
      <Bar
        data={d}
        currency={currency}
        change={curr}
        toggle={() => theme(!light)}
        light={light}
      />
      {b.announcement && (
        <div className="promo">
          {b.announcement} <strong>{b.coupon}</strong>
        </div>
      )}
      <main>
        {(h.showHero || (h.showStatistics && !!d.stats.length)) && (
          <div className="lead">
            <div className="bound">
              {h.showHero && (
                <div className="split">
                  <div className="copy">
                    <span className="kicker">{h.badge}</span>
                    <h1>
                      {h.heading} <em>{h.highlight}</em> {h.ending}
                    </h1>
                    <p>{h.description}</p>
                    <ul>
                      {h.benefits.map((f, i) => (
                        <li key={i}>
                          <CircleCheck size={18} />
                          {f.label}
                        </li>
                      ))}
                    </ul>
                    <a className="maincta" href={h.href}>
                      {h.button}
                      <ArrowRight size={17} />
                    </a>
                    <div className="subnote">{h.note}</div>
                  </div>
                  <Deck data={d} />
                </div>
              )}
              {h.showStatistics && !!d.stats.length && (
                <div className="stats">
                  {d.stats.map((x, i) => (
                    <div key={i}>
                      <b>{x.value}</b>
                      {x.label}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
        {d.sections.map((s, i) => (
          <section
            id={
              d.sections.findIndex((b) => b.kind === s.kind) === i
                ? s.kind
                : s.kind + "-" + (i + 1)
            }
            className={`part bound ${s.kind} bg-${s.background} ${s.desktop ? "" : "offDesktop"} ${s.mobile ? "" : "offMobile"}`}
            key={i}
          >
            {s.showImage && (
              <div className="sectionArt">
                <Picture src={s.image} />
              </div>
            )}
            <div className="partintro">
              <div>
                {s.badge && <span className="kicker">{s.badge}</span>}
                <h2>
                  {s.title} <em>{s.highlight}</em>
                </h2>
              </div>
              <p>{s.description}</p>
            </div>
            {s.kind === "services" && (
              <Catalog
                items={items}
                d={d}
                currency={currency}
                onSelect={show}
              />
            )}
            {s.kind === "products" && (
              <ProductsSection
                rows={items}
                currency={currency}
                categories={d.categories}
                onSelect={(slug) => {
                  const position = d.categories.findIndex(
                    (c) => c.slug === slug,
                  );
                  if (position >= 0) show(position);
                }}
              />
            )}
            <div
              className={`blocks ${s.kind === "text" ? "safe-richtext" : ""}`}
            >
              {s.items.map((x, j) => {
                const Icon = [
                  Server,
                  Layers3,
                  ShieldCheck,
                  Activity,
                  MessageCircle,
                ][j % 5];
                return s.kind === "text" ? (
                  <article key={j}>
                    <h3>{x.title}</h3>
                    <p>{x.body}</p>
                  </article>
                ) : s.kind === "faq" ? (
                  <details key={j}>
                    <summary>
                      {x.title}
                      <ChevronDown size={17} />
                    </summary>
                    <p>{x.body}</p>
                  </details>
                ) : (
                  <article key={j}>
                    {s.kind === "steps" ? <b>{j + 1}</b> : <Icon size={27} />}
                    <h3>{x.title}</h3>
                    <p>{x.body}</p>
                  </article>
                );
              })}
            </div>
            {s.button && (
              <a className="maincta" href={s.href}>
                {s.button}
                <ArrowRight size={17} />
              </a>
            )}
          </section>
        ))}
      </main>
      <footer className="bound row">
        <div>
          © {new Date().getFullYear()} {b.brand}
          <p>{b.footer}</p>
        </div>
        <div className="flex flex-wrap gap-5">
          {d.footerLinks.map((l, i) => (
            <a href={l.href} key={i} title={l.subtitle}>
              {l.label}
            </a>
          ))}
        </div>
      </footer>
      <dialog
        ref={dialog}
        className="productdetail"
        onClose={() => {
          if (location.hash.startsWith("#service-"))
            history.replaceState(null, "", location.pathname + location.search);
        }}
      >
        {item && (
          <>
            <button
              aria-label="Close"
              className="float-right"
              onClick={() => dialog.current?.close()}
            >
              <X />
            </button>
            <small>{item.group}</small>
            <h3>{item.name}</h3>
            <p>{item.summary}</p>
            {offers.length > 0 && (
              <Offers
                key={item.slug + currency}
                rows={offers}
                currency={currency}
              />
            )}
            {!offers.length && item[currency] && (
              <p>
                {d.catalog.from} {currencies[currency]}
                {item[currency]} {d.catalog.period}
              </p>
            )}
            <p>{d.catalog.note}</p>
            <a className="maincta" href="/account">
              {d.catalog.action}
              <ChevronRight size={17} />
            </a>
          </>
        )}
      </dialog>
    </div>
  );
}
