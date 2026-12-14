import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ProductEditor, type EditableProduct } from "./ProductEditor";

const product: EditableProduct = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Charcoal Facewash",
  status: "APPROVED",
  productType: "VALUE_ADDED",
  price: "199",
  mrp: "249",
  category: { id: "cat-1", name: "Skincare" },
  categoryId: "cat-1",
  inventory: { quantity: 10, reserved: 0 },
  images: [
    { id: "img-a", url: "https://cdn.test/a.webp" },
    { id: "img-b", url: "https://cdn.test/b.webp" },
    { id: "img-c", url: "https://cdn.test/c.webp" },
  ],
};

function renderEditor() {
  vi.stubGlobal(
    "fetch",
    vi.fn(() =>
      Promise.resolve(
        new Response(JSON.stringify({ success: true, data: [], message: "ok" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    ),
  );
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ProductEditor product={product} onClose={() => undefined} />
    </QueryClientProvider>,
  );
  return () => within(screen.getByRole("list", { name: /product photos/i })).getAllByRole("img").map((img) => img.getAttribute("src"));
}

describe("product photo gallery editor", () => {
  it("shows every saved photo with the first as the main one", () => {
    const order = renderEditor();
    expect(order()).toEqual(["https://cdn.test/a.webp", "https://cdn.test/b.webp", "https://cdn.test/c.webp"]);
    expect(screen.getByText("Main")).toBeInTheDocument();
  });

  it("makes a photo the main one, reorders and removes photos", () => {
    const order = renderEditor();
    fireEvent.click(screen.getByRole("button", { name: "Make photo 3 the main photo" }));
    expect(order()).toEqual(["https://cdn.test/c.webp", "https://cdn.test/a.webp", "https://cdn.test/b.webp"]);
    fireEvent.click(screen.getByRole("button", { name: "Move photo 2 right" }));
    expect(order()).toEqual(["https://cdn.test/c.webp", "https://cdn.test/b.webp", "https://cdn.test/a.webp"]);
    fireEvent.click(screen.getByRole("button", { name: "Remove photo 1" }));
    expect(order()).toEqual(["https://cdn.test/b.webp", "https://cdn.test/a.webp"]);
  });
});
