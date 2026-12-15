import { actor } from "@/auth";
import { db, site } from "@/lib/db";
import { catalog } from "@/lib/catalog";
import {
  adminOrders,
  adminInvoices,
  orderStatuses,
  invoiceStatuses,
} from "@/lib/orders";
import { formatMinor } from "@/lib/money";
import { Manager } from "@/components/admin/products";
import { Staff } from "@/components/admin/staff";
import { grants, categories, users } from "@/lib/schema";
import { eq, ne } from "drizzle-orm";
import { report, directory, activity, daily } from "@/lib/report";
import { redirect } from "next/navigation";
import Link from "next/link";
import {
  Users,
  UserCheck,
  MonitorSmartphone,
  Bookmark,
  ArrowUpRight,
  Search,
  Clock3,
} from "lucide-react";
import Frame from "@/components/admin/frame";
import { Library } from "@/components/admin/media";
import "./console.css";
const views = {
  staff: [
    "Staff & permissions",
    "Review role access and end staff sessions.",
    "staff.manage",
  ],
  products: [
    "Products & pricing",
    "Manage plans, specifications and billing periods. Ordering remains closed.",
    "catalog.edit",
  ],
  overview: ["Overview", "Account activity and hosting interests.", "overview"],
  analytics: [
    "Analytics",
    "Customer registrations and current preferences. Dates are UTC.",
    "overview",
  ],
  customers: [
    "Customers",
    "Find accounts and review email verification.",
    "accounts.read",
  ],
  audit: [
    "Audit logs",
    "Recorded account and administration events, newest first.",
    "audit.read",
  ],
  orders: [
    "Orders",
    "Search customer orders and review their immutable purchase snapshots.",
    "orders.read",
  ],
  invoices: [
    "Invoices",
    "Review invoice snapshots and controlled invoice lifecycle changes.",
    "invoices.read",
  ],
  media: [
    "Media library",
    "Upload, organize and reuse public website images.",
    "website.edit",
  ],
};
export default async function Admin({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  const u = await actor();
  if (!u || !u.verified || u.role === "Customer") redirect("/account");
  const rights = (
    await db.select().from(grants).where(eq(grants.role, u.role))
  ).map((x) => x.action);
  if (u.role === "Super Admin") rights.push("staff.manage");
  else if (rights.includes("staff.manage")) redirect("/account");
  const params = await searchParams;
  const view = Object.hasOwn(views, String(params.view))
    ? (String(params.view) as keyof typeof views)
    : "overview";
  const [title, subtitle, required] = views[view];
  if (!rights.includes(required)) {
    if (view === "overview" && rights.includes("website.edit"))
      redirect("/admin/website");
    if (view === "overview") {
      const next = Object.entries(views).find(([, v]) => rights.includes(v[2]));
      if (next) redirect("/admin?view=" + next[0]);
    }
    redirect("/account");
  }
  const { branding: b } = await site();
  const q = String(params.q ?? "")
      .trim()
      .slice(0, 100),
    page = Math.min(100000, Math.max(0, parseInt(params.page) || 0)),
    filter = String(params.filter || ""),
    statusFilter = String(params.status || "");
  const home = view === "overview",
    days = params.days === "30" ? 30 : 7;
  const [stats, list, logs, trend, orderList, invoiceList] = await Promise.all([
    home || view === "analytics" ? report() : null,
    (home || view === "customers") && rights.includes("accounts.read")
      ? directory(q, page, filter)
      : null,
    (home || view === "audit") && rights.includes("audit.read")
      ? activity(home ? "" : q, home ? 0 : page, home ? 5 : 15)
      : null,
    view === "analytics" ? daily(days) : null,
    view === "orders"
      ? adminOrders({
          q,
          status: statusFilter,
          page,
          includeCustomer: rights.includes("accounts.read"),
        })
      : null,
    view === "invoices"
      ? adminInvoices({
          q,
          status: statusFilter,
          page,
          includeCustomer: rights.includes("accounts.read"),
        })
      : null,
  ]);
  const count = stats?.signals.reduce((s, x) => s + x.total, 0) ?? 0;
  const search = (customer: boolean) => (
    <form className="lookup">
      <input type="hidden" name="view" value={view} />
      <input
        name="q"
        placeholder={customer ? "Name or email" : "Name or event"}
        aria-label={customer ? "Customer" : "Event"}
        defaultValue={q}
      />
      {customer && (
        <select name="filter" aria-label="Verification" defaultValue={filter}>
          <option value="">All statuses</option>
          <option value="verified">Verified</option>
          <option value="unverified">Unverified</option>
        </select>
      )}
      <button>
        <Search size={15} />
        Search
      </button>
    </form>
  );
  const pager = (total: number, size: number) => (
    <div className="pager">
      <span>{total} records</span>
      {page > 0 && (
        <Link href={{ query: { view, q, filter, page: page - 1 } }}>
          Previous
        </Link>
      )}
      {(page + 1) * size < total && (
        <Link href={{ query: { view, q, filter, page: page + 1 } }}>Next</Link>
      )}
    </div>
  );
  return (
    <Frame
      brand={b.brand}
      logo={b.logo}
      role={u.role}
      name={u.name}
      view={view}
      rights={rights}
    >
      <div className="row titleline">
        <div>
          <h1>{title}</h1>
          <p>{subtitle}</p>
        </div>
        {home && rights.includes("website.edit") && (
          <Link className="bluebtn" href="/admin/website">
            Edit website <ArrowUpRight size={17} />
          </Link>
        )}
      </div>
      {stats && (
        <div className="metrics">
          {(
            [
              ["Customers", stats.customers, Users],
              ["Verified customers", stats.verified, UserCheck],
              ["Active sessions", stats.active, MonitorSmartphone],
              ["Saved interests", count, Bookmark],
            ] as const
          ).map(([title, total, Icon]) => (
            <article key={title}>
              <i>
                <Icon size={19} />
              </i>
              <span>{title}</span>
              <strong>{total}</strong>
            </article>
          ))}
        </div>
      )}
      <div className="dual">
        {trend && (
          <section>
            <div className="row">
              <h3>New accounts</h3>
              <Link
                href={"/admin?view=analytics&days=" + (days === 7 ? 30 : 7)}
              >
                Show {days === 7 ? 30 : 7} days
              </Link>
            </div>
            <div className="chart">
              {trend.map((t) => (
                <div
                  key={t.day}
                  title={`${t.day}: ${t.total}`}
                  style={{
                    height:
                      (t.total / Math.max(1, ...trend.map((x) => x.total))) *
                        100 +
                      "%",
                  }}
                >
                  <span>{t.total || ""}</span>
                </div>
              ))}
            </div>
            <div className="row">
              <small>{trend[0].day}</small>
              <small>{trend.at(-1)?.day}</small>
            </div>
          </section>
        )}
        {stats && (
          <section>
            <h3>Hosting interests</h3>
            {stats.signals.map((x) => (
              <div className="interest" key={x.category}>
                <div className="row">
                  {x.category}
                  <b>{x.total}</b>
                </div>
                <div>
                  <i style={{ width: (x.total / count) * 100 + "%" }} />
                </div>
              </div>
            ))}
            {!count && <p>Customers haven’t saved any interests yet.</p>}
          </section>
        )}
        {logs && (
          <section>
            <div className="row">
              <h3>{home ? "Recent activity" : "Events"}</h3>
              {home ? (
                <Link href="/admin?view=audit">View all →</Link>
              ) : (
                search(false)
              )}
            </div>
            {logs.rows.map((x) => (
              <div key={x.id} className="event">
                <Clock3 size={16} />
                <div>
                  <b>{x.event}</b>
                  <small>
                    {x.name} · {x.role}
                  </small>
                </div>
                <time>
                  {x.time.toISOString().slice(0, 16).replace("T", " ")} UTC
                </time>
              </div>
            ))}
            {!logs.rows.length && <p>No matching events.</p>}
            {!home && pager(logs.total, 15)}
          </section>
        )}
      </div>
      {list && (
        <section>
          <div className="row">
            <h3>Customers</h3>
            {search(true)}
          </div>
          <div className="person labels">
            <span>Name</span>
            <span>Email address</span>
            <span>Status</span>
            <span>Joined</span>
          </div>
          {list.rows.map((x) => (
            <div key={x.email} className="person">
              <b>{x.name}</b>
              <span>{x.email}</span>
              <em className={x.verified ? "verified" : ""}>
                {x.verified ? "Verified" : "Unverified"}
              </em>
              <time>{x.created.toISOString().slice(0, 10)}</time>
            </div>
          ))}
          {!list.rows.length && <p>No matching customers.</p>}
          {pager(list.total, 10)}
        </section>
      )}
      {orderList && (
        <section className="record-section">
          <div className="row record-section-head">
            <div>
              <h3>Order queue</h3>
              <p>
                Draft records only; no checkout, payment or service
                provisioning.
              </p>
            </div>
            <form className="lookup" action="/admin">
              <input type="hidden" name="view" value="orders" />
              <input
                name="q"
                placeholder="Order, product or customer"
                aria-label="Search orders"
                defaultValue={q}
              />
              <select
                name="status"
                aria-label="Order status"
                defaultValue={statusFilter}
              >
                <option value="">All order statuses</option>
                {orderStatuses.map((status) => (
                  <option key={status} value={status}>
                    {status.replaceAll("_", " ")}
                  </option>
                ))}
              </select>
              <button>
                <Search size={15} />
                Search
              </button>
            </form>
          </div>
          <div className="record-list">
            {orderList.rows.map((order) => (
              <article className="record-card" key={order.orderNumber}>
                <div className="row record-card-head">
                  <Link
                    href={`/admin/orders/${encodeURIComponent(order.orderNumber)}`}
                  >
                    <b>{order.orderNumber}</b>
                  </Link>
                  <span className={`status-pill status-${order.status}`}>
                    {order.status.replaceAll("_", " ")}
                  </span>
                  <time>{order.created.toISOString().slice(0, 10)}</time>
                </div>
                <div className="record-card-main">
                  <span>{order.productSummary || "Order items"}</span>
                  <strong>
                    {formatMinor(order.totalMinor, order.currency)}
                  </strong>
                </div>
                <div className="record-card-foot">
                  {order.customerName ? (
                    <span>
                      {order.customerName} · {order.customerEmail}
                    </span>
                  ) : (
                    <span>Customer details hidden by role permissions</span>
                  )}
                  <Link
                    href={`/admin/orders/${encodeURIComponent(order.orderNumber)}`}
                  >
                    Review order →
                  </Link>
                </div>
              </article>
            ))}
            {!orderList.rows.length && <p>No matching orders.</p>}
          </div>
          <div className="pager">
            <span>{orderList.total} records</span>
            {page > 0 && (
              <Link
                href={{
                  pathname: "/admin",
                  query: {
                    view: "orders",
                    q,
                    status: statusFilter,
                    page: page - 1,
                  },
                }}
              >
                Previous
              </Link>
            )}
            {(page + 1) * orderList.pageSize < orderList.total && (
              <Link
                href={{
                  pathname: "/admin",
                  query: {
                    view: "orders",
                    q,
                    status: statusFilter,
                    page: page + 1,
                  },
                }}
              >
                Next
              </Link>
            )}
          </div>
        </section>
      )}
      {invoiceList && (
        <section className="record-section">
          <div className="row record-section-head">
            <div>
              <h3>Invoice register</h3>
              <p>
                Invoice totals are immutable snapshots. Payment collection is
                not enabled.
              </p>
            </div>
            <form className="lookup" action="/admin">
              <input type="hidden" name="view" value="invoices" />
              <input
                name="q"
                placeholder="Invoice, order or customer"
                aria-label="Search invoices"
                defaultValue={q}
              />
              <select
                name="status"
                aria-label="Invoice status"
                defaultValue={statusFilter}
              >
                <option value="">All invoice statuses</option>
                {invoiceStatuses.map((status) => (
                  <option key={status} value={status}>
                    {status.replaceAll("_", " ")}
                  </option>
                ))}
              </select>
              <button>
                <Search size={15} />
                Search
              </button>
            </form>
          </div>
          <div className="record-list">
            {invoiceList.rows.map((invoice) => (
              <article className="record-card" key={invoice.invoiceNumber}>
                <div className="row record-card-head">
                  <Link
                    href={`/admin/invoices/${encodeURIComponent(invoice.invoiceNumber)}`}
                  >
                    <b>{invoice.invoiceNumber}</b>
                  </Link>
                  <span className={`status-pill status-${invoice.status}`}>
                    {invoice.status}
                  </span>
                  <time>{invoice.created.toISOString().slice(0, 10)}</time>
                </div>
                <div className="record-card-main">
                  <span>
                    Order{" "}
                    <Link
                      href={`/admin/orders/${encodeURIComponent(invoice.orderNumber)}`}
                    >
                      {invoice.orderNumber}
                    </Link>
                  </span>
                  <strong>
                    {formatMinor(invoice.totalMinor, invoice.currency)}
                  </strong>
                </div>
                <div className="record-card-foot">
                  {invoice.customerName ? (
                    <span>
                      {invoice.customerName} · {invoice.customerEmail}
                    </span>
                  ) : (
                    <span>Customer details hidden by role permissions</span>
                  )}
                  <Link
                    href={`/admin/invoices/${encodeURIComponent(invoice.invoiceNumber)}`}
                  >
                    Review invoice →
                  </Link>
                </div>
              </article>
            ))}
            {!invoiceList.rows.length && <p>No matching invoices.</p>}
          </div>
          <div className="pager">
            <span>{invoiceList.total} records</span>
            {page > 0 && (
              <Link
                href={{
                  pathname: "/admin",
                  query: {
                    view: "invoices",
                    q,
                    status: statusFilter,
                    page: page - 1,
                  },
                }}
              >
                Previous
              </Link>
            )}
            {(page + 1) * invoiceList.pageSize < invoiceList.total && (
              <Link
                href={{
                  pathname: "/admin",
                  query: {
                    view: "invoices",
                    q,
                    status: statusFilter,
                    page: page + 1,
                  },
                }}
              >
                Next
              </Link>
            )}
          </div>
        </section>
      )}
      {view === "staff" && u.role === "Super Admin" && (
        <Staff
          members={await db
            .select({
              id: users.id,
              name: users.name,
              email: users.email,
              role: users.role,
            })
            .from(users)
            .where(ne(users.role, "Customer"))}
          permissions={await db.select().from(grants)}
        />
      )}
      {view === "products" && (
        <Manager
          rows={await catalog(false)}
          categories={await db
            .select()
            .from(categories)
            .orderBy(categories.name)}
        />
      )}
      {view === "media" && (
        <section>
          <Library />
        </section>
      )}
    </Frame>
  );
}
