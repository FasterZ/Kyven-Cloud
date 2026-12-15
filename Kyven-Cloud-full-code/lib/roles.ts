export const staffRoles = [
  "Admin",
  "Content Manager",
  "Billing Manager",
  "Support Staff",
] as const;
export const actions = [
  "overview",
  "accounts.read",
  "website.edit",
  "catalog.edit",
  "audit.read",
  "orders.read",
  "orders.manage",
  "invoices.read",
  "invoices.manage",
] as const;
export type StaffRole = (typeof staffRoles)[number];
export type Grant = (typeof actions)[number];
export const allowed: Record<StaffRole, readonly Grant[]> = {
  Admin: actions,
  "Content Manager": ["website.edit"],
  "Billing Manager": [
    "overview",
    "accounts.read",
    "orders.read",
    "orders.manage",
    "invoices.read",
    "invoices.manage",
  ],
  "Support Staff": ["overview", "accounts.read", "orders.read"],
};
export const names: Record<Grant, string> = {
  overview: "Overview & analytics",
  "accounts.read": "Customer directory",
  "website.edit": "Website, categories & media",
  "catalog.edit": "Products & pricing",
  "audit.read": "Audit logs",
  "orders.read": "View orders and order history",
  "orders.manage": "Update permitted order statuses",
  "invoices.read": "View invoices and snapshots",
  "invoices.manage": "Issue or void draft invoices",
};
