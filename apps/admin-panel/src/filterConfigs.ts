import { read } from "./exportData";
import type { Choice, FilterConfig } from "./listFilter";

type Row = Record<string, unknown>;
type Filter = FilterConfig<Row>;

const text = (row: Row, path: string) => {
  const value = read(row, path);
  return typeof value === "string" ? value : undefined;
};
const choice = (key: string, label: string, all: string, names?: Record<string, string>, path = key): Choice<Row> => ({
  key, label, all, names, value: (row) => text(row, path),
});
const status = (names: Record<string, string>) => choice("status", "Status", "All statuses", names);
const created = (label: string, path = "createdAt") => ({ label, value: (row: Row) => text(row, path) });
const fields = (...paths: string[]) => (row: Row) => paths.map((path) => read(row, path));
const PAYMENT_METHODS = { COD: "Cash on delivery", PREPAID: "Prepaid" };
const customer = (path: string) => [`${path}.firstName`, `${path}.lastName`];

/** At or below this the stock is low, as in the export summary. */
const LOW_STOCK = 10;

export interface OrderRow {
  id: string;
  orderNumber: string;
  status: string;
  paymentMethod: string;
  placedAt: string;
  deliveryAddressSnapshot?: Partial<Record<string, string | null>>;
  payments?: Array<{ status: string }>;
  vendorOrders: Array<{
    vendorOrderNumber: string;
    items: Array<{ productName: string }>;
    shipment?: { awb?: string };
  }>;
}
export const orderFilter: FilterConfig<OrderRow> = {
  noun: ["order", "orders"],
  placeholder: "Order number, customer, phone or product",
  search: (order) => [
    order.orderNumber,
    ...["recipientName", "mobile", "city", "pincode"].map((key) => order.deliveryAddressSnapshot?.[key]),
    ...order.vendorOrders.flatMap((part) => [
      part.vendorOrderNumber, part.shipment?.awb, ...part.items.map((item) => item.productName),
    ]),
  ],
  choices: [
    {
      key: "status", label: "Order status", all: "All statuses", value: (order) => order.status,
      names: {
        PENDING: "Pending", CONFIRMED: "Confirmed", PROCESSING: "Processing", PACKED: "Packed", SHIPPED: "Shipped",
        DELIVERED: "Delivered", CANCELLED: "Cancelled",
      },
    },
    { key: "method", label: "Payment method", all: "All methods", value: (order) => order.paymentMethod, names: PAYMENT_METHODS },
    {
      key: "payment", label: "Payment status", all: "All payments", value: (order) => order.payments?.[0]?.status,
      names: { PAID: "Paid", PENDING: "Payment pending", CREATED: "Payment not started", FAILED: "Payment failed" },
    },
  ],
  date: { label: "Order date", value: (order) => order.placedAt },
};

export interface ProductRow {
  id: string;
  name: string;
  status: string;
  category: { name: string };
  inventory?: { quantity: number } | null;
}
export const productFilter: FilterConfig<ProductRow> = {
  noun: ["product", "products"],
  placeholder: "Product name or category",
  search: (product) => [product.name, product.category.name],
  choices: [
    { key: "category", label: "Category", all: "All categories", value: (product) => product.category.name },
    {
      key: "stock", label: "Stock", all: "Any stock",
      value: (product) => {
        const quantity = product.inventory?.quantity ?? 0;
        return quantity <= 0 ? "OUT" : quantity <= LOW_STOCK ? "LOW" : "IN";
      },
      names: { IN: "In stock", LOW: `Low stock (${LOW_STOCK} or fewer)`, OUT: "Out of stock" },
    },
    {
      key: "status", label: "Visibility", all: "All products", value: (product) => product.status,
      names: { APPROVED: "Visible in store", ARCHIVED: "Hidden from store", DRAFT: "Draft", PENDING_APPROVAL: "Waiting for approval", REJECTED: "Rejected" },
    },
  ],
};

const activeChoice = {
  key: "active", label: "Status", all: "All statuses",
  value: (row: { isActive?: boolean }) => (row.isActive === false ? "INACTIVE" : "ACTIVE"),
  names: { ACTIVE: "Active", INACTIVE: "Inactive" },
};
export const categoryFilter: FilterConfig<{ id: string; name: string; slug: string; description?: string; isActive?: boolean }> = {
  noun: ["category", "categories"],
  placeholder: "Category name or description",
  search: (category) => [category.name, category.slug, category.description],
  choices: [activeChoice],
};
export const heroFilter: FilterConfig<{ id: string; eyebrow: string; title: string; description: string; isActive: boolean }> = {
  noun: ["slide", "slides"],
  placeholder: "Slide heading or text",
  search: (slide) => [slide.eyebrow, slide.title, slide.description],
  choices: [activeChoice],
};

export const refundFilter: Filter = {
  noun: ["refund", "refunds"],
  placeholder: "Order number, customer, phone or reason",
  search: fields(
    "masterOrder.orderNumber", "masterOrder.deliveryAddressSnapshot.recipientName", "masterOrder.deliveryAddressSnapshot.mobile",
    "orderItem.productName", "reason", "providerReference",
  ),
  choices: [
    status({ PENDING: "Pending", PROCESSING: "Processing", COMPLETED: "Completed", FAILED: "Failed" }),
    choice("method", "Refund method", "All methods", { RAZORPAY: "Razorpay", BANK_TRANSFER: "Bank transfer" }),
  ],
  date: created("Refund date"),
};
export const returnFilter: Filter = {
  noun: ["return", "returns"],
  placeholder: "Order number, product, customer or reason",
  search: fields("orderItem.vendorOrder.vendorOrderNumber", "orderItem.productName", ...customer("customer"), "reason"),
  choices: [
    status({ REQUESTED: "Requested", APPROVED: "Approved", PICKUP_SCHEDULED: "Pickup scheduled", RECEIVED: "Received", RESOLVED: "Resolved", REJECTED: "Rejected" }),
    choice("resolution", "Resolution", "All outcomes"),
  ],
  date: created("Request date", "requestedAt"),
};
export const reviewFilter: Filter = {
  noun: ["review", "reviews"],
  placeholder: "Product, customer or comment",
  search: fields("product.name", ...customer("customer"), "comment"),
  choices: [
    status({ PENDING: "Waiting for approval", PUBLISHED: "Published", REJECTED: "Rejected" }),
    {
      key: "rating", label: "Rating", all: "All ratings",
      value: (row) => (typeof row.rating === "number" ? `R${row.rating}` : undefined),
      names: { R5: "5 stars", R4: "4 stars", R3: "3 stars", R2: "2 stars", R1: "1 star" },
    },
  ],
  date: created("Review date"),
};
export const complaintFilter: Filter = {
  noun: ["complaint", "complaints"],
  placeholder: "Reference, subject or customer",
  search: fields("referenceNumber", "subject", "description", ...customer("customer")),
  choices: [
    status({ OPEN: "Open", ASSIGNED: "Assigned", IN_PROGRESS: "In progress", RESOLVED: "Resolved", CLOSED: "Closed" }),
    choice("category", "Category", "All categories"),
  ],
  date: created("Complaint date"),
};

/** Filters for the plain record tables, by page. */
export const resourceFilters = {
  customers: {
    noun: ["customer", "customers"],
    placeholder: "Name, phone or email",
    search: fields("name", "email", "mobile"),
    choices: [
      status({ ACTIVE: "Active", SUSPENDED: "Suspended", DISABLED: "Disabled" }),
      {
        key: "orders", label: "Orders", all: "All customers",
        value: (row) => (Number(row.orders) > 0 ? "YES" : "NO"),
        names: { YES: "Has ordered", NO: "No orders yet" },
      },
    ],
    date: created("Joined date"),
  },
  payments: {
    noun: ["payment", "payments"],
    placeholder: "Order number or Razorpay id",
    search: fields("masterOrder.orderNumber", "providerOrderId", "providerPaymentId"),
    choices: [
      status({ PAID: "Paid", PENDING: "Pending", CREATED: "Not started", FAILED: "Failed" }),
      choice("method", "Payment method", "All methods", PAYMENT_METHODS),
    ],
    date: created("Payment date"),
  },
  shipments: {
    noun: ["shipment", "shipments"],
    placeholder: "Order or tracking number, or courier",
    search: fields("vendorOrder.masterOrder.orderNumber", "vendorOrder.vendorOrderNumber", "awb", "provider"),
    choices: [
      status({
        PENDING: "Pending", READY_TO_SHIP: "Ready to ship", PICKED_UP: "Picked up", IN_TRANSIT: "In transit",
        OUT_FOR_DELIVERY: "Out for delivery", DELIVERED: "Delivered", FAILED: "Failed",
      }),
      choice("provider", "Courier", "All couriers"),
    ],
    date: created("Shipment date"),
  },
  replacements: {
    noun: ["replacement", "replacements"],
    placeholder: "Order number, product, customer or phone",
    search: fields(
      "orderItem.vendorOrder.masterOrder.orderNumber", "orderItem.vendorOrder.vendorOrderNumber", "orderItem.productName",
      ...customer("orderItem.vendorOrder.masterOrder.customer"),
      "orderItem.vendorOrder.masterOrder.deliveryAddressSnapshot.recipientName",
      "orderItem.vendorOrder.masterOrder.deliveryAddressSnapshot.mobile",
      "reason", "trackingReference",
    ),
    choices: [status({ REQUESTED: "Requested", APPROVED: "Approved", PROCESSING: "Processing", SHIPPED: "Shipped", DELIVERED: "Delivered" })],
    date: created("Request date"),
  },
  notifications: {
    noun: ["notification", "notifications"],
    placeholder: "Recipient, phone or message type",
    search: fields(
      ...customer("user.customerProfile"), "user.email", "user.mobile", "templateKey", "providerReference", "failureReason",
    ),
    choices: [
      status({ QUEUED: "Queued", SENT: "Sent", FAILED: "Failed" }),
      choice("channel", "Channel", "All channels", { WHATSAPP: "WhatsApp", EMAIL: "Email", SMS: "SMS", IN_APP: "In app" }),
    ],
    date: created("Notification date"),
  },
  providerEvents: {
    noun: ["event", "events"],
    placeholder: "Provider, event type or failure",
    search: fields("provider", "eventType", "eventId", "failureReason"),
    choices: [
      {
        key: "state", label: "Result", all: "All results",
        value: (row) => (row.processedAt ? "DONE" : row.failureReason ? "FAILED" : "WAITING"),
        names: { DONE: "Processed", FAILED: "Failed", WAITING: "In progress" },
      },
      choice("provider", "Provider", "All providers"),
    ],
    date: created("Event date"),
  },
  audit: {
    noun: ["log entry", "log entries"],
    placeholder: "Action, record type or record id",
    search: fields("action", "entityType", "entityId", "actor.email"),
    choices: [
      choice("action", "Action", "All actions"),
      choice("entityType", "Record type", "All types"),
    ],
    date: created("Log date"),
  },
} satisfies Record<string, Filter>;
