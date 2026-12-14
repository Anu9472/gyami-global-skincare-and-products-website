import { describe, expect, it } from "vitest";
import { datasets, inRange, toCsv } from "./exportData";

const orders = datasets.find((dataset) => dataset.key === "orders")!;
const customers = datasets.find((dataset) => dataset.key === "customers")!;

describe("export data", () => {
  it("writes CSV with a header, quoting and formula protection", () => {
    const csv = toCsv(customers, [
      { name: 'Asha "A" Rao', email: "=cmd()", mobile: "9000000001", status: "ACTIVE", orders: 2, createdAt: "x" },
    ]);
    const [header, row] = csv.replace("﻿", "").trim().split("\r\n");
    expect(header).toBe("Name,Email,Mobile,Status,Orders,Joined");
    expect(row).toBe('"Asha ""A"" Rao",\'=cmd(),9000000001,ACTIVE,2,x');
  });

  it("reads nested shipment details for orders", () => {
    const csv = toCsv(orders, [
      { orderNumber: "O-1", status: "SHIPPED", paymentMethod: "COD", payableTotal: "199", placedAt: "",
        vendorOrders: [{ items: [{}, {}], shipment: { status: "IN_TRANSIT", awb: "AWB9" } }] },
    ]);
    expect(csv).toContain("O-1,SHIPPED,COD,199,2,IN_TRANSIT,AWB9");
  });

  it("filters by date range, including the whole last day", () => {
    const rows = [{ placedAt: "2026-12-01T10:00:00" }, { placedAt: "2026-12-10T23:30:00" }, { placedAt: "2026-12-11T00:10:00" }];
    expect(inRange(rows, orders, { from: "2026-12-01", to: "2026-12-10" })).toHaveLength(2);
    expect(inRange(rows, orders, {})).toHaveLength(3);
  });
});
