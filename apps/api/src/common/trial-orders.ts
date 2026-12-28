import type { Prisma } from "@prisma/client";

/**
 * Trial orders are pretend orders that prisma/trial-data.ts adds so the client
 * can try the admin panel. They must never reach Shiprocket or Razorpay,
 * because both would spend real money.
 */
export const TRIAL_ORDER_PREFIX = "TRIAL-";

export function isTrialOrder(orderNumber: string): boolean {
  return orderNumber.startsWith(TRIAL_ORDER_PREFIX);
}

/** Trial customers' emails. Nobody can sign in with them or receive mail there. */
export const TRIAL_EMAIL = { startsWith: "trial-", endsWith: "@gyami.invalid" };

/** Leaves trial reviews out of the shop, even after someone publishes one. */
export const NOT_TRIAL_REVIEW = {
  orderItem: { vendorOrder: { NOT: { vendorOrderNumber: { startsWith: TRIAL_ORDER_PREFIX } } } },
} satisfies Prisma.ReviewWhereInput;
