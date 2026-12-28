import {
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  DeleteObjectCommand,
  S3Client,
  ServerSideEncryption,
} from "@aws-sdk/client-s3";
import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";
import { FieldEncryptionService } from "../common/field-encryption.service";
import { PrismaService } from "../database/prisma.service";

type StorageProvider = "local" | "s3" | "database";

function isCloudflareR2(endpoint?: string): boolean {
  return Boolean(
    endpoint && new URL(endpoint).hostname.endsWith(".r2.cloudflarestorage.com"),
  );
}

@Injectable()
export class PrivateObjectStorageService {
  private readonly provider: StorageProvider;
  private readonly s3?: S3Client;
  private readonly bucket?: string;
  private readonly serverSideEncryption?: ServerSideEncryption;
  private readonly kmsKeyId?: string;

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly encryption: FieldEncryptionService,
  ) {
    this.provider = this.config.getOrThrow<StorageProvider>(
      "DOCUMENT_STORAGE_PROVIDER",
    );
    if (this.provider === "s3") {
      const accessKeyId = this.config.get<string>(
        "DOCUMENT_STORAGE_S3_ACCESS_KEY_ID",
      );
      const secretAccessKey = this.config.get<string>(
        "DOCUMENT_STORAGE_S3_SECRET_ACCESS_KEY",
      );
      this.bucket = this.config.getOrThrow<string>(
        "DOCUMENT_STORAGE_S3_BUCKET",
      );
      // Hosting dashboards store an optional value left blank as "".
      const endpoint =
        this.config.get<string>("DOCUMENT_STORAGE_S3_ENDPOINT")?.trim() ||
        undefined;
      // Cloudflare R2 encrypts every object at rest itself and does not
      // implement the x-amz-server-side-encryption header.
      this.serverSideEncryption = isCloudflareR2(endpoint)
        ? undefined
        : this.config.getOrThrow<ServerSideEncryption>(
            "DOCUMENT_STORAGE_S3_SERVER_SIDE_ENCRYPTION",
          );
      this.kmsKeyId =
        this.config.get<string>("DOCUMENT_STORAGE_S3_KMS_KEY_ID")?.trim() ||
        undefined;
      this.s3 = new S3Client({
        region: this.config.getOrThrow<string>("DOCUMENT_STORAGE_S3_REGION"),
        endpoint,
        forcePathStyle:
          this.config.get<string>("DOCUMENT_STORAGE_S3_FORCE_PATH_STYLE") ===
          "true",
        credentials:
          accessKeyId && secretAccessKey ? { accessKeyId, secretAccessKey } : undefined,
      });
    }
  }

  async put(key: string, bytes: Buffer, contentType: string): Promise<void> {
    this.assertSafeKey(key);
    if (this.provider === "local") {
      const absolute = this.resolveLocalPath(key);
      await mkdir(dirname(absolute), { recursive: true });
      await writeFile(absolute, bytes, { flag: "wx" });
      return;
    }
    if (this.provider === "database") {
      const data = this.encryption.encryptBytes(bytes);
      await this.prisma.privateObject.upsert({
        where: { key },
        create: { key, contentType, data },
        update: { contentType, data },
      });
      return;
    }
    await this.s3?.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: bytes,
        ContentType: contentType,
        ServerSideEncryption: this.serverSideEncryption,
        SSEKMSKeyId: this.kmsKeyId,
      }),
    );
  }

  async get(key: string): Promise<Buffer> {
    this.assertSafeKey(key);
    if (this.provider === "local") return readFile(this.resolveLocalPath(key));
    if (this.provider === "database") {
      const stored = await this.prisma.privateObject.findUnique({
        where: { key },
        select: { data: true },
      });
      if (!stored)
        throw new InternalServerErrorException("Stored document is unavailable");
      return this.encryption.decryptBytes(stored.data);
    }
    const object = await this.s3?.send(
      new GetObjectCommand({ Bucket: this.bucket, Key: key }),
    );
    if (!object?.Body)
      throw new InternalServerErrorException("Stored document is unavailable");
    return Buffer.from(await object.Body.transformToByteArray());
  }

  /** Removes a private object after a failed write or a safe replacement. */
  async remove(key: string): Promise<void> {
    this.assertSafeKey(key);
    if (this.provider === "local") {
      await rm(this.resolveLocalPath(key), { force: true });
      return;
    }
    if (this.provider === "database") {
      await this.prisma.privateObject.deleteMany({ where: { key } });
      return;
    }
    await this.s3?.send(
      new DeleteObjectCommand({ Bucket: this.bucket, Key: key }),
    );
  }

  async readiness(): Promise<void> {
    if (this.provider === "local") {
      await mkdir(this.resolveLocalPath("health"), { recursive: true });
      return;
    }
    if (this.provider === "database") {
      await this.prisma.privateObject.findFirst({ select: { key: true } });
      return;
    }
    if (!this.s3 || !this.bucket) {
      throw new InternalServerErrorException("Document storage is unavailable");
    }
    await this.s3.send(
      new HeadBucketCommand({ Bucket: this.bucket }),
      { abortSignal: AbortSignal.timeout(5_000) },
    );
  }

  private resolveLocalPath(key: string): string {
    const root = resolve(
      this.config.getOrThrow<string>("PRIVATE_UPLOAD_DIR"),
    );
    const absolute = resolve(root, key);
    if (!absolute.startsWith(`${root}${sep}`))
      throw new BadRequestException("Invalid private storage path");
    return absolute;
  }

  private assertSafeKey(key: string): void {
    if (
      !key ||
      key.includes("\\") ||
      key.split("/").some((segment) => !segment || segment === "." || segment === "..")
    ) {
      throw new BadRequestException("Invalid private storage key");
    }
  }
}
