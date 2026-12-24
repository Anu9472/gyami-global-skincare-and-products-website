import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { api } from "./api";
import { FulfilmentActions } from "./FulfilmentActions";

const show = (props: Partial<Parameters<typeof FulfilmentActions>[0]> = {}) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <FulfilmentActions id="order" status="PACKED" {...props} />
    </QueryClientProvider>,
  );

afterEach(() => vi.restoreAllMocks());

it("books a packed order with Shiprocket only after confirmation", async () => {
  const post = vi.spyOn(api, "post").mockResolvedValue({ awb: "AWB1", pickupRequested: true });
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
  show();
  fireEvent.click(screen.getByRole("button", { name: "Ship with Shiprocket" }));
  expect(post).not.toHaveBeenCalled();
  confirm.mockReturnValue(true);
  fireEvent.click(screen.getByRole("button", { name: "Ship with Shiprocket" }));
  expect(await screen.findByText(/Courier booked and pickup requested/)).toBeInTheDocument();
  expect(post).toHaveBeenCalledWith("/shipments/admin/vendor-orders/order", {});
});

it("shows why Shiprocket refused", async () => {
  vi.spyOn(api, "post").mockRejectedValue(new Error("Please recharge your wallet."));
  vi.spyOn(window, "confirm").mockReturnValue(true);
  show();
  fireEvent.click(screen.getByRole("button", { name: "Ship with Shiprocket" }));
  expect(await screen.findByText("Please recharge your wallet.")).toBeInTheDocument();
});

it("keeps the booked courier when the order is marked shipped by hand", () => {
  show({ shipment: { provider: "SHIPROCKET", awb: "AWB1" } });
  expect(screen.queryByRole("button", { name: "Ship with Shiprocket" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Enter tracking number" }));
  expect(screen.getByLabelText("Courier")).toHaveValue("SHIPROCKET");
  expect(screen.getByLabelText("Tracking number")).toHaveValue("AWB1");
});
