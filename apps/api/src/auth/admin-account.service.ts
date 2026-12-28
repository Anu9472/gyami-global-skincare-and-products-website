import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  Prisma,
  Role,
  UserStatus,
  VerificationOtpPurpose,
} from "@prisma/client";
import { compare, hash } from "bcryptjs";
import { createHash, randomBytes, randomInt } from "node:crypto";
import { PrismaService } from "../database/prisma.service";
import type {
  AdminForgotPasswordDto,
  ChangeAdminPasswordDto,
  RequestAdminEmailChangeDto,
  VerifyOtpDto,
} from "./auth.dto";
import { EmailProvider } from "./email-provider";

const RESEND_COOLDOWN_MS = 30_000;
const EMAIL_CODE_TTL_MINUTES = 10;
const MAX_CODE_ATTEMPTS = 5;
const INVALID_CODE = "Verification code is invalid or expired";

/** Lets administrators recover and change their own sign-in details. */
@Injectable()
export class AdminAccountService {
  private readonly logger = new Logger(AdminAccountService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly email: EmailProvider,
  ) {}

  async forgotPassword(
    input: AdminForgotPasswordDto,
  ): Promise<Record<string, unknown>> {
    // Checked before the account lookup so the answer never depends on whether
    // the address belongs to an administrator.
    await this.assertEmailAvailable(
      "Reset emails are not set up yet. The site owner can recover this account from the hosting settings (ADMIN_RECOVERY).",
    );
    const response: Record<string, unknown> = {
      message:
        "If this email belongs to an administrator, a reset link has been sent.",
    };
    const user = await this.prisma.user.findUnique({
      where: { email: input.email.trim().toLowerCase() },
    });
    if (
      !user?.email ||
      user.role !== Role.ADMIN ||
      user.status !== UserStatus.ACTIVE
    )
      return response;

    const recent = await this.prisma.passwordResetToken.findFirst({
      where: {
        userId: user.id,
        usedAt: null,
        createdAt: { gt: new Date(Date.now() - RESEND_COOLDOWN_MS) },
      },
      select: { id: true },
    });
    if (recent) return response;

    const token = randomBytes(32).toString("hex");
    const ttlMinutes = Math.max(
      5,
      Number(this.config.get<string>("PASSWORD_RESET_TTL_MINUTES", "30")),
    );
    await this.prisma.$transaction([
      this.prisma.passwordResetToken.deleteMany({ where: { userId: user.id } }),
      this.prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash: createHash("sha256").update(token).digest("hex"),
          expiresAt: new Date(Date.now() + ttlMinutes * 60_000),
        },
      }),
    ]);
    const adminUrl = this.config
      .get<string>("ADMIN_WEB_URL", "http://localhost:5175")
      .replace(/\/$/, "");
    const resetUrl = `${adminUrl}/reset-password?token=${token}`;
    // Not awaited: a slower answer would reveal that the account exists.
    this.sendInBackground({
      to: user.email,
      subject: "Reset your GYAMI admin password",
      text: `Open this link to choose a new password for the GYAMI admin panel:\n\n${resetUrl}\n\nThe link works once and expires in ${ttlMinutes} minutes. If you did not ask for this, ignore this email; your password has not changed.`,
    });
    if (!this.isProduction()) response.developmentResetUrl = resetUrl;
    return response;
  }

  async changePassword(
    userId: string,
    input: ChangeAdminPasswordDto,
  ): Promise<{ message: string }> {
    if (input.newPassword !== input.confirmNewPassword)
      throw new BadRequestException("New password confirmation does not match");
    if (input.currentPassword === input.newPassword)
      throw new BadRequestException(
        "New password must be different from the current password",
      );
    await this.requireAdmin(userId, input.currentPassword);
    const passwordHash = await hash(input.newPassword, 12);
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: {
          passwordHash,
          refreshTokenHash: null,
          failedLoginAttempts: 0,
          lockedUntil: null,
        },
      }),
      this.prisma.passwordResetToken.deleteMany({ where: { userId } }),
      this.prisma.auditLog.create({
        data: {
          actorId: userId,
          action: "ADMIN_PASSWORD_CHANGED",
          entityType: "User",
          entityId: userId,
        },
      }),
    ]);
    return { message: "Password changed. Please sign in again." };
  }

  async requestEmailChange(
    userId: string,
    input: RequestAdminEmailChangeDto,
  ): Promise<Record<string, unknown>> {
    const newEmail = input.newEmail.trim().toLowerCase();
    const user = await this.requireAdmin(userId, input.currentPassword);
    if (user.email === newEmail)
      throw new BadRequestException("This is already your sign-in email");
    await this.assertEmailAvailable(
      "Email sending is not set up yet. Add the Brevo details in System status first.",
    );
    if (await this.prisma.user.findUnique({ where: { email: newEmail } }))
      throw new ConflictException("Another account already uses this email");

    const purpose = VerificationOtpPurpose.ADMIN_EMAIL_CHANGE;
    const recent = await this.prisma.verificationOtp.findFirst({
      where: {
        userId,
        purpose,
        consumedAt: null,
        createdAt: { gt: new Date(Date.now() - RESEND_COOLDOWN_MS) },
      },
      select: { id: true },
    });
    if (recent)
      throw new HttpException(
        "Please wait 30 seconds before requesting another code",
        HttpStatus.TOO_MANY_REQUESTS,
      );

    const code = randomInt(100_000, 1_000_000).toString();
    try {
      await this.email.send({
        to: newEmail,
        subject: "Confirm your new GYAMI admin email",
        text: `Your confirmation code is ${code}\n\nEnter it in the GYAMI admin panel to use this address for sign in. It expires in ${EMAIL_CODE_TTL_MINUTES} minutes. If you did not ask for this, ignore this email.`,
      });
    } catch (error) {
      if (this.isProduction()) {
        this.logSendFailure(error);
        throw new ServiceUnavailableException(
          "The confirmation email could not be sent. Check the Brevo details in System status.",
        );
      }
    }
    await this.prisma.$transaction([
      this.prisma.verificationOtp.deleteMany({
        where: { userId, purpose, consumedAt: null },
      }),
      this.prisma.verificationOtp.create({
        data: {
          userId,
          purpose,
          newEmail,
          codeHash: await hash(code, 12),
          expiresAt: new Date(Date.now() + EMAIL_CODE_TTL_MINUTES * 60_000),
        },
      }),
    ]);
    return {
      message: `We sent a 6-digit code to ${newEmail}.`,
      ...(this.isProduction() ? {} : { developmentCode: code }),
    };
  }

  async confirmEmailChange(
    userId: string,
    input: VerifyOtpDto,
  ): Promise<{ message: string; email: string }> {
    const challenge = await this.prisma.verificationOtp.findFirst({
      where: {
        userId,
        purpose: VerificationOtpPurpose.ADMIN_EMAIL_CHANGE,
        consumedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: "desc" },
    });
    if (!challenge?.newEmail) throw new BadRequestException(INVALID_CODE);
    // Count the attempt before comparing so parallel guesses cannot exceed the limit.
    const attempt = await this.prisma.verificationOtp.updateMany({
      where: { id: challenge.id, attempts: { lt: MAX_CODE_ATTEMPTS } },
      data: { attempts: { increment: 1 } },
    });
    if (attempt.count !== 1 || !(await compare(input.code, challenge.codeHash)))
      throw new BadRequestException(INVALID_CODE);

    const newEmail = challenge.newEmail;
    let previousEmail: string | null = null;
    try {
      await this.prisma.$transaction(async (tx) => {
        const consumed = await tx.verificationOtp.updateMany({
          where: { id: challenge.id, consumedAt: null },
          data: { consumedAt: new Date() },
        });
        if (consumed.count !== 1) throw new BadRequestException(INVALID_CODE);
        const before = await tx.user.findUniqueOrThrow({
          where: { id: userId },
          select: { email: true },
        });
        previousEmail = before.email;
        await tx.user.update({
          where: { id: userId },
          data: { email: newEmail, emailVerifiedAt: new Date() },
        });
        // Links already sent to the previous address must stop working.
        await tx.passwordResetToken.deleteMany({ where: { userId } });
        await tx.auditLog.create({
          data: {
            actorId: userId,
            action: "ADMIN_EMAIL_CHANGED",
            entityType: "User",
            entityId: userId,
            previousValue: { email: before.email },
            newValue: { email: newEmail },
          },
        });
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      )
        throw new ConflictException("Another account already uses this email");
      throw error;
    }
    if (previousEmail)
      this.sendInBackground({
        to: previousEmail,
        subject: "Your GYAMI admin email was changed",
        text: `The sign-in email for your GYAMI admin account is now ${newEmail}.\n\nIf you did not make this change, someone else may have access: recover the account from your hosting settings straight away.`,
      });
    return {
      message: "Email changed. Use it the next time you sign in.",
      email: newEmail,
    };
  }

  private async requireAdmin(userId: string, currentPassword: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.role !== Role.ADMIN)
      throw new ForbiddenException("Administrator access is required");
    // 400, not 401: the admin panel treats 401 as an expired session.
    if (!(await compare(currentPassword, user.passwordHash)))
      throw new BadRequestException("Current password is incorrect");
    return user;
  }

  /** Outside production the link or code is returned in the response instead. */
  private async assertEmailAvailable(explanation: string) {
    if (this.isProduction() && !(await this.email.isConfigured()))
      throw new ServiceUnavailableException(explanation);
  }

  private sendInBackground(message: Parameters<EmailProvider["send"]>[0]) {
    void this.email.send(message).catch((error: unknown) => this.logSendFailure(error));
  }

  private logSendFailure(error: unknown) {
    this.logger.error(
      `Administrator email failed: ${error instanceof Error ? error.message : "unknown error"}`,
    );
  }

  private isProduction() {
    return this.config.get<string>("NODE_ENV", "development") === "production";
  }
}
