import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import { AuthProvider } from "./auth";
describe("admin security", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  it("redirects protected routes to administrator login", async () => {
    render(
      <MemoryRouter initialEntries={["/orders"]}>
        <AuthProvider>
          <QueryClientProvider client={new QueryClient()}>
            <App />
          </QueryClientProvider>
        </AuthProvider>
      </MemoryRouter>,
    );
    expect(
      await screen.findByRole("heading", { name: "Administrator sign in" }),
    ).toBeInTheDocument();
  });
  it("sends one sign-in while waiting for a slow server", async () => {
    const fetchMock = vi.fn<(url: string) => Promise<Response>>(() => new Promise(() => undefined));
    vi.stubGlobal("fetch", fetchMock);
    render(
      <MemoryRouter initialEntries={["/login"]}>
        <AuthProvider>
          <QueryClientProvider client={new QueryClient()}>
            <App />
          </QueryClientProvider>
        </AuthProvider>
      </MemoryRouter>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Sign in securely" }));
    const button = await screen.findByRole("button", { name: "Signing in…" });
    expect(button).toBeDisabled();
    fireEvent.submit(button.closest("form")!);
    const paths = fetchMock.mock.calls.map(([url]) => url);
    expect(paths.filter((url) => url.endsWith("/auth/login"))).toHaveLength(1);
    expect(paths.some((url) => url.endsWith("/health/ready"))).toBe(true);
    expect(await screen.findByText(/server is waking up/i, {}, { timeout: 5000 })).toBeInTheDocument();
    vi.unstubAllGlobals();
  }, 10_000);
  it("rejects a non-admin session stored in the browser", async () => {
    localStorage.setItem(
      "gyami.admin.session",
      JSON.stringify({
        accessToken: "vendor-access",
        refreshToken: "vendor-refresh",
        user: { id: "vendor", role: "VENDOR" },
      }),
    );
    render(
      <MemoryRouter initialEntries={["/"]}>
        <AuthProvider>
          <QueryClientProvider client={new QueryClient()}>
            <App />
          </QueryClientProvider>
        </AuthProvider>
      </MemoryRouter>,
    );
    expect(
      await screen.findByRole("heading", { name: "Administrator sign in" }),
    ).toBeInTheDocument();
    expect(localStorage.getItem("gyami.admin.session")).toBeNull();
  });
});

const routeCases = [
  ["/", "Marketplace overview"],
  ["/products", "Products"],
  ["/categories", "Categories"],
  ["/homepage", "Homepage hero"],
  ["/orders", "Orders"],
  ["/payments", "Payments"],
  ["/shipments", "Shipments"],
  ["/refunds", "Refunds"],
  ["/returns", "Return requests"],
  ["/replacements", "Replacements"],
  ["/reviews", "Review moderation"],
  ["/complaints", "Complaints"],
  ["/notifications", "Notification events"],
  ["/provider-events", "Provider webhook events"],
  ["/reports", "Reports"],
  ["/audit", "Audit logs"],
  ["/settings", "System configuration"],
  ["/account", "My account"],
] as const;

const removedVendorRoutes = ["/vendors", "/commission", "/ledger", "/settlements"] as const;

describe("admin routes", () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.setItem(
      "gyami.admin.session",
      JSON.stringify({
        accessToken: "admin-access",
        refreshToken: "admin-refresh",
        user: { id: "admin", email: "admin@example.com", role: "ADMIN" },
      }),
    );
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL) => {
        const url =
          typeof input === "string"
            ? input
            : input instanceof URL
              ? input.href
              : input.url;
        let data: unknown = [];
        let meta: Record<string, number> = {};
        if (url.includes("/admin/dashboard"))
          data = {
            customers: 0,
            vendors: 0,
            pendingVendors: 0,
            products: 0,
            pendingProducts: 0,
            orders: 0,
            failedProviderEvents: 0,
            processingProviderEvents: 0,
          };
        else if (url.includes("/admin/reports"))
          data = {
            sales: { _sum: { payableTotal: null }, _count: 0 },
            commission: { _sum: { amount: null }, _count: 0 },
            refunds: { _sum: { amount: null }, _count: 0 },
            settlements: { _sum: { amount: null }, _count: 0 },
          };
        else if (
          /\/admin\/(vendors|products|orders|payments|shipments|ledger|replacements|notifications|provider-events|audit-logs)/.test(
            url,
          )
        ) {
          data = [];
          meta = { page: 1, limit: 20, total: 0, totalPages: 0 };
        }
        return Promise.resolve(
          new Response(
            JSON.stringify({
              success: true,
              data,
              meta,
              message: "Operation successful",
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
        );
      }),
    );
  });

  it.each(routeCases)("opens %s", async (path, heading) => {
    render(
      <MemoryRouter initialEntries={[path]}>
        <AuthProvider>
          <QueryClientProvider
            client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
          >
            <App />
          </QueryClientProvider>
        </AuthProvider>
      </MemoryRouter>,
    );
    expect(
      await screen.findByRole("heading", { name: heading }),
    ).toBeInTheDocument();
  });

  it.each(removedVendorRoutes)("redirects the removed vendor page %s to the dashboard", async (path) => {
    render(
      <MemoryRouter initialEntries={[path]}>
        <AuthProvider>
          <QueryClientProvider
            client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
          >
            <App />
          </QueryClientProvider>
        </AuthProvider>
      </MemoryRouter>,
    );
    expect(
      await screen.findByRole("heading", { name: "Marketplace overview" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /vendor/i })).not.toBeInTheDocument();
  });

  it("opens and closes the responsive navigation", async () => {
    const { container } = render(
      <MemoryRouter initialEntries={["/"]}>
        <AuthProvider>
          <QueryClientProvider
            client={new QueryClient({
              defaultOptions: { queries: { retry: false } },
            })}
          >
            <App />
          </QueryClientProvider>
        </AuthProvider>
      </MemoryRouter>,
    );
    await screen.findByRole("heading", { name: "Marketplace overview" });

    fireEvent.click(
      screen.getByRole("button", { name: "Open navigation menu" }),
    );
    expect(container.querySelector("aside")).toHaveClass("open");
    expect(document.body.style.overflow).toBe("hidden");

    fireEvent.click(
      screen.getByRole("button", { name: "Close navigation overlay" }),
    );
    expect(container.querySelector("aside")).not.toHaveClass("open");
    expect(document.body.style.overflow).toBe("");
  });

  it("lets the admin edit, hide or add products", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL) => {
        const url =
          typeof input === "string"
            ? input
            : input instanceof URL
              ? input.href
              : input.url;
        const products = url.includes("/admin/products")
          ? [
              {
                id: "approved-product",
                name: "Millet Energy Mix",
                status: "APPROVED",
                productType: "VALUE_ADDED",
                price: "199",
                createdAt: "2026-10-07T00:00:00.000Z",
                approvedAt: "2026-10-07T00:00:00.000Z",
                vendor: { businessName: "Village Foods", status: "APPROVED" },
                category: { name: "Millets" },
                inventory: { quantity: 10, reserved: 0 },
                images: [],
              },
            ]
          : [];
        return Promise.resolve(
          new Response(
            JSON.stringify({
              success: true,
              data: products,
              meta: { page: 1, limit: 20, total: products.length, totalPages: 1 },
              message: "Operation successful",
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
        );
      }),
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

    expect(
      await screen.findByRole("button", { name: "Hide from store" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /edit/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /add product/i }));
    expect(await screen.findByRole("heading", { name: "Add product" })).toBeInTheDocument();
    expect(screen.getByLabelText(/selling price/i)).toBeInTheDocument();
    expect(screen.getByLabelText("Stock (units)")).toBeInTheDocument();
  });
});
