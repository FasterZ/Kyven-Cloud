"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Picker } from "./media";
import { Plus, ChevronRight, PackageOpen } from "lucide-react";
import {
  codes,
  cycles,
  periods,
  specKeys,
  type Product,
  type Plan,
} from "@/lib/product";
import Image from "next/image";
const emptyPlan = (): Plan => ({
  name: "",
  stock: null,
  specs: {},
  features: [],
  rates: {},
});
const fresh = (category: string): Product => ({
  category,
  name: "",
  slug: "",
  status: "draft",
  position: 0,
  description: "",
  badge: "",
  image: "",
  featured: false,
  plans: [emptyPlan()],
});
function duplicate(row: Product) {
  const p = structuredClone(row);
  delete p.id;
  delete p.version;
  p.status = "draft";
  p.name += " copy";
  p.slug += "-copy";
  p.plans.forEach((plan) => delete plan.id);
  return p;
}
export function Manager({
  rows,
  categories,
}: {
  rows: Product[];
  categories: {
    slug: string;
    name: string;
    published: boolean;
    retired: boolean;
  }[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [edit, set] = useState<Product>(),
    [msg, note] = useState(""),
    [saving, save] = useState(false),
    [filter, select] = useState(""),
    [q, search] = useState(""),
    [page, go] = useState(0);
  const busy = pending || saving;
  const open = (p?: Product) => {
    set(p);
    note("");
    window.scrollTo(0, 0);
  };
  const change = (fields: Partial<Product>) =>
    set((current) => current && { ...current, ...fields });
  const cat = (p: Product) => categories.find((c) => c.slug === p.category);
  async function submit(p: Product) {
    if (busy) return;
    if (
      (p.status !== "draft" || p.id) &&
      !confirm(
        `Save ${p.name} as ${p.status}? This updates the catalog immediately.`,
      )
    )
      return;
    save(true);
    note("Saving…");
    try {
      const r = await fetch("/api/catalog", {
        method: "POST",
        body: JSON.stringify(p),
      });
      if (!r.ok) {
        note(
          (await r.json().catch(() => null))?.message ??
            "Not saved. Check your session and try again.",
        );
        return;
      }
      set(undefined);
      note("Product saved.");
      go(0);
      select("");
      search("");
      start(() => router.refresh());
    } catch {
      note("Unable to confirm the change. Refresh and check the catalog.");
    } finally {
      save(false);
    }
  }
  const matches = rows.filter(
    (x) =>
      (!filter || x.status === filter) &&
      [x.name, x.slug, cat(x)?.name, ...x.plans.map((p) => p.name)]
        .join(" ")
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  const active = categories.filter((c) => !c.retired);
  return (
    <section className="inventory">
      <fieldset disabled={busy}>
        {!edit ? (
          <>
            <div className="row">
              <div className="lookup">
                <input
                  placeholder="Find product or plan"
                  aria-label="Search products"
                  value={q}
                  onChange={(e) => {
                    search(e.target.value);
                    go(0);
                  }}
                />
                <select
                  value={filter}
                  aria-label="Filter products"
                  onChange={(e) => {
                    select(e.target.value);
                    go(0);
                  }}
                >
                  <option value="">All statuses</option>
                  {["draft", "published", "archived"].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </div>
              <button
                className="bluebtn"
                onClick={() => open(fresh(active[0]?.slug || ""))}
              >
                <Plus size={16} />
                New product
              </button>
            </div>
            {!matches.length && (
              <div className="emptycatalog">
                <PackageOpen />
                <h3>
                  {rows.length ? "No matching products" : "No products yet"}
                </h3>
                <p>
                  {rows.length
                    ? "Change the search or status."
                    : "Create your first product, then add plans and prices for each billing cycle."}
                </p>
              </div>
            )}
            {matches.slice(page * 10, page * 10 + 10).map((p) => (
              <div className="productline" key={p.id}>
                <div>
                  <small>
                    {cat(p)?.name} / {p.slug}
                  </small>
                  <h3>{p.name}</h3>
                  <p>{p.plans.map((x) => x.name).join(" · ")}</p>
                </div>
                <span className={"state " + p.status}>
                  {p.status === "published" && !cat(p)?.published
                    ? "Category hidden"
                    : p.status}
                </span>
                <div className="flex flex-wrap gap-2">
                  <button onClick={() => open(structuredClone(p))}>Edit</button>
                  <button onClick={() => open(duplicate(p))}>Duplicate</button>
                  {p.status !== "archived" && (
                    <button
                      onClick={() =>
                        submit({
                          ...p,
                          status: p.status === "draft" ? "published" : "draft",
                        })
                      }
                    >
                      {p.status === "draft" ? "Publish" : "Unpublish"}
                    </button>
                  )}
                  <button
                    onClick={() =>
                      submit({
                        ...p,
                        status: p.status === "archived" ? "draft" : "archived",
                      })
                    }
                  >
                    {p.status === "archived" ? "Restore draft" : "Archive"}
                  </button>
                </div>
              </div>
            ))}
            <div className="pager">
              <span>{matches.length} products</span>
              {page > 0 && (
                <button onClick={() => go(page - 1)}>Previous</button>
              )}
              {(page + 1) * 10 < matches.length && (
                <button onClick={() => go(page + 1)}>Next</button>
              )}
            </div>
          </>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submit({
                ...edit,
                plans: edit.plans.map((x) => ({
                  ...x,
                  features: x.features.map((s) => s.trim()).filter(Boolean),
                })),
              });
            }}
          >
            <div className="row">
              <h3>{edit.id ? "Edit product" : "New product"}</h3>
              <button
                type="button"
                onClick={() => {
                  if (confirm("Discard unsaved edits?")) open();
                }}
              >
                Cancel
              </button>
            </div>
            <div className="editgrid">
              <label>
                Product name
                <input
                  required
                  maxLength={100}
                  value={edit.name}
                  onChange={(e) => change({ name: e.target.value })}
                />
              </label>
              <label>
                Slug
                <input
                  placeholder="lowercase-with-hyphens"
                  required
                  value={edit.slug}
                  onChange={(e) => change({ slug: e.target.value })}
                />
              </label>
              <label>
                Category
                <select
                  value={edit.category}
                  onChange={(e) => change({ category: e.target.value })}
                >
                  {categories
                    .filter((c) => !c.retired || c.slug === edit.category)
                    .map((c) => (
                      <option key={c.slug} value={c.slug}>
                        {c.name}
                        {!c.published ? " (hidden)" : ""}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Badge
                <input
                  value={edit.badge}
                  onChange={(e) => change({ badge: e.target.value })}
                />
              </label>
              <label>
                Display order
                <input
                  type="number"
                  min={0}
                  max={999999}
                  value={edit.position}
                  onChange={(e) => change({ position: Number(e.target.value) })}
                />
              </label>
              <label>
                Visibility
                <select
                  value={edit.status}
                  onChange={(e) =>
                    change({ status: e.target.value as Product["status"] })
                  }
                >
                  <option value="draft">Draft</option>
                  <option value="published">Published</option>
                  <option value="archived">Archived</option>
                </select>
              </label>
            </div>
            <label>
              Description
              <textarea
                rows={3}
                value={edit.description}
                onChange={(e) => change({ description: e.target.value })}
              />
            </label>
            <div className="row my-5">
              <label>
                <input
                  type="checkbox"
                  checked={edit.featured}
                  onChange={(e) => change({ featured: e.target.checked })}
                />{" "}
                Featured
              </label>
              {edit.image && (
                <>
                  <Image
                    alt="Product"
                    src={edit.image}
                    unoptimized
                    width={65}
                    height={50}
                  />
                  <button type="button" onClick={() => change({ image: "" })}>
                    Remove image
                  </button>
                </>
              )}
              <Picker onSelect={(image) => change({ image })} />
            </div>
            {edit.plans.map((plan, i) => {
              const update = (fields: Partial<Plan>) =>
                change({
                  plans: edit.plans.map((p, j) =>
                    i === j ? { ...plan, ...fields } : p,
                  ),
                });
              return (
                <div className="planform" key={plan.id || i}>
                  <div className="row">
                    <h3>Plan {i + 1}</h3>
                    {edit.plans.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          if (confirm("Remove this plan when saving?"))
                            change({
                              plans: edit.plans.filter((_, j) => i !== j),
                            });
                        }}
                      >
                        Remove plan
                      </button>
                    )}
                  </div>
                  <div className="editgrid">
                    <label>
                      Plan name
                      <input
                        required
                        value={plan.name}
                        onChange={(e) => update({ name: e.target.value })}
                      />
                    </label>
                    <label>
                      Stock
                      <input
                        type="number"
                        min={0}
                        placeholder="Unlimited"
                        value={plan.stock ?? ""}
                        onChange={(e) =>
                          update({
                            stock:
                              e.target.value === ""
                                ? null
                                : Number(e.target.value),
                          })
                        }
                      />
                    </label>
                    {specKeys.map((k) => (
                      <label key={k}>
                        {k}
                        <input
                          value={plan.specs[k] || ""}
                          onChange={(e) =>
                            update({
                              specs: { ...plan.specs, [k]: e.target.value },
                            })
                          }
                        />
                      </label>
                    ))}
                  </div>
                  <label>
                    Features · one per line
                    <textarea
                      rows={2}
                      value={plan.features.join("\n")}
                      onChange={(e) =>
                        update({ features: e.target.value.split("\n") })
                      }
                    />
                  </label>
                  <h3 className="mt-5">Billing prices</h3>
                  <p>
                    Full amount per cycle. Leave a price blank to disable that
                    option. At least one price is required.
                  </p>
                  {cycles.map((n) => (
                    <div key={n} className="rategrid">
                      <b>{periods[n]}</b>
                      {codes.map((code) => {
                        const k = code + "-" + n;
                        return (
                          <label key={k}>
                            {code}
                            <input
                              inputMode="decimal"
                              aria-label={`${periods[n]} ${code}`}
                              placeholder="—"
                              value={plan.rates[k] ?? ""}
                              onChange={(e) => {
                                const rates = { ...plan.rates };
                                if (e.target.value) rates[k] = e.target.value;
                                else delete rates[k];
                                update({ rates });
                              }}
                            />
                          </label>
                        );
                      })}
                    </div>
                  ))}
                </div>
              );
            })}
            <div className="row">
              <button
                type="button"
                onClick={() => change({ plans: [...edit.plans, emptyPlan()] })}
              >
                + Add plan
              </button>
              <button className="bluebtn" type="submit">
                Save product
                <ChevronRight size={15} />
              </button>
            </div>
          </form>
        )}
        {msg && (
          <div role="status" className="feedback">
            {msg}
          </div>
        )}
      </fieldset>
    </section>
  );
}
