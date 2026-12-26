import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ApiError, getErrorMessage } from '../../api/errors';
import type { Product } from '../../api/types';
import { useAuth } from '../../auth/AuthProvider';
import { useAddToCart } from './hooks';

/** Adds one unit from a product card, sending signed-out shoppers to sign in first. */
export function useAddProduct(product: Pick<Product, 'id' | 'name'>) {
  const addToCart = useAddToCart();
  const { isAuthenticated } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [notice, setNotice] = useState('');

  const add = async () => {
    const returnTo = `${location.pathname}${location.search}`;
    if (!isAuthenticated) {
      await navigate('/login', { state: { from: returnTo } });
      return;
    }
    try {
      await addToCart.mutateAsync({ productId: product.id, quantity: 1 });
      setNotice(`${product.name} added to cart.`);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        await navigate('/login', { state: { from: returnTo, notice: 'Please sign in to add products to your cart.' } });
        return;
      }
      setNotice(getErrorMessage(error));
    }
  };

  return { add, notice, isPending: addToCart.isPending, isError: addToCart.isError };
}
