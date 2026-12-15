"use client";

export function PrintInvoiceButton() {
  return (
    <button
      className="primary rounded-xl px-5 py-3 font-semibold"
      onClick={() => window.print()}
    >
      Print / Save as PDF
    </button>
  );
}
