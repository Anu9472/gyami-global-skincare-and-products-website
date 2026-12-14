import { IsEnum, IsOptional, IsString, IsUrl, IsUUID, MaxLength } from "class-validator";
import { OrderStatus, PaymentMethod } from "@prisma/client";
export class CreateOrderDto {
  @IsUUID() quoteId!: string;
  @IsUUID() addressId!: string;
  @IsEnum(PaymentMethod) paymentMethod!: PaymentMethod;
}
export class UpdateOrderStatusDto {
  @IsEnum(OrderStatus) status!: OrderStatus;
}
export class CancelItemDto {
  @IsString() @MaxLength(500) reason!: string;
}

/** Admin fulfilment update; courier and tracking details apply when shipping. */
export class AdminOrderStatusDto extends UpdateOrderStatusDto {
  @IsOptional() @IsString() @MaxLength(80) courier?: string;
  @IsOptional() @IsString() @MaxLength(80) awb?: string;
  @IsOptional() @IsUrl({ require_protocol: true }) @MaxLength(500) trackingUrl?: string;
}
