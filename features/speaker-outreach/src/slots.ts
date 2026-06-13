// The swap points. The engine (pipeline + validation + compliance) is shared
// and pinned; everything site-specific is one of these slots, implemented in
// the consumer repo. This file is the contract between the two.
//
// For speaker-outreach, the two seams that actually differ per use case are
// QualifierSlot (what counts as a valid target) and EmailTemplateSlot (the
// outreach copy). DiscoverySlot, TransportSlot, and LeadStore are
// infrastructure adapters: pick an implementation, don't rewrite logic.

import type {
  DiscoveredOrg,
  DiscoveryQuery,
  FitAssessment,
  Lead,
  OutreachEmail,
  RunMeta,
  RunSummary,
} from './types.js';

/** Where candidate orgs come from (e.g. the Site Clinic Web Acquisition MCP). */
export interface DiscoverySlot {
  search(query: DiscoveryQuery): Promise<DiscoveredOrg[]>;
}

/**
 * SEAM #1 — what qualifies. Given a discovered org (plus any enrichment
 * signals), decide whether it's a valid target and how strong. This is the
 * only place the "ADA violation thresholds" logic is replaced by, e.g.,
 * "does this org run events whose audience fits the speaker's topics".
 */
export interface QualifierSlot {
  assess(input: {
    /** The persisted lead under assessment. */
    lead: Lead;
    /** The best validated recipient the engine found, if any. */
    recipient: string | null;
  }): Promise<FitAssessment>;
}

/**
 * SEAM #2 — the outreach email. Produce the per-lead message. The engine
 * appends the CAN-SPAM compliance footer and attaches the one-click
 * unsubscribe headers; the template provides the human copy.
 */
export interface EmailTemplateSlot {
  build(lead: Lead): OutreachEmail;
}

export interface TransportResult {
  /** Provider-side id proving acceptance (not yet proof of delivery). */
  providerId: string;
}

/** How mail is actually sent (e.g. the sender's Google Workspace mailbox). */
export interface TransportSlot {
  send(message: {
    to: string;
    bcc?: string;
    subject: string;
    html: string;
    text: string;
    headers: Record<string, string>;
  }): Promise<TransportResult>;
}

/**
 * Persistence. Production should back this with Postgres (portfolio
 * migration target); a SQLite or in-memory adapter is fine for dev. The
 * engine owns the dedup / send-once invariants and calls these primitives.
 */
export interface LeadStore {
  /** Insert a discovered org, or no-op if the domain already exists. */
  upsertDiscovered(org: DiscoveredOrg): Promise<{ id: Lead['id']; isNew: boolean }>;
  listByStatus(status: Lead['status'], limit: number): Promise<Lead[]>;
  updateAssessment(
    id: Lead['id'],
    patch: Pick<Lead, 'status' | 'fitScore' | 'fitReason' | 'orgType' | 'topicMatch' | 'contactRole' | 'email'> & {
      assessedAt: string;
    },
  ): Promise<void>;
  /**
   * Size of the validated-recipient reserve: qualified leads with a validated
   * email that have NOT been contacted yet. Drives reserve-target refill.
   */
  countReady(): Promise<number>;
  /** Send-guard read: has this domain already been contacted (any prior run)? */
  isDomainContacted(domain: string): Promise<boolean>;
  /** Send-guard write: reserve the domain once. 'already' means someone beat us. */
  reserveDomainSend(leadId: Lead['id'], domain: string, recipient: string): Promise<'reserved' | 'already'>;
  /** Confirm the send: flips the guard to sent + stamps the lead contacted. */
  markContacted(id: Lead['id'], domain: string, info: { providerId: string; contactedAt: string }): Promise<void>;
}

/**
 * Makes this feature a TRACKED AUTOMATION. The consumer wires this to the
 * portfolio run ledger (site-monitor `job_runs` + ada-style
 * pipelineExecutionTracking): `begin` acquires single-flight/idempotency,
 * `heartbeat` keeps the run live, `complete` writes the canonical ledger row.
 *
 * Terminal success is the `complete` ledger write, never the scheduler
 * dispatch (portfolio rule: outbound dispatch is not proof).
 *
 * Optional: pass no tracker for a local/manual run, but scheduled runs MUST
 * supply one so the run is observable in the ops dashboard.
 */
export interface RunTracker {
  /** Returns proceed=false when a run for this idempotencyKey is already active/done. */
  begin(meta: RunMeta): Promise<{ runToken: string; proceed: boolean }>;
  heartbeat(runToken: string): Promise<void>;
  complete(runToken: string, summary: RunSummary): Promise<void>;
}
