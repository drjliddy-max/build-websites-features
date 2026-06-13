// 3-layer recipient-integrity validation.
//
// Ported from ada-audit-tool/src/email/addressValidation.ts — the hard-won
// guard that prevents the garbage-recipient class of incident. It is
// domain-agnostic (no ADA specifics), so it ports verbatim into the shared
// feature engine.
//
// Layer 1: syntax + placeholder + asset/junk-domain rejection.
// Layer 2: vendor/platform-domain contamination rejection.
// Layer 3: lead-domain affinity — a role mailbox (info@, team@, ...) on a
//          domain the lead does NOT own can never be the lead's contact and
//          is rejected; a personal address on a foreign corporate domain is
//          a real engaged-recipient class and is kept.
//
// Production incident 2026-06-10 (ada-audit-tool): outreach went to
// team@latofonts.com (scraped font attribution) and creative@medullallc.com
// (agency footer credit). Layer 3 is the structural fix.

const BASIC_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ASSET_FILE_SUFFIX_REGEX = /\.(png|jpe?g|gif|svg|webp|ico|css|js|map|json|txt|xml|pdf|woff2?)$/i;

const JUNK_DOMAIN_FRAGMENTS = [
  'example.com',
  'sentry.io',
  'schema.org',
  'w3.org',
  'wixpress.com',
  'googleapis.com',
  'wordpress.org',
  'gravatar.com',
  'cloudflare.com',
  'jquery.com',
  'latofonts.com',
  'myfonts.com',
  'fontspring.com',
  'monotype.com',
  'fontawesome.com',
  'fontsquirrel.com',
  'dafont.com',
  'wix.com',
  'squarespace.com',
  'godaddy.com',
  'shopify.com',
  'weebly.com',
  'webflow.com',
  'duda.co',
  'elementor.com',
  'onmicrosoft.com',
];

const PLACEHOLDER_LOCAL_PART_REGEX =
  /^(your-?name|your-?email|first-?name|last-?name|first\.?last|firstname\.?lastname|fname|lname|jdoe|john\.?doe|jane\.?doe|name|email|user|username|myname|someone|somebody|sample|demo|fake|dummy)$/;
const PLACEHOLDER_DOMAIN_REGEX =
  /^(your-?company|your-?domain|your-?site|your-?business|your-?website|company|address|domain|email|website|site|sample|demo|placeholder|acme|business|my-?business|my-?domain|my-?site)\.(com|org|net|co|biz)$/;

const FREEMAIL_DOMAINS = new Set([
  'gmail.com', 'yahoo.com', 'ymail.com', 'rocketmail.com', 'outlook.com',
  'hotmail.com', 'live.com', 'msn.com', 'aol.com', 'icloud.com', 'me.com',
  'mac.com', 'comcast.net', 'att.net', 'verizon.net', 'sbcglobal.net',
  'bellsouth.net', 'cox.net', 'charter.net', 'earthlink.net',
  'protonmail.com', 'proton.me', 'gmx.com', 'mail.com',
]);

const ROLE_LOCAL_PARTS = new Set([
  'info', 'contact', 'hello', 'team', 'office', 'admin', 'administrator',
  'support', 'help', 'sales', 'marketing', 'creative', 'design', 'studio',
  'media', 'web', 'webmaster', 'mail', 'enquiries', 'inquiries', 'inquiry',
  'frontdesk', 'reception', 'billing', 'accounts', 'accounting', 'hr',
  'jobs', 'careers', 'press', 'pr', 'partnerships', 'partners', 'dev',
  'tech', 'it', 'service', 'services', 'booking', 'bookings', 'orders',
  'general', 'mailbox', 'postmaster', 'abuse', 'security', 'legal',
]);

export interface EmailAddressAssessment {
  normalized: string;
  valid: boolean;
  reason?: string;
}

export function normalizeEmailAddressCandidate(raw: string | null | undefined): string {
  let value = String(raw || '').trim();
  if (!value) return '';

  if (value.toLowerCase().startsWith('mailto:')) {
    value = value.slice('mailto:'.length);
  }

  value = value.split('?')[0]?.split('#')[0] || '';

  try {
    value = decodeURIComponent(value);
  } catch {
    // Keep the raw value when decoding fails; validation decides usability.
  }

  return value.trim().toLowerCase();
}

export function assessEmailAddressCandidate(raw: string | null | undefined): EmailAddressAssessment {
  const normalized = normalizeEmailAddressCandidate(raw);
  if (!normalized) return { normalized, valid: false, reason: 'empty_recipient' };
  if (normalized.length > 254) return { normalized, valid: false, reason: 'recipient_too_long' };
  if (!BASIC_EMAIL_REGEX.test(normalized)) return { normalized, valid: false, reason: 'invalid_email_syntax' };
  if (normalized.includes('*')) return { normalized, valid: false, reason: 'redacted_email' };

  const [localPart = '', domain = ''] = normalized.split('@');
  if (!localPart || !domain) return { normalized, valid: false, reason: 'invalid_email_syntax' };
  if (ASSET_FILE_SUFFIX_REGEX.test(localPart) || ASSET_FILE_SUFFIX_REGEX.test(domain)) {
    return { normalized, valid: false, reason: 'asset_like_email' };
  }
  if (normalized.includes('noreply') || normalized.includes('no-reply')) {
    return { normalized, valid: false, reason: 'noreply_email' };
  }
  if (normalized.includes('unsubscribe')) return { normalized, valid: false, reason: 'unsubscribe_email' };
  if (JUNK_DOMAIN_FRAGMENTS.some((junk) => domain.includes(junk))) {
    return { normalized, valid: false, reason: 'junk_domain' };
  }
  if (PLACEHOLDER_LOCAL_PART_REGEX.test(localPart) || PLACEHOLDER_DOMAIN_REGEX.test(domain)) {
    return { normalized, valid: false, reason: 'placeholder_email' };
  }

  return { normalized, valid: true };
}

export function isValidBusinessEmailCandidate(raw: string | null | undefined): boolean {
  return assessEmailAddressCandidate(raw).valid;
}

export function normalizeLeadDomain(raw: string | null | undefined): string {
  let value = String(raw || '').trim().toLowerCase();
  if (!value) return '';

  if (value.includes('://')) {
    try {
      value = new URL(value).hostname;
    } catch {
      return '';
    }
  }

  value = value.split('/')[0]?.split('?')[0] || '';
  return value.replace(/^www\./, '');
}

function emailDomainMatchesLeadDomain(emailDomain: string, leadDomain: string): boolean {
  if (!emailDomain || !leadDomain) return false;
  return (
    emailDomain === leadDomain ||
    emailDomain.endsWith(`.${leadDomain}`) ||
    leadDomain.endsWith(`.${emailDomain}`)
  );
}

function isRoleLocalPart(localPart: string): boolean {
  return ROLE_LOCAL_PARTS.has(localPart.toLowerCase());
}

/**
 * Layer 3: domain-affinity validation. Accept when the email domain belongs
 * to the lead (exact/subdomain), is a freemail provider, or is a personal
 * (non-role) address on a foreign corporate domain. Reject a role mailbox on
 * a domain the lead does not own (structural vendor/agency contamination).
 */
export function assessEmailAddressCandidateForLead(
  raw: string | null | undefined,
  leadDomainOrUrl: string | null | undefined,
): EmailAddressAssessment {
  const base = assessEmailAddressCandidate(raw);
  if (!base.valid) return base;

  const [localPart = '', emailDomain = ''] = base.normalized.split('@');
  if (FREEMAIL_DOMAINS.has(emailDomain)) return base;

  const leadDomain = normalizeLeadDomain(leadDomainOrUrl);
  if (emailDomainMatchesLeadDomain(emailDomain, leadDomain)) return base;

  if (!isRoleLocalPart(localPart)) return base;

  return { normalized: base.normalized, valid: false, reason: 'lead_domain_mismatch' };
}
