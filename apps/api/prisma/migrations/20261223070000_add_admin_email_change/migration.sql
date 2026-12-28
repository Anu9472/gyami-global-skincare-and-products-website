ALTER TYPE "VerificationOtpPurpose" ADD VALUE 'ADMIN_EMAIL_CHANGE';

ALTER TABLE "VerificationOtp" ADD COLUMN "newEmail" TEXT;
