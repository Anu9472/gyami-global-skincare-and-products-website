import { OrderStatus, Prisma, RefundMethod, RefundStatus, ShipmentStatus } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { RefundsService } from "../src/refunds/refunds.service";
import { ShipmentsService } from "../src/shipments/shipments.service";

describe("trial orders", () => {
  it("shows a booked courier without contacting one", async () => {
    const upsert = vi.fn(({ create }: any) => Promise.resolve({ id: "shipment", trackingUrl: null, ...create }));
    const shipping = { createShipment: vi.fn(), bookCourier: vi.fn(), requestPickup: vi.fn() };
    const service = new ShipmentsService(
      {
        vendorOrder: {
          findFirst: vi.fn().mockResolvedValue({
            id: "order",
            status: OrderStatus.PACKED,
            vendorOrderNumber: "TRIAL-1005-A",
            shipment: null,
          }),
        },
        shipment: { upsert },
      } as any,
      shipping as any,
      {} as any,
      {} as any,
      {} as any,
    );
    await expect(service.bookForAdmin("order")).resolves.toMatchObject({
      awb: "TRIAL-1005-A-AWB",
      status: ShipmentStatus.READY_TO_SHIP,
      trial: true,
    });
    await expect(service.createForVendorOrder("user", "order")).rejects.toThrow("Trial orders");
    for (const call of Object.values(shipping)) expect(call).not.toHaveBeenCalled();
  });

  it("completes a refund without Razorpay or a ledger entry", async () => {
    const refund = {
      id: "refund",
      status: RefundStatus.PENDING,
      method: RefundMethod.RAZORPAY,
      amount: new Prisma.Decimal(199),
      paymentId: null,
      orderItemId: null,
      payment: { providerPaymentId: null },
      masterOrder: { orderNumber: "TRIAL-1010" },
      vendorOrder: { vendorOrderNumber: "TRIAL-1010-A" },
    };
    const vendorLedger = { findFirst: vi.fn(), upsert: vi.fn() };
    const prisma = {
      refund: {
        findUniqueOrThrow: vi.fn().mockResolvedValue(refund),
        update: vi.fn(({ data }: any) => Promise.resolve({ ...refund, ...data })),
      },
      vendorLedger,
      $transaction: vi.fn((run: (tx: unknown) => Promise<unknown>) => run(prisma)),
    };
    const createRefund = vi.fn();
    const service = new RefundsService(
      prisma as any,
      { createRefund } as any,
      { notifyRefundStatus: vi.fn().mockResolvedValue(undefined) } as any,
    );
    await expect(service.process("refund")).resolves.toMatchObject({ status: RefundStatus.COMPLETED });
    expect(createRefund).not.toHaveBeenCalled();
    expect(vendorLedger.upsert).not.toHaveBeenCalled();
  });
});
