import { z } from "zod";
import { imagePath } from "./content";
export const cycles = [1, 3, 6, 12] as const;
export const periods: Record<number, string> = {
  1: "Monthly",
  3: "Quarterly",
  6: "Semiannual",
  12: "Annual",
};
export const codes = ["BDT", "INR", "USD"] as const;
export const specKeys = [
  "RAM",
  "CPU",
  "Storage",
  "Backups",
  "Databases",
  "Ports",
  "Processor",
  "Location",
] as const;
const name = z.string().trim().min(1).max(100);
export function minor(s: string) {
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(s)) throw Error("Invalid decimal");
  const [whole, cents = ""] = s.split(".");
  return Number(BigInt(whole) * 100n + BigInt(cents.padEnd(2, "0")));
}
export function decimal(n: number) {
  const str = String(n).padStart(3, "0");
  return str.slice(0, -2) + "." + str.slice(-2);
}
const amount = z
  .string()
  .regex(
    /^\d{1,7}(\.\d{1,2})?$/,
    "Use a positive price with up to two decimals",
  )
  .refine((s) => /[1-9]/.test(s), "Price must be greater than zero");
const plan = z
  .object({
    id: z.uuid().optional(),
    name,
    stock: z.number().int().min(0).max(10000000).nullable(),
    specs: z.partialRecord(z.enum(specKeys), z.string().trim().max(120)),
    features: z.array(name).max(30),
    rates: z
      .record(z.string().regex(/^(BDT|INR|USD)-(1|3|6|12)$/), amount)
      .refine(
        (r) => Object.keys(r).length > 0,
        "Add at least one price per plan",
      ),
  })
  .strict();
export const product = z
  .object({
    id: z.uuid().optional(),
    version: z.number().int().positive().optional(),
    category: z.string().regex(/^[a-z0-9-]{1,60}$/),
    name,
    slug: z
      .string()
      .regex(/^[a-z0-9-]{1,60}$/, "Use lowercase letters, numbers and hyphens"),
    badge: z.string().trim().max(45),
    description: z.string().trim().max(1600),
    image: z.union([z.literal(""), imagePath]),
    position: z.number().int().min(0).max(999999),
    status: z.enum(["draft", "published", "archived"]),
    featured: z.boolean(),
    plans: z.array(plan).min(1).max(40),
  })
  .strict()
  .refine(
    (x) =>
      new Set(x.plans.map((p) => p.name.toLowerCase())).size === x.plans.length,
    "Use unique plan names",
  );
export type Product = z.infer<typeof product>;
export type Plan = Product["plans"][number];
