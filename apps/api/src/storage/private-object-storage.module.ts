import { Global, Module } from "@nestjs/common";
import { FieldEncryptionService } from "../common/field-encryption.service";
import { PrivateObjectStorageService } from "./private-object-storage.service";

@Global()
@Module({
  providers: [PrivateObjectStorageService, FieldEncryptionService],
  exports: [PrivateObjectStorageService],
})
export class PrivateObjectStorageModule {}
