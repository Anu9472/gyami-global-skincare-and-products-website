import { Prisma, PrismaClient, ProductStatus, ProductType } from "@prisma/client";
import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import sharp from "sharp";

// Puts the six launch products that the demo storefront shows into a new
// production database, with their photos, so the shop is not empty when the
// websites switch from demo to live.
//
// - Runs only when STORE_STARTER_CATALOGUE=true and there are no products yet.
//   On later deploys it only swaps the first starter gallery for the current
//   one (see refreshFirstGallery), so admin changes are safe.
// - Every product starts with zero stock. Nobody can buy one until an
//   administrator has checked its details and entered the real stock.

const prisma = new PrismaClient();
const mediaDirectory = resolve(__dirname, "../../customer-web/public/media");

// Matches the rate used by the development seed. The owner confirms it, with
// the prices, before entering stock.
const GST_RATE = 18;

const products = [
  {
    slug: "vitamin-c-facewash",
    name: "Vitamin C Facewash",
    category: "skincare",
    price: 199,
    mrp: 249,
    weightGrams: 100,
    description:
      "A daily face-cleansing ritual with vitamin C, aloe vera and botanical extracts, presented in GYAMI Global’s signature royal-purple and champagne-gold design.",
    ingredients: "Aqua, Cocamidopropyl Betaine, Sodium Lauroyl Sarcosinate, Glycerin, 3-O-Ethyl Ascorbic Acid, Aloe Vera Extract, Orange Extract, Licorice Extract, Panthenol (Vitamin B5), Allantoin, Sodium PCA, PEG-7 Glyceryl Cocoate, Xanthan Gum, Disodium EDTA, Sodium Chloride, Citric Acid, Phenoxyethanol, Ethylhexylglycerin, Fragrance",
    specifications: { "Collection": "Daily Routine Skincare", "Net volume": "100 ml" },
    photos: [
      "gyami-vitamin-c-card.png",
      "gallery/vitamin-c/2.webp",
      "gallery/vitamin-c/3.webp",
      "gallery/vitamin-c/4.webp",
      "gallery/vitamin-c/5.webp",
    ],
  },
  {
    slug: "charcoal-facewash",
    name: "Charcoal Facewash",
    category: "skincare",
    price: 199,
    mrp: 249,
    weightGrams: 100,
    description:
      "A charcoal facewash with aloe vera and neem extracts, created for a modern cleansing ritual and presented with the refined GYAMI Global identity.",
    ingredients: "Aqua, Cocamidopropyl Betaine, Sodium Lauroyl Sarcosinate, Charcoal Powder, Aloe Vera Extract, Neem Extract, Glycerin, Panthenol, Xanthan Gum, Sodium Chloride, Citric Acid, Phenoxyethanol, Ethylhexylglycerin, Fragrance",
    specifications: { "Collection": "Daily Routine Skincare", "Net volume": "100 ml" },
    photos: [
      "gyami-charcoal-card.png",
      "gallery/charcoal/2.webp",
      "gallery/charcoal/3.webp",
      "gallery/charcoal/4.webp",
      "gallery/charcoal/5.webp",
    ],
  },
  {
    slug: "haldi-chandan-facewash",
    name: "Haldi Chandan Facewash",
    category: "skincare",
    price: 199,
    mrp: 249,
    weightGrams: 100,
    description:
      "An Ayurvedic-inspired facewash with turmeric and sandalwood extracts, bringing familiar care ingredients into a contemporary GYAMI Global ritual.",
    ingredients: "Aqua, Sodium Lauroyl Sarcosinate, Glycerin, Curcuma Longa (Turmeric) Root Extract, Santalum Album (Sandalwood) Extract, Santalum Album (Sandalwood) Oil, Xanthan Gum, Panthenol, Phenoxyethanol, Ethylhexylglycerin, Citric Acid",
    specifications: { "Collection": "Daily Routine Skincare", "Net volume": "100 ml" },
    photos: [
      "gyami-haldi-card.png",
      "gallery/haldi/2.webp",
      "gallery/haldi/3.webp",
      "gallery/haldi/4.webp",
      "gallery/haldi/5.webp",
    ],
  },
  {
    slug: "gold-kesar-facewash",
    name: "Gold Kesar Facewash",
    category: "skincare",
    price: 199,
    mrp: 249,
    weightGrams: 100,
    description:
      "A premium saffron-inspired cleansing ritual presented in GYAMI Global’s signature royal-purple and champagne-gold design.",
    ingredients: "Kesar (Saffron) Extract, Botanical Extracts",
    specifications: { "Collection": "Daily Routine Skincare", "Net volume": "100 ml" },
    photos: [
      "gyami-gold-kesar-card.png",
      "gallery/gold-kesar/2.webp",
      "gallery/gold-kesar/3.webp",
      "gallery/gold-kesar/4.webp",
      "gallery/gold-kesar/5.webp",
    ],
  },
  {
    slug: "facewash-trio-combo",
    name: "GYAMI Facewash Trio Combo",
    category: "skincare",
    price: 549,
    mrp: 747,
    weightGrams: 300,
    description:
      "The complete GYAMI cleansing ritual: Vitamin C, Charcoal and Haldi Chandan facewash together in one launch collection.",
    ingredients: undefined,
    specifications: { "Collection": "Daily Routine Skincare", "Contents": "3 facewashes × 100 ml" },
    photos: [
      "gyami-facewash-trio-combo-premium.png",
      "gallery/trio/2.webp",
      "gallery/trio/3.webp",
      "gallery/trio/4.webp",
      "gallery/trio/5.webp",
    ],
  },
  {
    slug: "detergent-liquid",
    name: "Detergent Liquid",
    category: "home-care",
    price: 299,
    mrp: 399,
    weightGrams: 1000,
    description:
      "A liquid detergent for everyday fabric care, carrying the same polished GYAMI Global presentation into the home.",
    ingredients: undefined,
    specifications: { "Collection": "Premium Home Care", "Net volume": "1 litre" },
    photos: [
      "gyami-detergent-liquid-premium.png",
      "gallery/detergent/2.webp",
      "gallery/detergent/3.webp",
      "gallery/detergent/4.webp",
      "gallery/detergent/5.webp",
    ],
  },
];

async function photo(file: string) {
  // Same output as ProductImageStorageService.optimize, except that the whole
  // photo is kept: these are finished product shots, not raw uploads.
  const bytes = await sharp(await readFile(resolve(mediaDirectory, file)), {
    failOn: "error",
  })
    .resize({ width: 900, height: 900, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82, effort: 4 })
    .toBuffer();
  const id = randomUUID();
  const digest = createHash("sha256").update(bytes).digest("hex").slice(0, 16);
  return { id, bytes, url: `/api/v1/product-images/${id}-${digest}.webp` };
}

// Photo digests (the end of each image URL) of the first starter gallery.
const FIRST_GALLERY: Record<string, string[]> = {
  "vitamin-c-facewash": ["e968aedc79435ed8", "ba0ff84f0af303e1", "f764c29e1f19f845", "636a123241436a92", "f1985fb2acdfe2bb"],
  "charcoal-facewash": ["76f84a1cb670c9e3", "1946488edceabc27", "aaa06f70f3a78b4c", "39becbdb07321c5e", "dca9873c1a5f6bc0"],
  "haldi-chandan-facewash": ["ed75d4b8d9c3b8ee", "f143d8d819b19e26", "842ec878ced72759", "79dde348b256c04c", "f7173cfa8c83b6d9"],
  "gold-kesar-facewash": ["2304818a7be2d19b", "dc8c1fb0eb446b3c", "b275acec1a5e1138", "6e9255e2a47237a7", "c580639df150040c"],
  "facewash-trio-combo": ["e6cb6994e2fed42f", "2690accbfd7652c2", "ed0860aedace1c3a", "56a2bcf27e40f5c9"],
  "detergent-liquid": ["6b133cf0ce5106df", "da989805c05fae48", "60a4fc0105d4621c"],
};

/**
 * Stores created with the first starter gallery get the current one, once.
 * A product whose photos were added, removed or reordered since is left alone,
 * and the main photo is kept because carts and orders can point at it.
 */
async function refreshFirstGallery() {
  for (const { slug, name, photos } of products) {
    const product = await prisma.product.findUnique({
      where: { slug },
      select: {
        id: true,
        images: { select: { id: true, url: true }, orderBy: { sortOrder: "asc" } },
      },
    });
    const digests = product?.images.map(({ url }) => url.slice(-21, -5));
    if (!product || digests?.join() !== FIRST_GALLERY[slug]?.join()) continue;
    const added = await Promise.all(photos.slice(1).map(photo));
    await prisma.$transaction([
      prisma.productImage.deleteMany({
        where: { id: { in: product.images.slice(1).map(({ id }) => id) } },
      }),
      prisma.productImage.createMany({
        data: added.map(({ id, bytes, url }, index) => ({
          id,
          productId: product.id,
          url,
          altText: name,
          imageData: bytes,
          mimeType: "image/webp",
          sortOrder: index + 1,
        })),
      }),
    ]);
    console.log(`Updated the gallery photos of ${name}.`);
  }
}

async function bootstrapCatalogue() {
  if (process.env.STORE_STARTER_CATALOGUE !== "true") return;
  if ((await prisma.product.count()) > 0) return refreshFirstGallery();

  // Same choice as ProductsService.storeVendorId.
  const configuredVendorId = process.env.STORE_VENDOR_ID?.trim();
  const vendor = await prisma.vendor.findFirst({
    where: {
      status: "APPROVED",
      ...(configuredVendorId ? { id: configuredVendorId } : {}),
    },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  if (!vendor) throw new Error("Run prisma:bootstrap-store-vendor first");
  const categories = new Map(
    (await prisma.category.findMany({ select: { id: true, slug: true } })).map(
      (category) => [category.slug, category.id],
    ),
  );

  const now = Date.now();
  const rows: Prisma.ProductCreateInput[] = [];
  for (const [index, { category, photos, ...product }] of products.entries()) {
    const categoryId = categories.get(category);
    if (!categoryId) {
      console.warn(`Skipped ${product.name}: there is no "${category}" category.`);
      continue;
    }
    const images: Prisma.ProductImageCreateWithoutProductInput[] = [];
    for (const [sortOrder, file] of photos.entries()) {
      const { id, bytes, url } = await photo(file);
      images.push({
        id,
        url,
        altText: product.name,
        imageData: bytes,
        mimeType: "image/webp",
        sortOrder,
      });
    }
    rows.push({
      ...product,
      gstRate: GST_RATE,
      productType: ProductType.VALUE_ADDED,
      status: ProductStatus.APPROVED,
      approvedAt: new Date(now),
      // The storefront lists newest first; keep the order written above.
      createdAt: new Date(now - index * 1000),
      vendor: { connect: { id: vendor.id } },
      category: { connect: { id: categoryId } },
      images: { create: images },
      inventory: { create: { quantity: 0, lowStockThreshold: 10 } },
    });
  }
  // All or nothing, so an interrupted first deploy is simply retried.
  await prisma.$transaction(rows.map((data) => prisma.product.create({ data })));
  console.log(`Created ${rows.length} starter products with zero stock.`);
}

bootstrapCatalogue()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
