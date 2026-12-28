import type { OrderStatus, VendorOrder } from '../../api/types';

export const orderSteps = ['Order placed', 'Packed', 'Shipped', 'Delivered'] as const;

const stepByStatus: Partial<Record<OrderStatus, number>> = {
  PENDING: 0,
  CONFIRMED: 0,
  PROCESSING: 0,
  PACKED: 1,
  SHIPPED: 2,
  DELIVERED: 3,
};

/** Last completed step of the slowest shipment, or null when none is on its way (cancelled, returned). */
export function currentOrderStep(vendorOrders: Pick<VendorOrder, 'status'>[]): number | null {
  const steps = vendorOrders.flatMap(({ status }) => stepByStatus[status] ?? []);
  return steps.length ? Math.min(...steps) : null;
}

/** The estimate for a shipment: the API sends a date once a courier is booked, other sources send plain text. */
export function deliveryEstimate(vendorOrder: Pick<VendorOrder, 'estimatedDelivery' | 'shipment'>): string | null {
  const value = vendorOrder.shipment?.estimatedDelivery ?? vendorOrder.estimatedDelivery;
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}/.test(value)) return `Expected in ${value}`;
  return `Expected by ${new Date(value).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}`;
}
