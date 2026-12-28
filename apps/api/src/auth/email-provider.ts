import { Injectable, ServiceUnavailableException } from "@nestjs/common";
import { IntegrationSettingsService } from "../integration-settings/integration-settings.service";

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
}

/** Sends plain-text account emails through Brevo's transactional HTTP API. */
@Injectable()
export class EmailProvider {
  constructor(private readonly settings: IntegrationSettingsService) {}

  async isConfigured(): Promise<boolean> {
    return Boolean(await this.credentials());
  }

  async send(message: EmailMessage): Promise<void> {
    const credentials = await this.credentials();
    if (!credentials) {
      throw new ServiceUnavailableException("Email sending is not configured");
    }
    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        accept: "application/json",
        "api-key": credentials.apiKey,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        sender: { name: "GYAMI Global", email: credentials.sender },
        to: [{ email: message.to }],
        subject: message.subject,
        textContent: message.text,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      throw new ServiceUnavailableException(
        `Brevo rejected the email (HTTP ${response.status})`,
      );
    }
  }

  private async credentials() {
    const [apiKey, sender] = await Promise.all([
      this.settings.get("BREVO_API_KEY"),
      this.settings.get("BREVO_SENDER_EMAIL"),
    ]);
    return apiKey && sender ? { apiKey, sender } : undefined;
  }
}
