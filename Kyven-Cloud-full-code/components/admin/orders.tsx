"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

type OrderState = "draft" | "pending_review" | "cancelled";
type InvoiceState = "draft" | "issued" | "overdue" | "void";

export function OrderStatusControl({
  orderNumber,
  status,
  version,
  canManage,
}: {
  orderNumber: string;
  status: OrderState;
  version: number;
  canManage: boolean;
}) {
  const router = useRouter();
  const [current, setCurrent] = useState(status);
  const [versionNow, setVersion] = useState(version);
  const [next, setNext] = useState<OrderState>(
    status === "draft" ? "pending_review" : "cancelled",
  );
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const options: OrderState[] =
    current === "draft"
      ? ["pending_review", "cancelled"]
      : current === "pending_review"
        ? ["cancelled"]
        : [];
  if (!canManage || options.length === 0)
    return (
      <p>
        {canManage ? "This order is in a final state." : "Read-only access."}
      </p>
    );
  return (
    <form
      className="order-control"
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        setMessage("");
        try {
          const response = await fetch(
            `/api/admin/orders/${encodeURIComponent(orderNumber)}/status`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ status: next, version: versionNow }),
            },
          );
          if (response.status === 409) {
            setMessage(
              "This order changed elsewhere. Reload to review the latest state.",
            );
            router.refresh();
            return;
          }
          if (!response.ok) {
            setMessage("Status was not changed. Check access and try again.");
            return;
          }
          const result = (await response.json()) as {
            status: OrderState;
            version: number;
          };
          setCurrent(result.status);
          setVersion(result.version);
          setNext(result.status === "draft" ? "pending_review" : "cancelled");
          setMessage("Order status saved and logged.");
          router.refresh();
        } catch {
          setMessage("Connection failed. Reload to verify the current status.");
        } finally {
          setBusy(false);
        }
      }}
    >
      <label>
        Order status
        <select
          value={next}
          onChange={(event) => setNext(event.target.value as OrderState)}
        >
          {options.map((option) => (
            <option key={option} value={option}>
              {option.replaceAll("_", " ")}
            </option>
          ))}
        </select>
      </label>
      <button className="bluebtn" disabled={busy}>
        {busy ? "Saving…" : "Update status"}
      </button>
      <small role="status">{message}</small>
    </form>
  );
}

export function InvoiceStatusControl({
  invoiceNumber,
  status,
  version,
  dueDate: currentDueDate,
  canManage,
}: {
  invoiceNumber: string;
  status: InvoiceState;
  version: number;
  dueDate: string | null;
  canManage: boolean;
}) {
  const router = useRouter();
  const [current, setCurrent] = useState(status);
  const [versionNow, setVersion] = useState(version);
  const [dueDate, setDueDate] = useState(currentDueDate ?? "");
  const [next, setNext] = useState<InvoiceState>(
    status === "draft" ? "issued" : "void",
  );
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const options: InvoiceState[] =
    current === "draft"
      ? ["issued", "void"]
      : current === "issued"
        ? ["overdue", "void"]
        : current === "overdue"
          ? ["void"]
          : [];
  if (!canManage || options.length === 0)
    return (
      <p>
        {canManage ? "This invoice is in a final state." : "Read-only access."}
      </p>
    );
  return (
    <form
      className="order-control"
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        setMessage("");
        try {
          const payload: {
            status: InvoiceState;
            version: number;
            dueDate?: string;
          } = {
            status: next,
            version: versionNow,
          };
          if (next === "issued" && dueDate) payload.dueDate = dueDate;
          const response = await fetch(
            `/api/admin/invoices/${encodeURIComponent(invoiceNumber)}/status`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(payload),
            },
          );
          if (response.status === 409) {
            setMessage(
              "This invoice changed elsewhere. Reload to review the latest state.",
            );
            router.refresh();
            return;
          }
          if (!response.ok) {
            setMessage(
              "Status was not changed. Check the due date and access.",
            );
            return;
          }
          const result = (await response.json()) as {
            status: InvoiceState;
            version: number;
          };
          setCurrent(result.status);
          setVersion(result.version);
          setNext(result.status === "draft" ? "issued" : "void");
          setMessage("Invoice status saved and logged.");
          router.refresh();
        } catch {
          setMessage("Connection failed. Reload to verify the current status.");
        } finally {
          setBusy(false);
        }
      }}
    >
      <label>
        Invoice status
        <select
          value={next}
          onChange={(event) => setNext(event.target.value as InvoiceState)}
        >
          {options.map((option) => (
            <option key={option} value={option}>
              {option.replaceAll("_", " ")}
            </option>
          ))}
        </select>
      </label>
      {next === "issued" && (
        <label>
          Due date (optional)
          <input
            type="date"
            value={dueDate}
            onChange={(event) => setDueDate(event.target.value)}
          />
        </label>
      )}
      <button className="bluebtn" disabled={busy}>
        {busy ? "Saving…" : "Update invoice"}
      </button>
      <small role="status">{message}</small>
    </form>
  );
}
