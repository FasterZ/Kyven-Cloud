"use client";
import Image from "next/image";
import { useState } from "react";
import { cycles, codes, periods, type Product, specKeys } from "@/lib/product";
export function ProductsSection({
  rows,
  currency,
  categories,
  onSelect,
}: {
  rows: Product[];
  currency: string;
  categories: { slug: string; name: string }[];
  onSelect: (category: string) => void;
}) {
  const shown = rows.filter((p) => p.plans.length);
  return (
    <div className="database-products">
      {shown.map((p) => (
        <article key={p.id} className="database-product">
          {p.image && (
            <Image src={p.image} height={150} width={240} alt="" unoptimized />
          )}
          <div className="catalog-intro">
            {p.badge && <small className="product-badge">{p.badge}</small>}
            <small>
              {categories.find((c) => c.slug === p.category)?.name ??
                p.category}
            </small>
            <h3>{p.name}</h3>
            <p>{p.description}</p>
          </div>
          <div className="database-plans">
            {p.plans.map((plan) => (
              <div className="database-plan" key={plan.id}>
                <div className="row">
                  <b>{plan.name}</b>
                  <strong>
                    {plan.rates[currency + "-1"]
                      ? `${currency} ${plan.rates[currency + "-1"]} / mo`
                      : `Not priced in ${currency}`}
                  </strong>
                </div>
                {plan.stock !== null && (
                  <small>
                    {plan.stock === 0
                      ? "Out of stock"
                      : `${plan.stock} available`}
                  </small>
                )}
                <div>
                  {Object.entries(plan.specs).map(([k, v]) => (
                    <span key={k}>
                      {k}: {v}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <button className="maincta" onClick={() => onSelect(p.category)}>
            View plans
          </button>
        </article>
      ))}
      {!shown.length && <p>No published plans are available yet.</p>}
    </div>
  );
}
export function Offers({
  rows,
  currency,
}: {
  rows: Product[];
  currency: string;
}) {
  const [cycle, set] = useState<number>(1);
  const tiers = rows.flatMap((x) => x.plans);
  const options = codes.filter((c) =>
    tiers.some((t) => cycles.some((m) => !!t.rates[c + "-" + m])),
  );
  const [chosen, pick] = useState(currency);
  const code = options.includes(chosen as (typeof codes)[number])
    ? chosen
    : options[0];
  const available = cycles.filter((n) =>
    tiers.some((t) => !!t.rates[code + "-" + n]),
  );
  const months = available.find((n) => n === cycle) ?? available[0];
  const key = code + "-" + months;
  return (
    <div className="offers">
      <div className="row">
        <label>
          Billing period
          <select
            aria-label="Billing period"
            value={months}
            onChange={(e) => set(Number(e.target.value))}
          >
            {available.map((n) => (
              <option value={n} key={n}>
                {periods[n]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Currency
          <select
            aria-label="Plan currency"
            value={code}
            onChange={(e) => pick(e.target.value)}
          >
            {options.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
      </div>
      {rows.map((x) => {
        const plans = x.plans.filter((p) => p.rates[key]);
        return !plans.length ? null : (
          <article key={x.id}>
            {x.image && (
              <Image src={x.image} height={80} width={110} alt="" unoptimized />
            )}
            <h3>
              {x.name} {x.badge && <small>{x.badge}</small>}
            </h3>
            <p>{x.description}</p>
            {plans.map((p) => (
              <div className="tier" key={p.id}>
                <div className="row">
                  <b>{p.name}</b>
                  <strong>
                    {code} {p.rates[key]}
                  </strong>
                </div>
                {p.stock !== null && (
                  <small>
                    {p.stock === 0 ? "Out of stock" : `${p.stock} available`}
                  </small>
                )}
                <dl>
                  {specKeys.map(
                    (s) =>
                      p.specs[s] && (
                        <div key={s}>
                          <dt>{s}</dt>
                          <dd>{p.specs[s]}</dd>
                        </div>
                      ),
                  )}
                </dl>
                {p.features.map((f, i) => (
                  <p key={i}>✓ {f}</p>
                ))}
              </div>
            ))}
          </article>
        );
      })}
    </div>
  );
}
