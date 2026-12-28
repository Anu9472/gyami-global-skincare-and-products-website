import { Global, Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { PassportModule } from "@nestjs/passport";
import { AuthController } from "./auth.controller";
import { AdminAccountService } from "./admin-account.service";
import { AuthService } from "./auth.service";
import { CustomerEmailOtpService } from "./customer-email-otp.service";
import { EmailProvider } from "./email-provider";
import { JwtAuthGuard } from "./jwt-auth.guard";
import { JwtStrategy } from "./jwt.strategy";
import { RolesGuard } from "../common/roles.guard";
import { NotificationsModule } from "../notifications/notifications.module";
import { CustomerOtpProvider } from "./customer-otp-provider";
import { GoogleIdentityService } from "./google-identity.service";

@Global()
@Module({
  imports: [
    PassportModule.register({ defaultStrategy: "jwt" }),
    JwtModule.register({}),
    NotificationsModule,
  ],
  controllers: [AuthController],
  providers: [AuthService, AdminAccountService, EmailProvider, CustomerEmailOtpService, CustomerOtpProvider, GoogleIdentityService, JwtStrategy, JwtAuthGuard, RolesGuard],
  exports: [JwtAuthGuard, RolesGuard],
})
export class AuthModule {}
