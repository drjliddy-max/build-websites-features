// CAN-SPAM + RFC 8058 compliance for cold outreach.
//
// Generalized from ada-audit-tool/src/email/outreachComplianceHeaders.ts
// (which hardcoded the ADA base URL + mailto). Here the values are passed in
// per-consumer so any site's outreach is compliant without forking the code.
//
// CAN-SPAM (US) requires, for commercial email: a real physical postal
// address, a clear opt-out mechanism, honored within 10 business days, and
// no false/misleading headers or subject. Google/Yahoo bulk-sender rules
// (hard 5xx since late 2025) additionally require List-Unsubscribe +
// List-Unsubscribe-Post one-click headers.

export interface ComplianceConfig {
  /** Absolute base URL that serves the one-click unsubscribe endpoint. */
  unsubscribeBaseUrl: string;
  /** Path on that base URL (default /unsubscribe). */
  unsubscribePath?: string;
  /** Reply/opt-out mailbox for the mailto: unsubscribe fallback. */
  unsubscribeMailto: string;
  /** Real physical postal address, required in the visible footer. */
  postalAddress: string;
  /** Sender/brand name shown in the footer. */
  senderName: string;
}

/** RFC 8058 one-click unsubscribe headers, derived per recipient at send time. */
export function buildComplianceHeaders(
  recipient: string,
  config: ComplianceConfig,
): Record<string, string> {
  const base = config.unsubscribeBaseUrl.replace(/\/+$/, '');
  const path = (config.unsubscribePath || '/unsubscribe').replace(/^\/?/, '/');
  const unsubscribeUrl = `${base}${path}?email=${encodeURIComponent(recipient)}`;
  return {
    'List-Unsubscribe': `<${unsubscribeUrl}>, <mailto:${config.unsubscribeMailto}?subject=unsubscribe>`,
    'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
  };
}

/** Visible CAN-SPAM footer (physical address + opt-out). Appended to the body. */
export function buildComplianceFooter(
  recipient: string,
  config: ComplianceConfig,
): { html: string; text: string } {
  const base = config.unsubscribeBaseUrl.replace(/\/+$/, '');
  const path = (config.unsubscribePath || '/unsubscribe').replace(/^\/?/, '/');
  const unsubscribeUrl = `${base}${path}?email=${encodeURIComponent(recipient)}`;
  const html =
    `<hr style="border:none;border-top:1px solid #ddd;margin:24px 0 12px">` +
    `<p style="font-size:12px;color:#888;line-height:1.5">` +
    `${escapeHtml(config.senderName)} · ${escapeHtml(config.postalAddress)}<br>` +
    `Not interested? <a href="${unsubscribeUrl}">Unsubscribe here</a> and you won't hear from me again.` +
    `</p>`;
  const text =
    `\n\n--\n${config.senderName} · ${config.postalAddress}\n` +
    `Not interested? Unsubscribe: ${unsubscribeUrl}`;
  return { html, text };
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
