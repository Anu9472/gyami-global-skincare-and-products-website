import { OrderStatus, Prisma, ShipmentStatus } from "@prisma/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  mapShiprocketStatus,
  ShipmentsService,
} from "../src/shipments/shipments.service";
import {
  type ShipmentCreateInput,
  ShiprocketShippingProvider,
} from "../src/shipments/shipping-provider";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

const input: ShipmentCreateInput = {
  idempotencyKey: "shipment:1",
  vendorOrderNumber: "VND-1001",
  originPincode: "443001",
  destination: {
    name: "Asha Rani Patil",
    email: "asha@example.test",
    mobile: "+91 98765 43210",
    line1: "1 Market Road",
    city: "Pune",
    state: "Maharashtra",
    pincode: "411001",
  },
  weightGrams: 500,
  dimensionsCm: { length: 12, breadth: 8, height: 6 },
  amountMinor: 29_900,
  cod: true,
  items: [{ name: "Face wash", sku: "FW-1", quantity: 1, unitPriceMinor: 24_900 }],
};

function shiprocket(replies: Record<string, () => Response>) {
  const fetchMock = vi.fn<(url: string, options?: RequestInit) => Promise<Response>>((url) => {
    const path = Object.keys(replies).find((candidate) => url.includes(candidate));
    if (url.endsWith("/auth/login")) return Promise.resolve(json({ token: "t" }));
    if (!path) throw new Error(`Unexpected request ${url}`);
    return Promise.resolve(replies[path]());
  });
  vi.stubGlobal("fetch", fetchMock);
  const provider = new ShiprocketShippingProvider({
    get: vi.fn().mockResolvedValue("value"),
  } as any);
  const sent = (path: string) => {
    const call = fetchMock.mock.calls.find(([url]) => url.includes(path));
    return JSON.parse(call?.[1]?.body as string) as Record<string, unknown>;
  };
  return { provider, sent };
}

afterEach(() => vi.unstubAllGlobals());

describe("Shiprocket orders", () => {
  const addresses = () =>
    json({
      data: {
        shipping_address: [
          { pickup_location: "Old shop", pin_code: "400001", is_primary_location: 1 },
          { pickup_location: "Godown", pin_code: 443001, is_primary_location: 0 },
        ],
      },
    });

  it("sends every field Shiprocket requires", async () => {
    const { provider, sent } = shiprocket({
      "/settings/company/pickup": addresses,
      "/orders/create/adhoc": () => json({ order_id: 1, shipment_id: 77, awb_code: null }),
    });
    await expect(provider.createShipment(input)).resolves.toEqual({
      provider: "SHIPROCKET",
      providerShipmentId: "77",
      development: false,
    });
    expect(sent("/orders/create/adhoc")).toMatchObject({
      order_id: "VND-1001",
      order_date: expect.stringMatching(/^\d{4}-\d\d-\d\d \d\d:\d\d$/),
      pickup_location: "Godown",
      billing_customer_name: "Asha",
      billing_last_name: "Rani Patil",
      billing_email: "asha@example.test",
      billing_phone: "9876543210",
      payment_method: "COD",
      sub_total: 299,
      length: 12,
      breadth: 8,
      height: 6,
      weight: 0.5,
    });
  });

  it("explains a missing pickup address and invalid details", async () => {
    const { provider } = shiprocket({
      "/settings/company/pickup": addresses,
      "/orders/create/adhoc": () =>
        json({ message: "Oops!", errors: { billing_phone: ["Phone is invalid."] } }, 422),
    });
    await expect(
      provider.createShipment({ ...input, originPincode: "110001" }),
    ).rejects.toThrow("no active pickup address with pincode 110001");
    await expect(provider.createShipment(input)).rejects.toThrow("Phone is invalid.");
  });

  it("books a courier and reports a refusal that arrives with HTTP 200", async () => {
    const booked = shiprocket({
      "/courier/assign/awb": () =>
        json({
          awb_assign_status: 1,
          response: { data: { awb_code: "AWB1", courier_name: "Delhivery" } },
        }),
    });
    await expect(booked.provider.bookCourier("77")).resolves.toEqual({
      awb: "AWB1",
      courier: "Delhivery",
      trackingUrl: "https://shiprocket.co/tracking/AWB1",
    });
    expect(booked.sent("/courier/assign/awb")).toEqual({ shipment_id: 77, is_return: 0 });

    const refused = shiprocket({
      "/courier/assign/awb": () =>
        json({ awb_assign_status: 0, status_code: 350, message: "Please recharge your wallet." }),
    });
    await expect(refused.provider.bookCourier("77")).rejects.toThrow(
      "Please recharge your wallet.",
    );
  });

  it("accepts a pickup that is already queued", async () => {
    const { provider } = shiprocket({
      "/courier/generate/pickup": () => json({ message: "Already in Pickup Queue." }, 400),
    });
    await expect(provider.requestPickup("77")).resolves.toBeUndefined();
  });
});

describe("booking a packed order", () => {
  function harness(overrides: Record<string, unknown> = {}) {
    let shipment: Record<string, unknown> | null = null;
    const line = (name: string, status: OrderStatus, price: number) => ({
      productName: name,
      productId: name,
      sku: null,
      status,
      quantity: 2,
      unitPrice: new Prisma.Decimal(price),
      lineTotal: new Prisma.Decimal(price * 2),
      product: { weightGrams: 100, lengthCm: null, widthCm: null, heightCm: null },
    });
    const prisma = {
      vendorOrder: {
        findFirst: vi.fn(() =>
          Promise.resolve({
            id: "order",
            status: OrderStatus.PACKED,
            vendorOrderNumber: "VND-1",
            orderTotal: new Prisma.Decimal(350),
            vendor: { pickupPincode: "443001" },
            masterOrder: {
              paymentMethod: "COD",
              customer: { user: { email: "asha@example.test" } },
              deliveryAddressSnapshot: {
                recipientName: "Asha",
                mobile: "9876543210",
                line1: "1 Market Road",
                city: "Pune",
                state: "Maharashtra",
                pincode: "411001",
              },
            },
            items: [
              line("kept", OrderStatus.PACKED, 100),
              line("cancelled", OrderStatus.CANCELLED, 50),
            ],
            shipment,
            ...overrides,
          }),
        ),
      },
      shipment: {
        create: vi.fn(({ data }: any) => {
          shipment = { id: "shipment", awb: null, ...data };
          return Promise.resolve(shipment);
        }),
        update: vi.fn(({ data }: any) => {
          shipment = { ...shipment, ...data };
          return Promise.resolve(shipment);
        }),
      },
    };
    const shipping = {
      createShipment: vi
        .fn<(input: ShipmentCreateInput) => Promise<object>>()
        .mockResolvedValue({ provider: "SHIPROCKET", providerShipmentId: "77", development: false }),
      bookCourier: vi.fn().mockResolvedValue({ awb: "AWB1", courier: "Delhivery" }),
      requestPickup: vi.fn().mockResolvedValue(undefined),
    };
    const service = new ShipmentsService(
      prisma as any,
      shipping as any,
      {} as any,
      { notifyShipmentStatus: vi.fn().mockResolvedValue(undefined) } as any,
      {} as any,
    );
    return { service, shipping };
  }

  it("ships only the items that were not cancelled", async () => {
    const { service, shipping } = harness();
    await expect(service.bookForAdmin("order")).resolves.toMatchObject({
      awb: "AWB1",
      status: ShipmentStatus.READY_TO_SHIP,
      pickupRequested: true,
    });
    const sent = shipping.createShipment.mock.calls[0][0];
    expect(sent.items.map((item) => item.name)).toEqual(["kept"]);
    expect(sent.amountMinor).toBe(25_000);
    expect(sent.weightGrams).toBe(200);
    expect(sent.dimensionsCm).toEqual({ length: 10, breadth: 10, height: 10 });
  });

  it("continues after a failure without ordering or booking twice", async () => {
    const { service, shipping } = harness();
    shipping.bookCourier.mockRejectedValueOnce(new Error("Please recharge your wallet."));
    shipping.requestPickup.mockRejectedValueOnce(new Error("No slot"));
    await expect(service.bookForAdmin("order")).rejects.toThrow("recharge");
    await expect(service.bookForAdmin("order")).resolves.toMatchObject({
      awb: "AWB1",
      pickupRequested: false,
      pickupError: "No slot",
    });
    await expect(service.bookForAdmin("order")).resolves.toMatchObject({ pickupRequested: true });
    expect(shipping.createShipment).toHaveBeenCalledTimes(1);
    expect(shipping.bookCourier).toHaveBeenCalledTimes(2);
  });

  it("refuses an order that is not packed", async () => {
    const { service, shipping } = harness({ status: OrderStatus.PROCESSING });
    await expect(service.bookForAdmin("order")).rejects.toThrow("Mark the order packed");
    expect(shipping.createShipment).not.toHaveBeenCalled();
  });
});

describe("Shiprocket tracking updates", () => {
  it.each([
    ["DELIVERED", ShipmentStatus.DELIVERED],
    ["Delivered", ShipmentStatus.DELIVERED],
    ["UNDELIVERED", undefined],
    ["RTO INITIATED", undefined],
    ["RTO IN TRANSIT", undefined],
    ["RTO DELIVERED", ShipmentStatus.RETURNED],
    ["PICKED UP", ShipmentStatus.PICKED_UP],
    ["OUT FOR PICKUP", undefined],
    ["SHIPPED", ShipmentStatus.IN_TRANSIT],
    ["IN TRANSIT", ShipmentStatus.IN_TRANSIT],
    ["OUT FOR DELIVERY", ShipmentStatus.OUT_FOR_DELIVERY],
    ["CANCELLED", ShipmentStatus.CANCELLED],
    ["LOST", ShipmentStatus.FAILED],
  ])("reads %s as %s", (label, expected) => {
    expect(mapShiprocketStatus(label)).toBe(expected);
  });

  const webhook = (findFirst: any) =>
    new ShipmentsService(
      { shipment: { findFirst } } as any,
      {} as any,
      {} as any,
      {} as any,
      { get: vi.fn().mockResolvedValue("secret") } as any,
    );

  it("accepts Shiprocket's test message and parcels from elsewhere", async () => {
    const service = webhook(vi.fn().mockResolvedValue(null));
    for (const body of ["{}", '{"awb":"other","shipment_status":"DELIVERED"}']) {
      await expect(
        service.shiprocketWebhook(Buffer.from(body), "secret"),
      ).resolves.toEqual({ accepted: true, ignored: true });
    }
  });

  it("still refuses a wrong secret", async () => {
    await expect(
      webhook(vi.fn()).shiprocketWebhook(Buffer.from("{}"), "wrong"),
    ).rejects.toThrow("Invalid shipping webhook secret");
  });
});
