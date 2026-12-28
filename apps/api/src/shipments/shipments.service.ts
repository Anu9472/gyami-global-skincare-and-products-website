import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { OrderStatus, Prisma, Role, ShipmentStatus } from "@prisma/client";
import { createHash, timingSafeEqual } from "node:crypto";
import type { RequestUser } from "../common/request-user";
import { isTrialOrder } from "../common/trial-orders";
import { PrismaService } from "../database/prisma.service";
import { markCodCollected } from "../payments/cod-payment";
import { IntegrationSettingsService } from "../integration-settings/integration-settings.service";
import { NotificationsService } from "../notifications/notifications.service";
import {
  canRetryProviderEvent,
  claimProviderEvent,
  failProviderEvent,
} from "../common/provider-events";
import {
  DevelopmentShippingProvider,
  type ShipmentCreateInput,
  ShiprocketShippingProvider,
  type ShippingProvider,
  trialShippingRate,
  type ShippingRate,
  type ShippingRateInput,
} from "./shipping-provider";

const terminalShipmentStatuses = new Set<ShipmentStatus>([
  ShipmentStatus.DELIVERED,
  ShipmentStatus.FAILED,
  ShipmentStatus.CANCELLED,
  ShipmentStatus.RETURNED,
]);

const shipmentStatusRank: Partial<Record<ShipmentStatus, number>> = {
  [ShipmentStatus.PENDING]: 0,
  [ShipmentStatus.READY_TO_SHIP]: 1,
  [ShipmentStatus.PICKED_UP]: 2,
  [ShipmentStatus.IN_TRANSIT]: 3,
  [ShipmentStatus.OUT_FOR_DELIVERY]: 4,
};

/**
 * Providers may replay or deliver scans out of order. Terminal outcomes must
 * never be overwritten, and an earlier scan must not regress customer-facing
 * tracking. Exception/terminal statuses can be reached from any active state.
 */
export function canApplyShipmentStatus(
  current: ShipmentStatus,
  next: ShipmentStatus,
): boolean {
  if (current === next || terminalShipmentStatuses.has(current)) return false;
  if (terminalShipmentStatuses.has(next)) return true;
  return (shipmentStatusRank[next] ?? -1) > (shipmentStatusRank[current] ?? -1);
}

/** Statuses that prove the courier has collected the parcel. */
const courierHasParcel = new Set<ShipmentStatus>([
  ShipmentStatus.PICKED_UP,
  ShipmentStatus.IN_TRANSIT,
  ShipmentStatus.OUT_FOR_DELIVERY,
]);

/**
 * Translates a Shiprocket shipment status. Returns undefined for updates that
 * should not change the shipment, such as a failed delivery attempt
 * ("UNDELIVERED") or a parcel still on its way back ("RTO IN TRANSIT").
 */
export function mapShiprocketStatus(status: string): ShipmentStatus | undefined {
  const normalized = status.trim().toUpperCase().replace(/[\s_-]+/g, "_");
  if (normalized === "DELIVERED") return ShipmentStatus.DELIVERED;
  if (normalized === "RTO_DELIVERED" || normalized === "RETURNED") {
    return ShipmentStatus.RETURNED;
  }
  if (normalized.startsWith("RTO") || normalized.includes("UNDELIVERED")) {
    return undefined;
  }
  if (normalized.includes("OUT_FOR_DELIVERY")) {
    return ShipmentStatus.OUT_FOR_DELIVERY;
  }
  if (
    normalized.includes("IN_TRANSIT") ||
    normalized === "SHIPPED" ||
    normalized.includes("DESTINATION_HUB")
  ) {
    return ShipmentStatus.IN_TRANSIT;
  }
  if (normalized === "PICKED_UP") return ShipmentStatus.PICKED_UP;
  if (normalized.includes("READY") || normalized.includes("MANIFEST")) {
    return ShipmentStatus.READY_TO_SHIP;
  }
  if (normalized === "CANCELLED" || normalized === "CANCELED") {
    return ShipmentStatus.CANCELLED;
  }
  if (["LOST", "DAMAGED", "DESTROYED"].includes(normalized)) {
    return ShipmentStatus.FAILED;
  }
  return undefined;
}

const shippableOrderInclude = {
  vendor: true,
  masterOrder: {
    include: { customer: { select: { user: { select: { email: true } } } } },
  },
  items: { include: { product: true } },
  shipment: true,
} satisfies Prisma.VendorOrderInclude;

type ShippableOrder = Prisma.VendorOrderGetPayload<{
  include: typeof shippableOrderInclude;
}>;

function toMinor(amount: Prisma.Decimal): number {
  return Math.round(amount.toNumber() * 100);
}

/** Products lie on top of each other; unmeasured ones count as 10 x 10 x 5 cm. */
function parcelSize(items: ShippableOrder["items"]) {
  const size = (value: Prisma.Decimal | number | null, fallback: number) =>
    Number(value ?? 0) || fallback;
  return {
    length: Math.max(...items.map((item) => size(item.product.lengthCm, 10))),
    breadth: Math.max(...items.map((item) => size(item.product.widthCm, 10))),
    height: items.reduce(
      (sum, item) => sum + size(item.product.heightCm, 5) * item.quantity,
      0,
    ),
  };
}

@Injectable()
export class ShippingService {
  private readonly development: ShippingProvider;
  private readonly shiprocket: ShiprocketShippingProvider;
  private readonly production: boolean;
  private readonly configuredProvider: "DEVELOPMENT" | "SHIPROCKET";
  constructor(
    private readonly config: ConfigService,
    settings: IntegrationSettingsService,
  ) {
    this.development = new DevelopmentShippingProvider(this.config);
    this.shiprocket = new ShiprocketShippingProvider(settings);
    this.production = this.config.get<string>("NODE_ENV", "development") === "production";
    this.configuredProvider = this.config.get<"DEVELOPMENT" | "SHIPROCKET">(
      "SHIPPING_PROVIDER",
      this.production ? "SHIPROCKET" : "DEVELOPMENT",
    );
  }
  private provider(): ShippingProvider {
    if (this.configuredProvider === "SHIPROCKET") return this.shiprocket;
    if (!this.production && this.configuredProvider === "DEVELOPMENT") {
      return this.development;
    }
    throw new BadRequestException(
      "The development shipping simulator is unavailable in production",
    );
  }
  async quote(input: ShippingRateInput): Promise<ShippingRate> {
    if (
      this.configuredProvider === "SHIPROCKET" &&
      this.config.get<string>("STORE_TRIAL_DATA") === "true" &&
      !(await this.shiprocket.isConfigured())
    ) {
      return trialShippingRate();
    }
    return this.provider().quote(input);
  }
  async createShipment(input: ShipmentCreateInput) {
    return this.provider().createShipment(input);
  }
  async createReturnShipment(input: ShipmentCreateInput) {
    return this.provider().createReturnShipment(input);
  }
  async bookCourier(providerShipmentId: string) {
    return this.provider().bookCourier(providerShipmentId);
  }
  async requestPickup(providerShipmentId: string) {
    return this.provider().requestPickup(providerShipmentId);
  }
}

@Injectable()
export class ShipmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly shipping: ShippingService,
    private readonly config: ConfigService,
    private readonly notifications: NotificationsService,
    private readonly integrationSettings: IntegrationSettingsService,
  ) {}
  async tracking(user: RequestUser, id: string) {
    const shipment = await this.prisma.shipment.findUnique({
      where: { id },
      include: {
        vendorOrder: {
          include: {
            vendor: { select: { userId: true } },
            masterOrder: {
              include: { customer: { select: { userId: true } } },
            },
          },
        },
      },
    });
    if (!shipment) throw new NotFoundException("Shipment not found");
    const allowed =
      user.role === Role.ADMIN ||
      (user.role === Role.VENDOR &&
        shipment.vendorOrder.vendor.userId === user.id) ||
      (user.role === Role.CUSTOMER &&
        shipment.vendorOrder.masterOrder.customer.userId === user.id);
    if (!allowed) throw new NotFoundException("Shipment not found");
    return this.presentTracking(shipment);
  }
  async createForVendorOrder(userId: string, vendorOrderId: string) {
    const order = await this.findShippableOrder({
      id: vendorOrderId,
      vendor: { userId },
    });
    if (isTrialOrder(order.vendorOrderNumber)) {
      throw new BadRequestException("Trial orders cannot be sent to a courier");
    }
    return order.shipment ?? this.createShipmentRecord(order);
  }

  /**
   * Books a packed order with the courier: provider order, tracking number,
   * then pickup. Each finished step is stored, so pressing the button again
   * after a failure continues from there instead of booking twice.
   */
  async bookForAdmin(vendorOrderId: string) {
    const order = await this.findShippableOrder({ id: vendorOrderId });
    if (order.status !== OrderStatus.PACKED) {
      throw new BadRequestException("Mark the order packed before booking a courier");
    }
    if (isTrialOrder(order.vendorOrderNumber)) return this.bookTrialOrder(order);
    let shipment = order.shipment ?? (await this.createShipmentRecord(order));
    if (
      !shipment.providerShipmentId ||
      (shipment.status !== ShipmentStatus.PENDING &&
        shipment.status !== ShipmentStatus.READY_TO_SHIP)
    ) {
      throw new ConflictException(
        "This order already has a shipment. Enter its courier and tracking number instead.",
      );
    }
    const providerShipmentId = shipment.providerShipmentId;
    if (!shipment.awb) {
      const booking = await this.shipping.bookCourier(providerShipmentId);
      const history = Array.isArray(shipment.statusHistory)
        ? shipment.statusHistory
        : [];
      shipment = await this.prisma.shipment.update({
        where: { id: shipment.id },
        data: {
          awb: booking.awb,
          trackingUrl: booking.trackingUrl,
          status: ShipmentStatus.READY_TO_SHIP,
          statusHistory: [
            ...history,
            {
              status: ShipmentStatus.READY_TO_SHIP,
              providerStatus: booking.courier
                ? `Courier booked: ${booking.courier}`
                : "Courier booked",
              occurredAt: new Date().toISOString(),
            },
          ] as Prisma.InputJsonValue,
        },
      });
      await this.notifications
        .notifyShipmentStatus(order.id, shipment.status, {
          awb: shipment.awb,
          trackingUrl: shipment.trackingUrl,
        })
        .catch(() => undefined);
    }
    // The courier is already booked, so a pickup problem is reported beside
    // the tracking number instead of failing the whole request.
    const pickupError = await this.shipping
      .requestPickup(providerShipmentId)
      .then(() => undefined)
      .catch((error: unknown) =>
        error instanceof Error ? error.message : "Pickup could not be scheduled",
      );
    return {
      id: shipment.id,
      awb: shipment.awb,
      trackingUrl: shipment.trackingUrl,
      status: shipment.status,
      pickupRequested: !pickupError,
      ...(pickupError ? { pickupError } : {}),
    };
  }

  /** Shows the result of a booking without contacting a courier. */
  private async bookTrialOrder(order: ShippableOrder) {
    const details = {
      provider: "TRIAL",
      awb: order.shipment?.awb ?? `${order.vendorOrderNumber}-AWB`,
      status: ShipmentStatus.READY_TO_SHIP,
    };
    const shipment = await this.prisma.shipment.upsert({
      where: { vendorOrderId: order.id },
      create: { vendorOrderId: order.id, idempotencyKey: `shipment:${order.id}`, ...details },
      update: details,
    });
    return {
      id: shipment.id,
      awb: shipment.awb,
      trackingUrl: shipment.trackingUrl,
      status: shipment.status,
      pickupRequested: false,
      trial: true,
    };
  }

  private async findShippableOrder(where: Prisma.VendorOrderWhereInput) {
    const order = await this.prisma.vendorOrder.findFirst({
      where,
      include: shippableOrderInclude,
    });
    if (!order) throw new NotFoundException("Vendor order not found");
    return order;
  }

  private async createShipmentRecord(order: ShippableOrder) {
    const items = order.items.filter(
      (item) => item.status !== OrderStatus.CANCELLED,
    );
    const cancelledMinor = order.items
      .filter((item) => item.status === OrderStatus.CANCELLED)
      .reduce((sum, item) => sum + toMinor(item.lineTotal), 0);
    const address = order.masterOrder
      .deliveryAddressSnapshot as Prisma.JsonObject;
    const requiredAddress = (key: string): string => {
      const value = address[key];
      if (typeof value !== "string" || !value)
        throw new BadRequestException(`Delivery address ${key} is invalid`);
      return value;
    };
    const line2 = address.line2;
    const input: ShipmentCreateInput = {
      idempotencyKey: `shipment:${order.id}`,
      vendorOrderNumber: order.vendorOrderNumber,
      originPincode: order.vendor.pickupPincode ?? "",
      destination: {
        name: requiredAddress("recipientName"),
        ...(order.masterOrder.customer.user.email
          ? { email: order.masterOrder.customer.user.email }
          : {}),
        mobile: requiredAddress("mobile"),
        line1: requiredAddress("line1"),
        ...(typeof line2 === "string" && line2 ? { line2 } : {}),
        city: requiredAddress("city"),
        state: requiredAddress("state"),
        pincode: requiredAddress("pincode"),
      },
      weightGrams: items.reduce(
        (sum, item) => sum + item.product.weightGrams * item.quantity,
        0,
      ),
      dimensionsCm: parcelSize(items),
      amountMinor: toMinor(order.orderTotal) - cancelledMinor,
      cod: order.masterOrder.paymentMethod === "COD",
      items: items.map((item) => ({
        name: item.productName,
        sku: item.sku ?? item.productId,
        quantity: item.quantity,
        unitPriceMinor: toMinor(item.unitPrice),
      })),
    };
    const result = await this.shipping.createShipment(input);
    let shipment;
    try {
      shipment = await this.prisma.shipment.create({
        data: {
          vendorOrderId: order.id,
          provider: result.provider,
          idempotencyKey: input.idempotencyKey,
          providerShipmentId: result.providerShipmentId,
          awb: result.awb,
          trackingUrl: result.trackingUrl,
          status: ShipmentStatus.PENDING,
          statusHistory: [
            {
              status: ShipmentStatus.PENDING,
              occurredAt: new Date().toISOString(),
              development: result.development,
            },
          ],
        },
      });
    } catch (error) {
      if (!isUniqueConstraint(error)) throw error;
      // A concurrent request can reach the carrier before either request has
      // written its local row. The carrier receives the same idempotency key;
      // return the winner's record rather than exposing a spurious conflict.
      const existing = await this.prisma.shipment.findUnique({
        where: { vendorOrderId: order.id },
      });
      if (!existing) throw error;
      return existing;
    }
    await this.notifications
      .notifyShipmentStatus(order.id, shipment.status, {
        awb: shipment.awb,
        trackingUrl: shipment.trackingUrl,
      })
      .catch(() => undefined);
    return shipment;
  }

  async shiprocketWebhook(rawBody: Buffer, suppliedSecret?: string) {
    const expectedSecret = await this.integrationSettings.get("SHIPROCKET_WEBHOOK_SECRET");
    if (
      !expectedSecret ||
      !suppliedSecret ||
      !this.safeEqual(expectedSecret, suppliedSecret)
    ) {
      throw new UnauthorizedException("Invalid shipping webhook secret");
    }
    let payload: Record<string, unknown>;
    try {
      payload = JSON.parse(rawBody.toString("utf8")) as Record<string, unknown>;
    } catch {
      throw new BadRequestException("Invalid shipping webhook payload");
    }
    const eventId = createHash("sha256").update(rawBody).digest("hex");
    const eventType = this.webhookString(
      payload,
      ["shipment_status", "current_status", "status"],
      false,
    );
    // Shiprocket checks a new webhook address with a test message, and also
    // reports parcels that were not booked through this shop. Neither is an
    // error, and a refusal would stop the address from being saved.
    if (!eventType || !(await this.findWebhookShipment(payload))) {
      return { accepted: true, ignored: true };
    }
    const eventKey = { provider: "SHIPROCKET", eventId };
    const claim = await claimProviderEvent(this.prisma, {
      ...eventKey,
      eventType,
      payload: payload as Prisma.InputJsonValue,
    });
    if (!claim.claimed) return { accepted: true, duplicate: claim.duplicate };
    return this.processShiprocketWebhook(payload, eventId, eventType);
  }

  async retryFailedWebhookEvent(providerEventId: string) {
    const event = await this.prisma.providerEvent.findUnique({
      where: { id: providerEventId },
    });
    if (!event || event.provider !== "SHIPROCKET") {
      throw new NotFoundException("Shiprocket provider event not found");
    }
    if (!canRetryProviderEvent(event)) {
      throw new BadRequestException("Only failed or stale provider events can be retried");
    }
    if (!isWebhookPayload(event.payload)) {
      throw new BadRequestException("Stored provider event is invalid");
    }
    const claim = await claimProviderEvent(this.prisma, {
      provider: event.provider,
      eventId: event.eventId,
      eventType: event.eventType,
      payload: event.payload,
    });
    if (!claim.claimed) {
      throw new ConflictException("This provider event is already being processed");
    }
    return this.processShiprocketWebhook(event.payload, event.eventId, event.eventType);
  }

  private async processShiprocketWebhook(
    payload: Record<string, unknown>,
    eventId: string,
    eventType: string,
  ) {
    const eventKey = { provider: "SHIPROCKET", eventId };
    try {
      const awb = this.webhookString(payload, ["awb", "awb_code"], false);
      const location = this.webhookString(
        payload,
        ["current_location", "location", "scan_location"],
        false,
      );
      const shipment = await this.findWebhookShipment(payload);
      if (!shipment) throw new NotFoundException("Shipment not found");
      const status = mapShiprocketStatus(eventType);
      const history = Array.isArray(shipment.statusHistory)
        ? shipment.statusHistory
        : [];
      const now = new Date();
      const applyStatus =
        status !== undefined && canApplyShipmentStatus(shipment.status, status);
      const withCourier = applyStatus && courierHasParcel.has(status);
      await this.prisma.$transaction(async (tx) => {
        if (applyStatus) {
          await tx.shipment.update({
            where: { id: shipment.id },
            data: {
              status,
              ...(awb ? { awb } : {}),
              statusHistory: [
                ...history,
                {
                  status,
                  providerStatus: eventType,
                  ...(location ? { location } : {}),
                  occurredAt: now.toISOString(),
                },
              ] as Prisma.InputJsonValue,
              ...(withCourier && !shipment.shippedAt ? { shippedAt: now } : {}),
              ...(status === ShipmentStatus.DELIVERED
                ? { deliveredAt: now }
                : {}),
            },
          });
        }
        if (withCourier) await this.markOrderShipped(tx, shipment.vendorOrderId);
        if (applyStatus && status === ShipmentStatus.DELIVERED) {
          const settlementEligibleAt = new Date(
            now.getTime() +
              this.config.get<number>("SETTLEMENT_DAYS", 7) * 86_400_000,
          );
          const vendorOrder = await tx.vendorOrder.update({
            where: { id: shipment.vendorOrderId },
            data: {
              status: OrderStatus.DELIVERED,
              deliveredAt: now,
              settlementEligibleAt,
            },
          });
          await tx.orderItem.updateMany({
            where: {
              vendorOrderId: shipment.vendorOrderId,
              status: { not: OrderStatus.CANCELLED },
            },
            data: { status: OrderStatus.DELIVERED, cancellable: false },
          });
          const vendorOrders = await tx.vendorOrder.findMany({
            where: { masterOrderId: vendorOrder.masterOrderId },
            select: { status: true },
          });
          if (
            vendorOrders.every(
              (candidate) => candidate.status === OrderStatus.DELIVERED,
            )
          ) {
            await tx.masterOrder.update({
              where: { id: vendorOrder.masterOrderId },
              data: { status: OrderStatus.DELIVERED },
            });
            await markCodCollected(tx, vendorOrder.masterOrderId);
          }
        }
        await tx.providerEvent.update({
          where: { provider_eventId: eventKey },
          data: { processedAt: now, processingAt: null, failureReason: null },
        });
      });
      if (applyStatus) {
        await this.notifications
          .notifyShipmentStatus(shipment.vendorOrderId, status, {
            awb: awb || shipment.awb,
            trackingUrl: shipment.trackingUrl,
          })
          .catch(() => undefined);
      }
      return { accepted: true, duplicate: false };
    } catch (error) {
      await failProviderEvent(
        this.prisma,
        "SHIPROCKET",
        eventId,
        error instanceof Error ? error.message : "Webhook processing failed",
      );
      throw error;
    }
  }

  private async findWebhookShipment(payload: Record<string, unknown>) {
    const providerShipmentId = this.webhookString(payload, ["shipment_id"], false);
    const awb = this.webhookString(payload, ["awb", "awb_code"], false);
    if (!providerShipmentId && !awb) return null;
    return this.prisma.shipment.findFirst({
      where: {
        OR: [
          ...(providerShipmentId ? [{ providerShipmentId }] : []),
          ...(awb ? [{ awb }] : []),
        ],
      },
    });
  }

  /** The first scan after collection moves a packed order to shipped. */
  private async markOrderShipped(
    tx: Prisma.TransactionClient,
    vendorOrderId: string,
  ) {
    const moved = await tx.vendorOrder.updateMany({
      where: { id: vendorOrderId, status: OrderStatus.PACKED },
      data: { status: OrderStatus.SHIPPED },
    });
    if (moved.count === 0) return;
    await tx.orderItem.updateMany({
      where: { vendorOrderId, status: { not: OrderStatus.CANCELLED } },
      data: { status: OrderStatus.SHIPPED, cancellable: false },
    });
    const { masterOrderId } = await tx.vendorOrder.findUniqueOrThrow({
      where: { id: vendorOrderId },
      select: { masterOrderId: true },
    });
    const notShipped = await tx.vendorOrder.count({
      where: { masterOrderId, status: { not: OrderStatus.SHIPPED } },
    });
    if (notShipped === 0) {
      await tx.masterOrder.update({
        where: { id: masterOrderId },
        data: { status: OrderStatus.SHIPPED },
      });
    }
  }

  private webhookString(
    payload: Record<string, unknown>,
    keys: string[],
    required = true,
  ): string {
    for (const key of keys) {
      const value = payload[key];
      if (typeof value === "string" && value) return value;
      if (typeof value === "number") return String(value);
    }
    if (required) throw new BadRequestException(`${keys[0]} is missing`);
    return "";
  }

  private safeEqual(expected: string, supplied: string): boolean {
    const expectedBuffer = Buffer.from(expected);
    const suppliedBuffer = Buffer.from(supplied);
    return (
      expectedBuffer.length === suppliedBuffer.length &&
      timingSafeEqual(expectedBuffer, suppliedBuffer)
    );
  }

  private presentTracking(shipment: {
    id: string;
    provider: string;
    awb: string | null;
    trackingUrl: string | null;
    status: ShipmentStatus;
    statusHistory: Prisma.JsonValue;
    estimatedDelivery: Date | null;
    updatedAt: Date;
  }) {
    const status =
      shipment.status === ShipmentStatus.FAILED ||
      shipment.status === ShipmentStatus.RETURNED
        ? "EXCEPTION"
        : shipment.status;
    const history = Array.isArray(shipment.statusHistory)
      ? shipment.statusHistory
      : [];
    return {
      id: shipment.id,
      provider: shipment.provider,
      awb: shipment.awb ?? undefined,
      trackingUrl: shipment.trackingUrl ?? undefined,
      status,
      statusLabel: status.replaceAll("_", " "),
      updatedAt: shipment.updatedAt.toISOString(),
      estimatedDelivery: shipment.estimatedDelivery?.toISOString(),
      events: history.flatMap((event, index) => {
        if (!event || typeof event !== "object" || Array.isArray(event)) {
          return [];
        }
        const value = event;
        return [
          {
            id: `${shipment.id}:${index}`,
            status: typeof value.status === "string" ? value.status : status,
            label:
              typeof value.providerStatus === "string"
                ? value.providerStatus
                : status.replaceAll("_", " "),
            ...(typeof value.location === "string" && value.location
              ? { location: value.location }
              : {}),
            occurredAt:
              typeof value.occurredAt === "string"
                ? value.occurredAt
                : shipment.updatedAt.toISOString(),
          },
        ];
      }),
    };
  }
}

function isWebhookPayload(value: Prisma.JsonValue): value is Prisma.JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isUniqueConstraint(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}
