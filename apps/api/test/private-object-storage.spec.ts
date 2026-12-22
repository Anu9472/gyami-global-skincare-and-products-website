import { ConfigService } from "@nestjs/config";
import { S3Client } from "@aws-sdk/client-s3";
import { afterEach, describe, expect, it, vi } from "vitest";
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
