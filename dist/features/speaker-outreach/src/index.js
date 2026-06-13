// Public surface of the speaker-outreach engine.
// Consumers import from here; they implement the slots and call runSpeakerOutreach.
export { runSpeakerOutreach, runReserveRefill, getReserveTarget, pickRecipient } from './pipeline.js';
export { assessEmailAddressCandidate, assessEmailAddressCandidateForLead, isValidBusinessEmailCandidate, normalizeEmailAddressCandidate, normalizeLeadDomain, } from './recipientValidation.js';
export { buildComplianceHeaders, buildComplianceFooter } from './compliance.js';
