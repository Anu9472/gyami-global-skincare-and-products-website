import { OrderStatus, PaymentMethod, PaymentStatus, Prisma } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { OrdersService } from "../src/orders/orders.service";

function setup(options: {
  status: OrderStatus;
  method: PaymentMethod;
  payment: PaymentStatus;
  number?: string;
  moved?: number;
}) {
  const tx = {
    vendorOrder: {
      findUnique: vi.fn().mockResolvedValue({ id: "vo", masterOrderId: "mo", status: options.status }),
      updateMany: vi.fn().mockResolvedValue({ count: options.moved ?? 1 }),
      findMany: vi.fn(({ where }: any) => Promise.resolve([{ status: tx.vendorOrder.updateMany.mock.calls[0]?.[0].data.status, where }])),
      findUniqueOrThrow: vi.fn().mockResolvedValue({
        id: "vo",
        masterOrderId: "mo",
        vendorOrderNumber: options.number ?? "GG-1-A",
        shippingAmount: new Prisma.Decimal(49),
        items: [
          { id: "i1", quantity: 2, lineTotal: new Prisma.Decimal(398), product: { inventory: { id: "inv", quantity: 5, reserved: 0 } } },
        ],
        masterOrder: { payments: [{ id: "pay", method: options.method, status: options.payment }] },
      }),
    },
    orderItem: { updateMany: vi.fn() },
    masterOrder: { update: vi.fn() },
    payment: { updateMany: vi.fn() },
    refund: { create: vi.fn() },
    shipment: { updateMany: vi.fn() },
    inventory: { update: vi.fn() },
    inventoryTransaction: {
      findFirst: vi.fn(({ where }: any) => Promise.resolve(where.type === "SALE" ? { id: "sale" } : null)),
      create: vi.fn(),
    },
    $transaction: vi.fn((run: (client: unknown) => Promise<unknown>) => run(tx)),
  };
  const service = new OrdersService(
    tx as any,
    {} as any,
    { get: (_key: string, fallback: unknown) => fallback } as any,
    { notifyVendorOrderStatus: vi.fn().mockResolvedValue(undefined) } as any,
  );
  return { tx, service };
}

describe("cancelling an order from the admin", () => {
  it("puts the stock back and adds one refund with delivery for a paid order", async () => {
    const { tx, service } = setup({ status: "CONFIRMED", method: "PREPAID", payment: "PAID" });
    await service.adminTransition("vo", OrderStatus.CANCELLED);
    expect(tx.inventory.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ quantity: { increment: 2 } }) }),
    );
    expect(tx.refund.create).toHaveBeenCalledTimes(1);
    const refund = tx.refund.create.mock.calls[0][0].data;
    expect(refund.amount.toNumber()).toBe(447);
    expect(refund).toMatchObject({ paymentId: "pay", idempotencyKey: "cancel-order:vo" });
  });

  it("adds no refund for COD and closes the payment", async () => {
    const { tx, service } = setup({ status: "CONFIRMED", method: "COD", payment: "PENDING" });
    await service.adminTransition("vo", OrderStatus.CANCELLED);
    expect(tx.refund.create).not.toHaveBeenCalled();
    expect(tx.payment.updateMany.mock.calls[0][0].data.status).toBe("CANCELLED");
  });

  it("leaves real stock alone for a trial order", async () => {
    const { tx, service } = setup({ status: "CONFIRMED", method: "PREPAID", payment: "PAID", number: "TRIAL-1001-A" });
    await service.adminTransition("vo", OrderStatus.CANCELLED);
    expect(tx.inventoryTransaction.create).not.toHaveBeenCalled();
    expect(tx.refund.create).toHaveBeenCalledTimes(1);
  });

  it("does nothing twice when the order has already moved on", async () => {
    const { tx, service } = setup({ status: "CONFIRMED", method: "PREPAID", payment: "PAID", moved: 0 });
    await expect(service.adminTransition("vo", OrderStatus.CANCELLED)).rejects.toThrow("just updated");
    expect(tx.refund.create).not.toHaveBeenCalled();
  });
});

it("marks a COD order paid once it is delivered", async () => {
  const { tx, service } = setup({ status: "SHIPPED", method: "COD", payment: "PENDING" });
  await service.adminTransition("vo", OrderStatus.DELIVERED);
  expect(tx.payment.updateMany).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { masterOrderId: "mo", method: "COD", status: "PENDING" },
      data: expect.objectContaining({ status: "PAID" }),
    }),
  );
});
