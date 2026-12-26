/**
 * Trial orders are pretend orders that prisma/trial-data.ts adds so the client
 * can try the admin panel. They must never reach Shiprocket or Razorpay,
 * because both would spend real money.
 */
export const TRIAL_ORDER_PREFIX = "TRIAL-";

export function isTrialOrder(orderNumber: string): boolean {
  return orderNumber.startsWith(TRIAL_ORDER_PREFIX);
}
