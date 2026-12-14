/**
 * TEST DATA ONLY.
 *
 * Dummy catalogue, reviews, orders, complaints and notifications used to
 * exercise the storefront while the marketplace API is not connected. Every
 * record is labelled "TEST" so it can never be mistaken for a real product,
 * customer review or order. Turn it off by building with
 * VITE_DEMO_DATA=false.
 */
import type {
  Address,
  Category,
  Complaint,
  CustomerNotification,
  MasterOrder,
  Money,
  OrderItem,
  Product,
  PublicReview,
  Shipment,
  VendorSummary,
} from './types';

const money = (amount: number): Money => ({ amount, currency: 'INR' });

export const DEMO_LABEL = 'TEST';

// The storefront sells only GYAMI Global products, so every test product uses
// the same official seller as the real catalogue.
const gyamiVendor: VendorSummary = { id: 'gyami-global', name: 'GYAMI Global Private Limited', location: 'Maharashtra, India', rating: 0, productCount: 6 };

export const demoCategories: Category[] = [
  { id: 'cat-test-body-care', name: 'TEST Body Care', slug: 'test-body-care', description: 'Dummy body-care products for testing', imageUrl: '/media/gyami-haldi-card.png' },
];

const testDetails = {
  productType: 'VALUE_ADDED' as const,
  gstInclusive: true as const,
  verified: false,
  featured: false,
  bestSeller: false,
};

const note = 'This is dummy test data for checking the website. It is not a real product and cannot be delivered.';

export const demoProducts: Product[] = [
  {
    ...testDetails, id: 'test-prod-aloe-gel', slug: 'test-aloe-vera-gel', name: 'TEST Aloe Vera Gel',
    categoryId: 'cat-skincare', categoryName: 'Skincare', vendor: gyamiVendor,
    price: money(149), mrp: money(199), weight: '150 ml', images: ['/media/gyami-charcoal-card.png'],
    stockStatus: 'IN_STOCK', availableQuantity: 120, rating: 0, reviewCount: 0, bestSeller: true,
    description: `A soothing everyday aloe gel. ${note}`,
    ingredients: ['Aloe Barbadensis Leaf Juice', 'Glycerin', 'Carbomer'], specifications: { 'Test data': 'Yes', 'Net volume': '150 ml' },
  },
  {
    ...testDetails, id: 'test-prod-rose-toner', slug: 'test-rose-water-toner', name: 'TEST Rose Water Toner',
    categoryId: 'cat-skincare', categoryName: 'Skincare', vendor: gyamiVendor,
    price: money(229), mrp: money(299), weight: '200 ml', images: ['/media/gyami-gold-kesar-card.png'],
    stockStatus: 'LOW_STOCK', availableQuantity: 4, rating: 0, reviewCount: 0, featured: true,
    description: `A light rose toner for testing low-stock behaviour. ${note}`,
    ingredients: ['Rosa Damascena Flower Water', 'Glycerin'], specifications: { 'Test data': 'Yes', 'Net volume': '200 ml' },
  },
  {
    ...testDetails, id: 'test-prod-neem-soap', slug: 'test-neem-soap', name: 'TEST Neem Soap Bar',
    categoryId: 'cat-test-body-care', categoryName: 'TEST Body Care', vendor: gyamiVendor,
    price: money(79), mrp: money(99), weight: '125 g', images: ['/media/gyami-haldi-card.png'],
    stockStatus: 'IN_STOCK', availableQuantity: 500, rating: 0, reviewCount: 0,
    description: `A neem soap bar used to test low-priced items. ${note}`,
    ingredients: ['Neem Oil', 'Coconut Oil', 'Sodium Hydroxide'], specifications: { 'Test data': 'Yes', 'Net weight': '125 g' },
  },
  {
    ...testDetails, id: 'test-prod-body-lotion', slug: 'test-cocoa-body-lotion', name: 'TEST Cocoa Body Lotion',
    categoryId: 'cat-test-body-care', categoryName: 'TEST Body Care', vendor: gyamiVendor,
    price: money(349), mrp: money(449), weight: '250 ml', images: ['/media/gyami-vitamin-c-card.png'],
    stockStatus: 'OUT_OF_STOCK', availableQuantity: 0, rating: 0, reviewCount: 0,
    description: `A body lotion that is deliberately out of stock for testing. ${note}`,
    ingredients: ['Cocoa Butter', 'Shea Butter', 'Glycerin'], specifications: { 'Test data': 'Yes', 'Net volume': '250 ml' },
  },
  {
    ...testDetails, id: 'test-prod-floor-cleaner', slug: 'test-floor-cleaner', name: 'TEST Floor Cleaner',
    categoryId: 'cat-home-care', categoryName: 'Home Care', vendor: gyamiVendor,
    price: money(189), mrp: money(220), weight: '1 L', images: ['/media/gyami-detergent-liquid-premium.png'],
    stockStatus: 'IN_STOCK', availableQuantity: 80, rating: 0, reviewCount: 0,
    description: `A floor cleaner for testing the Home Care category. ${note}`,
    ingredients: [], specifications: { 'Test data': 'Yes', 'Net volume': '1 litre' },
  },
  {
    ...testDetails, id: 'test-prod-dishwash', slug: 'test-dishwash-gel', name: 'TEST Dishwash Gel',
    categoryId: 'cat-home-care', categoryName: 'Home Care', vendor: gyamiVendor,
    price: money(119), weight: '500 ml', images: ['/media/gyami-detergent-liquid-premium.png'],
    stockStatus: 'IN_STOCK', availableQuantity: 60, rating: 0, reviewCount: 0,
    description: `A dishwash gel with no MRP discount, for testing plain pricing. ${note}`,
    ingredients: [], specifications: { 'Test data': 'Yes', 'Net volume': '500 ml' },
  },
  {
    ...testDetails, id: 'test-prod-family-pack', slug: 'test-home-care-family-pack', name: 'TEST Home Care Family Pack',
    categoryId: 'cat-home-care', categoryName: 'Home Care', vendor: gyamiVendor,
    price: money(1299), mrp: money(1599), weight: '4 × 1 L', images: ['/media/gyami-facewash-trio-combo-premium.png'],
    stockStatus: 'IN_STOCK', availableQuantity: 15, rating: 0, reviewCount: 0, featured: true,
    description: `A higher-priced bundle for testing large cart totals. ${note}`,
    ingredients: [], specifications: { 'Test data': 'Yes', 'Contents': '4 bottles × 1 litre' },
  },
];

const review = (id: string, rating: number, customerName: string, comment: string, submittedAt: string): PublicReview => ({
  id, rating, customerName: `${customerName} (TEST)`, comment: `[Test review] ${comment}`, submittedAt, images: [],
});

export const demoReviews: Record<string, PublicReview[]> = {
  'prod-vitamin-c-facewash': [
    review('test-rev-1', 5, 'Priya S.', 'Foams well and leaves skin feeling fresh.', '2026-11-28T09:15:00.000Z'),
    review('test-rev-2', 4, 'Rahul M.', 'Nice fragrance, slightly drying in winter.', '2026-12-02T14:40:00.000Z'),
  ],
  'prod-charcoal-facewash': [
    review('test-rev-3', 5, 'Ananya K.', 'Good for oily skin in the summer.', '2026-11-20T11:00:00.000Z'),
  ],
  'test-prod-aloe-gel': [
    review('test-rev-4', 4, 'Vikram P.', 'Light and non-sticky.', '2026-11-18T08:30:00.000Z'),
    review('test-rev-5', 3, 'Sneha R.', 'Average, absorbs slowly.', '2026-11-30T17:05:00.000Z'),
  ],
  'test-prod-floor-cleaner': [
    review('test-rev-6', 2, 'Amit D.', 'Smell is too strong for me.', '2026-12-05T10:20:00.000Z'),
  ],
};

export const demoAddress: Address = {
  id: 'address-home', label: 'HOME', recipientName: 'Demo Customer', mobile: '9876543210',
  line1: '221B, MG Road', line2: 'Near Central Library', city: 'Pune', state: 'Maharashtra', pincode: '411001', isDefault: true,
};

interface ItemSpec {
  id: string;
  productId: string;
  productName: string;
  productSlug: string;
  imageUrl: string;
  weight: string;
  quantity: number;
  unitPrice: number;
}

function item(spec: ItemSpec, status: OrderItem['status'], actions: Partial<OrderItem['actions']> = {}, extra: Partial<OrderItem> = {}): OrderItem {
  return {
    ...spec,
    unitPrice: money(spec.unitPrice),
    lineTotal: money(spec.unitPrice * spec.quantity),
    status,
    actions: { canCancel: false, canReturn: false, canReview: false, canRaiseComplaint: true, ...actions },
    ...extra,
  };
}

function shipment(id: string, status: Shipment['status'], statusLabel: string, events: [Shipment['status'], string, string, string][], estimatedDelivery?: string): Shipment {
  return {
    id, provider: 'DEVELOPMENT', carrier: 'TEST Courier', awb: `TESTAWB${id.slice(-4).toUpperCase()}`, status, statusLabel,
    updatedAt: events[events.length - 1]![3], estimatedDelivery,
    events: events.map(([eventStatus, label, location, occurredAt], index) => ({ id: `${id}-ev-${index + 1}`, status: eventStatus, label, location, occurredAt })),
  };
}

const vitaminC = { productId: 'prod-vitamin-c-facewash', productName: 'Vitamin C Facewash', productSlug: 'vitamin-c-facewash', imageUrl: '/media/gyami-vitamin-c-card.png', weight: '100 ml' };
const charcoal = { productId: 'prod-charcoal-facewash', productName: 'Charcoal Facewash', productSlug: 'charcoal-facewash', imageUrl: '/media/gyami-charcoal-card.png', weight: '100 ml' };
const trio = { productId: 'prod-facewash-trio-combo', productName: 'GYAMI Facewash Trio Combo', productSlug: 'facewash-trio-combo', imageUrl: '/media/gyami-facewash-trio-combo-premium.png', weight: '3 × 100 ml' };
const aloe = { productId: 'test-prod-aloe-gel', productName: 'TEST Aloe Vera Gel', productSlug: 'test-aloe-vera-gel', imageUrl: '/media/gyami-charcoal-card.png', weight: '150 ml' };
const floor = { productId: 'test-prod-floor-cleaner', productName: 'TEST Floor Cleaner', productSlug: 'test-floor-cleaner', imageUrl: '/media/gyami-detergent-liquid-premium.png', weight: '1 L' };
const soap = { productId: 'test-prod-neem-soap', productName: 'TEST Neem Soap Bar', productSlug: 'test-neem-soap', imageUrl: '/media/gyami-haldi-card.png', weight: '125 g' };

export function createDemoOrders(): MasterOrder[] {
  const delivered = item({ ...vitaminC, id: 'TEST-ITEM-1001', quantity: 2, unitPrice: 199 }, 'DELIVERED', { canReturn: true, canReview: true });
  const deliveredAloe = item({ ...aloe, id: 'TEST-ITEM-1002', quantity: 1, unitPrice: 149 }, 'DELIVERED', { canReturn: true, canReview: false }, {
    review: { id: 'test-my-review-1', productId: aloe.productId, orderItemId: 'TEST-ITEM-1002', rating: 4, comment: '[Test review] Light and non-sticky.', status: 'PUBLISHED', submittedAt: '2026-11-18T08:30:00.000Z', images: [] },
  });
  const shipped = item({ ...trio, id: 'TEST-ITEM-2001', quantity: 1, unitPrice: 549 }, 'SHIPPED');
  const processing = item({ ...charcoal, id: 'TEST-ITEM-3001', quantity: 1, unitPrice: 199 }, 'PROCESSING', { canCancel: true });
  const processingFloor = item({ ...floor, id: 'TEST-ITEM-3002', quantity: 2, unitPrice: 189 }, 'CONFIRMED', { canCancel: true });
  const cancelled = item({ ...soap, id: 'TEST-ITEM-4001', quantity: 3, unitPrice: 79 }, 'CANCELLED', { cancellationReason: 'Ordered by mistake (test).' });
  const returned = item({ ...charcoal, id: 'TEST-ITEM-5001', quantity: 1, unitPrice: 199 }, 'RETURN_REQUESTED', {}, {
    returnRequest: { id: 'TEST-RET-5001', resolution: 'REFUND', reason: 'Packaging was damaged (test).', status: 'PICKUP_SCHEDULED', requestedAt: '2026-12-08T10:00:00.000Z', refundAmount: money(199), statusMessage: 'Test return: pickup scheduled for 15 Dec.', attachmentNames: ['damaged-box-test.jpg'] },
  });

  const order = (
    number: string, placedAt: string, status: MasterOrder['status'], paymentMethod: MasterOrder['paymentMethod'], paymentStatus: MasterOrder['paymentStatus'],
    vendorOrders: MasterOrder['vendorOrders'],
  ): MasterOrder => {
    const productSubtotal = vendorOrders.reduce((total, vendorOrder) => total + vendorOrder.productSubtotal.amount, 0);
    const totalShipping = vendorOrders.reduce((total, vendorOrder) => total + vendorOrder.shipping.amount, 0);
    return {
      masterOrderId: number, masterOrderNumber: number, placedAt, paymentMethod, paymentStatus, status,
      productSubtotal: money(productSubtotal), totalShipping: money(totalShipping), payableTotal: money(productSubtotal + totalShipping),
      deliveryAddress: demoAddress, vendorOrders,
    };
  };

  const vendorOrder = (id: string, vendor: VendorSummary, status: MasterOrder['status'], items: OrderItem[], shipping: number, extra: Partial<MasterOrder['vendorOrders'][number]> = {}) => {
    const productSubtotal = items.reduce((total, orderItem) => total + orderItem.lineTotal.amount, 0);
    return { id, vendorOrderNumber: id, vendor, status, items, productSubtotal: money(productSubtotal), shipping: money(shipping), orderTotal: money(productSubtotal + shipping), ...extra };
  };

  return [
    order('TEST-ORD-1005', '2026-12-12T09:30:00.000Z', 'PROCESSING', 'COD', 'COD_PENDING', [
      vendorOrder('TEST-ORD-1005-A', gyamiVendor, 'PROCESSING', [processing, processingFloor], 60, { estimatedDelivery: '2026-12-18' }),
    ]),
    order('TEST-ORD-1004', '2026-12-09T15:10:00.000Z', 'SHIPPED', 'PREPAID', 'PAID', [
      vendorOrder('TEST-ORD-1004-A', gyamiVendor, 'SHIPPED', [shipped], 0, {
        estimatedDelivery: '2026-12-16',
        shipment: shipment('test-ship-1004', 'IN_TRANSIT', 'In transit', [
          ['READY_TO_SHIP', 'Packed and ready', 'Pune', '2026-12-10T08:00:00.000Z'],
          ['PICKED_UP', 'Picked up by courier', 'Pune', '2026-12-10T16:30:00.000Z'],
          ['IN_TRANSIT', 'Reached sorting hub', 'Mumbai', '2026-12-12T06:45:00.000Z'],
        ], '2026-12-16'),
      }),
    ]),
    order('TEST-ORD-1003', '2026-12-04T12:00:00.000Z', 'RETURN_REQUESTED', 'PREPAID', 'PAID', [
      vendorOrder('TEST-ORD-1003-A', gyamiVendor, 'RETURN_REQUESTED', [returned], 40, {
        shipment: shipment('test-ship-1003', 'DELIVERED', 'Delivered', [
          ['PICKED_UP', 'Picked up by courier', 'Pune', '2026-12-05T10:00:00.000Z'],
          ['DELIVERED', 'Delivered to customer', 'Pune', '2026-12-07T13:20:00.000Z'],
        ]),
      }),
    ]),
    order('TEST-ORD-1002', '2026-11-25T18:45:00.000Z', 'CANCELLED', 'COD', 'CANCELLED', [
      vendorOrder('TEST-ORD-1002-A', gyamiVendor, 'CANCELLED', [cancelled], 40),
    ]),
    order('TEST-ORD-1001', '2026-11-12T10:05:00.000Z', 'DELIVERED', 'PREPAID', 'PAID', [
      vendorOrder('TEST-ORD-1001-A', gyamiVendor, 'DELIVERED', [delivered, deliveredAloe], 0, {
        shipment: shipment('test-ship-1001', 'DELIVERED', 'Delivered', [
          ['PICKED_UP', 'Picked up by courier', 'Pune', '2026-11-13T09:00:00.000Z'],
          ['OUT_FOR_DELIVERY', 'Out for delivery', 'Pune', '2026-11-15T08:10:00.000Z'],
          ['DELIVERED', 'Delivered to customer', 'Pune', '2026-11-15T12:40:00.000Z'],
        ]),
      }),
    ]),
  ];
}

export function createDemoComplaints(): Complaint[] {
  return [
    {
      id: 'test-cmp-1', referenceNumber: 'CMP-TEST-001', subject: 'TEST: Late delivery', category: 'DELIVERY', status: 'IN_REVIEW',
      relatedOrderId: 'TEST-ORD-1004', createdAt: '2026-12-11T09:00:00.000Z', updatedAt: '2026-12-11T15:30:00.000Z', attachmentNames: [],
      messages: [
        { id: 'test-cmp-1-m1', author: 'CUSTOMER', message: 'This is a test complaint. My order has not arrived yet.', createdAt: '2026-12-11T09:00:00.000Z' },
        { id: 'test-cmp-1-m2', author: 'SUPPORT', message: 'Test reply: we have contacted the courier and will update you shortly.', createdAt: '2026-12-11T15:30:00.000Z' },
      ],
    },
    {
      id: 'test-cmp-2', referenceNumber: 'CMP-TEST-002', subject: 'TEST: Wrong fragrance', category: 'QUALITY', status: 'RESOLVED',
      relatedOrderId: 'TEST-ORD-1001', relatedOrderItemId: 'TEST-ITEM-1001', createdAt: '2026-11-17T10:00:00.000Z', updatedAt: '2026-11-18T12:00:00.000Z', attachmentNames: [],
      messages: [
        { id: 'test-cmp-2-m1', author: 'CUSTOMER', message: 'This is a test complaint about fragrance.', createdAt: '2026-11-17T10:00:00.000Z' },
        { id: 'test-cmp-2-m2', author: 'SUPPORT', message: 'Test reply: resolved with a discount coupon.', createdAt: '2026-11-18T12:00:00.000Z' },
      ],
    },
  ];
}

export const demoNotifications: CustomerNotification[] = [
  { id: 'test-ntf-1', channel: 'WHATSAPP', templateKey: 'order_shipped', status: 'SENT', payload: { orderNumber: 'TEST-ORD-1004', note: 'Test notification' }, createdAt: '2026-12-10T16:31:00.000Z', sentAt: '2026-12-10T16:31:05.000Z' },
  { id: 'test-ntf-2', channel: 'WHATSAPP', templateKey: 'order_confirmation', status: 'SENT', payload: { orderNumber: 'TEST-ORD-1005', note: 'Test notification' }, createdAt: '2026-12-12T09:30:10.000Z', sentAt: '2026-12-12T09:30:12.000Z' },
  { id: 'test-ntf-3', channel: 'WHATSAPP', templateKey: 'return_status_update', status: 'FAILED', payload: { orderNumber: 'TEST-ORD-1003', note: 'Test notification' }, createdAt: '2026-12-08T10:01:00.000Z', failureReason: 'Test failure: number not on WhatsApp' },
];
