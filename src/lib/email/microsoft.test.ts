import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { GUID, sendWithMicrosoft } from "@/lib/email/microsoft";

const account = { tenantId: "11111111-2222-3333-4444-555555555555", clientId: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee", clientSecret: "s3cr3t-value" };
const mail = { fromAddress: "noreply@lhinigeria.org", fromName: "Life Helpers Initiative", to: "learner@example.org", subject: "Your certificate", html: "<p>Well done</p>", replyTo: "official@lhinigeria.org" };

afterEach(() => vi.unstubAllGlobals());

describe("sendWithMicrosoft", () => {
  it("signs in once, then sends as the mailbox", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      if (url.includes("login.microsoftonline.com")) return new Response(JSON.stringify({ access_token: "tok", expires_in: 3600 }), { status: 200 });
      return new Response(null, { status: 202 });
    });
    await sendWithMicrosoft(account, mail);
    await sendWithMicrosoft(account, mail);
    expect(calls.filter((c) => c.url.includes("login.microsoftonline.com"))).toHaveLength(1);
    const token = String(calls[0].init.body);
    expect(calls[0].url).toBe(`https://login.microsoftonline.com/${account.tenantId}/oauth2/v2.0/token`);
    expect(token).toContain("grant_type=client_credentials");
    expect(token).toContain(`client_id=${account.clientId}`);
    const send = calls[1];
    expect(send.url).toBe("https://graph.microsoft.com/v1.0/users/noreply%40lhinigeria.org/sendMail");
    expect((send.init.headers as Record<string, string>).Authorization).toBe("Bearer tok");
    const body = JSON.parse(String(send.init.body));
    expect(body.message.toRecipients[0].emailAddress.address).toBe("learner@example.org");
    expect(body.message.body).toEqual({ contentType: "HTML", content: "<p>Well done</p>" });
    expect(body.message.replyTo[0].emailAddress.address).toBe("official@lhinigeria.org");
    expect(body.saveToSentItems).toBe(false);
  });

  it("reports Microsoft's reason when sign-in or sending fails", async () => {
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ error_description: "AADSTS7000215: Invalid client secret provided.\r\nTrace ID: x" }), { status: 401 }));
    await expect(sendWithMicrosoft({ ...account, clientSecret: "wrong" }, mail)).rejects.toThrow("Microsoft sign-in failed (401): AADSTS7000215: Invalid client secret provided.");
    vi.stubGlobal("fetch", async (url: string) =>
      url.includes("login") ? new Response(JSON.stringify({ access_token: "t2", expires_in: 3600 }), { status: 200 }) : new Response('{"error":{"code":"ErrorAccessDenied"}}', { status: 403 }),
    );
    await expect(sendWithMicrosoft({ ...account, clientSecret: "other" }, mail)).rejects.toThrow("Microsoft 365 responded 403");
  });

  it("checks IDs look like Microsoft IDs", () => {
    expect(GUID.test(account.tenantId)).toBe(true);
    expect(GUID.test("lhinigeria.org")).toBe(false);
  });
});
