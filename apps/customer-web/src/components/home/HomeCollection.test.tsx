import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Product } from '../../api/types';
import { HomeCollection } from './HomeCollection';

const mocks = vi.hoisted(() => ({ getProducts: vi.fn(), addCartItem: vi.fn() }));
vi.mock('../../api', () => ({ marketplaceApi: mocks }));
vi.mock('../../auth/AuthProvider', () => ({ useAuth: () => ({ isAuthenticated: true }) }));

const product = (overrides: Partial<Product>): Product => ({
  id: 'new-1', slug: 'sandalwood-soap-bfd8e3', name: 'Sandalwood Soap', categoryId: 'cat-1', categoryName: 'Bath Care',
  productType: 'VALUE_ADDED', vendor: { id: 'gyami', name: 'GYAMI Global', location: '', rating: 0, productCount: 1 },
  price: { amount: 99, currency: 'INR' }, gstInclusive: true, weight: '100 g', description: '', specifications: {},
  images: ['/api/v1/product-images/soap.webp'], stockStatus: 'IN_STOCK', availableQuantity: 20, rating: 0, reviewCount: 0,
  featured: false, bestSeller: false, ...overrides,
});

const show = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter><HomeCollection /></MemoryRouter>
  </QueryClientProvider>,
);

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('HomeCollection', () => {
  it('shows a product added in the admin and adds it to the cart', async () => {
    mocks.getProducts.mockResolvedValue({ items: [product({})], meta: { page: 1, limit: 12, total: 1, totalPages: 1 } });
    mocks.addCartItem.mockResolvedValue({ items: [], itemCount: 1 });
    show();

    expect(await screen.findByText('Sandalwood Soap')).toBeInTheDocument();
    expect(screen.getByText('Bath Care')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View Sandalwood Soap' })).toHaveAttribute('href', '/products/new-1');
    expect(mocks.getProducts).toHaveBeenCalledWith({ sort: 'NEWEST', limit: 12 });

    fireEvent.click(screen.getByRole('button', { name: 'Add Sandalwood Soap to cart' }));
    expect(await screen.findByText('Sandalwood Soap added to cart.')).toBeInTheDocument();
    expect(mocks.addCartItem).toHaveBeenCalledWith('new-1', 1);
  });

  it('does not offer the cart for a product without stock', async () => {
    mocks.getProducts.mockResolvedValue({ items: [product({ stockStatus: 'OUT_OF_STOCK', availableQuantity: 0 })], meta: { page: 1, limit: 12, total: 1, totalPages: 1 } });
    show();

    expect(await screen.findByText('Out of stock')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('keeps the opening range on screen when the store server is unreachable', async () => {
    mocks.getProducts.mockRejectedValue(new Error('offline'));
    show();

    expect(await screen.findByText('Charcoal Facewash')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
