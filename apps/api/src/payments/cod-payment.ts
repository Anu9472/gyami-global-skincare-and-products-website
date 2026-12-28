import { PaymentMethod, PaymentStatus, Prisma } from "@prisma/client";

/** The courier collects cash on delivery, so a delivered COD order is paid. */
export async function markCodCollected(
  tx: Prisma.TransactionClient,
  masterOrderId: string,
): Promise<void> {
  await tx.payment.updateMany({
    where: {
      masterOrderId,
      method: PaymentMethod.COD,
      status: PaymentStatus.PENDING,
    },
    data: { status: PaymentStatus.PAID, verifiedAt: new Date() },
  });
}
