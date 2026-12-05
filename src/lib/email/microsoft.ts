import "server-only";

/**
 * Sending through a Microsoft 365 mailbox with Microsoft Graph (an Entra app registration with the
 * Mail.Send application permission). Password SMTP is being retired for Microsoft 365, so this is
 * the supported way for a server to send as an @lhinigeria.org mailbox.
 */

export const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface MicrosoftAccount {
  tenantId: string;
  clientId: string;
  clientSecret: string;
}

const tokens = new Map<string, { token: string; expires: number }>();

async function accessToken(a: MicrosoftAccount): Promise<string> {
  const cacheKey = `${a.tenantId}:${a.clientId}:${a.clientSecret.slice(-6)}`;
  const cached = tokens.get(cacheKey);
  if (cached && cached.expires > Date.now()) return cached.token;
  const res = await fetch(`https://login.microsoftonline.com/${encodeURIComponent(a.tenantId)}/oauth2/v2.0/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: a.clientId, client_secret: a.clientSecret, scope: "https://graph.microsoft.com/.default", grant_type: "client_credentials" }),
    signal: AbortSignal.timeout(15_000),
  });
  const data = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error_description?: string };
  if (!res.ok || !data.access_token) throw new Error(`Microsoft sign-in failed (${res.status})${data.error_description ? `: ${data.error_description.split("\r\n")[0]}` : ""}`);
  // Renew a minute early.
  tokens.set(cacheKey, { token: data.access_token, expires: Date.now() + ((data.expires_in ?? 3600) - 60) * 1000 });
  return data.access_token;
}

/** Sends one email from `fromAddress` (the mailbox the app may send as). Throws with Microsoft's reason on failure. */
export async function sendWithMicrosoft(
  a: MicrosoftAccount,
  mail: { fromAddress: string; fromName?: string; to: string; subject: string; html: string; replyTo?: string },
): Promise<void> {
  const res = await fetch(`https://graph.microsoft.com/v1.0/users/${encodeURIComponent(mail.fromAddress)}/sendMail`, {
    method: "POST",
    headers: { Authorization: `Bearer ${await accessToken(a)}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      message: {
        subject: mail.subject,
        body: { contentType: "HTML", content: mail.html },
        toRecipients: [{ emailAddress: { address: mail.to } }],
        ...(mail.fromName ? { from: { emailAddress: { address: mail.fromAddress, name: mail.fromName } } } : {}),
        ...(mail.replyTo ? { replyTo: [{ emailAddress: { address: mail.replyTo } }] } : {}),
      },
      saveToSentItems: false,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    const detail = (await res.text().catch(() => "")).slice(0, 300);
    throw new Error(`Microsoft 365 responded ${res.status}${detail ? `: ${detail}` : ""}`);
  }
}
