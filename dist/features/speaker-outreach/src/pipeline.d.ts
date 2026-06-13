import { type ComplianceConfig } from './compliance.js';
import type { DiscoveryQuery, RunMeta, RunSummary, SpeakerOutreachConfig } from './types.js';
import type { DiscoverySlot, EmailTemplateSlot, LeadStore, QualifierSlot, RunTracker, TransportSlot } from './slots.js';
export interface SpeakerOutreachSlots {
    store: LeadStore;
    discovery: DiscoverySlot;
    qualifier: QualifierSlot;
    emailTemplate: EmailTemplateSlot;
    transport: TransportSlot;
    /** Required for scheduled runs so they are observable; optional for local. */
    tracker?: RunTracker;
}
export interface RunInput {
    config: SpeakerOutreachConfig;
    compliance: ComplianceConfig;
    queries: DiscoveryQuery[];
    slots: SpeakerOutreachSlots;
    meta: RunMeta;
    /** Optional progress log (defaults to console.log). */
    log?: (line: string) => void;
}
/** Pick the strongest valid recipient from candidates, applying lead-domain affinity. */
export declare function pickRecipient(candidates: string[], leadDomainOrUrl: string): string | null;
/**
 * Effective validated-recipient reserve target: the larger of a multiple of
 * the daily send cap and the absolute floor. Per the seeder rule, the reserve
 * (default 500 validated candidates) is kept warm ahead of the send window.
 */
export declare function getReserveTarget(config: SpeakerOutreachConfig): number;
/**
 * Run the full tracked automation: begin (single-flight) -> discover ->
 * qualify -> send -> complete (ledger). Returns the RunSummary regardless of
 * whether a tracker is supplied.
 */
export declare function runSpeakerOutreach(input: RunInput): Promise<RunSummary>;
/**
 * Reserve-refill pass: discover + qualify ONLY (never sends), to replenish the
 * validated-recipient reserve toward its target between send runs. Per the
 * seeder rule, valid candidates are created between pipeline runs so each send
 * window draws from a warm pool. No-ops once the reserve is already full.
 */
export declare function runReserveRefill(input: RunInput): Promise<RunSummary>;
