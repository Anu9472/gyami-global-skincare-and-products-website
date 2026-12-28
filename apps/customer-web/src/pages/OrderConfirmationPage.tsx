import { Check, MapPin, ReceiptText, Truck } from 'lucide-react';
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { Link, NavigationType, useLocation, useNavigationType, useParams } from 'react-router-dom';
import { getErrorMessage } from '../api/errors';
import { OrderPlacedSplash, OrderTick, PetalFall } from '../components/order/OrderPlacedSplash';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/AsyncState';
import { formatMoney } from '../components/ui/format';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useOrder } from '../features/orders/hooks';
import { currentOrderStep, deliveryEstimate, orderSteps } from '../features/orders/progress';

const prefersReducedMotion = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** True only when checkout has just sent the shopper here, not on a refresh or when they come back. */
function useArrivedFromCheckout() {
  const navigationType = useNavigationType();
  const state = useLocation().state as { confirmation?: unknown } | null;
  return useState(() => navigationType === NavigationType.Replace && Boolean(state?.confirmation))[0];
}

export function OrderConfirmationPage() {
  const { orderId = '' } = useParams();
  const order = useOrder(orderId);
  const arrivedFromCheckout = useArrivedFromCheckout();
  const [celebrate] = useState(() => arrivedFromCheckout && !prefersReducedMotion());
  const [splash, setSplash] = useState<'playing' | 'leaving' | 'done'>(celebrate ? 'playing' : 'done');
  const headerRef = useRef<HTMLElement>(null);
  const reveal = useCallback(() => setSplash('leaving'), []);
  const finish = useCallback(() => setSplash('done'), []);

  // Checkout is a long page, so without this the shopper lands part-way down.
  useLayoutEffect(() => {
    if (arrivedFromCheckout) window.scrollTo({ top: 0, behavior: 'instant' });
  }, [arrivedFromCheckout]);

  if (order.isLoading) return <div className="page shell"><LoadingState label="Confirming your order" /></div>;
  if (order.isError) return <div className="page shell"><ErrorState message={getErrorMessage(order.error)} onRetry={() => void order.refetch()} /></div>;
  if (!order.data) return <div className="page shell"><EmptyState title="Order confirmation unavailable" message="Open the order from My Orders and try again." action={<Link className="button button--primary" to="/orders">My orders</Link>} /></div>;

  const value = order.data;
  const paymentMessage = value.paymentMethod === 'COD'
    ? 'Cash on delivery selected. Pay when your order arrives.'
    : value.paymentStatus === 'PAID'
      ? 'Your online payment has been securely verified.'
      : 'Your order is saved while payment verification completes.';
  const address = value.deliveryAddress;
  const step = currentOrderStep(value.vendorOrders);

  return <div className={`page shell confirmation-page${celebrate ? ' is-fresh' : ''}${splash === 'playing' ? ' is-waiting' : ''}${splash !== 'done' ? ' is-under-splash' : ''}`}>
    {splash !== 'done' && <OrderPlacedSplash headerRef={headerRef} onReveal={reveal} onDone={finish} />}

    <section className="confirmation-card" aria-labelledby="confirmation-title">
      <header className="confirmation-success" ref={headerRef}>
        {celebrate && splash !== 'playing' && <PetalFall />}
        <OrderTick />
        <h1 id="confirmation-title">Thank you! Your order is confirmed.</h1>
        <p className="confirmation-reference"><ReceiptText aria-hidden="true" /> <span>Master order <strong>#{value.masterOrderNumber}</strong></span></p>
        <p className="confirmation-message">{paymentMessage}</p>
      </header>
      <dl className="confirmation-summary">
        <div><dt>Placed on</dt><dd>{new Date(value.placedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</dd></div>
        <div><dt>Order total</dt><dd>{formatMoney(value.payableTotal)}</dd></div>
        <div><dt>Payment</dt><dd><StatusBadge status={value.paymentStatus} /></dd></div>
      </dl>
    </section>

    {step !== null && <section className="confirmation-panel confirmation-progress" aria-labelledby="progress-title">
      <div className="confirmation-heading"><h2 id="progress-title">What happens next</h2><Link to={`/orders/${value.masterOrderId}/tracking`}>Track order</Link></div>
      <ol>{orderSteps.map((label, index) => <li key={label} className={index <= step ? 'is-done' : index === step + 1 ? 'is-next' : undefined} aria-current={index === step ? 'step' : undefined}>
        <span aria-hidden="true">{index <= step && <Check />}</span>{label}
      </li>)}</ol>
    </section>}

    <div className="confirmation-columns">
      <section className="confirmation-shipments" aria-labelledby="sub-orders-title">
        <div className="confirmation-heading"><h2 id="sub-orders-title">Your {value.vendorOrders.length === 1 ? 'shipment' : `${value.vendorOrders.length} shipments`}</h2></div>
        {value.vendorOrders.map((vendorOrder) => {
          const itemCount = vendorOrder.items.reduce((total, item) => total + item.quantity, 0);
          return <article className="confirmation-panel" key={vendorOrder.id}>
            <header><small>Order #{vendorOrder.vendorOrderNumber ?? vendorOrder.id}</small><StatusBadge status={vendorOrder.status} /></header>
            <ul>{vendorOrder.items.map((item) => <li key={item.id}>
              {item.imageUrl ? <img src={item.imageUrl} alt="" width={60} height={60} decoding="async" /> : <span className="line-image-empty" aria-hidden="true">No image</span>}
              <div><Link to={`/products/${item.productSlug}`}>{item.productName}</Link><small>{item.weight} · Qty {item.quantity}</small></div>
              <strong>{formatMoney(item.lineTotal)}</strong>
            </li>)}</ul>
            {!['CANCELLED', 'DELIVERED'].includes(vendorOrder.status) && <p className="confirmation-estimate"><Truck aria-hidden="true" /><span>{deliveryEstimate(vendorOrder) ?? <>Usually delivered 3–8 business days after dispatch. <Link to="/shipping-returns">Shipping details</Link></>}</span></p>}
            {vendorOrder.shipment && <p className="confirmation-estimate"><span>{vendorOrder.shipment.statusLabel}{vendorOrder.shipment.awb ? ` · AWB ${vendorOrder.shipment.awb}` : ''}</span></p>}
            <footer><span>{itemCount} item{itemCount === 1 ? '' : 's'} with delivery</span><strong>{formatMoney(vendorOrder.orderTotal)}</strong></footer>
          </article>;
        })}
      </section>

      <aside>
        <section className="confirmation-panel confirmation-delivery" aria-labelledby="delivery-title">
          <h2 id="delivery-title"><MapPin aria-hidden="true" /> Delivering to</h2>
          <strong>{address.recipientName}</strong>
          <p>{address.line1}{address.line2 ? `, ${address.line2}` : ''}, {address.city}, {address.state} — {address.pincode}</p>
        </section>
        <section className="confirmation-panel confirmation-bill" aria-labelledby="bill-title">
          <h2 id="bill-title">Price details</h2>
          <dl>
            <div><dt>Products</dt><dd>{formatMoney(value.productSubtotal)}</dd></div>
            <div><dt>Delivery</dt><dd>{value.totalShipping.amount === 0 ? 'Free' : formatMoney(value.totalShipping)}</dd></div>
            <div><dt>{value.paymentStatus === 'COD_PENDING' ? 'Pay on delivery' : 'Order total'}</dt><dd>{formatMoney(value.payableTotal)}</dd></div>
          </dl>
        </section>
        <div className="confirmation-actions"><Link className="button button--primary" to={`/orders/${value.masterOrderId}`}>View order details</Link><Link className="button button--secondary" to="/products">Continue shopping</Link></div>
      </aside>
    </div>
  </div>;
}
