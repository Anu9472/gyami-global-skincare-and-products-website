import { type ConfigService } from "@nestjs/config";
import { type JwtService } from "@nestjs/jwt";
import { Role, UserStatus, VerificationOtpPurpose } from "@prisma/client";
import { hash } from "bcryptjs";
import { describe, expect, it, vi } from "vitest";
import { AuthService } from "../src/auth/auth.service";
import { CustomerEmailOtpService } from "../src/auth/customer-email-otp.service";
import type { CustomerOtpProvider } from "../src/auth/customer-otp-provider";
import type { EmailMessage, EmailProvider } from "../src/auth/email-provider";
import type { PrismaService } from "../src/database/prisma.service";

const purpose = VerificationOtpPurpose.ACCOUNT_VERIFICATION;
const user = {
  id: "customer-user",
  email: "asha@example.com",
  mobile: "9876543210",
  mobileVerifiedAt: null,
  emailVerifiedAt: null as Date | null,
  role: Role.CUSTOMER,
  status: UserStatus.ACTIVE,
};

function codeService(recent: unknown[] = [], send = vi.fn().mockResolvedValue(undefined)) {
  const create = vi.fn().mockResolvedValue({ id: "otp-id" });
  const deleteMany = vi.fn().mockResolvedValue({ count: 0 });
  const updateMany = vi.fn().mockResolvedValue({ count: 1 });
  const findFirst = vi.fn();
  const prisma = {
    verificationOtp: {
      create,
      deleteMany,
      updateMany,
      findFirst,
      findMany: vi.fn().mockResolvedValue(recent),
    },
    $transaction: vi.fn((operations: Promise<unknown>[]) => Promise.all(operations)),
  } as unknown as PrismaService;
  const email = {
    send,
    isConfigured: vi.fn().mockResolvedValue(true),
  } as unknown as EmailProvider;
  return {
    service: new CustomerEmailOtpService(prisma, email),
    send,
    create,
    deleteMany,
    updateMany,
    findFirst,
  };
}

describe("customer codes by email", () => {
  it("emails a code, stores only its hash and ties it to the address", async () => {
    const { service, send, create } = codeService();
    await expect(service.send(user, purpose)).resolves.toBe(true);
    const message = send.mock.calls[0]?.[0] as EmailMessage;
    expect(message.to).toBe(user.email);
    const code = /\b\d{6}\b/.exec(message.text)?.[0] ?? "";
    expect(code).toHaveLength(6);
    const { data } = create.mock.calls[0]?.[0] as {
      data: { codeHash: string; newEmail: string };
    };
    expect(data.newEmail).toBe(user.email);
    expect(data.codeHash).not.toContain(code);
  });

  it("does not send again within the cooldown and stops after five an hour", async () => {
    const entry = (age: number, consumedAt: Date | null) => ({
      createdAt: new Date(Date.now() - age),
      consumedAt,
      newEmail: user.email,
    });
    const cooling = codeService([entry(5_000, null)]);
    await expect(cooling.service.send(user, purpose)).resolves.toBe(false);
    const limited = codeService(
      Array.from({ length: 5 }, () => entry(120_000, new Date())),
    );
    await expect(limited.service.send(user, purpose)).rejects.toThrow("Too many codes");
    expect(cooling.send).not.toHaveBeenCalled();
    expect(limited.send).not.toHaveBeenCalled();
  });

  it("drops the code when the email could not be sent", async () => {
    const failing = codeService([], vi.fn().mockRejectedValue(new Error("HTTP 401")));
    await expect(failing.service.send(user, purpose)).rejects.toThrow("could not email");
    expect(failing.deleteMany).toHaveBeenLastCalledWith({ where: { id: "otp-id" } });
  });

  it("accepts the right code once and rejects wrong or exhausted ones", async () => {
    const challenge = { id: "otp-id", codeHash: await hash("123456", 4) };
    const { service, findFirst, updateMany } = codeService();
    findFirst.mockResolvedValue(challenge);
    await expect(service.consume(user, purpose, "654321")).rejects.toThrow("invalid or expired");
    await expect(service.consume(user, purpose, "123456")).resolves.toBeUndefined();
    updateMany.mockResolvedValue({ count: 0 });
    await expect(service.consume(user, purpose, "123456")).rejects.toThrow("invalid or expired");
  });
});

describe("customer sign-in with emailed codes", () => {
  function authService(found: typeof user | null, msg91Ready = false) {
    const send = vi.fn().mockResolvedValue(true);
    const consume = vi.fn().mockResolvedValue(undefined);
    const update = vi.fn().mockResolvedValue(found);
    const prisma = {
      user: {
        findFirst: vi.fn().mockResolvedValue(found),
        findUnique: vi.fn().mockResolvedValue(found),
        update,
      },
      customerProfile: {
        findUniqueOrThrow: vi
          .fn()
          .mockResolvedValue({ id: "profile", firstName: "Asha", lastName: "" }),
      },
    } as unknown as PrismaService;
    const jwt = {
      signAsync: vi.fn().mockResolvedValue("signed"),
      verifyAsync: vi
        .fn()
        .mockResolvedValue({ sub: user.id, type: "customer_account_verification" }),
    } as unknown as JwtService;
    const config = {
      get: vi.fn((_key: string, fallback?: unknown) => fallback),
      getOrThrow: vi.fn().mockReturnValue("secret"),
    } as unknown as ConfigService;
    const service = new AuthService(
      prisma,
      jwt,
      config,
      undefined,
      {
        isConfigured: vi.fn().mockResolvedValue(msg91Ready),
        getClientConfiguration: vi.fn().mockResolvedValue({ provider: "MSG91_WIDGET" }),
      } as unknown as CustomerOtpProvider,
      undefined,
      {
        send,
        consume,
        isConfigured: vi.fn().mockResolvedValue(true),
        expiresInMinutes: 10,
        resendAfterSeconds: 30,
      } as unknown as CustomerEmailOtpService,
    );
    return { service, send, consume, update };
  }

  it("answers a password reset the same way whether or not the account exists", async () => {
    const known = authService(user);
    const unknown = authService(null);
    const answer = await known.service.forgotPassword({ emailOrMobile: user.email });
    expect(answer).toMatchObject({ otp: { provider: "EMAIL" } });
    expect(await unknown.service.forgotPassword({ emailOrMobile: user.email })).toEqual(answer);
    expect(known.send).toHaveBeenCalledWith(user, VerificationOtpPurpose.PASSWORD_RESET);
    expect(unknown.send).not.toHaveBeenCalled();
  });

  it("verifies the email, not the mobile number, and signs the customer in", async () => {
    const { service, consume, update } = authService(user);
    await expect(
      service.verifyCustomerAccountOtp("challenge", undefined, "123456"),
    ).resolves.toMatchObject({ customer: { mobileVerified: false } });
    expect(consume).toHaveBeenCalledWith(user, purpose, "123456");
    const { data } = update.mock.calls[0]?.[0] as { data: Record<string, unknown> };
    expect(data.emailVerifiedAt).toBeInstanceOf(Date);
    expect(data).not.toHaveProperty("mobileVerifiedAt");
  });

  it("asks for a code only until the email is verified", async () => {
    const passwordHash = await hash("StrongPass1", 4);
    const input = { emailOrMobile: user.email, password: "StrongPass1" };
    const fresh = authService({ ...user, passwordHash } as typeof user);
    await expect(fresh.service.login(input)).resolves.toMatchObject({
      verificationRequired: true,
      maskedDestination: "as***@example.com",
    });
    const verified = authService({
      ...user,
      passwordHash,
      emailVerifiedAt: new Date(),
    } as typeof user);
    await expect(verified.service.login(input)).resolves.toHaveProperty("accessToken");
    expect(verified.send).not.toHaveBeenCalled();
  });

  it("switches to SMS once MSG91 is set up", async () => {
    const { service, send } = authService(user, true);
    await expect(
      service.forgotPassword({ emailOrMobile: user.email }),
    ).resolves.toMatchObject({ otp: { provider: "MSG91_WIDGET" } });
    expect(send).not.toHaveBeenCalled();
  });
});
