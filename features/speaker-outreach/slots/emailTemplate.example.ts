// SEAM #2 — the outreach email. Copied into your consumer by `bwf add`; edit freely.
//
// Keep it short (<80 words), first-person, one ask, plain and warm. The engine
// appends the CAN-SPAM compliance footer (physical address + one-click
// unsubscribe) and attaches RFC 8058 headers, so DON'T add those here.
//
// Personalization is the single biggest reply-rate lever: reference the org by
// name and something specific, not just a first name.

import type { EmailTemplateSlot, Lead, OutreachEmail } from 'build-websites-features/speaker-outreach';

// Fill these in for the specific speaker.
const SPEAKER_NAME = 'Jane Speaker';
const SPEAKER_ONE_LINER = 'I speak to teams about building cultures of inspiration, with humor.';
const SPEAKER_SITE = 'https://example.com';

export const emailTemplate: EmailTemplateSlot = {
  build(lead: Lead): OutreachEmail {
    const org = lead.businessName || lead.domain;
    const subject = `Speaking for ${org}?`;

    const textLines = [
      `Hi,`,
      ``,
      `I'm ${SPEAKER_NAME}. ${SPEAKER_ONE_LINER}`,
      ``,
      `${org} stood out to me${lead.topicMatch ? ` (${lead.topicMatch})` : ''}, and I'd love to explore speaking to your team or at one of your events.`,
      ``,
      `Would a short call make sense? A bit more on me: ${SPEAKER_SITE}`,
      ``,
      `Warmly,`,
      SPEAKER_NAME,
    ];
    const text = textLines.join('\n');

    const html =
      `<div style="font-family:Arial,sans-serif;line-height:1.6;color:#222;max-width:560px">` +
      textLines
        .map((l) => (l === '' ? '<br>' : `<p style="margin:0 0 10px">${escapeHtml(l)}</p>`))
        .join('') +
      `</div>`;

    return { subject, html, text };
  },
};

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
