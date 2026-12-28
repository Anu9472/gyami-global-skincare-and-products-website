import { api, type Page } from "./api";

type Row = Record<string, unknown>;

/** Reads a dotted path such as "category.name" from a row. */
export function read(row: Row, path: string): unknown {
  let value: unknown = row;
  for (const key of path.split(".")) {
    if (value === null || typeof value !== "object") return undefined;
    value = (value as Row)[key];
  }
  return value;
}

/** The first path that holds a value wins, so one column fits demo and live data. */
function first(row: Row, paths: string[]): unknown {
  for (const path of paths) {
    const value = read(row, path);
    if (value !== undefined && value !== null && value !== "") return value;
  }
  return "";
}

export interface Column {
  label: string;
  value: (row: Row) => unknown;
}
const col = (label: string, ...paths: string[]): Column => ({ label, value: (row) => first(row, paths) });

const fullName = (row: Row) => {
  const name = first(row, ["name"]);
  if (name) return name;
  return [read(row, "customerProfile.firstName"), read(row, "customerProfile.lastName")].filter(Boolean).join(" ");
};
const shipmentOf = (row: Row) =>
  ((read(row, "vendorOrders") as Row[] | undefined) ?? []).map((part) => part.shipment as Row | undefined).find(Boolean);
const itemCount = (row: Row) =>
  ((read(row, "vendorOrders") as Row[] | undefined) ?? []).reduce(
    (total, part) => total + (Array.isArray(part.items) ? part.items.length : 0),
    0,
  );

export interface Dataset {
  key: string;
  title: string;
  description: string;
  path: string;
  paged: boolean;
  dateField: string[];
  columns: Column[];
}

export const datasets: Dataset[] = [
  {
    key: "customers", title: "Customers", description: "Names, contact details, status and order count.",
    path: "/admin/customers", paged: true, dateField: ["createdAt"],
    columns: [
      { label: "Name", value: fullName }, col("Email", "email", "user.email"), col("Mobile", "mobile", "user.mobile"),
      col("Status", "status"), col("Orders", "orders", "_count.orders"), col("Joined", "createdAt"),
    ],
  },
  {
    key: "products", title: "Products", description: "Category, price, MRP, stock and status.",
    path: "/admin/products", paged: true, dateField: ["createdAt"],
    columns: [
      col("Product", "name"), col("Category", "category.name"), col("Price (INR)", "price"), col("MRP (INR)", "mrp"),
      col("GST %", "gstRate"), col("Stock", "inventory.quantity"), col("Reserved", "inventory.reserved"),
      col("Status", "status"), col("Created", "createdAt"),
    ],
  },
  {
    key: "orders", title: "Orders", description: "Order number, status, payment, total, items and tracking.",
    path: "/admin/orders", paged: true, dateField: ["placedAt", "createdAt"],
    columns: [
      col("Order", "orderNumber"), col("Status", "status"), col("Payment", "paymentMethod"), col("Total (INR)", "payableTotal"),
      { label: "Items", value: itemCount },
      { label: "Shipment status", value: (row) => shipmentOf(row)?.status ?? "" },
      { label: "AWB", value: (row) => shipmentOf(row)?.awb ?? "" },
      col("Placed", "placedAt", "createdAt"),
    ],
  },
  {
    key: "shipments", title: "Shipments", description: "Courier, AWB tracking number, status and delivery date.",
    path: "/admin/shipments", paged: true, dateField: ["createdAt"],
    columns: [
      col("Courier", "provider"), col("AWB", "awb"), col("Status", "status"), col("Order", "vendorOrder.vendorOrderNumber", "orderNumber"),
      col("Estimated delivery", "estimatedDelivery"), col("Tracking link", "trackingUrl"), col("Created", "createdAt"),
    ],
  },
  {
    key: "payments", title: "Payments", description: "Method, amount and payment status.",
    path: "/admin/payments", paged: true, dateField: ["createdAt"],
    columns: [col("Order", "masterOrder.orderNumber"), col("Reference", "providerOrderId"), col("Method", "method"), col("Amount (INR)", "amount"), col("Status", "status"), col("Created", "createdAt")],
  },
  {
    key: "refunds", title: "Refunds", description: "Refund method, amount, reason and status.",
    path: "/admin/refunds", paged: false, dateField: ["createdAt"],
    columns: [col("Order", "masterOrder.orderNumber"), col("Method", "method"), col("Amount (INR)", "amount"), col("Reason", "reason"), col("Status", "status"), col("Created", "createdAt")],
  },
  {
    key: "returns", title: "Returns", description: "Return reason, resolution and status.",
    path: "/admin/returns", paged: false, dateField: ["requestedAt", "createdAt"],
    columns: [col("Reason", "reason"), col("Resolution", "resolution"), col("Status", "status"), col("Requested", "requestedAt", "createdAt")],
  },
];

/** Loads every row of a dataset, page by page (the API serves at most 100 a page). */
export async function loadAll(dataset: Dataset): Promise<Row[]> {
  if (!dataset.paged) {
    const rows = await api.get<Row[] | Page<Row>>(dataset.path);
    return Array.isArray(rows) ? rows : rows.data;
  }
  const rows: Row[] = [];
  for (let page = 1; page <= 200; page += 1) {
    const result = await api.get<Page<Row>>(`${dataset.path}?page=${page}&limit=100`);
    rows.push(...result.data);
    if (page >= result.meta.totalPages || result.data.length === 0) break;
  }
  return rows;
}

export interface Range { from?: string; to?: string }

/** Keeps rows whose date falls in the range; "to" includes the whole day. */
export function inRange(rows: Row[], dataset: Dataset, range: Range): Row[] {
  if (!range.from && !range.to) return rows;
  const from = range.from ? new Date(`${range.from}T00:00:00`).getTime() : -Infinity;
  const to = range.to ? new Date(`${range.to}T23:59:59.999`).getTime() : Infinity;
  return rows.filter((row) => {
    const raw = first(row, dataset.dateField);
    const time = typeof raw === "string" || typeof raw === "number" ? new Date(raw).getTime() : NaN;
    return Number.isNaN(time) || (time >= from && time <= to);
  });
}

const formatValue = (value: unknown) => {
  if (value === null || value === undefined) return "";
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}T/.test(value)) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : date.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
  }
  if (typeof value === "object") return JSON.stringify(value);
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean" || typeof value === "bigint") return String(value);
  return "";
};

const cell = (value: unknown) => {
  let text = formatValue(value);
  // Stop spreadsheet apps from running a cell as a formula.
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

/** CSV with a byte-order mark so Excel reads the ₹ sign and Indian names correctly. */
export function toCsv(dataset: Dataset, rows: Row[]): string {
  const lines = [dataset.columns.map((column) => cell(column.label)).join(",")];
  for (const row of rows) lines.push(dataset.columns.map((column) => cell(column.value(row))).join(","));
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

export const stamp = () => new Date().toISOString().slice(0, 10);

/** Saves a file: on phones the share sheet offers "Save image" / "Save to Files"; elsewhere it downloads. */
export async function saveFile(blob: Blob, name: string, preferShare = false) {
  const file = new File([blob], name, { type: blob.type });
  const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
  if (preferShare && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: name });
      return;
    } catch (error) {
      if ((error as Error).name === "AbortError") return;
    }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
