import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterAll, expect, it, vi } from "vitest";
import { App } from "./App";
import { AuthProvider } from "./auth";

// In production the panel and the API are on different domains. The API base is
// read once at import time, so it has to be set before App is loaded.
vi.hoisted(() => {
  vi.stubEnv("VITE_API_BASE_URL", "https://api.example.test/api/v1");
});

afterAll(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

it("loads product list photos from the API domain", async () => {
  sessionStorage.setItem(
    "gyami.admin.session",
    JSON.stringify({
      accessToken: "access",
      refreshToken: "refresh",
      user: { id: "admin", role: "ADMIN" },
    }),
  );
  vi.stubGlobal(
    "fetch",
    vi.fn(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            success: true,
            data: [
              {
                id: "soap",
                name: "Sandalwood soap",
                status: "APPROVED",
                productType: "VALUE_ADDED",
                price: "159",
                createdAt: "2026-12-26T00:00:00.000Z",
                vendor: { businessName: "GYAMI Global", status: "APPROVED" },
                category: { name: "Skincare" },
                inventory: { quantity: 34, reserved: 0 },
                images: [
                  { id: "photo", url: "/api/v1/product-images/soap.webp", sortOrder: 0 },
                ],
              },
            ],
            meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
            message: "Operation successful",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      ),
    ),
  );
  render(
    <MemoryRouter initialEntries={["/products"]}>
      <AuthProvider>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <App />
        </QueryClientProvider>
      </AuthProvider>
    </MemoryRouter>,
  );

  expect(await screen.findByRole("img", { name: "Sandalwood soap" })).toHaveAttribute(
    "src",
    "https://api.example.test/api/v1/product-images/soap.webp",
  );
});
