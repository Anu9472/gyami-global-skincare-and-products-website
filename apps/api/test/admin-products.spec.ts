import { BadRequestException } from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";
import { ProductsService } from "../src/products/products.service";

const product = {
  id: "11111111-1111-4111-8111-111111111111",
  price: "199",
  mrp: "249",
  inventory: { quantity: 10, reserved: 2 },
  images: [],
};

function service(overrides: Record<string, unknown> = {}) {
  const tx = {
    product: { update: vi.fn() },
    inventory: {
      upsert: vi.fn(),
      findUniqueOrThrow: vi.fn().mockResolvedValue({ id: "inv-1" }),
    },
    inventoryTransaction: { create: vi.fn() },
  };
  const prisma = {
    product: {
      findUnique: vi.fn().mockResolvedValue(product),
      update: vi.fn(),
    },
    productImage: { count: vi.fn().mockResolvedValue(0) },
    vendor: { findFirst: vi.fn().mockResolvedValue(null) },
    $transaction: vi.fn((work: (client: typeof tx) => Promise<unknown>) => work(tx)),
    ...overrides,
  };
  return {
    tx,
    prisma,
    products: new ProductsService(prisma as never, {} as never, {} as never, {} as never),
  };
}

describe("admin product management", () => {
  it("records a stock change as an inventory adjustment", async () => {
    const { tx, products } = service();
    await products.adminUpdate(product.id, { stock: 25 }, "admin-1");
    expect(tx.inventory.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ update: { quantity: 25 } }),
    );
    expect(tx.inventoryTransaction.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ type: "ADJUSTMENT", quantity: 15, balanceAfter: 25 }),
    });
  });

  it("refuses stock below the units reserved by open orders", async () => {
    const { products } = service();
    await expect(products.adminUpdate(product.id, { stock: 1 }, "admin-1")).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it("refuses an MRP below the selling price", async () => {
    const { products } = service();
    await expect(products.adminUpdate(product.id, { mrp: 150 }, "admin-1")).rejects.toThrow(
      "MRP cannot be lower than the selling price",
    );
  });

  it("needs a photo before publishing", async () => {
    const { products } = service();
    await expect(products.adminPublish(product.id)).rejects.toThrow("Upload at least one product photo");
  });

  it("explains when no store vendor is set up", async () => {
    const { products } = service();
    await expect(
      products.adminCreate({
        categoryId: "22222222-2222-4222-8222-222222222222",
        name: "Test",
        description: "Test",
        productType: "VALUE_ADDED",
        price: 100,
        gstRate: 18,
        weightGrams: 100,
        stock: 1,
      } as never),
    ).rejects.toThrow("No approved store vendor");
  });

  it("keeps, reorders, removes and adds gallery photos in one save", async () => {
    const tx = {
      productImage: { deleteMany: vi.fn(), update: vi.fn(), create: vi.fn() },
    };
    const withImages = {
      ...product,
      images: [{ id: "img-a" }, { id: "img-b" }, { id: "img-c" }],
    };
    const prisma = {
      product: { findUnique: vi.fn().mockResolvedValue(withImages) },
      $transaction: vi.fn((work: (client: typeof tx) => Promise<unknown>) => work(tx)),
    };
    const storage = {
      optimize: vi.fn().mockResolvedValue({ bytes: Buffer.from("x"), digest: "d", mimeType: "image/webp" }),
      publicUrl: vi.fn((imageId: string) => `/api/v1/product-images/${imageId}.webp`),
    };
    const products = new ProductsService(prisma as never, {} as never, storage as never, {} as never);
    await products.adminUploadImages(
      product.id,
      [{} as Express.Multer.File],
      JSON.stringify(["keep:img-c", "new:0", "keep:img-a"]),
    );
    expect(tx.productImage.deleteMany).toHaveBeenCalledWith({
      where: { productId: product.id, id: { notIn: ["img-c", "img-a"] } },
    });
    expect(tx.productImage.update).toHaveBeenNthCalledWith(1, { where: { id: "img-c" }, data: { sortOrder: 0 } });
    expect(tx.productImage.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ productId: product.id, sortOrder: 1, mimeType: "image/webp" }),
    });
    expect(tx.productImage.update).toHaveBeenNthCalledWith(2, { where: { id: "img-a" }, data: { sortOrder: 2 } });
  });

  it("refuses a gallery order that names another product's photo", async () => {
    const { products } = service();
    await expect(
      products.adminUploadImages(product.id, [], JSON.stringify(["keep:someone-else"])),
    ).rejects.toThrow("The photo order is not valid");
  });

  it("refuses to remove every photo", async () => {
    const { products } = service();
    await expect(products.adminUploadImages(product.id, [], "[]")).rejects.toThrow(
      "Keep at least one product photo",
    );
  });
});
