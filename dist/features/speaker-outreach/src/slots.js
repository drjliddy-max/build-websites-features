// The swap points. The engine (pipeline + validation + compliance) is shared
// and pinned; everything site-specific is one of these slots, implemented in
// the consumer repo. This file is the contract between the two.
//
// For speaker-outreach, the two seams that actually differ per use case are
// QualifierSlot (what counts as a valid target) and EmailTemplateSlot (the
// outreach copy). DiscoverySlot, TransportSlot, and LeadStore are
// infrastructure adapters: pick an implementation, don't rewrite logic.
export {};
