import { z } from "zod";
const title = z.string().trim().min(1).max(150),
  text = z.string().max(2000),
  color = z.string().regex(/^#[a-fA-F0-9]{6}$/),
  image = z
    .string()
    .regex(/^\/(?:icon\.svg|(?:artwork\/)?[a-z]+\.webp|media\/[a-f0-9-]{36})$/),
  href = z
    .string()
    .max(400)
    .refine(
      (s) =>
        /^\/(?!\/)[\w#?&=.\/-]*$/.test(s) ||
        /^#[\w-]+$/.test(s) ||
        (/^https:\/\//.test(s) && z.url().safeParse(s).success) ||
        /^mailto:[^\s@]+@[^\s@]+$/.test(s),
      "Use a page path, #section, mailto: or https:// link",
    );
const link = z.object({ label: title, href, subtitle: text }),
  item = z.object({ title, body: text }),
  block = z.object({
    kind: z.enum([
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
    ]),
    visible: z.boolean(),
    desktop: z.boolean().default(true),
    mobile: z.boolean().default(true),
    background: z
      .enum(["default", "navy", "blue", "violet"])
      .default("default"),
    showImage: z.boolean().default(false),
    image: image.default("/sky.webp"),
    badge: text,
    title,
    highlight: text,
    description: text,
    items: z.array(item).max(50),
    button: text,
    href,
  });
const money = z
  .string()
  .regex(
    /^(?:[0-9]{1,8}(?:\.[0-9]{1,2})?)?$/,
    "Enter a positive amount with up to two decimals or leave empty",
  );
export const content = z.object({
  branding: z.object({
    brand: title,
    logo: image,
    favicon: image.default("/icon.svg"),
    primary: color,
    accent: color,
    seoTitle: title,
    seoDescription: text,
    announcement: text,
    coupon: text,
    footer: text,
  }),
  header: z.object({
    home: title,
    client: title,
    support: title,
    supportLink: href,
    themeToggle: z.boolean(),
    currencySelector: z.boolean(),
    defaultCurrency: z.enum(["BDT", "INR", "USD"]),
    register: title,
  }),
  navigation: z
    .array(z.object({ label: title, links: z.array(link).min(1).max(24) }))
    .min(1)
    .max(10),
  hero: z.object({
    badge: title,
    heading: title,
    highlight: title,
    ending: text,
    description: text,
    button: title,
    href,
    note: text,
    animate: z.boolean(),
    showHero: z.boolean().default(true),
    showStatistics: z.boolean().default(true),
    benefits: z.array(z.object({ label: title })).max(12),
  }),
  spotlight: z
    .array(z.object({ label: title, image, color }))
    .min(3)
    .max(24),
  stats: z.array(z.object({ value: title, label: title })).max(12),
  categories: z
    .array(
      z.object({
        name: title,
        group: title,
        image,
        color,
        summary: text,
        slug: z.string().regex(/^[a-z0-9-]{1,60}$/),
        published: z.boolean(),
        BDT: money,
        INR: money,
        USD: money,
      }),
    )
    .min(1)
    .max(60)
    .refine(
      (a) =>
        new Set(a.map((c) => c.slug)).size === a.length &&
        new Set(a.map((c) => c.name)).size === a.length,
      "Names and slugs must be unique",
    ),
  catalog: z.object({
    all: title,
    search: title,
    empty: title,
    from: title,
    period: title,
    details: title,
    note: text,
    action: title,
  }),
  sections: z.array(block).max(32),
  pages: z
    .array(
      z.object({
        slug: z.string().regex(/^[a-z0-9-]{1,60}$/),
        title,
        seoTitle: text,
        badge: text,
        description: text,
        body: text,
        image,
        showImage: z.boolean(),
        button: text,
        href,
        published: z.boolean(),
      }),
    )
    .max(80)
    .refine(
      (rows) => new Set(rows.map((r) => r.slug)).size === rows.length,
      "Page slugs must be unique",
    ),
  footerLinks: z.array(link).max(30),
});
export type Site = z.infer<typeof content>;
export function published(d: Site): Site {
  return {
    ...d,
    pages: d.pages.filter((p) => p.published),
    categories: d.categories.filter((c) => c.published),
    sections: d.sections.filter((b) => b.visible),
  };
}
export { image as imagePath };
