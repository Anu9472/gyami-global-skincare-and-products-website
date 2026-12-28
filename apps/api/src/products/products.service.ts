import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma, ProductStatus, ReviewStatus, Role, VendorStatus } from "@prisma/client";
import { randomBytes, randomUUID } from "node:crypto";
import { PrismaService } from "../database/prisma.service";
import { NOT_TRIAL_REVIEW } from "../common/trial-orders";
import { VendorsService } from "../vendors/vendors.service";
import type {
  AdminUpdateProductDto,
  CreateProductDto,
  ProductQueryDto,
  UpdateProductDto,
} from "./products.dto";
import { ProductImageStorageService } from "./product-image-storage.service";
import { NotificationsService } from "../notifications/notifications.service";
import { isUuid } from "../common/identifiers";

const publicProductSelect = {
  id: true,
  vendorId: true,
  categoryId: true,
  name: true,
  slug: true,
  description: true,
  productType: true,
  price: true,
  mrp: true,
  weightGrams: true,
  lengthCm: true,
  widthCm: true,
  heightCm: true,
  ingredients: true,
  specifications: true,
  approvedAt: true,
  category: { select: { name: true } },
  vendor: {
    select: {
      id: true,
      businessName: true,
      pickupPincode: true,
      _count: {
        select: {
          products: { where: { status: ProductStatus.APPROVED } },
        },
      },
    },
  },
  images: {
    orderBy: { sortOrder: "asc" as const },
    select: { url: true },
  },
  inventory: {
    select: { quantity: true, reserved: true, lowStockThreshold: true },
  },
} satisfies Prisma.ProductSelect;

type PublicProduct = Prisma.ProductGetPayload<{
  select: typeof publicProductSelect;
}>;

const productImageResponseSelect = {
  id: true,
  productId: true,
  url: true,
  altText: true,
  sortOrder: true,
  createdAt: true,
} satisfies Prisma.ProductImageSelect;

const ownedProductCategorySelect = {
  id: true,
  name: true,
} satisfies Prisma.CategorySelect;

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly vendors: VendorsService,
    private readonly imageStorage: ProductImageStorageService,
    private readonly notifications: NotificationsService,
  ) {}

  async uploadImages(
    userId: string,
    productId: string,
    files: Express.Multer.File[],
  ) {
    const product = await this.getOwned(userId, productId);
    if (!files.length) throw new BadRequestException("Select at least one product image");
    if (
      product.status !== ProductStatus.DRAFT &&
      product.status !== ProductStatus.REJECTED
    ) {
      throw new BadRequestException(
        "Photos can only be changed before the product is submitted for approval",
      );
    }
    const optimized = await Promise.all(
      files.map((file) => this.imageStorage.optimize(file)),
    );
    await this.prisma.$transaction(async (tx) => {
      await tx.productImage.deleteMany({ where: { productId } });
      for (const [sortOrder, image] of optimized.entries()) {
        const id = randomUUID();
        await tx.productImage.create({
          data: {
            id,
            productId,
            sortOrder,
            url: this.imageStorage.publicUrl(id, image.digest),
            imageData: image.bytes,
            mimeType: image.mimeType,
          },
        });
      }
    });
    return this.getOwned(userId, productId);
  }

  async readImage(filename: string) {
    const imageId = this.imageStorage.imageIdFromFilename(filename);
    if (!imageId) throw new NotFoundException("Product image not found");
    const image = await this.prisma.productImage.findUnique({
      where: { id: imageId },
      select: { url: true, imageData: true, mimeType: true },
    });
    if (
      !image?.imageData ||
      !image.mimeType ||
      image.url !== `/api/v1/product-images/${filename}`
    ) {
      throw new NotFoundException("Product image not found");
    }
    return { bytes: Buffer.from(image.imageData), mimeType: image.mimeType };
  }

  async publicList(query: ProductQueryDto) {
    const where: Prisma.ProductWhereInput = {
      status: ProductStatus.APPROVED,
      vendor: { status: VendorStatus.APPROVED },
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: "insensitive" } },
              { description: { contains: query.search, mode: "insensitive" } },
            ],
          }
        : {}),
      ...(query.category
        ? {
            category: {
              ...(isUuid(query.category)
                ? { OR: [{ id: query.category }, { slug: query.category }] }
                : { slug: query.category }),
            },
          }
        : {}),
      ...(query.vendorId ? { vendorId: query.vendorId } : {}),
      ...(query.productType ? { productType: query.productType } : {}),
      ...(query.minPrice !== undefined || query.maxPrice !== undefined
        ? { price: { gte: query.minPrice, lte: query.maxPrice } }
        : {}),
      ...(query.available
        ? { inventory: { is: { quantity: { gt: 0 } } } }
        : {}),
    };
    // Ties go to the newest product, and id keeps pages from overlapping.
    const newest: Prisma.ProductOrderByWithRelationInput[] = [
      { createdAt: "desc" },
      { id: "desc" },
    ];
    const orderBy: Prisma.ProductOrderByWithRelationInput[] =
      query.sort === "PRICE_ASC"
        ? [{ price: "asc" }, ...newest]
        : query.sort === "PRICE_DESC"
          ? [{ price: "desc" }, ...newest]
          : query.sort === "POPULAR"
            ? [{ orderItems: { _count: "desc" } }, ...newest]
            : newest;
    const [items, total] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where,
        select: publicProductSelect,
        orderBy,
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.product.count({ where }),
    ]);
    const ratings = await this.ratingMaps(items);
    return {
      data: items.map((item) =>
        this.toPublic(
          item,
          ratings.products.get(item.id),
          ratings.vendors.get(item.vendorId),
        ),
      ),
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  }

  async publicGet(idOrSlug: string) {
    const product = await this.prisma.product.findFirst({
      where: {
        OR: isUuid(idOrSlug)
          ? [{ id: idOrSlug }, { slug: idOrSlug }]
          : [{ slug: idOrSlug }],
        status: ProductStatus.APPROVED,
        vendor: { status: VendorStatus.APPROVED },
      },
      select: publicProductSelect,
    });
    if (!product) throw new NotFoundException("Product not found");
    const ratings = await this.ratingMaps([product]);
    return this.toPublic(
      product,
      ratings.products.get(product.id),
      ratings.vendors.get(product.vendorId),
    );
  }

  async vendorList(userId: string, query: ProductQueryDto) {
    const vendorId = await this.vendors.getVendorId(userId);
    const where = {
      vendorId,
      ...(query.status ? { status: query.status } : {}),
    };
    const [data, total] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where,
        include: {
          category: { select: ownedProductCategorySelect },
          images: { orderBy: { sortOrder: "asc" }, select: productImageResponseSelect },
          inventory: true,
        },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        orderBy: { createdAt: "desc" },
      }),
      this.prisma.product.count({ where }),
    ]);
    return {
      data,
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  }

  async create(userId: string, input: CreateProductDto) {
    const vendor = await this.vendors.getByUser(userId);
    if (vendor.status !== VendorStatus.APPROVED)
      throw new ForbiddenException("Only approved vendors can create products");
    return this.createForVendor(vendor.id, input);
  }

  private async createForVendor(vendorId: string, input: CreateProductDto) {
    if (input.mrp !== undefined && input.mrp < input.price)
      throw new BadRequestException(
        "MRP cannot be lower than the selling price",
      );
    const slug = `${input.name
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")}-${randomBytes(3).toString("hex")}`;
    const { stock, specifications, ...data } = input;
    return this.prisma.$transaction(async (tx) =>
      tx.product.create({
        data: {
          ...data,
          price: new Prisma.Decimal(input.price),
          mrp:
            input.mrp === undefined ? undefined : new Prisma.Decimal(input.mrp),
          gstRate: new Prisma.Decimal(input.gstRate),
          lengthCm:
            input.lengthCm === undefined
              ? undefined
              : new Prisma.Decimal(input.lengthCm),
          widthCm:
            input.widthCm === undefined
              ? undefined
              : new Prisma.Decimal(input.widthCm),
          heightCm:
            input.heightCm === undefined
              ? undefined
              : new Prisma.Decimal(input.heightCm),
          specifications: specifications,
          slug,
          vendorId,
          inventory: {
            create: {
              quantity: stock,
              transactions: {
                create: {
                  type: "INITIAL_STOCK",
                  quantity: stock,
                  balanceAfter: stock,
                  notes: "Initial stock from product creation",
                },
              },
            },
          },
        },
        include: {
          images: { orderBy: { sortOrder: "asc" }, select: productImageResponseSelect },
          inventory: true,
        },
      }),
    );
  }

  async getOwned(userId: string, id: string) {
    const vendorId = await this.vendors.getVendorId(userId);
    const product = await this.prisma.product.findFirst({
      where: { id, vendorId },
      include: {
        category: { select: ownedProductCategorySelect },
        images: { orderBy: { sortOrder: "asc" }, select: productImageResponseSelect },
        inventory: true,
      },
    });
    if (!product) throw new NotFoundException("Product not found");
    return product;
  }

  async update(userId: string, id: string, input: UpdateProductDto) {
    const current = await this.getOwned(userId, id);
    if (
      current.status !== ProductStatus.DRAFT &&
      current.status !== ProductStatus.REJECTED
    )
      throw new BadRequestException(
        "Only draft or rejected products can be edited",
      );
    const { specifications, ...data } = input;
    return this.prisma.$transaction(async (tx) => {
      return tx.product.update({
        where: { id },
        data: {
          ...data,
          specifications: specifications,
          rejectionReason: null,
        },
        include: {
          images: { orderBy: { sortOrder: "asc" }, select: productImageResponseSelect },
          inventory: true,
        },
      });
    });
  }

  async submit(userId: string, id: string) {
    const product = await this.getOwned(userId, id);
    if (
      product.status !== ProductStatus.DRAFT &&
      product.status !== ProductStatus.REJECTED
    )
      throw new BadRequestException(
        "Product cannot be submitted in its current state",
      );
    const optimizedImageCount = await this.prisma.productImage.count({
      where: {
        productId: id,
        imageData: { not: null },
        mimeType: "image/webp",
      },
    });
    if (!optimizedImageCount) {
      throw new BadRequestException(
        "Upload at least one optimized product photo before submitting for approval",
      );
    }
    const updated = await this.prisma.product.update({
      where: { id },
      data: { status: ProductStatus.PENDING_APPROVAL, rejectionReason: null },
    });
    const administrators = await this.prisma.user.findMany({
      where: { role: Role.ADMIN },
      select: { id: true },
    });
    await Promise.all(
      administrators.map((administrator) =>
        this.notifications.createInApp(
          administrator.id,
          "PRODUCT_SUBMITTED_FOR_REVIEW",
          {
            productId: product.id,
            productName: product.name,
            vendorId: product.vendorId,
          },
          `product-review:${product.id}:${product.updatedAt.getTime()}:${administrator.id}`,
        ),
      ),
    );
    return updated;
  }
  async archive(userId: string, id: string) {
    await this.getOwned(userId, id);
    return this.prisma.product.update({
      where: { id },
      data: { status: ProductStatus.ARCHIVED },
    });
  }

  // ---- Store-owner (admin) product management --------------------------
  // GYAMI sells its own products, so administrators add and edit them
  // directly. They are stored under the store's own vendor record:
  // STORE_VENDOR_ID when set, otherwise the oldest approved vendor.
  private async storeVendorId() {
    const configured = process.env.STORE_VENDOR_ID?.trim();
    const vendor = await this.prisma.vendor.findFirst({
      where: configured
        ? { id: configured, status: VendorStatus.APPROVED }
        : { status: VendorStatus.APPROVED },
      orderBy: { createdAt: "asc" },
      select: { id: true },
    });
    if (!vendor)
      throw new BadRequestException(
        "No approved store vendor is set up. Set STORE_VENDOR_ID or approve the store's vendor record first.",
      );
    return vendor.id;
  }

  private async adminProduct(id: string) {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: {
        category: { select: ownedProductCategorySelect },
        images: { orderBy: { sortOrder: "asc" }, select: productImageResponseSelect },
        inventory: true,
      },
    });
    if (!product) throw new NotFoundException("Product not found");
    return product;
  }

  async adminCreate(input: CreateProductDto) {
    return this.createForVendor(await this.storeVendorId(), input);
  }

  async adminUpdate(id: string, input: AdminUpdateProductDto, actorId: string) {
    const current = await this.adminProduct(id);
    const { stock, specifications, ...data } = input;
    const price = data.price ?? Number(current.price);
    const mrp = data.mrp ?? (current.mrp === null ? undefined : Number(current.mrp));
    if (mrp !== undefined && mrp < price)
      throw new BadRequestException("MRP cannot be lower than the selling price");
    await this.prisma.$transaction(async (tx) => {
      await tx.product.update({
        where: { id },
        data: { ...data, specifications, rejectionReason: null },
      });
      if (stock !== undefined) {
        const quantity = current.inventory?.quantity ?? 0;
        const reserved = current.inventory?.reserved ?? 0;
        if (stock < reserved)
          throw new BadRequestException(
            `Stock cannot be lower than the ${reserved} units reserved by open orders`,
          );
        if (stock !== quantity) {
          await tx.inventory.upsert({
            where: { productId: id },
            create: { productId: id, quantity: stock },
            update: { quantity: stock },
          });
          const inventory = await tx.inventory.findUniqueOrThrow({ where: { productId: id } });
          await tx.inventoryTransaction.create({
            data: {
              inventoryId: inventory.id,
              type: "ADJUSTMENT",
              quantity: stock - quantity,
              balanceAfter: stock,
              notes: `Stock set by administrator ${actorId}`,
            },
          });
        }
      }
    });
    return this.adminProduct(id);
  }

  /**
   * Saves the product's photo gallery. `layout` lists the final gallery in
   * order: "keep:<imageId>" keeps an existing photo, "new:<n>" places the
   * n-th uploaded file. The first entry is the main photo. Photos left out
   * of the layout are removed. Without a layout the upload replaces every
   * photo, in upload order.
   */
  async adminUploadImages(id: string, files: Express.Multer.File[], layout?: string) {
    const product = await this.adminProduct(id);
    const plan = this.galleryPlan(
      layout,
      files.length,
      new Set(product.images.map((image) => image.id)),
    );
    const optimized = await Promise.all(files.map((file) => this.imageStorage.optimize(file)));
    const kept = plan.filter((entry) => entry.kind === "keep").map((entry) => entry.id);
    await this.prisma.$transaction(async (tx) => {
      await tx.productImage.deleteMany({ where: { productId: id, id: { notIn: kept } } });
      for (const [sortOrder, entry] of plan.entries()) {
        if (entry.kind === "keep") {
          await tx.productImage.update({ where: { id: entry.id }, data: { sortOrder } });
          continue;
        }
        const image = optimized[entry.file];
        const imageId = randomUUID();
        await tx.productImage.create({
          data: {
            id: imageId,
            productId: id,
            sortOrder,
            url: this.imageStorage.publicUrl(imageId, image.digest),
            imageData: image.bytes,
            mimeType: image.mimeType,
          },
        });
      }
    });
    return this.adminProduct(id);
  }

  private galleryPlan(
    layout: string | undefined,
    fileCount: number,
    existing: Set<string>,
  ): Array<{ kind: "keep"; id: string } | { kind: "new"; file: number }> {
    if (layout === undefined || layout === "") {
      if (!fileCount) throw new BadRequestException("Select at least one product image");
      return Array.from({ length: fileCount }, (_, file) => ({ kind: "new" as const, file }));
    }
    let entries: unknown;
    try {
      entries = JSON.parse(layout);
    } catch {
      throw new BadRequestException("The photo order could not be read");
    }
    if (!Array.isArray(entries) || !entries.length)
      throw new BadRequestException("Keep at least one product photo");
    if (entries.length > 10) throw new BadRequestException("A product can have up to 10 photos");
    const seen = new Set<string>();
    const plan = entries.map((entry) => {
      if (typeof entry !== "string" || seen.has(entry))
        throw new BadRequestException("The photo order is not valid");
      seen.add(entry);
      const [kind, value = ""] = entry.split(":");
      if (kind === "keep" && existing.has(value)) return { kind: "keep" as const, id: value };
      const file = Number(value);
      if (kind === "new" && Number.isInteger(file) && file >= 0 && file < fileCount)
        return { kind: "new" as const, file };
      throw new BadRequestException("The photo order is not valid");
    });
    if (plan.filter((entry) => entry.kind === "new").length !== fileCount)
      throw new BadRequestException("Every uploaded photo needs a place in the gallery");
    return plan;
  }

  async adminPublish(id: string) {
    await this.adminProduct(id);
    const photos = await this.prisma.productImage.count({
      where: { productId: id, imageData: { not: null }, mimeType: "image/webp" },
    });
    if (!photos)
      throw new BadRequestException("Upload at least one product photo before publishing");
    await this.prisma.product.update({
      where: { id },
      data: { status: ProductStatus.APPROVED, approvedAt: new Date(), rejectionReason: null },
    });
    return this.adminProduct(id);
  }

  async adminUnpublish(id: string) {
    await this.adminProduct(id);
    await this.prisma.product.update({
      where: { id },
      data: { status: ProductStatus.ARCHIVED },
    });
    return this.adminProduct(id);
  }

  private toPublic(
    product: PublicProduct,
    productRating = { rating: 0, reviewCount: 0 },
    vendorRating = 0,
  ) {
    const available = Math.max(
      0,
      (product.inventory?.quantity ?? 0) - (product.inventory?.reserved ?? 0),
    );
    return {
      id: product.id,
      slug: product.slug,
      name: product.name,
      categoryId: product.categoryId,
      categoryName: product.category.name,
      productType: product.productType,
      vendor: {
        id: product.vendor.id,
        name: product.vendor.businessName,
        location: product.vendor.pickupPincode ?? "",
        rating: vendorRating,
        productCount: product.vendor._count.products,
      },
      price: { amount: product.price.toNumber(), currency: "INR" },
      mrp: product.mrp
        ? { amount: product.mrp.toNumber(), currency: "INR" }
        : undefined,
      gstInclusive: true,
      weight: `${product.weightGrams} g`,
      dimensions:
        product.lengthCm || product.widthCm || product.heightCm
          ? {
              lengthCm: product.lengthCm?.toNumber(),
              widthCm: product.widthCm?.toNumber(),
              heightCm: product.heightCm?.toNumber(),
            }
          : undefined,
      description: product.description,
      ingredients: product.ingredients
        ?.split(",")
        .map((value) => value.trim())
        .filter(Boolean),
      specifications: product.specifications ?? {},
      images: product.images.map((image) => image.url.trim()).filter(Boolean),
      stockStatus:
        available === 0
          ? "OUT_OF_STOCK"
          : available <= (product.inventory?.lowStockThreshold ?? 5)
            ? "LOW_STOCK"
            : "IN_STOCK",
      availableQuantity: available,
      rating: productRating.rating,
      reviewCount: productRating.reviewCount,
      verified: Boolean(product.approvedAt),
      verifiedAt: product.approvedAt?.toISOString(),
      featured: false,
      bestSeller: false,
    };
  }

  private async ratingMaps(products: PublicProduct[]) {
    const productIds = products.map((product) => product.id);
    const vendorIds = [...new Set(products.map((product) => product.vendorId))];
    if (!productIds.length) {
      return {
        products: new Map<string, { rating: number; reviewCount: number }>(),
        vendors: new Map<string, number>(),
      };
    }

    const [productRatings, vendorReviews] = await Promise.all([
      this.prisma.review.groupBy({
        by: ["productId"],
        where: {
          productId: { in: productIds },
          status: ReviewStatus.PUBLISHED,
          ...NOT_TRIAL_REVIEW,
        },
        _avg: { rating: true },
        _count: { rating: true },
      }),
      this.prisma.review.findMany({
        where: {
          status: ReviewStatus.PUBLISHED,
          ...NOT_TRIAL_REVIEW,
          product: {
            vendorId: { in: vendorIds },
            status: ProductStatus.APPROVED,
          },
        },
        select: {
          rating: true,
          product: { select: { vendorId: true } },
        },
      }),
    ]);

    const productMap = new Map(
      productRatings.map((entry) => [
        entry.productId,
        {
          rating: entry._avg.rating ?? 0,
          reviewCount: entry._count.rating,
        },
      ]),
    );
    const vendorTotals = new Map<string, { total: number; count: number }>();
    vendorReviews.forEach((review) => {
      const current = vendorTotals.get(review.product.vendorId) ?? {
        total: 0,
        count: 0,
      };
      current.total += review.rating;
      current.count += 1;
      vendorTotals.set(review.product.vendorId, current);
    });
    const vendorMap = new Map(
      [...vendorTotals].map(([vendorId, summary]) => [
        vendorId,
        summary.count ? summary.total / summary.count : 0,
      ]),
    );
    return { products: productMap, vendors: vendorMap };
  }
}
