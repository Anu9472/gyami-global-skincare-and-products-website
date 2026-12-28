import { afterEach, describe, expect, it, vi } from "vitest";
import { ShippingService } from "../src/shipments/shipments.service";

const input = {
  originPincode: "443001",
  destinationPincode: "444001",
  weightGrams: 400,
  cod: true,
};

function shipping(trialData: string | undefined, credentials: string | undefined) {
  const env: Record<string, string | undefined> = {
    NODE_ENV: "production",
    SHIPPING_PROVIDER: "SHIPROCKET",
    STORE_TRIAL_DATA: trialData,
  };
  return new ShippingService(
    { get: (key: string, fallback?: string) => env[key] ?? fallback } as any,
    { get: vi.fn().mockResolvedValue(credentials) } as any,
  );
}

afterEach(() => vi.unstubAllGlobals());

describe("Trial checkout", () => {
  it("quotes flat delivery during the trial while Shiprocket is not connected", async () => {
    await expect(shipping("true", undefined).quote(input)).resolves.toMatchObject({
      amountMinor: 4900,
      provider: "TRIAL",
      development: true,
    });
  });

  it("refuses to quote without Shiprocket once the trial is over", async () => {
    await expect(shipping("false", undefined).quote(input)).rejects.toThrow(
      "Shiprocket credentials are not configured",
    );
  });

  it("uses Shiprocket's rate during the trial once it is connected", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) =>
        Promise.resolve(
          new Response(
            JSON.stringify(
              url.endsWith("/auth/login")
                ? { token: "t" }
                : { data: { available_courier_companies: [{ rate: 61.5, courier_company_id: 7 }] } },
            ),
          ),
        ),
      ),
    );
    await expect(shipping("true", "value").quote(input)).resolves.toMatchObject({
      amountMinor: 6150,
      provider: "SHIPROCKET",
    });
  });
});
