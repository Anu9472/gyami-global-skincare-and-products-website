import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { api } from "./api";
import { App } from "./App";
import { AuthProvider } from "./auth";

const order = {
  id: "order",
  orderNumber: "GG-1001",
  status: "CONFIRMED",
  paymentMethod: "PREPAID",
  payableTotal: "447",
  placedAt: "2026-12-27T10:00:00.000Z",
  payments: [{ status: "PAID" }],
  deliveryAddressSnapshot: {
    recipientName: "Asha Rao", mobile: "9000000001", line1: "12 Park Street", line2: null, city: "Pune", state: "Maharashtra", pincode: "411001",
  },
  vendorOrders: [{
    id: "vo", vendorOrderNumber: "GG-1001-A", status: "CONFIRMED", orderTotal: "447", vendor: { businessName: "GYAMI Global" },
    items: [{ id: "item", productName: "Charcoal Facewash", quantity: 2, lineTotal: "398", status: "CONFIRMED" }],
  }],
};
const meta = { page: 1, limit: 20, total: 1, totalPages: 1 };

afterEach(() => {
  vi.restoreAllMocks();
  sessionStorage.clear();
});

function open(path: string, answer: (url: string) => unknown) {
  sessionStorage.setItem(
    "gyami.admin.session",
    JSON.stringify({ accessToken: "access", refreshToken: "refresh", user: { id: "admin", role: "ADMIN" } }),
  );
  vi.spyOn(api, "get").mockImplementation((url: string) => Promise.resolve(answer(url) as never));
  render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <QueryClientProvider client={new QueryClient()}><App /></QueryClientProvider>
      </AuthProvider>
    </MemoryRouter>,
  );
}

it("shows what to pack and where to send it", async () => {
  open("/orders", (url) => (url.includes("?") ? { data: [order], meta } : order));
  fireEvent.click(await screen.findByRole("button", { name: "View details" }));
  expect(await screen.findByText("2 × Charcoal Facewash")).toBeInTheDocument();
  expect(screen.getByText("Asha Rao")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "9000000001" })).toHaveAttribute("href", "tel:9000000001");
  expect(screen.getByText(/Pune, Maharashtra, 411001/)).toBeInTheDocument();
});

it("shows the order number of every payment", async () => {
  open("/payments", () => ({
    data: [{ id: "pay", masterOrder: { orderNumber: "GG-1002" }, providerOrderId: null, method: "COD", amount: "199", status: "PENDING", createdAt: "2026-12-27T10:00:00.000Z" }],
    meta,
  }));
  expect(await screen.findByText("GG-1002")).toBeInTheDocument();
});

it("shows the order number of every refund", async () => {
  open("/refunds", () => [
    { id: "ref", masterOrder: { orderNumber: "GG-1003" }, method: "RAZORPAY", amount: "199", reason: "Leaked", status: "PENDING", createdAt: "2026-12-27T10:00:00.000Z" },
  ]);
  expect(await screen.findByText("GG-1003")).toBeInTheDocument();
});

it("offers only the next steps of a return, and shows why one failed", async () => {
  open("/returns", () => [
    { id: "ret", orderItem: { productName: "Charcoal Facewash", vendorOrder: { vendorOrderNumber: "GG-1004-A" } }, reason: "Leaked", resolution: "REFUND", status: "REQUESTED", requestedAt: "2026-12-27T10:00:00.000Z" },
  ]);
  vi.spyOn(api, "post").mockRejectedValue(new Error("No refundable payment was found"));
  expect(await screen.findByText("GG-1004-A")).toBeInTheDocument();
  expect(within(screen.getByLabelText("Update return status")).getAllByRole("option").map((option) => option.textContent)).toEqual(["Update…", "APPROVED", "REJECTED"]);
  fireEvent.change(screen.getByLabelText("Update return status"), { target: { value: "APPROVED" } });
  expect(await screen.findByText("No refundable payment was found")).toBeInTheDocument();
});
