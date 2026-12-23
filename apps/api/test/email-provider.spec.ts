import { afterEach, describe, expect, it, vi } from "vitest";
import { EmailProvider } from "../src/auth/email-provider";
import type { IntegrationSettingsService } from "../src/integration-settings/integration-settings.service";

const provider = (values: Record<string, string>) =>
  new EmailProvider({
    get: (key: string) => Promise.resolve(values[key]),
  } as unknown as IntegrationSettingsService);
const message = { to: "owner@gyami.test", subject: "Reset", text: "Link" };
const configured = { BREVO_API_KEY: "secret-key", BREVO_SENDER_EMAIL: "shop@gyami.test" };

describe("Brevo email", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sends through the transactional API", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response("{}", { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);
    await provider(configured).send(message);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.brevo.com/v3/smtp/email");
    expect(init?.headers).toMatchObject({ "api-key": "secret-key" });
    expect(JSON.parse(init?.body as string)).toEqual({
      sender: { name: "GYAMI Global", email: "shop@gyami.test" },
      to: [{ email: "owner@gyami.test" }],
      subject: "Reset",
      textContent: "Link",
    });
  });

  it("needs both the key and the sender, and reports a rejected email", async () => {
    expect(await provider({ BREVO_API_KEY: "secret-key" }).isConfigured()).toBe(false);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 401 })));
    await expect(provider(configured).send(message)).rejects.toThrow("HTTP 401");
  });
});
