"use client";
import { useState } from "react";
import {
  LayoutDashboard,
  Users,
  ChartNoAxesCombined,
  ScrollText,
  ShieldCheck,
  PanelTop,
  PanelsTopLeft,
  Files,
  Images,
  Menu,
  Settings2,
  ArrowUpRight,
  ChevronRight,
  X,
  MessageSquareQuote,
  MapPin,
  HelpCircle,
  Tags,
  Package,
  ClipboardList,
  ReceiptText,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Logout } from "../access";
const links = [
  ["Workspace", "Overview", "overview", LayoutDashboard, "overview"],
  ["Workspace", "Customers", "customers", Users, "accounts.read"],
  ["Workspace", "Analytics", "analytics", ChartNoAxesCombined, "overview"],
  ["Catalog", "Products & pricing", "products", Package, "catalog.edit"],
  ["Management", "Orders", "orders", ClipboardList, "orders.read"],
  ["Management", "Invoices", "invoices", ReceiptText, "invoices.read"],
  ["Catalog", "Categories", "website?tab=categories", Tags, "website.edit"],
  ["Website", "Website CMS", "website", PanelTop, "website.edit"],
  [
    "Website",
    "Page builder",
    "website?tab=sections",
    PanelsTopLeft,
    "website.edit",
  ],
  ["Website", "Pages", "website?tab=pages", Files, "website.edit"],
  ["Website", "Navigation", "website?tab=navigation", Menu, "website.edit"],
  ["Website", "Media library", "media", Images, "website.edit"],
  [
    "Website",
    "FAQ",
    "website?tab=sections&section=faq",
    HelpCircle,
    "website.edit",
  ],
  [
    "Website",
    "Testimonials",
    "website?tab=sections&section=reviews",
    MessageSquareQuote,
    "website.edit",
  ],
  [
    "Website",
    "Locations",
    "website?tab=sections&section=locations",
    MapPin,
    "website.edit",
  ],
  ["Management", "Staff & permissions", "staff", ShieldCheck, "staff.manage"],
  ["Management", "Audit logs", "audit", ScrollText, "audit.read"],
  [
    "Management",
    "Site settings",
    "website?tab=branding",
    Settings2,
    "website.edit",
  ],
] as const;
export default function Frame({
  role,
  name,
  brand,
  logo,
  view,
  rights,
  children,
}: {
  role: string;
  name: string;
  brand: string;
  logo: string;
  view: string;
  rights: string[];
  children: React.ReactNode;
}) {
  const [open, set] = useState(false);
  const available = links.filter((l) => rights.includes(l[4]));
  return (
    <div
      className="console"
      onKeyDown={(e) => {
        if (e.key === "Escape") set(false);
      }}
    >
      {open && (
        <button
          className="veil"
          aria-label="Close navigation"
          onClick={() => set(false)}
        />
      )}
      <aside className={open ? "shown" : ""}>
        <div className="brandline">
          <Image src={logo} width={34} height={34} alt="" unoptimized />
          {brand}
          <button aria-label="Close sidebar" onClick={() => set(false)}>
            <X />
          </button>
        </div>
        <div className="rail">
          {available.map(([group, text, id, Icon], i) => (
            <div key={id}>
              {group !== available[i - 1]?.[0] && <h4>{group}</h4>}
              <Link
                aria-current={view === id ? "page" : undefined}
                href={
                  id.startsWith("website")
                    ? "/admin/" + id
                    : "/admin?view=" + id
                }
                onClick={() => set(false)}
              >
                <Icon size={17} />
                {text}
              </Link>
            </div>
          ))}
        </div>
        <Link className="profileline" href="/account">
          <b>{name.slice(0, 1).toUpperCase()}</b>
          <span>
            {name}
            <small>{role}</small>
          </span>
          <ChevronRight size={15} />
        </Link>
      </aside>
      <div className="desk">
        <div className="mast">
          <button onClick={() => set(true)} aria-label="Open sidebar">
            <Menu />
          </button>
          <span>
            Admin <ChevronRight size={14} />
            {links.find((l) => l[2] === view)?.[1]}
          </span>
          <a href="/" target="_blank">
            View site
            <ArrowUpRight size={15} />
          </a>
          <Logout />
        </div>
        <main>{children}</main>
      </div>
    </div>
  );
}
