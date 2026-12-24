import { ConfigService } from "@nestjs/config";
import { S3Client } from "@aws-sdk/client-s3";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PrismaService } from "../src/database/prisma.service";
import { PrivateObjectStorageService } from "../src/storage/private-object-storage.service";

async function putInput(endpoint: string) {
  const send = vi
    .spyOn(S3Client.prototype, "send")
    .mockReturnValue(undefined);
  const service = new PrivateObjectStorageService(
    new ConfigService({
      DOCUMENT_STORAGE_PROVIDER: "s3",
      DOCUMENT_STORAGE_S3_BUCKET: "private",
      DOCUMENT_STORAGE_S3_REGION: "auto",
      DOCUMENT_STORAGE_S3_ENDPOINT: endpoint,
      DOCUMENT_STORAGE_S3_SERVER_SIDE_ENCRYPTION: "AES256",
      DOCUMENT_STORAGE_S3_KMS_KEY_ID: "",
    }),
    {} as PrismaService,
  );
  await service.put("reviews/photo.webp", Buffer.from("x"), "image/webp");
  return send.mock.calls[0]?.[0].input;
}

describe("private object storage encryption", () => {
  afterEach(() => vi.restoreAllMocks());

  it("requests encryption from AWS S3 when optional values are blank", async () => {
    const input = await putInput("");
    expect(input).toMatchObject({ ServerSideEncryption: "AES256" });
    expect(input).toHaveProperty("SSEKMSKeyId", undefined);
  });

  it("omits the header Cloudflare R2 does not implement", async () => {
    expect(await putInput("https://abc.r2.cloudflarestorage.com")).toHaveProperty(
      "ServerSideEncryption",
      undefined,
    );
  });
});

describe("private object storage in the database", () => {
  function databaseStorage(privateObject: object) {
    return new PrivateObjectStorageService(
      new ConfigService({ DOCUMENT_STORAGE_PROVIDER: "database" }),
      { privateObject } as unknown as PrismaService,
    );
  }

  it("reads back the bytes it stored and removes them", async () => {
    const rows = new Map<string, { data: Uint8Array }>();
    const storage = databaseStorage({
      upsert: ({ create }: { create: { key: string; data: Uint8Array } }) =>
        Promise.resolve(rows.set(create.key, { data: create.data })),
      findUnique: ({ where }: { where: { key: string } }) =>
        Promise.resolve(rows.get(where.key) ?? null),
      deleteMany: ({ where }: { where: { key: string } }) =>
        Promise.resolve(rows.delete(where.key)),
    });
    const bytes = Buffer.from([0, 255, 128, 10]);

    await storage.put("reviews/photo.webp", bytes, "image/webp");
    expect(await storage.get("reviews/photo.webp")).toEqual(bytes);

    await storage.remove("reviews/photo.webp");
    await expect(storage.get("reviews/photo.webp")).rejects.toThrow(
      "Stored document is unavailable",
    );
  });

  it("is not ready when the table cannot be read", async () => {
    const storage = databaseStorage({
      findFirst: () => Promise.reject(new Error("database unavailable")),
    });
    await expect(storage.readiness()).rejects.toThrow("database unavailable");
  });
});
