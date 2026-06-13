// The shared engine. Orchestrates discover -> qualify -> send as a tracked
// automation. This file is identical for every consumer; per-site behavior
// lives entirely in the slots.
//
// Faithful to the ada-audit-tool seeder's invariants:
//  - send-once per domain via the store's send-guard (dedup across runs)
//  - fail-closed: no live send unless config.liveSendEnabled === true
//  - the recipient validator runs before any address is used
//  - terminal success is the RunTracker.complete ledger write, not dispatch

import { assessEmailAddressCandidateForLead } from './recipientValidation.js';
import { buildComplianceFooter, buildComplianceHeaders, type ComplianceConfig } from './compliance.js';
import type {
  DiscoveryQuery,
  Lead,
  RunMeta,
  RunSummary,
  SpeakerOutreachConfig,
} from './types.js';
import type {
  DiscoverySlot,
  EmailTemplateSlot,
  LeadStore,
  QualifierSlot,
  RunTracker,
  TransportSlot,
} from './slots.js';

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
export function pickRecipient(candidates: string[], leadDomainOrUrl: string): string | null {
  const valid: string[] = [];
  for (const c of candidates) {
    const a = assessEmailAddressCandidateForLead(c, leadDomainOrUrl);
    if (a.valid) valid.push(a.normalized);
  }
  if (valid.length === 0) return null;
  // Prefer an address on the lead's own domain over freemail/foreign.
  const onDomain = valid.find((e) => {
    const d = e.split('@')[1] ?? '';
    return leadDomainOrUrl.includes(d);
  });
  return onDomain ?? valid[0] ?? null;
}

function nowIso(): string {
  // Date is injected by the runtime; engine takes no opinion on the clock
  // source so tests can run deterministically.
  return new Date().toISOString();
}

/**
 * Effective validated-recipient reserve target: the larger of a multiple of
 * the daily send cap and the absolute floor. Per the seeder rule, the reserve
 * (default 500 validated candidates) is kept warm ahead of the send window.
 */
export function getReserveTarget(config: SpeakerOutreachConfig): number {
  const count = config.reserveTargetCount ?? 500;
  const mult = config.reserveTargetMultiplier ?? 3;
  return Math.max(count, mult * config.dailySendCap);
}

async function runDiscovery(
  queries: DiscoveryQuery[],
  slots: SpeakerOutreachSlots,
  log: (l: string) => void,
  errors: string[],
): Promise<number> {
  let discovered = 0;
  for (const q of queries) {
    try {
      const orgs = await slots.discovery.search(q);
      for (const org of orgs) {
        const { isNew } = await slots.store.upsertDiscovered(org);
        if (isNew) discovered++;
      }
      log(`discovery "${q.query}" (${q.geo ?? 'any'}): ${orgs.length} orgs`);
    } catch (err) {
      errors.push(`discovery "${q.query}": ${(err as Error).message}`);
    }
  }
  return discovered;
}

async function runQualify(
  config: SpeakerOutreachConfig,
  slots: SpeakerOutreachSlots,
  log: (l: string) => void,
  errors: string[],
): Promise<{ qualified: number; disqualified: number; emailsFound: number }> {
  const minFit = config.minFitScore ?? 0;
  const newLeads = await slots.store.listByStatus('new', 500);
  let qualified = 0;
  let disqualified = 0;
  let emailsFound = 0;

  for (const lead of newLeads) {
    try {
      const recipient = pickRecipient(lead.candidateEmails, lead.websiteUrl || lead.domain);
      if (recipient) emailsFound++;

      const fit = await slots.qualifier.assess({ lead, recipient });
      const passes = fit.qualified && fit.fitScore >= minFit && recipient !== null;

      await slots.store.updateAssessment(lead.id, {
        status: passes ? 'qualified' : 'disqualified',
        fitScore: fit.fitScore,
        fitReason: fit.reason,
        orgType: fit.orgType,
        topicMatch: fit.topicMatch,
        contactRole: fit.contactRole,
        email: passes ? recipient : null,
        assessedAt: nowIso(),
      });
      if (passes) qualified++;
      else disqualified++;
    } catch (err) {
      errors.push(`qualify ${lead.domain}: ${(err as Error).message}`);
    }
  }
  log(`qualify: ${qualified} qualified, ${disqualified} disqualified, ${emailsFound} with a valid email`);
  return { qualified, disqualified, emailsFound };
}

async function runSendPlan(
  config: SpeakerOutreachConfig,
  compliance: ComplianceConfig,
  slots: SpeakerOutreachSlots,
  log: (l: string) => void,
  errors: string[],
): Promise<{ emailsSent: number; emailsFailed: number; skipped: number; dryRun: boolean }> {
  const ready = await slots.store.listByStatus('qualified', config.dailySendCap);
  let emailsSent = 0;
  let emailsFailed = 0;
  let skipped = 0;
  const dryRun = !config.liveSendEnabled;

  for (const lead of ready) {
    if (emailsSent >= config.dailySendCap) break;
    const recipient = lead.email;
    if (!recipient) { skipped++; continue; }

    try {
      // Send-once guard: never contact a domain twice across runs.
      if (await slots.store.isDomainContacted(lead.domain)) { skipped++; continue; }

      const email = slots.emailTemplate.build(lead);
      const footer = buildComplianceFooter(recipient, compliance);
      const headers = buildComplianceHeaders(recipient, compliance);
      const message = {
        to: dryRun ? (config.canaryAddress ?? recipient) : recipient,
        bcc: config.bccAddress,
        subject: email.subject,
        html: email.html + footer.html,
        text: email.text + footer.text,
        headers,
      };

      // Fail-closed: with the kill-switch off and no canary, we PLAN but do
      // not send and do not consume the lead. This is the safe default.
      if (dryRun && !config.canaryAddress) {
        log(`DRY-RUN would send to ${recipient} (${lead.businessName})`);
        skipped++;
        continue;
      }

      if (!dryRun) {
        const reservation = await slots.store.reserveDomainSend(lead.id, lead.domain, recipient);
        if (reservation === 'already') { skipped++; continue; }
      }

      const result = await slots.transport.send(message);

      if (!dryRun) {
        await slots.store.markContacted(lead.id, lead.domain, {
          providerId: result.providerId,
          contactedAt: nowIso(),
        });
      }
      emailsSent++;
      log(`${dryRun ? 'CANARY' : 'SENT'} -> ${message.to} (${lead.businessName})`);
    } catch (err) {
      emailsFailed++;
      errors.push(`send ${lead.domain}: ${(err as Error).message}`);
    }
  }
  return { emailsSent, emailsFailed, skipped, dryRun };
}

/**
 * Run the full tracked automation: begin (single-flight) -> discover ->
 * qualify -> send -> complete (ledger). Returns the RunSummary regardless of
 * whether a tracker is supplied.
 */
export async function runSpeakerOutreach(input: RunInput): Promise<RunSummary> {
  const { config, compliance, queries, slots, meta } = input;
  const log = input.log ?? ((l: string) => console.log(l));
  const startedAt = nowIso();
  const errors: string[] = [];

  let runToken: string | null = null;
  if (slots.tracker) {
    const begun = await slots.tracker.begin(meta);
    if (!begun.proceed) {
      log(`run ${meta.idempotencyKey} already active/complete; skipping (single-flight)`);
      return {
        startedAt, completedAt: nowIso(), discovered: 0, qualified: 0, disqualified: 0,
        emailsFound: 0, emailsSent: 0, emailsFailed: 0, skipped: 0,
        reserveReady: 0, reserveTarget: getReserveTarget(config),
        dryRun: !config.liveSendEnabled, errors: ['skipped_duplicate_run'],
      };
    }
    runToken = begun.runToken;
  }

  const discovered = await runDiscovery(queries, slots, log, errors);
  if (runToken && slots.tracker) await slots.tracker.heartbeat(runToken);

  const q = await runQualify(config, slots, log, errors);
  if (runToken && slots.tracker) await slots.tracker.heartbeat(runToken);

  const s = await runSendPlan(config, compliance, slots, log, errors);

  const reserveTarget = getReserveTarget(config);
  const reserveReady = await slots.store.countReady();
  if (reserveReady < reserveTarget) {
    log(`reserve shortfall: ${reserveReady}/${reserveTarget} validated candidates ready — replenish between runs`);
  }

  const summary: RunSummary = {
    startedAt,
    completedAt: nowIso(),
    discovered,
    qualified: q.qualified,
    disqualified: q.disqualified,
    emailsFound: q.emailsFound,
    emailsSent: s.emailsSent,
    emailsFailed: s.emailsFailed,
    skipped: s.skipped,
    reserveReady,
    reserveTarget,
    dryRun: s.dryRun,
    errors,
  };

  if (runToken && slots.tracker) await slots.tracker.complete(runToken, summary);
  log(
    `run ${meta.jobKey} done: discovered=${summary.discovered} qualified=${summary.qualified} ` +
    `sent=${summary.emailsSent} failed=${summary.emailsFailed} reserve=${summary.reserveReady}/${summary.reserveTarget} dryRun=${summary.dryRun}`,
  );
  return summary;
}

/**
 * Reserve-refill pass: discover + qualify ONLY (never sends), to replenish the
 * validated-recipient reserve toward its target between send runs. Per the
 * seeder rule, valid candidates are created between pipeline runs so each send
 * window draws from a warm pool. No-ops once the reserve is already full.
 */
export async function runReserveRefill(input: RunInput): Promise<RunSummary> {
  const { config, queries, slots, meta } = input;
  const log = input.log ?? ((l: string) => console.log(l));
  const startedAt = nowIso();
  const errors: string[] = [];
  const reserveTarget = getReserveTarget(config);

  let runToken: string | null = null;
  if (slots.tracker) {
    const begun = await slots.tracker.begin(meta);
    if (!begun.proceed) {
      log(`refill ${meta.idempotencyKey} already active/complete; skipping (single-flight)`);
      return {
        startedAt, completedAt: nowIso(), discovered: 0, qualified: 0, disqualified: 0,
        emailsFound: 0, emailsSent: 0, emailsFailed: 0, skipped: 0,
        reserveReady: await slots.store.countReady(), reserveTarget, dryRun: true,
        errors: ['skipped_duplicate_run'],
      };
    }
    runToken = begun.runToken;
  }

  let reserveReady = await slots.store.countReady();
  let discovered = 0;
  let q = { qualified: 0, disqualified: 0, emailsFound: 0 };
  if (reserveReady >= reserveTarget) {
    log(`reserve full: ${reserveReady}/${reserveTarget}; no refill needed`);
  } else {
    discovered = await runDiscovery(queries, slots, log, errors);
    if (runToken && slots.tracker) await slots.tracker.heartbeat(runToken);
    q = await runQualify(config, slots, log, errors);
    reserveReady = await slots.store.countReady();
    if (reserveReady < reserveTarget) {
      log(`reserve still short: ${reserveReady}/${reserveTarget} — add discovery queries or run refill more often`);
    }
  }

  const summary: RunSummary = {
    startedAt, completedAt: nowIso(), discovered,
    qualified: q.qualified, disqualified: q.disqualified, emailsFound: q.emailsFound,
    emailsSent: 0, emailsFailed: 0, skipped: 0,
    reserveReady, reserveTarget, dryRun: true, errors,
  };
  if (runToken && slots.tracker) await slots.tracker.complete(runToken, summary);
  log(`refill ${meta.jobKey} done: reserve ${reserveReady}/${reserveTarget}`);
  return summary;
}
