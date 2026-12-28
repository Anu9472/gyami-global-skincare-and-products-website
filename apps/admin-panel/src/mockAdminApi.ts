/**
 * DEMO MODE ONLY.
 *
 * An in-browser stand-in for the marketplace API, so the admin panel can be
 * opened and tested online while no backend is deployed. Every record is
 * labelled TEST, and changes last only until the page is reloaded.
 * Enabled by building with VITE_API_MODE=mock.
 */
import { DEMO_ADMIN_CREDENTIALS } from "./demoCredentials";

const MEDIA = "https://gyami-global-skincare-and-products.vercel.app/media";
// Extra gallery photos for the demo catalogue, served from this app's public folder.
const gallery = (folder: string, count: number) =>
  Array.from({ length: count - 1 }, (_, index) => `/demo-media/gallery/${folder}/${index + 2}.webp`);
const GALLERY: Record<string, string[]> = {
  "prod-vitamin-c-facewash": gallery("vitamin-c", 5),
  "prod-charcoal-facewash": gallery("charcoal", 5),
  "prod-haldi-chandan-facewash": gallery("haldi", 5),
  "prod-gold-kesar-facewash": gallery("gold-kesar", 5),
  "prod-facewash-trio-combo": gallery("trio", 4),
  "prod-detergent-liquid": gallery("detergent", 3),
};
const day = (offset: number) =>
  new Date(Date.UTC(2026, 11, 14 - offset, 9, 30)).toISOString();

type Row = Record<string, unknown>;

const categories: Row[] = [
  { id: "cat-skincare", name: "Skincare", slug: "skincare", description: "Daily cleansing and care rituals", imageUrl: `${MEDIA}/gyami-facewash-trio-combo-premium.png`, isActive: true },
  { id: "cat-home-care", name: "Home Care", slug: "home-care", description: "Elevated essentials for the modern home", imageUrl: `${MEDIA}/gyami-detergent-liquid-premium.png`, isActive: true },
  { id: "cat-test-body-care", name: "TEST Body Care", slug: "test-body-care", description: "Dummy category for testing", imageUrl: null, isActive: true },
];

const product = (
  id: string, name: string, category: Row, price: number, stock: number, image: string, status = "APPROVED",
): Row => ({
  id, name, status, productType: "VALUE_ADDED", price: String(price), mrp: String(Math.round(price * 1.25)), gstRate: "18", weightGrams: 100,
  description: `${name} from the GYAMI Global collection.`, ingredients: null, categoryId: category.id,
  createdAt: day(30), approvedAt: status === "APPROVED" ? day(28) : undefined,
  category: { id: category.id, name: category.name }, inventory: { quantity: stock, reserved: 0 },
  images: [`${MEDIA}/${image}`, ...(GALLERY[id] ?? [])].map((url, sortOrder) => ({ id: `${id}-img-${sortOrder}`, url, sortOrder })),
});
const [skincare, homeCare, bodyCare] = categories as [Row, Row, Row];
const products: Row[] = [
  product("prod-vitamin-c-facewash", "Vitamin C Facewash", skincare, 199, 300, "gyami-vitamin-c-card.png"),
  product("prod-charcoal-facewash", "Charcoal Facewash", skincare, 199, 300, "gyami-charcoal-card.png"),
  product("prod-haldi-chandan-facewash", "Haldi Chandan Facewash", skincare, 199, 300, "gyami-haldi-card.png"),
  product("prod-gold-kesar-facewash", "Gold Kesar Facewash", skincare, 199, 300, "gyami-gold-kesar-card.png"),
  product("prod-facewash-trio-combo", "GYAMI Facewash Trio Combo", skincare, 549, 300, "gyami-facewash-trio-combo-premium.png"),
  product("prod-detergent-liquid", "Detergent Liquid", homeCare, 299, 300, "gyami-detergent-liquid-premium.png"),
  product("test-prod-aloe-gel", "TEST Aloe Vera Gel", skincare, 149, 120, "gyami-charcoal-card.png", "PENDING_APPROVAL"),
  product("test-prod-rose-toner", "TEST Rose Water Toner", skincare, 229, 4, "gyami-gold-kesar-card.png", "PENDING_APPROVAL"),
  product("test-prod-body-lotion", "TEST Cocoa Body Lotion", bodyCare, 349, 0, "gyami-vitamin-c-card.png", "REJECTED"),
];
const rejected = products[8];
if (rejected) rejected.rejectionReason = "TEST: label photo is blurry.";

const customers: Row[] = [
  ["Priya Sharma", "priya.test@example.com", "9000000001", 3],
  ["Rahul Mehta", "rahul.test@example.com", "9000000002", 1],
  ["Ananya Kulkarni", "ananya.test@example.com", "9000000003", 2],
  ["Vikram Patil", "vikram.test@example.com", "9000000004", 0],
  ["Sneha Rao", "sneha.test@example.com", "9000000005", 1],
].map(([name, email, mobile, orders], index) => ({
  id: `test-cust-${index + 1}`, name: `${String(name)} (TEST)`, email, mobile, status: "ACTIVE", orders, createdAt: day(60 - index * 7),
}));

const orderRow = (
  number: string, offset: number, status: string, method: string, total: number, items: number, shipment?: Row,
): Row => ({
  id: number, orderNumber: number, status, paymentMethod: method, payableTotal: String(total), placedAt: day(offset),
  deliveryAddressSnapshot: { recipientName: "Priya Sharma (TEST)", mobile: "9000000001", line1: "12 Test Street", city: "Pune", state: "Maharashtra", pincode: "411001" },
  vendorOrders: [{ id: `${number}-A`, vendorOrderNumber: `${number}-A`, status, orderTotal: String(total), vendor: { businessName: "GYAMI Global" }, items: Array.from({ length: items }, (_, i) => ({ id: `${number}-${i}`, productName: String(products[i]?.name), quantity: 1, lineTotal: String(products[i]?.price), status })), shipment }],
});
const orders: Row[] = [
  orderRow("TEST-ORD-1006", 0, "CONFIRMED", "PREPAID", 398, 2),
  orderRow("TEST-ORD-1005", 2, "PROCESSING", "COD", 637, 2),
  orderRow("TEST-ORD-1004", 5, "SHIPPED", "PREPAID", 549, 1, { status: "IN_TRANSIT", awb: "TESTAWB1004" }),
  orderRow("TEST-ORD-1003", 10, "RETURN_REQUESTED", "PREPAID", 239, 1, { status: "DELIVERED", awb: "TESTAWB1003" }),
  orderRow("TEST-ORD-1002", 19, "CANCELLED", "COD", 277, 1),
  orderRow("TEST-ORD-1001", 32, "DELIVERED", "PREPAID", 547, 2, { status: "DELIVERED", awb: "TESTAWB1001" }),
];

const payments: Row[] = [
  { id: "test-pay-1", masterOrder: { orderNumber: "TEST-ORD-1004" }, providerOrderId: "order_TEST1004", method: "PREPAID", amount: "549", status: "PAID", createdAt: day(5) },
  { id: "test-pay-2", masterOrder: { orderNumber: "TEST-ORD-1003" }, providerOrderId: "order_TEST1003", method: "PREPAID", amount: "239", status: "PAID", createdAt: day(10) },
  { id: "test-pay-3", masterOrder: { orderNumber: "TEST-ORD-1001" }, providerOrderId: "order_TEST1001", method: "PREPAID", amount: "547", status: "PAID", createdAt: day(32) },
  { id: "test-pay-4", masterOrder: { orderNumber: "TEST-ORD-1005" }, providerOrderId: "—", method: "COD", amount: "637", status: "COD_PENDING", createdAt: day(2) },
];
const shipments: Row[] = [
  { id: "test-ship-1004", vendorOrder: { masterOrder: { orderNumber: "TEST-ORD-1004" } }, provider: "TEST Courier", awb: "TESTAWB1004", status: "IN_TRANSIT", estimatedDelivery: day(-2), createdAt: day(4) },
  { id: "test-ship-1003", vendorOrder: { masterOrder: { orderNumber: "TEST-ORD-1003" } }, provider: "TEST Courier", awb: "TESTAWB1003", status: "DELIVERED", estimatedDelivery: day(7), createdAt: day(9) },
  { id: "test-ship-1001", vendorOrder: { masterOrder: { orderNumber: "TEST-ORD-1001" } }, provider: "TEST Courier", awb: "TESTAWB1001", status: "DELIVERED", estimatedDelivery: day(29), createdAt: day(31) },
];
const refunds: Row[] = [
  { id: "test-ref-1", masterOrder: { orderNumber: "TEST-ORD-1003" }, method: "ORIGINAL_PAYMENT", amount: "199", reason: "TEST: damaged packaging", status: "PENDING", createdAt: day(6) },
  { id: "test-ref-2", masterOrder: { orderNumber: "TEST-ORD-1002" }, method: "BANK_TRANSFER", amount: "277", reason: "TEST: cancelled COD order", status: "COMPLETED", createdAt: day(18) },
];
const returns: Row[] = [
  { id: "test-ret-1", orderItem: { productName: "Charcoal Facewash", vendorOrder: { vendorOrderNumber: "TEST-ORD-1003-A" } }, reason: "TEST: packaging was damaged", resolution: "REFUND", status: "PICKUP_SCHEDULED", requestedAt: day(6) },
  { id: "test-ret-2", orderItem: { productName: "Vitamin C Facewash", vendorOrder: { vendorOrderNumber: "TEST-ORD-1001-A" } }, reason: "TEST: wrong item received", resolution: "REPLACEMENT", status: "REQUESTED", requestedAt: day(1) },
];
const replacements: Row[] = [
  { id: "test-rep-1", orderItem: { productName: "Vitamin C Facewash", vendorOrder: { masterOrder: { orderNumber: "TEST-ORD-1001" } } }, reason: "TEST: wrong item received", status: "REQUESTED", trackingReference: "—", createdAt: day(1) },
];
const reviews: Row[] = [
  { id: "test-rev-1", product: { name: "Vitamin C Facewash" }, customer: { firstName: "Priya", lastName: "Sharma (TEST)" }, rating: 5, comment: "[Test review] Foams well and leaves skin fresh.", status: "PUBLISHED", createdAt: day(16) },
  { id: "test-rev-2", product: { name: "Haldi Chandan Facewash" }, customer: { firstName: "Rahul", lastName: "Mehta (TEST)" }, rating: 4, comment: "[Test review] Nice fragrance, slightly drying.", status: "PUBLISHED", createdAt: day(12) },
  { id: "test-rev-3", product: { name: "Charcoal Facewash" }, customer: { firstName: "Ananya", lastName: "Kulkarni (TEST)" }, rating: 2, comment: "[Test review] Smell is too strong for me.", status: "PENDING_MODERATION", createdAt: day(9) },
];
const complaints: Row[] = [
  {
    id: "test-cmp-1", referenceNumber: "CMP-TEST-001", category: "DELIVERY", subject: "TEST: Late delivery", status: "IN_REVIEW", createdAt: day(3),
    description: "This is a test complaint. My order has not arrived yet.",
    messages: [{ id: "test-cmp-1-m1", authorRole: "SUPPORT", message: "Test reply: we have contacted the courier.", createdAt: day(3) }],
  },
  {
    id: "test-cmp-2", referenceNumber: "CMP-TEST-002", category: "QUALITY", subject: "TEST: Wrong fragrance", status: "RESOLVED", createdAt: day(27),
    description: "This is a test complaint about fragrance.", messages: [],
  },
];
const notifications: Row[] = [
  { id: "test-ntf-1", user: { customerProfile: { firstName: "Priya", lastName: "(TEST)" } }, channel: "WHATSAPP", templateKey: "order_shipped", status: "SENT", providerReference: "TEST-REF-1", failureReason: null, sentAt: day(4), createdAt: day(4) },
  { id: "test-ntf-2", user: { customerProfile: { firstName: "Rahul", lastName: "(TEST)" } }, channel: "WHATSAPP", templateKey: "return_status_update", status: "FAILED", providerReference: null, failureReason: "TEST: number not on WhatsApp", sentAt: null, createdAt: day(6) },
];
const auditLogs: Row[] = [
  { id: "test-aud-1", action: "PRODUCT_APPROVED", entityType: "Product", entityId: "prod-vitamin-c-facewash", createdAt: day(28) },
  { id: "test-aud-2", action: "CATEGORY_UPDATED", entityType: "Category", entityId: "cat-skincare", createdAt: day(20) },
];
const heroSlides: Row[] = [
  { id: "test-hero-1", eyebrow: "DEEP-CLEANSING RITUAL", title: "A clean reset for busy, urban skin.", description: "Activated charcoal, neem and aloe vera.", ctaLabel: "Explore Charcoal", ctaHref: "/products/charcoal-facewash", imageUrl: `${MEDIA}/gyami-charcoal-hero-poster.jpg`, imageAlt: "Charcoal facewash", isActive: true, sortOrder: 1 },
];
const integrationSettings: Row[] = ["RAZORPAY", "SHIPROCKET", "INTERAKT", "MSG91", "BREVO"].map((provider) => ({
  key: `${provider}_API_KEY`, provider, label: `${provider[0]}${provider.slice(1).toLowerCase()} API key`, secret: true, required: true,
  configured: false, source: "NONE", maskedValue: null, updatedAt: null,
}));

function page(rows: Row[], path: string) {
  const query = new URLSearchParams(path.split("?")[1] ?? "");
  const pageNumber = Math.max(1, Number(query.get("page") ?? 1));
  const limit = Math.max(1, Number(query.get("limit") ?? 20));
  return {
    data: rows.slice((pageNumber - 1) * limit, pageNumber * limit),
    meta: { page: pageNumber, limit, total: rows.length, totalPages: Math.max(1, Math.ceil(rows.length / limit)) },
  };
}

function find(rows: Row[], id: string | undefined): Row {
  const row = rows.find((candidate) => candidate.id === id);
  if (!row) throw new Error("Demo record not found.");
  return row;
}

const sum = (rows: Row[], field: string) =>
  rows.reduce((total, row) => total + Number(row[field] ?? 0), 0);

const DEMO_EMAIL_CODE = "123456";
let pendingDemoEmail = "";

/** Answers an admin API request from the in-memory TEST data. */
export function mockAdminRequest(path: string, method: string, body: unknown): unknown {
  const route = path.split("?")[0] ?? path;
  const parts = route.split("/").filter(Boolean);
  const input = (body ?? {}) as Row;

  if (route === "/auth/login") {
    const id = (typeof input.emailOrMobile === "string" ? input.emailOrMobile : "").trim().toLowerCase();
    if (id !== DEMO_ADMIN_CREDENTIALS.email || input.password !== DEMO_ADMIN_CREDENTIALS.password)
      throw new Error(`Demo mode: sign in with ${DEMO_ADMIN_CREDENTIALS.email} and the password shown.`);
    return { accessToken: "demo-admin-access", refreshToken: "demo-admin-refresh", user: { id: "demo-admin", email: DEMO_ADMIN_CREDENTIALS.email, role: "ADMIN" } };
  }
  if (route === "/auth/admin/forgot-password")
    return {
      message: "If this email belongs to an administrator, a reset link has been sent.",
      ...(typeof input.email === "string" && input.email.trim().toLowerCase() === DEMO_ADMIN_CREDENTIALS.email
        ? { developmentResetUrl: "/reset-password?token=demo" }
        : {}),
    };
  if (route === "/auth/reset-password") {
    DEMO_ADMIN_CREDENTIALS.password = String(input.password);
    return {};
  }
  if (route === "/auth/admin/change-password" || route === "/auth/admin/email-change") {
    if (input.currentPassword !== DEMO_ADMIN_CREDENTIALS.password) throw new Error("Current password is incorrect");
    if (route === "/auth/admin/change-password") {
      DEMO_ADMIN_CREDENTIALS.password = String(input.newPassword);
      return { message: "Password changed. Please sign in again." };
    }
    pendingDemoEmail = String(input.newEmail).trim().toLowerCase();
    return { message: `We sent a 6-digit code to ${pendingDemoEmail}.`, developmentCode: DEMO_EMAIL_CODE };
  }
  if (route === "/auth/admin/email-change/confirm") {
    if (input.code !== DEMO_EMAIL_CODE) throw new Error("Verification code is invalid or expired");
    DEMO_ADMIN_CREDENTIALS.email = pendingDemoEmail;
    return { message: "Email changed. Use it the next time you sign in.", email: pendingDemoEmail };
  }
  if (route === "/auth/logout" || route === "/auth/refresh") return {};

  if (method === "GET") {
    switch (route) {
      case "/admin/dashboard":
        return {
          customers: customers.length, products: products.length,
          pendingProducts: products.filter((row) => row.status === "PENDING_APPROVAL").length,
          orders: orders.length, sales: sum(orders, "payableTotal"), revenue: sum(payments.filter((row) => row.status === "PAID"), "amount"),
          refunds: sum(refunds, "amount"), complaints: complaints.length, reviews: reviews.length,
          inventory: products.reduce((total, row) => total + Number((row.inventory as Row).quantity), 0),
          failedProviderEvents: 0, processingProviderEvents: 0,
        };
      case "/admin/reports":
        return {
          sales: { _sum: { payableTotal: sum(orders, "payableTotal") }, _count: orders.length },
          refunds: { _sum: { amount: sum(refunds, "amount") }, _count: refunds.length },
        };
      case "/admin/products": return page(products, path);
      case "/admin/categories": return categories;
      case "/admin/home-hero-slides": return heroSlides;
      case "/admin/orders": return page(orders, path);
      case "/admin/customers": return page(customers, path);
      case "/admin/payments": return page(payments, path);
      case "/admin/shipments": return page(shipments, path);
      case "/admin/replacements": return page(replacements, path);
      case "/admin/notifications": return page(notifications, path);
      case "/admin/provider-events": return page([], path);
      case "/admin/audit-logs": return page(auditLogs, path);
      case "/admin/refunds": return refunds;
      case "/admin/returns": return returns;
      case "/admin/reviews": return reviews;
      case "/complaints/admin/all": return complaints;
      case "/admin/integration-settings": return integrationSettings;
    }
    if (parts[0] === "admin" && parts[1] === "orders" && parts[2]) return find(orders, parts[2]);
    throw new Error("This page is not available in demo mode.");
  }

  // Changes are applied to the in-memory TEST data only.
  if (parts[0] === "shipments" && parts[2] === "vendor-orders") return bookCourier(parts[3] ?? "");
  if (parts[1] === "vendor-orders" && parts[3] === "status") return fulfil(parts[2] ?? "", input);
  if (route === "/admin/products" && method === "POST") return saveProduct(undefined, input);
  if (parts[1] === "products" && parts[2] && method === "PATCH") return saveProduct(find(products, parts[2]), input);
  if (parts[1] === "products" && parts[3] === "images" && body instanceof FormData) {
    const row = find(products, parts[2]);
    const files = body.getAll("images").filter((file): file is File => file instanceof File);
    const existing = (row.images as Array<{ id: string; url: string }>) ?? [];
    const layoutField = body.get("layout");
    const layout = typeof layoutField === "string" ? (JSON.parse(layoutField) as string[]) : files.map((_, index) => `new:${index}`);
    row.images = layout.map((entry, sortOrder) => {
      const [kind, value = ""] = entry.split(":");
      const kept = kind === "keep" ? existing.find((image) => image.id === value) : undefined;
      const url = kept ? kept.url : URL.createObjectURL(files[Number(value)] as File);
      return { id: kept?.id ?? `demo-img-${Date.now()}-${sortOrder}`, url, sortOrder };
    });
    return row;
  }
  if (parts[1] === "products" && parts[3] === "publish") return Object.assign(find(products, parts[2]), { status: "APPROVED", approvedAt: new Date().toISOString(), rejectionReason: undefined });
  if (parts[1] === "products" && parts[3] === "unpublish") return Object.assign(find(products, parts[2]), { status: "ARCHIVED" });
  if (parts[1] === "products" && parts[3] === "approve") Object.assign(find(products, parts[2]), { status: "APPROVED", rejectionReason: undefined });
  else if (parts[1] === "products" && parts[3] === "reject") Object.assign(find(products, parts[2]), { status: "REJECTED", rejectionReason: input.reason });
  else if (parts[1] === "reviews" && parts[3] === "moderate") find(reviews, parts[2]).status = input.status;
  else if (parts[1] === "returns" && parts[3] === "status") find(returns, parts[2]).status = input.status;
  else if (parts[1] === "refunds" && parts[3]) find(refunds, parts[2]).status = parts[3] === "process" ? "PROCESSING" : "COMPLETED";
  else if (parts[0] === "complaints" && parts[2] === "status") find(complaints, parts[1]).status = input.status;
  else if (parts[0] === "complaints" && parts[2] === "staff-messages")
    (find(complaints, parts[1]).messages as Row[]).push({ id: `demo-${Date.now()}`, authorRole: "SUPPORT", message: input.message, createdAt: new Date().toISOString() });
  else if (route === "/admin/categories" && method === "POST") {
    const created = { id: `demo-cat-${Date.now()}`, slug: (typeof input.name === "string" ? input.name : "").toLowerCase().replace(/\W+/g, "-"), imageUrl: null, isActive: true, ...input };
    categories.push(created);
    return created;
  } else if (parts[1] === "categories" && parts[2] && method === "PATCH") return Object.assign(find(categories, parts[2]), input);
  else if (parts[1] === "home-hero-slides" && parts[2] && method === "PATCH") return Object.assign(find(heroSlides, parts[2]), input);
  else if (route === "/admin/integration-settings") return integrationSettings;
  else if (body instanceof FormData || method === "DELETE") throw new Error("Uploads and deletions are turned off in demo mode.");
  return {};
}

/** Demo stand-in for POST /admin/products and PATCH /admin/products/:id. */
function saveProduct(existing: Row | undefined, input: Row): Row {
  const category = categories.find((row) => row.id === input.categoryId) ?? (existing?.category as Row | undefined);
  const { stock, price, mrp, ...details } = input;
  const row: Row = existing ?? {
    id: `demo-prod-${Date.now()}`, status: "DRAFT", createdAt: new Date().toISOString(), images: [], inventory: { quantity: 0, reserved: 0 },
  };
  Object.assign(row, details, {
    price: typeof price === "number" ? String(price) : row.price,
    mrp: typeof mrp === "number" ? String(mrp) : row.mrp,
    category: { id: category?.id, name: category?.name ?? "Uncategorised" },
  });
  if (typeof stock === "number") row.inventory = { ...(row.inventory as Row), quantity: stock };
  if (!existing) products.unshift(row);
  return row;
}

/** Demo stand-in for PATCH /admin/vendor-orders/:id/status. */
function bookCourier(id: string): Row {
  const vendorOrder = orders.flatMap((row) => row.vendorOrders as Row[]).find((row) => row.id === id);
  if (!vendorOrder) throw new Error("Order not found");
  const shipment = { id: `demo-ship-${id}`, provider: "SHIPROCKET", awb: `TESTAWB-${id}`, status: "READY_TO_SHIP", createdAt: new Date().toISOString() };
  if (!vendorOrder.shipment) {
    vendorOrder.shipment = shipment;
    shipments.unshift(shipment);
  }
  return { ...(vendorOrder.shipment as Row), pickupRequested: true };
}

function fulfil(id: string, input: Row): Row {
  const order = orders.find((row) => (row.vendorOrders as Row[]).some((vendorOrder) => vendorOrder.id === id));
  const vendorOrder = (order?.vendorOrders as Row[] | undefined)?.find((row) => row.id === id);
  if (!order || !vendorOrder) throw new Error("Order not found");
  const status = String(input.status);
  if (status === "SHIPPED") {
    if (typeof input.awb !== "string" || !input.awb.trim()) throw new Error("Enter the courier tracking number to mark the order shipped");
    vendorOrder.shipment = { id: `demo-ship-${id}`, provider: input.courier ?? "MANUAL", awb: input.awb, trackingUrl: input.trackingUrl, status: "IN_TRANSIT", createdAt: new Date().toISOString() };
    const booked = shipments.findIndex((row) => row.id === `demo-ship-${id}`);
    if (booked >= 0) shipments.splice(booked, 1);
    shipments.unshift(vendorOrder.shipment as Row);
  } else if (status === "DELIVERED" && vendorOrder.shipment) (vendorOrder.shipment as Row).status = "DELIVERED";
  vendorOrder.status = status;
  order.status = status;
  return vendorOrder;
}
