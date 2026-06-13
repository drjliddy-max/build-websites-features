// Core data shapes for the speaker-outreach feature.

export type LeadStatus =
  | 'new'          // discovered, not yet assessed
  | 'assessed'     // fit assessed
  | 'qualified'    // passed fit + has a valid recipient; eligible to send
  | 'contacted'    // outreach delivered (downstream-confirmed)
  | 'booked'       // converted to a booked engagement (terminal, good)
  | 'disqualified'; // failed fit or no valid recipient (terminal)

/** Raw candidate from the discovery slot, before qualification. */
export interface DiscoveredOrg {
  businessName: string;
  websiteUrl: string;
  domain: string;
  /** Emails scraped/inferred from the org; validated by the engine, not trusted as-is. */
  candidateEmails: string[];
  city?: string;
  state?: string;
  sourceQuery: string;
  /** Free-form extra signals the qualifier slot may use (page text, schema, etc.). */
  signals?: Record<string, unknown>;
}

/** Output of the qualifier slot — the one seam that differs per use case. */
export interface FitAssessment {
  qualified: boolean;
  /** 0-100 fit score; how strong a target this org is. */
  fitScore: number;
  /** Human-readable why (shown in review + stored). */
  reason: string;
  orgType?: string;
  topicMatch?: string;
  /** Role of the best contact found (e.g. "events lead", "owner"). */
  contactRole?: string;
}

/** A persisted lead row. */
export interface Lead {
  id: string | number;
  businessName: string;
  domain: string;
  websiteUrl: string;
  /** The single chosen, validated recipient (null until qualified). */
  email: string | null;
  candidateEmails: string[];
  city?: string;
  state?: string;
  orgType?: string;
  sourceQuery: string;
  status: LeadStatus;
  fitScore?: number;
  fitReason?: string;
  topicMatch?: string;
  contactRole?: string;
  discoveredAt: string;
  assessedAt?: string;
  contactedAt?: string;
  notes?: string;
}

/** The email a template slot produces for one lead. */
export interface OutreachEmail {
  subject: string;
  html: string;
  text: string;
}

/** A discovery request: a query scoped to a geography + category. */
export interface DiscoveryQuery {
  query: string;
  geo?: string;
  category?: string;
  limit?: number;
}

/**
 * Identity of one automation run. Mirrors ada-audit-tool's
 * PipelineExecutionMetadata so this feature plugs into the same tracked-
 * automation model (site-monitor automationRegistry + job_runs ledger).
 */
export interface RunMeta {
  /** Stable automation id, e.g. "speaker-outreach-daily". */
  jobKey: string;
  /** Per-run idempotency key (e.g. jobKey + date) for single-flight. */
  idempotencyKey: string;
  triggerSource: 'scheduler' | 'manual' | 'local';
  correlationId?: string;
}

/**
 * What one run did. This is the payload the RunTracker writes to the canonical
 * run ledger (job_runs); terminal success is the ledger row, not dispatch.
 */
export interface RunSummary {
  startedAt: string;
  completedAt: string;
  discovered: number;
  qualified: number;
  disqualified: number;
  emailsFound: number;
  emailsSent: number;
  emailsFailed: number;
  skipped: number;
  /** Count of validated, qualified, not-yet-contacted candidates after this run. */
  reserveReady: number;
  /** The reserve target this run aimed at. reserveReady < reserveTarget = shortfall. */
  reserveTarget: number;
  /** True when no live sends happened (kill-switch off / dry-run). */
  dryRun: boolean;
  errors: string[];
}

export interface SpeakerOutreachConfig {
  /** Max outreach sends per run. Start low (e.g. 10) and ramp. */
  dailySendCap: number;
  /**
   * Hard kill-switch. FALSE = no real sends (dry-run / canary only). Must be
   * explicitly set true to send live. Mirrors ada-audit-tool's
   * OUTREACH_LIVE_SEND_ENABLED fail-closed default.
   */
  liveSendEnabled: boolean;
  /** When set, every send is mirrored to this address (operator oversight / BCC). */
  bccAddress?: string;
  /**
   * When liveSendEnabled is false, send canary copies here instead of the real
   * recipient so the full path can be exercised safely.
   */
  canaryAddress?: string;
  /** Minimum fit score to qualify (the qualifier may also hard-reject). */
  minFitScore?: number;
  /**
   * Validated-recipient reserve target. Per the seeder rule, keep a warm pool
   * of validated, qualified, not-yet-contacted candidates ahead of the send
   * window, replenished BETWEEN runs. Effective target =
   * max(reserveTargetMultiplier * dailySendCap, reserveTargetCount).
   * Default count 500 (mirrors ada-audit-tool OUTREACH_RESERVE_TARGET_COUNT).
   */
  reserveTargetCount?: number;
  /** Multiplier of the daily send cap; the larger of the two wins. Default 3. */
  reserveTargetMultiplier?: number;
}
