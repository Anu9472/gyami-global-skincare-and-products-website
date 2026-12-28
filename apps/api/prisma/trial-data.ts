import {
  ComplaintCategory,
  ComplaintStatus,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  Prisma,
  PrismaClient,
  ProductStatus,
  RefundMethod,
  RefundStatus,
  ReturnResolution,
  ReturnStatus,
  Role,
  ShipmentStatus,
  UserStatus,
} from "@prisma/client";
import { hash } from "bcryptjs";
import { randomBytes } from "node:crypto";
import { TRIAL_EMAIL, TRIAL_ORDER_PREFIX } from "../src/common/trial-orders";

// Pretend orders, payments, refunds, returns, reviews and complaints, so the client can try the
// admin panel before real customers order.
//
// - STORE_TRIAL_DATA=true adds them once. Later deploys leave them as the
//   client changed them.
// - Any other value removes them, with everything that was done to them.
// - They belong to customers with a "trial-…@gyami.invalid" email, who cannot
//   sign in and have no mobile number, so nobody is ever messaged. Removal goes
//   by those customers only, so it cannot touch a real order.
// - Stock is not changed. A problem here is logged but never stops the API.

const prisma = new PrismaClient();
const DAY = 86_400_000;
const SHIPPING = 49;

const customers = [
  { key: "priya", firstName: "Priya", lastName: "Sharma", line1: "12 Trial Street", city: "Pune", state: "Maharashtra", pincode: "411001" },
  { key: "rahul", firstName: "Rahul", lastName: "Verma", line1: "34 Trial Road", city: "Nagpur", state: "Maharashtra", pincode: "440001" },
  { key: "sneha", firstName: "Sneha", lastName: "Patil", line1: "56 Trial Lane", city: "Mumbai", state: "Maharashtra", pincode: "400001" },
  { key: "amit", firstName: "Amit", lastName: "Joshi", line1: "78 Trial Nagar", city: "Bengaluru", state: "Karnataka", pincode: "560001" },
];
const emailOf = (key: string) => `trial-${key}@gyami.invalid`;
const trialCustomer = {
  user: { email: TRIAL_EMAIL },
} satisfies Prisma.CustomerProfileWhereInput;

interface TrialOrder {
  customer: number;
  daysAgo: number;
  method: PaymentMethod;
  status: OrderStatus;
  payment: PaymentStatus;
  /** Product position in the catalogue, then quantity. */
  items: Array<[product: number, quantity: number]>;
  shipment?: ShipmentStatus;
  /** Both concern the first item of the order. */
  return?: { reason: string; resolution: ReturnResolution; status: ReturnStatus };
  refund?: { reason: string; status: RefundStatus; failure?: string };
  itemStatus?: OrderStatus;
}

const { PREPAID, COD } = PaymentMethod;
const delivered = { status: OrderStatus.DELIVERED, shipment: ShipmentStatus.DELIVERED };

const orders: TrialOrder[] = [
  { customer: 0, daysAgo: 0, method: PREPAID, status: OrderStatus.CONFIRMED, payment: PaymentStatus.PAID, items: [[0, 2]] },
  { customer: 1, daysAgo: 0, method: COD, status: OrderStatus.CONFIRMED, payment: PaymentStatus.PENDING, items: [[1, 1], [2, 1]] },
  { customer: 2, daysAgo: 1, method: PREPAID, status: OrderStatus.PENDING, payment: PaymentStatus.FAILED, items: [[3, 1]] },
  { customer: 3, daysAgo: 1, method: COD, status: OrderStatus.PROCESSING, payment: PaymentStatus.PENDING, items: [[4, 1]] },
  { customer: 0, daysAgo: 2, method: PREPAID, status: OrderStatus.PACKED, payment: PaymentStatus.PAID, items: [[2, 2], [5, 1]] },
  { customer: 1, daysAgo: 4, method: PREPAID, status: OrderStatus.SHIPPED, payment: PaymentStatus.PAID, items: [[1, 2]], shipment: ShipmentStatus.IN_TRANSIT },
  { customer: 2, daysAgo: 12, method: COD, ...delivered, payment: PaymentStatus.PAID, items: [[0, 1], [3, 1]] },
  {
    customer: 3, daysAgo: 7, method: PREPAID, ...delivered, payment: PaymentStatus.PAID, items: [[2, 1], [0, 1]],
    itemStatus: OrderStatus.RETURN_REQUESTED,
    return: { reason: "The pump was broken", resolution: ReturnResolution.REFUND, status: ReturnStatus.REQUESTED },
  },
  {
    customer: 0, daysAgo: 8, method: COD, ...delivered, payment: PaymentStatus.PAID, items: [[4, 1]],
    itemStatus: OrderStatus.RETURN_REQUESTED,
    return: { reason: "Wrong product received", resolution: ReturnResolution.REPLACEMENT, status: ReturnStatus.PICKUP_SCHEDULED },
  },
  {
    customer: 1, daysAgo: 10, method: PREPAID, ...delivered, payment: PaymentStatus.PAID, items: [[3, 1], [1, 1]],
    itemStatus: OrderStatus.REFUND_PENDING,
    return: { reason: "The bottle leaked in transit", resolution: ReturnResolution.REFUND, status: ReturnStatus.RECEIVED },
    refund: { reason: "The bottle leaked in transit", status: RefundStatus.PENDING },
  },
  {
    customer: 2, daysAgo: 11, method: COD, ...delivered, payment: PaymentStatus.PAID, items: [[1, 1]],
    itemStatus: OrderStatus.REFUND_PENDING,
    return: { reason: "Seal was open on arrival", resolution: ReturnResolution.REFUND, status: ReturnStatus.RECEIVED },
    refund: { reason: "Seal was open on arrival", status: RefundStatus.PROCESSING },
  },
  {
    customer: 3, daysAgo: 18, method: PREPAID, ...delivered, payment: PaymentStatus.PARTIALLY_REFUNDED, items: [[5, 1], [2, 1]],
    itemStatus: OrderStatus.REFUNDED,
    return: { reason: "Skin did not suit the product", resolution: ReturnResolution.REFUND, status: ReturnStatus.RESOLVED },
    refund: { reason: "Skin did not suit the product", status: RefundStatus.COMPLETED },
  },
  {
    customer: 0, daysAgo: 20, method: PREPAID, ...delivered, payment: PaymentStatus.PAID, items: [[0, 1]],
    return: { reason: "Changed my mind after using it", resolution: ReturnResolution.REFUND, status: ReturnStatus.REJECTED },
  },
  {
    customer: 1, daysAgo: 5, method: PREPAID, status: OrderStatus.CANCELLED, payment: PaymentStatus.PAID, items: [[4, 1]],
    refund: { reason: "Order cancelled by customer", status: RefundStatus.FAILED, failure: "Trial example of a failed refund" },
  },
];

// Trial reviews never show in the shop, even when published (NOT_TRIAL_REVIEW).
const reviews = [
  { order: 1007, rating: 5, comment: "Feels fresh and leaves my skin soft." },
  { order: 1012, rating: 4, comment: "Nice fragrance and good packing." },
  { order: 1013, rating: 2, comment: "The smell is too strong for me." },
];
const complaints = [
  { order: 1006, category: ComplaintCategory.DELIVERY, status: ComplaintStatus.OPEN, subject: "My order is late", description: "The tracking has not moved for two days." },
  { order: 1009, category: ComplaintCategory.PRODUCT, status: ComplaintStatus.IN_PROGRESS, subject: "Wrong product received", description: "I ordered one face wash and received another." },
];

async function addTrialData() {
  await addTrialOrders();
  await addTrialFeedback();
}

/** Separate from the orders, so a store that already has those gets it too. */
async function addTrialFeedback() {
  const added = await prisma.complaint.count({ where: { customer: trialCustomer } });
  if (added > 0) return;
  const master = (order: number) =>
    prisma.masterOrder.findUnique({
      where: { orderNumber: `${TRIAL_ORDER_PREFIX}${order}` },
      include: { vendorOrders: { include: { items: { orderBy: { createdAt: "asc" } } } } },
    });
  const writes: Prisma.PrismaPromise<unknown>[] = [
    // Orders added before COD payments were marked paid on delivery.
    prisma.payment.updateMany({
      where: {
        method: COD,
        status: PaymentStatus.PENDING,
        masterOrder: { customer: trialCustomer, status: OrderStatus.DELIVERED },
      },
      data: { status: PaymentStatus.PAID },
    }),
  ];
  for (const { order, rating, comment } of reviews) {
    const found = await master(order);
    const item = found?.vendorOrders[0]?.items[0];
    if (!found || !item) continue;
    writes.push(
      prisma.review.create({
        data: { customerId: found.customerId, productId: item.productId, orderItemId: item.id, rating, comment: `TRIAL: ${comment}` },
      }),
    );
  }
  for (const { order, subject, ...complaint } of complaints) {
    const found = await master(order);
    if (!found) continue;
    writes.push(
      prisma.complaint.create({
        data: {
          ...complaint,
          referenceNumber: `CMP-${TRIAL_ORDER_PREFIX}${order}`,
          customerId: found.customerId,
          masterOrderId: found.id,
          vendorOrderId: found.vendorOrders[0]?.id,
          subject: `TRIAL: ${subject}`,
        },
      }),
    );
  }
  await prisma.$transaction(writes);
  console.log("Added trial reviews and complaints.");
}

async function addTrialOrders() {
  if ((await prisma.customerProfile.count({ where: trialCustomer })) > 0) return;
  const products = await prisma.product.findMany({
    where: { status: ProductStatus.APPROVED },
    orderBy: [{ createdAt: "asc" }, { slug: "asc" }],
    take: 6,
  });
  if (!products.length) {
    console.log("Trial data was not added: the shop has no approved products.");
    return;
  }
  // Nobody knows this password, and suspended accounts cannot sign in anyway.
  const passwordHash = await hash(randomBytes(32).toString("base64url"), 12);
  const now = Date.now();

  await prisma.$transaction(
    async (tx) => {
      const profiles = [];
      for (const customer of customers) {
        const { key, firstName, lastName, ...place } = customer;
        profiles.push(
          await tx.customerProfile.create({
            data: {
              firstName,
              lastName: `${lastName} (TRIAL)`,
              createdAt: new Date(now - 30 * DAY),
              user: {
                create: { email: emailOf(key), passwordHash, role: Role.CUSTOMER, status: UserStatus.SUSPENDED },
              },
              addresses: {
                create: { label: "Home", recipientName: `${firstName} ${lastName}`, mobile: "0000000000", isDefault: true, ...place },
              },
            },
            include: { addresses: true },
          }),
        );
      }
      for (const [index, order] of orders.entries()) {
        await addOrder(tx, order, `${TRIAL_ORDER_PREFIX}${1001 + index}`, profiles[order.customer], products, now);
      }
    },
    { timeout: 60_000 },
  );
  console.log(`Added ${orders.length} trial orders.`);
}

async function addOrder(
  tx: Prisma.TransactionClient,
  order: TrialOrder,
  orderNumber: string,
  customer: Prisma.CustomerProfileGetPayload<{ include: { addresses: true } }>,
  products: Prisma.ProductGetPayload<object>[],
  now: number,
) {
  // The newest orders are a few hours old, never in the future.
  const placedAt = new Date(now - order.daysAgo * DAY - 2 * 3_600_000);
  const later = (days: number) => new Date(Math.min(placedAt.getTime() + days * DAY, now));
  const { id: addressId, ...address } = customer.addresses[0];
  const lines = order.items.map(([position, quantity]) => {
    const product = products[position % products.length];
    return { product, quantity, lineTotal: product.price.mul(quantity) };
  });
  const productSubtotal = lines.reduce((sum, line) => sum.add(line.lineTotal), new Prisma.Decimal(0));
  const payableTotal = productSubtotal.add(SHIPPING);
  const deliveredAt = order.status === OrderStatus.DELIVERED ? later(4) : undefined;

  const quote = await tx.checkoutQuote.create({
    data: {
      customerId: customer.id,
      addressId,
      productSubtotal,
      totalShipping: SHIPPING,
      payableTotal,
      snapshot: { trial: true },
      expiresAt: placedAt,
      consumedAt: placedAt,
      createdAt: placedAt,
    },
  });
  const master = await tx.masterOrder.create({
    data: {
      orderNumber,
      customerId: customer.id,
      checkoutQuoteId: quote.id,
      deliveryAddressId: addressId,
      deliveryAddressSnapshot: {
        label: address.label,
        recipientName: address.recipientName,
        mobile: address.mobile,
        line1: address.line1,
        city: address.city,
        state: address.state,
        pincode: address.pincode,
        country: address.country,
      },
      status: order.status,
      paymentMethod: order.method,
      productSubtotal,
      totalShipping: SHIPPING,
      payableTotal,
      idempotencyKey: `trial:${orderNumber}`,
      placedAt,
      createdAt: placedAt,
    },
  });
  const vendorOrder = await tx.vendorOrder.create({
    data: {
      vendorOrderNumber: `${orderNumber}-A`,
      masterOrderId: master.id,
      vendorId: lines[0].product.vendorId,
      status: order.status,
      productSubtotal,
      shippingAmount: SHIPPING,
      orderTotal: payableTotal,
      deliveredAt,
      createdAt: placedAt,
    },
  });
  const cancellable =
    order.status === OrderStatus.PENDING ||
    order.status === OrderStatus.CONFIRMED ||
    order.status === OrderStatus.PROCESSING;
  const items = [];
  for (const [position, { product, quantity, lineTotal }] of lines.entries()) {
    items.push(
      await tx.orderItem.create({
        data: {
          vendorOrderId: vendorOrder.id,
          productId: product.id,
          productName: product.name,
          quantity,
          unitPrice: product.price,
          gstRate: product.gstRate,
          lineTotal,
          productType: product.productType,
          status: position === 0 ? (order.itemStatus ?? order.status) : order.status,
          cancellable,
          createdAt: placedAt,
        },
      }),
    );
  }
  const payment = await tx.payment.create({
    data: {
      masterOrderId: master.id,
      provider: order.method === COD ? "COD" : "TRIAL",
      providerOrderId: `${orderNumber}-PAY`,
      method: order.method,
      amount: payableTotal,
      status: order.payment,
      idempotencyKey: `trial:${orderNumber}`,
      failureReason: order.payment === PaymentStatus.FAILED ? "Trial example of a failed payment" : undefined,
      createdAt: placedAt,
    },
  });
  if (order.shipment) {
    await tx.shipment.create({
      data: {
        vendorOrderId: vendorOrder.id,
        provider: "TRIAL",
        idempotencyKey: `trial:${orderNumber}`,
        awb: `${orderNumber}-AWB`,
        status: order.shipment,
        shippedAt: later(1),
        deliveredAt,
        estimatedDelivery: new Date(placedAt.getTime() + 5 * DAY),
        createdAt: later(1),
      },
    });
  }
  const returned = order.return;
  const requestedAt = later(5);
  const closed = returned?.status === ReturnStatus.RESOLVED || returned?.status === ReturnStatus.REJECTED;
  if (returned) {
    await tx.returnRequest.create({
      data: {
        orderItemId: items[0].id,
        customerId: customer.id,
        reason: `TRIAL: ${returned.reason}`,
        resolution: returned.resolution,
        status: returned.status,
        requestedAt,
        createdAt: requestedAt,
        resolvedAt: closed ? later(8) : undefined,
      },
    });
  }
  if (order.refund) {
    const done = order.refund.status === RefundStatus.COMPLETED;
    await tx.refund.create({
      data: {
        masterOrderId: master.id,
        vendorOrderId: vendorOrder.id,
        orderItemId: items[0].id,
        paymentId: payment.id,
        method: order.method === COD ? RefundMethod.BANK_TRANSFER : RefundMethod.RAZORPAY,
        amount: items[0].lineTotal,
        reason: `TRIAL: ${order.refund.reason}`,
        status: order.refund.status,
        failureReason: order.refund.failure,
        providerReference: done ? `${orderNumber}-REFUND` : undefined,
        processedAt: done ? later(8) : undefined,
        idempotencyKey: `trial:${orderNumber}`,
        createdAt: later(order.return ? 7 : 1),
      },
    });
  }
}

async function removeTrialData() {
  const profiles = await prisma.customerProfile.findMany({
    where: trialCustomer,
    select: { id: true, userId: true },
  });
  if (!profiles.length) return;
  const masterOrder = { customerId: { in: profiles.map((profile) => profile.id) } };
  const vendorOrder = { masterOrder };
  await prisma.$transaction(
    async (tx) => {
      const settlements = await tx.settlement.findMany({
        where: { items: { some: { vendorOrder } } },
        select: { id: true },
      });
      await tx.settlementItem.deleteMany({ where: { vendorOrder } });
      await tx.settlement.deleteMany({
        where: { id: { in: settlements.map(({ id }) => id) }, items: { none: {} } },
      });
      await tx.review.deleteMany({ where: { customer: trialCustomer } });
      await tx.complaint.deleteMany({ where: { customer: trialCustomer } });
      await tx.vendorLedger.deleteMany({ where: { vendorOrder } });
      await tx.refund.deleteMany({ where: { masterOrder } });
      await tx.replacement.deleteMany({ where: { orderItem: { vendorOrder } } });
      await tx.returnRequest.deleteMany({ where: { orderItem: { vendorOrder } } });
      await tx.shipment.deleteMany({ where: { vendorOrder } });
      await tx.payment.deleteMany({ where: { masterOrder } });
      await tx.orderItem.deleteMany({ where: { vendorOrder } });
      await tx.vendorOrder.deleteMany({ where: vendorOrder });
      await tx.masterOrder.deleteMany({ where: masterOrder });
      await tx.checkoutQuote.deleteMany({ where: masterOrder });
      const userIds = profiles.map((profile) => profile.userId);
      await tx.notification.deleteMany({
        where: {
          OR: [
            { userId: { in: userIds } },
            // The store's own copies, which name the order in one of these fields.
            ...["orderNumber", "masterOrderNumber"].map((field) => ({
              payload: { path: [field], string_starts_with: TRIAL_ORDER_PREFIX },
            })),
          ],
        },
      });
      await tx.user.deleteMany({ where: { id: { in: userIds } } });
    },
    { timeout: 60_000 },
  );
  console.log("Removed the trial data.");
}

(process.env.STORE_TRIAL_DATA === "true" ? addTrialData() : removeTrialData())
  .catch((error: unknown) => console.error("The trial data could not be updated.", error))
  .finally(async () => prisma.$disconnect());
