import { marketplaceApi } from '../api';
import type { CustomerOtpChallenge, CustomerOtpProof } from '../api/types';
import { resendMsg91Otp, startMsg91Otp, verifyMsg91Otp } from './msg91OtpWidget';

export interface OtpDelivery {
  challenge: CustomerOtpChallenge;
  requestId?: string;
}

/** Emailed codes are already on their way; the MSG91 widget sends SMS codes from the browser. */
export async function startCustomerOtp(challenge: CustomerOtpChallenge): Promise<OtpDelivery> {
  if (challenge.otp.provider === 'EMAIL') return { challenge };
  return { challenge, requestId: await startMsg91Otp(challenge.challengeToken, challenge.otp) };
}

export async function resendCustomerOtp({ challenge, requestId }: OtpDelivery): Promise<OtpDelivery> {
  if (challenge.otp.provider === 'EMAIL') {
    const next = await marketplaceApi.resendCustomerOtp(challenge.challengeToken);
    return { challenge: { ...next, maskedDestination: challenge.maskedDestination } };
  }
  return { challenge, requestId: await resendMsg91Otp(challenge.otp, requestId) };
}

export async function proveCustomerOtp({ challenge, requestId }: OtpDelivery, code: string): Promise<CustomerOtpProof> {
  if (challenge.otp.provider === 'EMAIL') return { code };
  return { accessToken: await verifyMsg91Otp(challenge.otp, code, requestId) };
}
