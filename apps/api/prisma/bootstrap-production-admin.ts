import { PrismaClient, Role, UserStatus } from "@prisma/client";
import { hash } from "bcryptjs";

const prisma = new PrismaClient();

/**
 * Creates the first administrator. Once one exists, ADMIN_EMAIL and
 * ADMIN_PASSWORD are ignored, so an email or password changed in the admin
 * panel is never undone (and the old sign-in never recreated) by a redeploy.
 *
 * ADMIN_RECOVERY=true is the way back in for an owner who has lost both: it
 * applies ADMIN_EMAIL and ADMIN_PASSWORD to the existing administrator.
 */
async function bootstrapProductionAdmin() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password || password.length < 12) {
    throw new Error(
      "ADMIN_EMAIL and an ADMIN_PASSWORD of at least 12 characters are required for the production admin bootstrap",
    );
  }

  const admins = await prisma.user.findMany({
    where: { role: Role.ADMIN },
    select: { id: true, email: true },
  });
  const recovering = process.env.ADMIN_RECOVERY === "true";
  if (admins.length && !recovering) return;

  const owner = await prisma.user.findUnique({ where: { email } });
  if (owner && owner.role !== Role.ADMIN) {
    throw new Error("ADMIN_EMAIL is already assigned to a non-administrator account");
  }
  const passwordHash = await hash(password, 12);

  if (!admins.length) {
    await prisma.user.create({ data: { email, passwordHash, role: Role.ADMIN } });
    return;
  }

  const target =
    admins.find((admin) => admin.email === email) ??
    (admins.length === 1 ? admins[0] : undefined);
  if (!target) {
    throw new Error(
      "ADMIN_RECOVERY found several administrators; set ADMIN_EMAIL to the one to recover",
    );
  }
  await prisma.$transaction([
    prisma.user.update({
      where: { id: target.id },
      data: {
        email,
        passwordHash,
        status: UserStatus.ACTIVE,
        refreshTokenHash: null,
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    }),
    prisma.passwordResetToken.deleteMany({ where: { userId: target.id } }),
    prisma.auditLog.create({
      data: { action: "ADMIN_RECOVERED", entityType: "User", entityId: target.id },
    }),
  ]);
  console.warn(
    "Administrator sign-in was reset from ADMIN_EMAIL and ADMIN_PASSWORD. Remove ADMIN_RECOVERY now, or every restart will reset it again.",
  );
}

bootstrapProductionAdmin().finally(async () => prisma.$disconnect());
