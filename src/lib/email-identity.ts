export const PING_EMAIL_IDENTITY = {
  displayName: "Ping by DOT",
  senderAddress: "no-reply@mail.justping.cv",
  replyToAddress: "support@justping.cv",
  domain: "mail.justping.cv",
  dnsStatus: "pending_domain_owner_verification" as const,
} as const;

export interface RequiredDnsRecord {
  type: "TXT" | "CNAME" | "MX";
  host: string;
  purpose: "SPF" | "DKIM" | "DMARC" | "RETURN_PATH";
  valueTemplate: string;
  verified: boolean;
}

/**
 * Exact DNS records required before activating `no-reply@mail.justping.cv`.
 * Values marked with provider placeholders must be populated from the verified
 * transactional email provider dashboard (e.g. Resend / Postmark / SES) by the domain owner.
 */
export const REQUIRED_EMAIL_DNS_RECORDS: readonly RequiredDnsRecord[] = [
  {
    type: "TXT",
    host: "mail.justping.cv",
    purpose: "SPF",
    valueTemplate: "v=spf1 include:<provider-spf-domain> ~all",
    verified: false,
  },
  {
    type: "CNAME",
    host: "<provider-dkim-selector>._domainkey.mail.justping.cv",
    purpose: "DKIM",
    valueTemplate: "<provider-dkim-target>",
    verified: false,
  },
  {
    type: "TXT",
    host: "_dmarc.justping.cv",
    purpose: "DMARC",
    valueTemplate: "v=DMARC1; p=quarantine; rua=mailto:dmarc@justping.cv; pct=100; adkim=s; aspf=s",
    verified: false,
  },
] as const;

export type TransactionalEmailType =
  | "welcome"
  | "email_verification"
  | "passwordless_signin"
  | "password_reset"
  | "new_signin_notification"
  | "account_security_alert"
  | "email_address_change"
  | "important_account_update";

export interface TransactionalEmailInput {
  type: TransactionalEmailType;
  recipientName?: string;
  actionUrl?: string;
  expiresInMinutes?: number;
  deviceSummary?: string;
  locationSummary?: string;
  updateSummary?: string;
}

export interface RenderedEmailTemplate {
  category: "transactional";
  from: string;
  replyTo: string;
  subject: string;
  html: string;
  text: string;
  /** Safe metadata for telemetry/logs — never includes auth URLs or tokens. */
  safeAuditMeta: {
    type: TransactionalEmailType;
    category: "transactional";
    hasActionLink: boolean;
    expiresInMinutes: number | null;
  };
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function assertSafeActionUrl(url: string | undefined): string | undefined {
  if (!url) return undefined;
  const parsed = new URL(url);
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("Invalid email action URL protocol.");
  }
  return parsed.href;
}

const TEMPLATE_COPY: Record<
  TransactionalEmailType,
  {
    subject: string;
    heading: string;
    reason: string;
    ctaLabel?: string;
    body: (input: TransactionalEmailInput) => string;
  }
> = {
  welcome: {
    subject: "Welcome to Ping by DOT",
    heading: "Welcome to Ping.",
    reason: "You received this email because you created a Ping by DOT account.",
    ctaLabel: "Open Ping",
    body: () =>
      "Your account is ready. Publish your first Ping, explore public Hubs, and connect with people building what matters.",
  },
  email_verification: {
    subject: "Verify your Ping email address",
    heading: "Confirm your email address",
    reason: "You received this email to verify ownership of your Ping account email.",
    ctaLabel: "Verify email",
    body: (i) =>
      `Confirm your email address to secure your Ping account. This secure link expires in ${i.expiresInMinutes ?? 30} minutes.`,
  },
  passwordless_signin: {
    subject: "Your Ping sign-in link",
    heading: "Sign in to Ping",
    reason: "You requested a passwordless sign-in link for your Ping account.",
    ctaLabel: "Sign in to Ping",
    body: (i) =>
      `Use the secure button below to sign in. This link is single-use and expires in ${i.expiresInMinutes ?? 15} minutes.`,
  },
  password_reset: {
    subject: "Reset your Ping password",
    heading: "Reset your password",
    reason: "A password reset was requested for your Ping account.",
    ctaLabel: "Reset password",
    body: (i) =>
      `Click below to choose a new password. This link expires in ${i.expiresInMinutes ?? 30} minutes. If you did not request this, you can safely ignore this email.`,
  },
  new_signin_notification: {
    subject: "New sign-in to your Ping account",
    heading: "New sign-in detected",
    reason: "We send this security alert whenever a new device signs in to your Ping account.",
    body: (i) =>
      `A new sign-in occurred${i.deviceSummary ? ` on ${i.deviceSummary}` : ""}${i.locationSummary ? ` (${i.locationSummary})` : ""}. If this wasn't you, reset your password immediately.`,
  },
  account_security_alert: {
    subject: "Important security alert for your Ping account",
    heading: "Account security alert",
    reason: "We detected a security-relevant change on your Ping account.",
    ctaLabel: "Review account security",
    body: (i) =>
      i.updateSummary ||
      "A security setting on your Ping account was updated. Review your account immediately if you did not make this change.",
  },
  email_address_change: {
    subject: "Confirm your new Ping email address",
    heading: "Confirm email change",
    reason: "You requested to update the email address associated with your Ping account.",
    ctaLabel: "Confirm new email",
    body: (i) =>
      `Confirm this change within ${i.expiresInMinutes ?? 30} minutes to update your Ping account email.`,
  },
  important_account_update: {
    subject: "Important update about your Ping account",
    heading: "Account update",
    reason: "You received this essential service notice regarding your Ping account.",
    body: (i) => i.updateSummary || "There is an important update regarding your Ping account.",
  },
};

export function renderTransactionalEmail(input: TransactionalEmailInput): RenderedEmailTemplate {
  const copy = TEMPLATE_COPY[input.type];
  const safeUrl = assertSafeActionUrl(input.actionUrl);
  const greeting = input.recipientName ? `Hi ${input.recipientName},` : "Hi,";
  const bodyText = copy.body(input);
  const from = `${PING_EMAIL_IDENTITY.displayName} <${PING_EMAIL_IDENTITY.senderAddress}>`;

  const ctaHtml =
    safeUrl && copy.ctaLabel
      ? `<p style="margin:24px 0;"><a href="${escapeHtml(safeUrl)}" style="display:inline-block;background:#C7F36B;color:#0B261D;font-weight:700;text-decoration:none;padding:12px 24px;border-radius:999px;">${escapeHtml(copy.ctaLabel)}</a></p>`
      : "";

  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /></head>
<body style="margin:0;padding:24px;background:#08231B;font-family:system-ui,-apple-system,sans-serif;color:#0F1B16;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#FFFFFF;border-radius:20px;overflow:hidden;">
    <tr>
      <td style="background:#0D3428;padding:24px 28px;color:#FFFFFF;">
        <strong style="font-size:18px;letter-spacing:-0.02em;">Ping <span style="color:#C7F36B;font-size:11px;letter-spacing:0.14em;">BY DOT</span></strong>
      </td>
    </tr>
    <tr>
      <td style="padding:28px;">
        <h1 style="margin:0 0 12px;font-size:22px;color:#0F1B16;">${escapeHtml(copy.heading)}</h1>
        <p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:#273730;">${escapeHtml(greeting)}</p>
        <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#273730;">${escapeHtml(bodyText)}</p>
        ${ctaHtml}
        <hr style="border:0;border-top:1px solid #E4EBE7;margin:24px 0 16px;" />
        <p style="margin:0 0 6px;font-size:12px;color:#52645D;">${escapeHtml(copy.reason)}</p>
        <p style="margin:0;font-size:12px;color:#52645D;">Need help? Contact <a href="mailto:${PING_EMAIL_IDENTITY.replyToAddress}" style="color:#169956;">${PING_EMAIL_IDENTITY.replyToAddress}</a>.</p>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = [
    `Ping by DOT — ${copy.heading}`,
    "",
    greeting,
    bodyText,
    safeUrl && copy.ctaLabel ? `\n${copy.ctaLabel}: ${safeUrl}` : "",
    "",
    copy.reason,
    `Support: ${PING_EMAIL_IDENTITY.replyToAddress}`,
  ]
    .filter((line) => line !== undefined)
    .join("\n");

  return {
    category: "transactional",
    from,
    replyTo: PING_EMAIL_IDENTITY.replyToAddress,
    subject: copy.subject,
    html,
    text,
    safeAuditMeta: {
      type: input.type,
      category: "transactional",
      hasActionLink: Boolean(safeUrl),
      expiresInMinutes: input.expiresInMinutes ?? null,
    },
  };
}
