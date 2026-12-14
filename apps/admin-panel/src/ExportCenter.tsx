import { useQuery } from "@tanstack/react-query";
import { CalendarRange, Download, FileSpreadsheet, ImageDown, ShieldAlert } from "lucide-react";
import { useMemo, useState } from "react";
import { Async, Head } from "./components";
import { datasets, inRange, loadAll, read, saveFile, stamp, toCsv, type Range } from "./exportData";

type Row = Record<string, unknown>;
type Loaded = Record<string, Row[]>;

const isoDay = (offset: number) => {
  const date = new Date();
  date.setDate(date.getDate() - offset);
  return date.toISOString().slice(0, 10);
};
const presets: Array<[string, () => Range]> = [
  ["All time", () => ({})],
  ["Last 7 days", () => ({ from: isoDay(6), to: isoDay(0) })],
  ["Last 30 days", () => ({ from: isoDay(29), to: isoDay(0) })],
  ["This month", () => ({ from: `${isoDay(0).slice(0, 8)}01`, to: isoDay(0) })],
];
const rupees = (value: number) => `₹${Math.round(value).toLocaleString("en-IN")}`;
const total = (rows: Row[], path: string) => rows.reduce((sum, row) => sum + Number(read(row, path) ?? 0), 0);

export interface Summary {
  label: string;
  value: string;
  note?: string;
}

/** Headline figures for the chosen period (customers and stock are always the current totals). */
export function summarise(all: Loaded, range: Range): Summary[] {
  const pick = (key: string) => {
    const dataset = datasets.find((item) => item.key === key);
    return dataset ? inRange(all[key] ?? [], dataset, range) : [];
  };
  const customers = all.customers ?? [];
  const newCustomers = pick("customers");
  const products = all.products ?? [];
  const orders = pick("orders");
  const shipments = pick("shipments");
  const refunds = pick("refunds");
  const returns = pick("returns");
  const live = orders.filter((row) => row.status !== "CANCELLED");
  const lowStock = products.filter((row) => Number(read(row, "inventory.quantity") ?? 0) <= 10).length;
  const inTransit = shipments.filter((row) => /TRANSIT|SHIPPED|PICKED|OUT_FOR/.test(String(row.status))).length;
  const delivered = shipments.filter((row) => String(row.status) === "DELIVERED").length;
  return [
    { label: "Total users", value: String(customers.length), note: range.from || range.to ? `${newCustomers.length} joined in this period` : "Registered customers" },
    { label: "Orders", value: String(orders.length), note: `${orders.length - live.length} cancelled` },
    { label: "Sales", value: rupees(total(live, "payableTotal")), note: "Excludes cancelled orders" },
    { label: "Shipments", value: String(shipments.length), note: `${inTransit} in transit · ${delivered} delivered` },
    { label: "Products", value: String(products.length), note: `${lowStock} low on stock (10 or fewer)` },
    { label: "Refunds", value: rupees(total(refunds, "amount")), note: `${refunds.length} refunds · ${returns.length} returns` },
  ];
}

const periodLabel = (range: Range) =>
  range.from || range.to ? `${range.from ?? "start"} to ${range.to ?? "today"}` : "All time";

/** Draws the summary as a portrait PNG that fits a phone gallery. */
async function summaryImage(items: Summary[], range: Range): Promise<Blob> {
  const width = 1080;
  const height = 1350;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot create images.");
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, "#2a0633");
  bg.addColorStop(1, "#5b1766");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);
  const glow = ctx.createRadialGradient(880, 160, 10, 880, 160, 520);
  glow.addColorStop(0, "rgba(232,190,104,.28)");
  glow.addColorStop(1, "rgba(232,190,104,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = "#e7c16f";
  ctx.font = "700 26px 'DM Sans', system-ui, sans-serif";
  ctx.fillText("GYAMI GLOBAL · ADMIN REPORT", 72, 110);
  ctx.fillStyle = "#fff8ee";
  ctx.font = "600 64px Georgia, 'Playfair Display', serif";
  ctx.fillText("Store summary", 72, 196);
  ctx.fillStyle = "rgba(255,248,238,.72)";
  ctx.font = "400 28px 'DM Sans', system-ui, sans-serif";
  ctx.fillText(`Period: ${periodLabel(range)}`, 72, 250);

  const cardW = 450;
  const cardH = 250;
  items.forEach((item, index) => {
    const x = 72 + (index % 2) * (cardW + 36);
    const y = 310 + Math.floor(index / 2) * (cardH + 32);
    ctx.fillStyle = "rgba(255,255,255,.08)";
    ctx.strokeStyle = "rgba(231,193,111,.45)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x, y, cardW, cardH, 28);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#e7c16f";
    ctx.font = "700 24px 'DM Sans', system-ui, sans-serif";
    ctx.fillText(item.label.toUpperCase(), x + 34, y + 62);
    ctx.fillStyle = "#ffffff";
    ctx.font = "700 72px 'DM Sans', system-ui, sans-serif";
    ctx.fillText(item.value, x + 34, y + 152);
    if (item.note) {
      ctx.fillStyle = "rgba(255,248,238,.7)";
      ctx.font = "400 24px 'DM Sans', system-ui, sans-serif";
      ctx.fillText(item.note, x + 34, y + 206, cardW - 60);
    }
  });
  ctx.fillStyle = "rgba(255,248,238,.55)";
  ctx.font = "400 22px 'DM Sans', system-ui, sans-serif";
  ctx.fillText(`Generated ${new Date().toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}`, 72, height - 70);
  ctx.fillText("Confidential: contains business data", width - 440, height - 70);
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Could not create the image."))), "image/png"),
  );
}

export function ExportCenter() {
  const [range, setRange] = useState<Range>({});
  const [busy, setBusy] = useState<string>();
  const q = useQuery({
    queryKey: ["export-center"],
    queryFn: async () => {
      const entries = await Promise.all(
        datasets.map(async (dataset) => [dataset.key, await loadAll(dataset).catch(() => [])] as const),
      );
      return Object.fromEntries(entries);
    },
  });
  const summary = useMemo(() => (q.data ? summarise(q.data, range) : []), [q.data, range]);
  const filtered = (key: string) => {
    const dataset = datasets.find((item) => item.key === key);
    return dataset && q.data ? inRange(q.data[key] ?? [], dataset, range) : [];
  };
  const suffix = range.from || range.to ? `${range.from ?? "start"}_to_${range.to ?? stamp()}` : stamp();

  const downloadCsv = async (key: string) => {
    const dataset = datasets.find((item) => item.key === key);
    if (!dataset) return;
    await saveFile(new Blob([toCsv(dataset, filtered(key))], { type: "text/csv;charset=utf-8" }), `gyami-${key}-${suffix}.csv`);
  };
  const downloadAll = async () => {
    setBusy("all");
    for (const dataset of datasets) {
      await downloadCsv(dataset.key);
      await new Promise((resolve) => setTimeout(resolve, 350));
    }
    setBusy(undefined);
  };
  const saveSummary = async () => {
    setBusy("image");
    try {
      await saveFile(await summaryImage(summary, range), `gyami-summary-${suffix}.png`, true);
    } finally {
      setBusy(undefined);
    }
  };
  const activePreset = presets.find(([, make]) => JSON.stringify(make()) === JSON.stringify(range))?.[0];

  return (
    <>
      <Head
        title="Export data"
        subtitle="Save users, products, orders and shipment details to your phone or computer."
      />
      <section className="card export-range">
        <div className="export-range__presets" role="group" aria-label="Period">
          <CalendarRange size={16} aria-hidden="true" />
          {presets.map(([label, make]) => (
            <button key={label} type="button" className={activePreset === label ? "chip is-active" : "chip"} onClick={() => setRange(make())}>
              {label}
            </button>
          ))}
        </div>
        <div className="export-range__dates">
          <label>From<input type="date" value={range.from ?? ""} max={range.to} onChange={(event) => setRange({ ...range, from: event.target.value || undefined })} /></label>
          <label>To<input type="date" value={range.to ?? ""} min={range.from} onChange={(event) => setRange({ ...range, to: event.target.value || undefined })} /></label>
        </div>
      </section>
      <Async query={q}>
        <div className="metrics export-metrics">
          {summary.map((item) => (
            <article key={item.label}>
              <span>{item.label}</span>
              <strong>{item.value}</strong>
              {item.note && <small>{item.note}</small>}
            </article>
          ))}
        </div>
        <div className="export-actions">
          <button type="button" className="primary" onClick={() => void saveSummary()} disabled={busy === "image"}>
            <ImageDown size={16} /> {busy === "image" ? "Preparing…" : "Save summary image"}
          </button>
          <button type="button" className="secondary" onClick={() => void downloadAll()} disabled={busy === "all"}>
            <Download size={16} /> {busy === "all" ? "Downloading…" : "Download all (CSV)"}
          </button>
        </div>
        <div className="export-grid">
          {datasets.map((dataset) => (
            <article key={dataset.key} className="export-card">
              <span className="export-card__icon"><FileSpreadsheet size={18} /></span>
              <div>
                <h3>{dataset.title} <em>{filtered(dataset.key).length}</em></h3>
                <p>{dataset.description}</p>
              </div>
              <button type="button" className="secondary" onClick={() => void downloadCsv(dataset.key)} aria-label={`Download ${dataset.title} CSV`}>
                <Download size={15} /> CSV
              </button>
            </article>
          ))}
        </div>
        <p className="export-note">
          <ShieldAlert size={15} aria-hidden="true" />
          Files contain customer names, emails and mobile numbers. Keep them private, don&apos;t forward them, and delete old copies when you no longer need them.
          CSV files open in Excel or Google Sheets; the summary image saves to your gallery.
        </p>
      </Async>
    </>
  );
}
