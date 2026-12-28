import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "./api";
import { App } from "./App";
import { AuthProvider } from "./auth";
import { dateRange, loadRecent, matchesSearch, searchText } from "./listFilter";

afterEach(() => {
  vi.restoreAllMocks();
  sessionStorage.clear();
});

function open(path: string, answer: (url: string) => unknown) {
  sessionStorage.setItem(
    "gyami.admin.session",
    JSON.stringify({ accessToken: "access", refreshToken: "refresh", user: { id: "admin", role: "ADMIN" } }),
  );
  const get = vi.spyOn(api, "get").mockImplementation((url: string) => Promise.resolve(answer(url) as never));
  render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <QueryClientProvider client={new QueryClient()}><App /></QueryClientProvider>
      </AuthProvider>
    </MemoryRouter>,
  );
  return get;
}
const paged = (data: unknown[]) => ({ data, meta: { page: 1, limit: 100, total: data.length, totalPages: 1 } });
const order = (number: number, name: string, mobile: string, status = "CONFIRMED") => ({
  id: `order-${number}`, orderNumber: `GG-${number}`, status, paymentMethod: number % 2 ? "COD" : "PREPAID", payableTotal: "199",
  placedAt: "2026-12-27T10:00:00.000Z", payments: [{ status: "PENDING" }],
  deliveryAddressSnapshot: { recipientName: name, mobile },
  vendorOrders: [{
    id: `part-${number}`, vendorOrderNumber: `GG-${number}-A`, status, orderTotal: "199", vendor: { businessName: "GYAMI" },
    items: [{ id: `item-${number}`, productName: "Charcoal Facewash", quantity: 1, lineTotal: "199", status }],
  }],
});
const pick = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const search = (value: string) => fireEvent.change(screen.getByRole("searchbox"), { target: { value } });

describe("search", () => {
  const target = searchText(["GG-1001", "Asha Rao", "9000000001", "ORDER_SHIPPED", null]);
  it.each(["asha", "rao ASHA", "1001", "order shipped", "order_shipped", "+91 90000 00001", "090000-00001"])("finds %s", (query) => {
    expect(matchesSearch(target, query)).toBe(true);
  });
  it.each(["asha mehta", "1002", "+91 90000 00002"])("does not find %s", (query) => {
    expect(matchesSearch(target, query)).toBe(false);
  });
});

it("includes the whole first and last day of a date choice", () => {
  const now = new Date(2026, 11, 28, 15, 0);
  expect(dateRange({ preset: "7", from: "", to: "" }, now)[0]).toBe(new Date(2026, 11, 22).getTime());
  expect(dateRange({ preset: "custom", from: "2026-12-01", to: "2026-12-05" }, now)).toEqual([
    new Date(2026, 11, 1).getTime(), new Date(2026, 11, 5, 23, 59, 59, 999).getTime(),
  ]);
});

it("loads every page up to 1,000 records, without repeats", async () => {
  const get = vi.spyOn(api, "get").mockImplementation((url: string) => {
    const page = Number(new URLSearchParams(url.split("?")[1]).get("page"));
    return Promise.resolve({ data: [{ id: `r${page}` }, { id: `r${page + 1}` }], meta: { page, limit: 100, total: 2500, totalPages: 25 } } as never);
  });
  const result = await loadRecent("/admin/audit-logs");
  expect(get).toHaveBeenCalledTimes(10);
  expect(result.total).toBe(2500);
  expect(result.rows).toHaveLength(11);
});

describe("orders", () => {
  const orders = [order(1001, "Asha Rao", "9000000001"), order(1002, "Vikram Patil", "9000000002"), order(1003, "Asha Rao", "9000000001", "PACKED")];

  it("combines search and filters, then clears them", async () => {
    open("/orders", () => paged(orders));
    expect(await screen.findByText("3 orders")).toBeInTheDocument();
    search("asha");
    expect(await screen.findByText("2 of 3 orders")).toBeInTheDocument();
    expect(screen.queryByText("GG-1002")).not.toBeInTheDocument();
    pick("Order status", "PACKED");
    expect(await screen.findByText("1 of 3 orders")).toBeInTheDocument();
    pick("Payment method", "PREPAID");
    expect(await screen.findByText("No orders match your search")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Clear all" }));
    expect(await screen.findByText("3 orders")).toBeInTheDocument();
    expect(screen.getByText("GG-1002")).toBeInTheDocument();
  });

  it("goes back to the first page when the search changes", async () => {
    open("/orders", () => paged(Array.from({ length: 45 }, (_, index) => order(2000 + index, "Asha Rao", "9000000001"))));
    expect(await screen.findByText("Page 1 of 3")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("GG-2020")).toBeInTheDocument();
    search("GG-2003");
    expect(await screen.findByText("GG-2003")).toBeInTheDocument();
    expect(screen.queryByText(/^Page/)).not.toBeInTheDocument();
  });

  it("keeps an order and its booking message on screen after the status filter stops matching", async () => {
    let status = "PACKED";
    open("/orders", () => paged([order(1003, "Asha Rao", "9000000001", status), order(1004, "Asha Rao", "9000000001", "PACKED")]));
    vi.spyOn(window, "confirm").mockReturnValue(true);
    vi.spyOn(api, "post").mockImplementation(() => {
      status = "SHIPPED";
      return Promise.resolve({ awb: "AWB1", pickupRequested: false, pickupError: "No slot" } as never);
    });
    await screen.findByText("GG-1003");
    pick("Order status", "PACKED");
    fireEvent.click(screen.getAllByRole("button", { name: "Ship with Shiprocket" })[0]!);
    expect(await screen.findByRole("button", { name: "Mark delivered" })).toBeInTheDocument();
    expect(screen.getByText(/pickup was not scheduled: No slot/)).toBeInTheDocument();
    search("GG");
    expect(await screen.findByText("1 of 2 orders")).toBeInTheDocument();
    expect(screen.queryByText("GG-1003")).not.toBeInTheDocument();
  });
});

it("filters products by stock and visibility", async () => {
  const product = (name: string, quantity: number, status = "APPROVED") => ({
    id: name, name, status, productType: "VALUE_ADDED", price: "199", category: { id: "c", name: "Skincare" }, inventory: { quantity, reserved: 0 }, images: [],
  });
  open("/products", () => paged([product("Aloe Gel", 300), product("Rose Toner", 4), product("Body Lotion", 0, "ARCHIVED")]));
  await screen.findByText("Aloe Gel");
  pick("Stock", "LOW");
  expect(await screen.findByText("1 of 3 products")).toBeInTheDocument();
  expect(screen.getByText("Rose Toner")).toBeInTheDocument();
  pick("Stock", "");
  pick("Visibility", "ARCHIVED");
  expect(await screen.findByText("Body Lotion")).toBeInTheDocument();
  expect(screen.queryByText("Rose Toner")).not.toBeInTheDocument();
});

const LIST_PAGES = [
  "customers", "products", "categories", "homepage", "orders", "payments", "shipments", "refunds", "returns",
  "replacements", "reviews", "complaints", "notifications", "provider-events", "audit",
];
const UNPAGED = /categories|hero-slides|refunds|returns|reviews|complaints/;
it.each(LIST_PAGES)("shows the search box on %s, even with no records", async (path) => {
  open(`/${path}`, (url) => (UNPAGED.test(url) ? [] : paged([])));
  const bar = await screen.findByRole("search");
  expect(within(bar).getByRole("searchbox")).toBeInTheDocument();
  expect(within(bar).getAllByRole("combobox").length).toBeGreaterThan(0);
});
