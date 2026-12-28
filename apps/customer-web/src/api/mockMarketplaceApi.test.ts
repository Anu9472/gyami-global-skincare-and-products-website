import { beforeEach, describe, expect, it } from 'vitest';
import { createMockMarketplaceApi } from './mockMarketplaceApi';

describe('GYAMI Global development storefront adapter', () => {
  beforeEach(() => window.localStorage.clear());

  it('exposes the complete six-product opening collection', async () => {
    const api = createMockMarketplaceApi({ demoData: false });
    const result = await api.getProducts({ page: 1, limit: 20 });
    expect(result.meta.total).toBe(6);
    expect(result.items.map((product) => product.name)).toEqual(expect.arrayContaining([
      'Vitamin C Facewash',
      'Charcoal Facewash',
      'Haldi Chandan Facewash',
      'Gold Kesar Facewash',
      'GYAMI Facewash Trio Combo',
      'Detergent Liquid',
    ]));
  });

  it('uses only the official skincare and home-care categories', async () => {
    const api = createMockMarketplaceApi({ demoData: false });
    const categories = await api.getCategories();
    expect(categories.map((category) => category.name)).toEqual(['Skincare', 'Home Care']);
  });

  it('filters by category slug, as the navigation links do', async () => {
    const api = createMockMarketplaceApi({ demoData: false });
    const result = await api.getProducts({ category: 'home-care', page: 1, limit: 20 });
    expect(result.items.map((product) => product.slug)).toEqual(['detergent-liquid']);
  });

  it('finds products through collection search', async () => {
    const api = createMockMarketplaceApi({ demoData: false });
    const result = await api.getProducts({ search: 'charcoal', page: 1, limit: 20 });
    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.slug).toBe('charcoal-facewash');
  });

  it('identifies GYAMI Global as the official product owner', async () => {
    const api = createMockMarketplaceApi({ demoData: false });
    const product = await api.getProduct('prod-detergent-liquid');
    expect(product.vendor.name).toBe('GYAMI Global Private Limited');
    expect(product.vendor.productCount).toBe(6);
  });

  it('keeps out-of-stock products viewable but refuses to add them to the cart', async () => {
    const api = createMockMarketplaceApi({ demoData: false });
    const product = await api.getProduct('vitamin-c-facewash');
    expect(product.stockStatus).toBe('OUT_OF_STOCK');
    expect(product.images.length).toBeGreaterThan(1);
    await expect(api.addCartItem('prod-vitamin-c-facewash', 1)).rejects.toMatchObject({ code: 'OUT_OF_STOCK' });
  });

  it('starts the migrated customer account without legacy order history', async () => {
    const api = createMockMarketplaceApi({ demoData: false });
    const orders = await api.getOrders({ page: 1, limit: 10 });
    expect(orders.items).toEqual([]);
  });
});

describe('labelled TEST data for client testing', () => {
  beforeEach(() => window.localStorage.clear());

  it('adds test products that are clearly labelled TEST alongside the official collection', async () => {
    const api = createMockMarketplaceApi({ demoData: true });
    const result = await api.getProducts({ page: 1, limit: 50 });
    expect(result.meta.total).toBe(13);
    const testProducts = result.items.filter((product) => !product.id.startsWith('prod-'));
    expect(testProducts).toHaveLength(7);
    testProducts.forEach((product) => expect(product.name.startsWith('TEST ')).toBe(true));
    expect(result.items.map((product) => product.stockStatus)).toEqual(expect.arrayContaining(['IN_STOCK', 'LOW_STOCK', 'OUT_OF_STOCK']));
  });

  it('marks every test review as test data', async () => {
    const api = createMockMarketplaceApi({ demoData: true });
    const reviews = await api.getProductReviews('prod-vitamin-c-facewash');
    expect(reviews.length).toBeGreaterThan(0);
    reviews.forEach((review) => {
      expect(review.comment.startsWith('[Test review]')).toBe(true);
      expect(review.customerName.endsWith('(TEST)')).toBe(true);
    });
    const product = await api.getProduct('prod-vitamin-c-facewash');
    expect(product.reviewCount).toBe(reviews.length);
  });

  it('starts the demo account with test orders in several states', async () => {
    const api = createMockMarketplaceApi({ demoData: true });
    const orders = await api.getOrders({ page: 1, limit: 20 });
    expect(orders.items.map((order) => order.status)).toEqual(['PROCESSING', 'SHIPPED', 'RETURN_REQUESTED', 'CANCELLED', 'DELIVERED']);
    orders.items.forEach((order) => expect(order.masterOrderNumber.startsWith('TEST-ORD-')).toBe(true));
    const tracking = await api.getShipmentTracking('test-ship-1004');
    expect(tracking.status).toBe('IN_TRANSIT');
  });

  it('lets testers check out with in-stock test products while the official range is out of stock', async () => {
    const api = createMockMarketplaceApi({ demoData: true });
    await expect(api.addCartItem('prod-vitamin-c-facewash', 1)).rejects.toMatchObject({ code: 'OUT_OF_STOCK' });
    const cart = await api.addCartItem('test-prod-family-pack', 1);
    expect(cart.productSubtotal.amount).toBe(1299);
  });

  it('includes test complaints and notifications', async () => {
    const api = createMockMarketplaceApi({ demoData: true });
    expect((await api.getComplaints()).map((complaint) => complaint.referenceNumber)).toEqual(['CMP-TEST-001', 'CMP-TEST-002']);
    expect(await api.getNotifications()).toHaveLength(3);
  });
});
