// Public surface of the speaker-outreach engine.
// Consumers import from here; they implement the slots and call runSpeakerOutreach.

export { runSpeakerOutreach, runReserveRefill, getReserveTarget, pickRecipient } from './pipeline.js';
export type { SpeakerOutreachSlots, RunInput } from './pipeline.js';

export {
  assessEmailAddressCandidate,
  assessEmailAddressCandidateForLead,
  isValidBusinessEmailCandidate,
  normalizeEmailAddressCandidate,
  normalizeLeadDomain,
} from './recipientValidation.js';
export type { EmailAddressAssessment } from './recipientValidation.js';

export { buildComplianceHeaders, buildComplianceFooter } from './compliance.js';
export type { ComplianceConfig } from './compliance.js';

export type {
  DiscoverySlot,
  QualifierSlot,
  EmailTemplateSlot,
  TransportSlot,
  TransportResult,
  LeadStore,
  RunTracker,
} from './slots.js';

export type {
  Lead,
  LeadStatus,
  DiscoveredOrg,
  DiscoveryQuery,
  FitAssessment,
  OutreachEmail,
  RunMeta,
  RunSummary,
  SpeakerOutreachConfig,
} from './types.js';
