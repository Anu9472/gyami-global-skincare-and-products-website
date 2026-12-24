import { PrismaClient, Role } from "@prisma/client";
import { hash } from "bcryptjs";

// Creates the owner's own customer login from CUSTOMER_EMAIL and
// CUSTOMER_PASSWORD, so the storefront can be used before the SMS provider
// (MSG91) is connected. The account is marked as verified because the owner
// supplies it directly; every other customer still verifies by OTP.
//
// Skipped when neither value is set. An existing account is never changed, so
// later deploys do not reset its password.

const prisma = new PrismaClient();

async function bootstrapCustomer() {
  const email = process.env.CUSTOMER_EMAIL?.trim().toLowerCase();
  const password = process.env.CUSTOMER_PASSWORD;
  const mobile = process.env.CUSTOMER_MOBILE?.trim() || undefined;
  if (!email && !password) return;
  if (!email || !password || password.length < 12) {
    throw new Error(
      "CUSTOMER_EMAIL and a CUSTOMER_PASSWORD of at least 12 characters must be set together",
    );
  }
  if (mobile && !/^[6-9]\d{9}$/.test(mobile)) {
    throw new Error("CUSTOMER_MOBILE must be a 10-digit Indian mobile number");
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    if (existing.role !== Role.CUSTOMER) {
      throw new Error("CUSTOMER_EMAIL must be different from ADMIN_EMAIL");
    }
    return;
  }

  const verifiedAt = new Date();
  await prisma.user.create({
    data: {
      email,
      mobile,
      passwordHash: await hash(password, 12),
      role: Role.CUSTOMER,
      emailVerifiedAt: verifiedAt,
      mobileVerifiedAt: verifiedAt,
      customerProfile: {
        create: {
          firstName: process.env.CUSTOMER_FIRST_NAME?.trim() || "GYAMI",
          lastName: process.env.CUSTOMER_LAST_NAME?.trim() || "Customer",
          cart: { create: {} },
        },
      },
    },
  });
  console.log("Created the owner's customer account.");
}

bootstrapCustomer()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
