// SEAM #1 — what qualifies. Copied into your consumer by `bwf add`; edit freely.
//
// This is where the ADA seeder's "violation thresholds" are replaced by your
// definition of a valid target. Decide: is this org one whose audience fits
// the speaker's topics and that plausibly books speakers? Return a fit score
// and a human reason (shown in review + stored on the lead).
//
// Keep it cheap and explainable first (keyword/heuristic). You can later swap
// in an LLM call (e.g. via the Site Clinic Web Acquisition MCP page fetch +
// classify) behind this same interface without touching the engine.

import type { QualifierSlot, FitAssessment } from 'build-websites-features/speaker-outreach';

// Tune these to the speaker. Example values shown for an inspirational/
// leadership/culture speaker.
const TOPIC_TERMS = [
  'leadership', 'culture', 'team', 'keynote', 'conference', 'summit',
  'offsite', 'all-hands', 'speaker', 'workshop', 'training', 'event',
  'inspiration', 'mindfulness', 'wellbeing', 'people', 'learning',
];

const EVENT_SIGNALS = ['events', 'conference', 'speakers', 'agenda', 'register', 'tickets'];

export const qualifier: QualifierSlot = {
  async assess({ lead, recipient }): Promise<FitAssessment> {
    // Signals can be enriched at discovery time and carried on the lead notes;
    // here we score off the cheap fields we always have.
    const haystack = `${lead.businessName} ${lead.sourceQuery} ${lead.notes ?? ''}`.toLowerCase();

    const topicHits = TOPIC_TERMS.filter((t) => haystack.includes(t)).length;
    const eventHits = EVENT_SIGNALS.filter((t) => haystack.includes(t)).length;

    // Cheap, explainable score. Replace with a real content fetch + classify
    // when you want higher precision.
    let score = Math.min(100, topicHits * 12 + eventHits * 10);
    if (!recipient) score = Math.min(score, 40); // no contact = weak target

    const qualified = score >= 50 && recipient !== null;
    const reason = qualified
      ? `topic match (${topicHits} terms) + event signals (${eventHits})`
      : recipient
        ? `weak topic/event fit (score ${score})`
        : 'no valid contact email found';

    return {
      qualified,
      fitScore: score,
      reason,
      topicMatch: topicHits > 0 ? TOPIC_TERMS.filter((t) => haystack.includes(t)).join(', ') : undefined,
    };
  },
};
