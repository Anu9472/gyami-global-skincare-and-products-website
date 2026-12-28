import { Prisma, PrismaClient, ProductType, Role, UserStatus, VendorStatus } from "@prisma/client";
import { hash } from "bcryptjs";
import { randomBytes } from "node:crypto";

// GYAMI sells only its own products. Admin-created products are stored under
// one approved "store" vendor record (see ProductsService.storeVendorId). This
// idempotent bootstrap makes sure that record exists on a fresh production
// database, plus the two starter categories, so the admin can add products
// straight after the first deploy.
//
// - Skips vendor creation when STORE_VENDOR_ID is set or any approved vendor
//   already exists. It never changes another vendor.
// - The store vendor's user account is SUSPENDED with a random password, so
//   nobody can sign in to the vendor panel with it.
// - Optional: STORE_BUSINESS_NAME, STORE_BUSINESS_EMAIL, STORE_BUSINESS_MOBILE,
//   STORE_PICKUP_PINCODE (Shiprocket pickup pincode), STORE_GSTIN.
// - While STORE_TRIAL_DATA=true, STORE_TRIAL_PICKUP_PINCODE stands in for a
//   missing STORE_PICKUP_PINCODE so checkout can be shown. The real pincode
//   always wins, and ending the trial removes the stand-in.

const prisma = new PrismaClient();

const STORE_USER_EMAIL = "store-vendor@gyami.invalid";

const optional = (key: string) => process.env[key]?.trim() || undefined;

async function bootstrapStoreVendor() {
  const configuredId = optional("STORE_VENDOR_ID");
  if (configuredId) {
    const configured = await prisma.vendor.findUnique({
      where: { id: configuredId },
      select: { status: true },
    });
    if (configured?.status !== VendorStatus.APPROVED) {
      throw new Error("STORE_VENDOR_ID does not name an approved vendor");
    }
  } else {
    await ensureStoreVendor();
  }
  await ensureStarterCategories();
  await ensureCommissionRules();
}

async function ensureStoreVendor() {
  const realPincode = optional("STORE_PICKUP_PINCODE");
  const trialPincode = optional("STORE_TRIAL_PICKUP_PINCODE");
  const trial = optional("STORE_TRIAL_DATA") === "true";
  const details = {
    businessName: optional("STORE_BUSINESS_NAME") ?? "GYAMI Global",
    businessEmail: optional("STORE_BUSINESS_EMAIL"),
    businessMobile: optional("STORE_BUSINESS_MOBILE"),
    pickupPincode: realPincode ?? (trial ? trialPincode : undefined),
    gstin: optional("STORE_GSTIN"),
  };
  if (details.pickupPincode && !/^[1-9]\d{5}$/.test(details.pickupPincode)) {
    throw new Error("The store pickup pincode must be a 6-digit Indian pincode");
  }

  const storeUser = await prisma.user.findUnique({
    where: { email: STORE_USER_EMAIL },
    include: { vendor: true },
  });
  if (storeUser?.vendor) {
    // Keep the store's own record in step with any details set later.
    const updates: Prisma.VendorUpdateInput = Object.fromEntries(
      Object.entries(details).filter(([, value]) => value !== undefined),
    );
    // Without a real pincode, checkout must stop once the trial is over.
    if (!details.pickupPincode && storeUser.vendor.pickupPincode === trialPincode) {
      updates.pickupPincode = null;
    }
    await prisma.vendor.update({ where: { id: storeUser.vendor.id }, data: updates });
    return;
  }

  const approved = await prisma.vendor.findFirst({
    where: { status: VendorStatus.APPROVED },
    select: { id: true },
  });
  if (approved) return;

  const user =
    storeUser ??
    (await prisma.user.create({
      data: {
        email: STORE_USER_EMAIL,
        passwordHash: await hash(randomBytes(32).toString("base64url"), 12),
        role: Role.VENDOR,
        status: UserStatus.SUSPENDED,
      },
    }));
  if (user.role !== Role.VENDOR) {
    throw new Error(`${STORE_USER_EMAIL} exists but is not a vendor account`);
  }
  const now = new Date();
  await prisma.vendor.create({
    data: {
      userId: user.id,
      ...details,
      businessName: details.businessName,
      ownerName: details.businessName,
      businessAddress: {},
      status: VendorStatus.APPROVED,
      approvedAt: now,
    },
  });
  console.log(`Created the approved store vendor "${details.businessName}".`);
}

async function ensureStarterCategories() {
  if ((await prisma.category.count()) > 0) return;
  await prisma.category.createMany({
    data: [
      { name: "Skincare", slug: "skincare", sortOrder: 0 },
      { name: "Home Care", slug: "home-care", sortOrder: 1 },
    ],
    skipDuplicates: true,
  });
  console.log("Created the starter categories Skincare and Home Care.");
}

/**
 * Orders are refused without a commission rule for the product type. The store
 * sells its own products, so nothing is deducted until a rule is added.
 */
async function ensureCommissionRules() {
  if ((await prisma.commissionRule.count()) > 0) return;
  await prisma.commissionRule.createMany({
    data: Object.values(ProductType).map((productType) => ({
      productType,
      percentage: 0,
      effectiveFrom: new Date(),
    })),
  });
  console.log("Created 0% commission rules for the store's own products.");
}

bootstrapStoreVendor()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
