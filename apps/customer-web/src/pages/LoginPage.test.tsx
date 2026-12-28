import { render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { LoginPage } from './AuthPages';

vi.mock('../auth/AuthProvider', () => ({ useAuth: () => ({ isAuthenticated: true }) }));

function CurrentPath() {
  return <output>{useLocation().pathname}</output>;
}

it('returns the shopper to where they came from while the login page is still animating out', () => {
  render(<MemoryRouter initialEntries={[{ pathname: '/login', state: { from: '/products/soap' } }]}><LoginPage /><CurrentPath /></MemoryRouter>);
  expect(screen.getByRole('status')).toHaveTextContent('/products/soap');
});
