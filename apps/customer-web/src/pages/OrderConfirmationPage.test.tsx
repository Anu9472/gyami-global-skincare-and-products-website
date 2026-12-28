import { act, fireEvent, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { MasterOrder } from '../api/types';
import { currentOrderStep, deliveryEstimate } from '../features/orders/progress';
import { OrderConfirmationPage } from './OrderConfirmationPage';

const inr = (amount: number) => ({ amount, currency: 'INR' as const });
const order = {
  masterOrderId: 'o1', masterOrderNumber: 'VWN-1', placedAt: '2026-12-28T04:12:00Z', paymentMethod: 'COD', paymentStatus: 'COD_PENDING', status: 'CONFIRMED',
  productSubtotal: inr(730), totalShipping: inr(49), payableTotal: inr(779),
  deliveryAddress: { id: 'a', label: 'Home', recipientName: 'Asha', mobile: '', line1: '1 Road', city: 'Akola', state: 'Maharashtra', pincode: '444001', isDefault: true },
  vendorOrders: [{
    id: 'v1', vendorOrderNumber: 'VWN-1-A', status: 'CONFIRMED', productSubtotal: inr(730), shipping: inr(49), orderTotal: inr(779),
    items: [{ id: 'i1', productId: 'p', productName: 'Vitamin C Facewash', productSlug: 'vitamin-c', imageUrl: '/a.png', weight: '100 g', quantity: 2, unitPrice: inr(365), lineTotal: inr(730), status: 'CONFIRMED', actions: {} }],
  }],
} as unknown as MasterOrder;

vi.mock('../features/orders/hooks', () => ({ useOrder: () => ({ data: order }) }));

const splash = () => document.querySelector('.order-splash');
const createRouter = (path: string) => createMemoryRouter([
  { path: '/checkout', element: <p>Checkout</p> },
  { path: '/order-confirmation/:orderId', element: <OrderConfirmationPage /> },
], { initialEntries: [path] });

beforeEach(() => { vi.useFakeTimers(); window.scrollTo = vi.fn(); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

async function placeOrder() {
  const router = createRouter('/checkout');
  render(<RouterProvider router={router} />);
  await act(() => router.navigate('/order-confirmation/o1', { replace: true, state: { confirmation: order } }));
}

it('plays the splash after checkout, then clears it away', async () => {
  await placeOrder();
  expect(splash()).toBeInTheDocument();
  expect(window.scrollTo).toHaveBeenCalled();
  act(() => { vi.advanceTimersByTime(1500); });
  act(() => { vi.advanceTimersByTime(600); });
  expect(splash()).not.toBeInTheDocument();
});

it('lets the shopper skip the splash with a tap', async () => {
  await placeOrder();
  fireEvent.click(splash()!);
  act(() => { vi.advanceTimersByTime(600); });
  expect(splash()).not.toBeInTheDocument();
});

it('skips the splash for reduced motion', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  await placeOrder();
  expect(splash()).not.toBeInTheDocument();
  expect(window.scrollTo).toHaveBeenCalled();
});

it('shows the order without the splash when the page is opened again', () => {
  render(<RouterProvider router={createRouter('/order-confirmation/o1')} />);
  expect(splash()).not.toBeInTheDocument();
  expect(screen.getByText('#VWN-1')).toBeInTheDocument();
  expect(screen.getByText('Vitamin C Facewash')).toBeInTheDocument();
  expect(screen.getByText(/3–8 business days after dispatch/)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'View order details' })).toHaveAttribute('href', '/orders/o1');
  expect(screen.getByRole('link', { name: 'Continue shopping' })).toHaveAttribute('href', '/products');
});

it('follows the slowest shipment and ignores cancelled ones', () => {
  expect(currentOrderStep([{ status: 'SHIPPED' }, { status: 'PACKED' }])).toBe(1);
  expect(currentOrderStep([{ status: 'CANCELLED' }, { status: 'SHIPPED' }])).toBe(2);
  expect(currentOrderStep([{ status: 'CANCELLED' }])).toBeNull();
});

it('formats dates and plain-text estimates', () => {
  expect(deliveryEstimate({ estimatedDelivery: '2027-01-03T00:00:00Z' })).toMatch(/Expected by .*3 Jan/);
  expect(deliveryEstimate({ estimatedDelivery: '3-5 business days' })).toBe('Expected in 3-5 business days');
  expect(deliveryEstimate({})).toBeNull();
});
