import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from "@nestjs/common";
import { type User, VerificationOtpPurpose } from "@prisma/client";
import { compare, hash } from "bcryptjs";
import { randomInt } from "node:crypto";
import { PrismaService } from "../database/prisma.service";
import { EmailProvider } from "./email-provider";

const RESEND_COOLDOWN_SECONDS = 30;
const CODE_TTL_MINUTES = 10;
const MAX_CODE_ATTEMPTS = 5;
const MAX_CODES_PER_HOUR = 5;
const HOUR_MS = 60 * 60_000;
const INVALID_CODE = "Verification code is invalid or expired";

type CodeRecipient = Pick<User, "id" | "email">;

/** Emails customers their sign-up and password-reset codes. */
@Injectable()
export class CustomerEmailOtpService {
  private readonly logger = new Logger(CustomerEmailOtpService.name);
  readonly expiresInMinutes = CODE_TTL_MINUTES;
  readonly resendAfterSeconds = RESEND_COOLDOWN_SECONDS;

  constructor(
    private readonly prisma: PrismaService,
    private readonly email: EmailProvider,
  ) {}

  isConfigured(): Promise<boolean> {
    return this.email.isConfigured();
  }

  /** Returns false when the code sent moments ago is still the one to use. */
  async send(user: CodeRecipient, purpose: VerificationOtpPurpose): Promise<boolean> {
    if (!user.email)
      throw new BadRequestException(
        "This account has no email address to send a verification code to",
      );
    const recent = await this.prisma.verificationOtp.findMany({
      where: {
        userId: user.id,
        purpose,
        newEmail: { not: null },
        createdAt: { gt: new Date(Date.now() - HOUR_MS) },
      },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true, consumedAt: true, newEmail: true },
    });
    const latest = recent[0];
    if (
      latest &&
      !latest.consumedAt &&
      latest.newEmail === user.email &&
      Date.now() - latest.createdAt.getTime() < RESEND_COOLDOWN_SECONDS * 1000
    )
      return false;
    if (recent.length >= MAX_CODES_PER_HOUR)
      throw new HttpException(
        "Too many codes were requested. Please try again in an hour.",
        HttpStatus.TOO_MANY_REQUESTS,
      );

    const code = randomInt(100_000, 1_000_000).toString();
    const codeHash = await hash(code, 12);
    const now = new Date();
    // Replaced codes are kept for an hour so they count towards the limit.
    const [, , created] = await this.prisma.$transaction([
      this.prisma.verificationOtp.deleteMany({
        where: {
          userId: user.id,
          purpose,
          createdAt: { lte: new Date(now.getTime() - HOUR_MS) },
        },
      }),
      this.prisma.verificationOtp.updateMany({
        where: { userId: user.id, purpose, consumedAt: null },
        data: { consumedAt: now },
      }),
      this.prisma.verificationOtp.create({
        data: {
          userId: user.id,
          purpose,
          codeHash,
          // Ties the code to the address it was sent to.
          newEmail: user.email,
          expiresAt: new Date(now.getTime() + CODE_TTL_MINUTES * 60_000),
        },
      }),
    ]);
    const isReset = purpose === VerificationOtpPurpose.PASSWORD_RESET;
    try {
      await this.email.send({
        to: user.email,
        subject: isReset
          ? "Reset your GYAMI Global password"
          : "Your GYAMI Global verification code",
        text: `Your verification code is ${code}\n\nEnter it on the GYAMI Global website to ${isReset ? "choose a new password" : "verify your account"}. It expires in ${CODE_TTL_MINUTES} minutes. Never share this code with anyone. If you did not ask for it, ignore this email.`,
      });
    } catch (error) {
      this.logger.error(
        `Customer code email failed: ${error instanceof Error ? error.message : "unknown error"}`,
      );
      await this.prisma.verificationOtp.deleteMany({ where: { id: created.id } });
      throw new ServiceUnavailableException(
        "We could not email your verification code. Please sign in again in a few minutes to get a new one.",
      );
    }
    return true;
  }

  /** Uses up the code, or throws when it is wrong, expired or already used. */
  async consume(
    user: CodeRecipient,
    purpose: VerificationOtpPurpose,
    code: string,
  ): Promise<void> {
    if (!user.email) throw new BadRequestException(INVALID_CODE);
    const challenge = await this.prisma.verificationOtp.findFirst({
      where: {
        userId: user.id,
        purpose,
        newEmail: user.email,
        consumedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: "desc" },
    });
    if (!challenge) throw new BadRequestException(INVALID_CODE);
    // Count the attempt before comparing so parallel guesses cannot exceed the limit.
    const attempt = await this.prisma.verificationOtp.updateMany({
      where: { id: challenge.id, attempts: { lt: MAX_CODE_ATTEMPTS } },
      data: { attempts: { increment: 1 } },
    });
    if (attempt.count !== 1 || !(await compare(code, challenge.codeHash)))
      throw new BadRequestException(INVALID_CODE);
    const consumed = await this.prisma.verificationOtp.updateMany({
      where: { id: challenge.id, consumedAt: null },
      data: { consumedAt: new Date() },
    });
    if (consumed.count !== 1) throw new BadRequestException(INVALID_CODE);
  }
}
