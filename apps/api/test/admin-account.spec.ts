import type { ConfigService } from "@nestjs/config";
import { Role, UserStatus } from "@prisma/client";
import { compare, hash } from "bcryptjs";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { AdminAccountService } from "../src/auth/admin-account.service";
import type { EmailProvider } from "../src/auth/email-provider";
import type { PrismaService } from "../src/database/prisma.service";

let passwordHash: string;
let codeHash: string;
beforeAll(async () => {
  [passwordHash, codeHash] = await Promise.all([hash("CurrentPass1", 4), hash("123456", 4)]);
});

function setup({
  user = {},
  configured = true,
  otp = null as Record<string, unknown> | null,
  attemptsLeft = true,
} = {}) {
  const admin = { id: "admin-id", email: "old@gyami.test", role: Role.ADMIN, status: UserStatus.ACTIVE, passwordHash, ...user };
  const prisma = {
    user: {
      findUnique: vi.fn(({ where }: { where: { id?: string; email?: string } }) =>
        Promise.resolve(where.id === admin.id || where.email === admin.email ? admin : null)),
      findUniqueOrThrow: vi.fn().mockResolvedValue(admin),
      update: vi.fn().mockResolvedValue(admin),
    },
    passwordResetToken: { findFirst: vi.fn().mockResolvedValue(null), create: vi.fn(), deleteMany: vi.fn() },
    verificationOtp: {
      findFirst: vi.fn().mockResolvedValue(otp),
      updateMany: vi.fn().mockResolvedValue({ count: attemptsLeft ? 1 : 0 }),
      create: vi.fn(),
      deleteMany: vi.fn(),
    },
    auditLog: { create: vi.fn() },
    $transaction: vi.fn((work: unknown): unknown =>
      typeof work === "function" ? (work as (tx: unknown) => unknown)(prisma) : Promise.all(work as unknown[])),
  };
  const email = { isConfigured: vi.fn().mockResolvedValue(configured), send: vi.fn().mockResolvedValue(undefined) };
  const values: Record<string, string> = { NODE_ENV: "production", ADMIN_WEB_URL: "https://shop.test/admin" };
  const config = { get: (key: string, fallback?: string) => values[key] ?? fallback };
  const service = new AdminAccountService(
    prisma as unknown as PrismaService,
    config as unknown as ConfigService,
    email as unknown as EmailProvider,
  );
  return { service, prisma, email };
}

describe("administrator password reset", () => {
  it("emails an admin-panel link and never returns it in production", async () => {
    const { service, email } = setup();
    const result = await service.forgotPassword({ email: " OLD@gyami.test " });
    expect(Object.keys(result)).toEqual(["message"]);
    expect(email.send).toHaveBeenCalledWith(expect.objectContaining({
      to: "old@gyami.test",
      text: expect.stringMatching(/https:\/\/shop\.test\/admin\/reset-password\?token=[a-f0-9]{64}\n/) as string,
    }));
  });

  it("answers the same for unknown and non-admin accounts and sends nothing", async () => {
    const known = await setup().service.forgotPassword({ email: "old@gyami.test" });
    const unknown = setup();
    expect(await unknown.service.forgotPassword({ email: "nobody@gyami.test" })).toEqual(known);
    const customer = setup({ user: { role: Role.CUSTOMER } });
    expect(await customer.service.forgotPassword({ email: "old@gyami.test" })).toEqual(known);
    expect(unknown.email.send).not.toHaveBeenCalled();
    expect(customer.email.send).not.toHaveBeenCalled();
  });

  it("says so when email sending is not configured", async () => {
    await expect(setup({ configured: false }).service.forgotPassword({ email: "nobody@gyami.test" })).rejects.toThrow("not set up yet");
  });
});

describe("administrator password change", () => {
  const input = { currentPassword: "CurrentPass1", newPassword: "BrandNewPass2", confirmNewPassword: "BrandNewPass2" };
  it("stores the new password and revokes sessions", async () => {
    const { service, prisma } = setup();
    await service.changePassword("admin-id", input);
    const [{ data }] = prisma.user.update.mock.calls[0] as [{ data: { passwordHash: string; refreshTokenHash: null } }];
    expect(await compare("BrandNewPass2", data.passwordHash)).toBe(true);
    expect(data.refreshTokenHash).toBeNull();
  });
  it("rejects a wrong current password and non-admins", async () => {
    await expect(setup().service.changePassword("admin-id", { ...input, currentPassword: "nope" })).rejects.toThrow("Current password is incorrect");
    await expect(setup({ user: { role: Role.VENDOR } }).service.changePassword("admin-id", input)).rejects.toThrow("Administrator access");
  });
});

describe("administrator email change", () => {
  const otp = () => ({ id: "otp", newEmail: "new@gyami.test", codeHash });
  it("sends the code to the new address without changing the account", async () => {
    const { service, prisma, email } = setup();
    const result = await service.requestEmailChange("admin-id", { currentPassword: "CurrentPass1", newEmail: "New@gyami.test" });
    expect(result).not.toHaveProperty("developmentCode");
    expect(email.send).toHaveBeenCalledWith(expect.objectContaining({ to: "new@gyami.test" }));
    expect(prisma.user.update).not.toHaveBeenCalled();
  });
  it("switches the email on the right code, kills old links and tells the old address", async () => {
    const { service, prisma, email } = setup({ otp: otp() });
    await expect(service.confirmEmailChange("admin-id", { code: "123456" })).resolves.toMatchObject({ email: "new@gyami.test" });
    expect(prisma.user.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ email: "new@gyami.test" }) as object }));
    expect(prisma.passwordResetToken.deleteMany).toHaveBeenCalled();
    expect(email.send).toHaveBeenCalledWith(expect.objectContaining({ to: "old@gyami.test" }));
  });
  it("rejects a wrong code, and even the right one after too many attempts", async () => {
    const wrong = setup({ otp: otp() });
    await expect(wrong.service.confirmEmailChange("admin-id", { code: "000000" })).rejects.toThrow("invalid or expired");
    const spent = setup({ otp: otp(), attemptsLeft: false });
    await expect(spent.service.confirmEmailChange("admin-id", { code: "123456" })).rejects.toThrow("invalid or expired");
    expect(wrong.prisma.user.update).not.toHaveBeenCalled();
    expect(spent.prisma.user.update).not.toHaveBeenCalled();
  });
});
