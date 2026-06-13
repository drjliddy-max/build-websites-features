# speaker-outreach

Discover organizations that fit a person's offering, qualify them, and run **compliant cold email outreach** at a capped, ramping daily volume — as a **tracked automation**.

Extracted from the proven ada-audit-tool seeder. Same framework; the only things that differ per use case are **what qualifies** and **the email copy** — both are slots.

## Engine vs slots

The **engine** (`src/`) is shared and pinned — identical for every consumer. It owns the pipeline, the 3-layer recipient validator, the CAN-SPAM/RFC-8058 compliance, the send-once guard, the fail-closed kill-switch, and the run-tracking lifecycle. **Do not edit it per site.**

Everything site-specific is a **slot** you implement in your consumer repo:

| Slot | Kind | What you provide |
|---|---|---|
| `qualifier` | **Seam #1** | What counts as a valid target + a fit score. (Replaces ADA's violation thresholds.) |
| `emailTemplate` | **Seam #2** | The short, personalized intro email. (Engine appends the compliance footer + headers.) |
| `discovery` | infra | Where candidate orgs come from — wire to the Site Clinic Web Acquisition MCP. |
| `transport` | infra | How mail is sent — e.g. the sender's Google Workspace mailbox. |
| `store` | infra | Persistence (Postgres in production). Engine owns the dedup/send-once logic on top. |
| `tracker` | infra | Makes it a tracked automation — wire to the `job_runs` ledger. |

## Install

The engine is a **normal runtime dependency** (not a devDependency) — the
consumer imports and runs it at runtime. `dist/` is committed to this repo so
the GitHub-pinned install needs no build step (no deploy-time build on the
consumer's host).

```bash
npm i "github:drjliddy-max/build-websites-features#v0.1.0"   # dependencies, NOT -D
npx bwf add speaker-outreach ./           # writes speaker-outreach/{qualifier,emailTemplate}.ts + run.config.json + schema.sql
```

Then implement the infra slots, fill the two seams, and call:

```ts
import { runSpeakerOutreach } from 'build-websites-features/speaker-outreach';

const summary = await runSpeakerOutreach({
  config, compliance, queries, meta,
  slots: { store, discovery, qualifier, emailTemplate, transport, tracker },
});
```

## Lifecycle

```
begin(single-flight) → discover → qualify(fit + recipient validation) → send(capped, fail-closed) → complete(ledger)
```

Lead status: `new → assessed → qualified → contacted → booked` (or `disqualified`).

## Validated-recipient reserve (seeder rule)

Keep a warm pool of **validated, qualified, not-yet-contacted** candidates ahead
of the send window — default target **500** (`reserveTargetCount`, mirrors
ada-audit-tool's `OUTREACH_RESERVE_TARGET_COUNT`; effective target =
`max(reserveTargetMultiplier × dailySendCap, reserveTargetCount)`).

Valid candidates are created **between** send runs: run `runReserveRefill`
(discover + qualify only, never sends) on its own cadence to top the reserve
back up, so each send run draws from a full pool. Every `RunSummary` reports
`reserveReady / reserveTarget`; a shortfall is logged, never silently hidden.

## Safety (non-negotiable, inherited from the ada seeder)

- **Fail-closed**: `liveSendEnabled` defaults `false`. With it off and no `canaryAddress`, the pipeline **plans but does not send** (dry-run preview). Set `true` only after the first batch is approved.
- **Send-once**: a domain is contacted at most once, ever, enforced by the store's send-guard across runs.
- **Recipient integrity**: every address passes the 3-layer validator before use (junk/placeholder/vendor + lead-domain affinity). See `__tests__/recipientValidation.test.ts`.
- **Dispatch is not proof**: terminal success is the `tracker.complete` ledger row, not the transport's accept response. Mark a lead `contacted` only after a confirmed send.
- **Compliance**: CAN-SPAM footer (real physical address + one-click opt-out) and RFC 8058 headers are added by the engine; the template must not omit or fake them.

## Registering as a tracked automation

This feature runs under the portfolio's automation model, aligned with
`site-monitor/src/config/automationRegistry.ts`:

1. **Site-specific jobKey** — never a shared generic key. Use
   `speaker-outreach-<site>` (e.g. `speaker-outreach-jeffrystein`). Each
   consuming site owns its own lane.
2. **Canonical truth is `job_runs`** — the site-monitor ledger row, correlated
   to a proof artifact the run writes (the repo-owned `.siteclinic/automation/<job>/proofs/`
   pattern). A local `speaker_runs` table is consumer detail only, never the
   source of truth.
3. **Register as `monitor-only` + `no-visibility` first. No fake green.** A job
   is only `live` once BOTH the signed scheduler dispatch AND correlated
   downstream proof are wired and observed. Until then site-monitor must show
   it as not-live/monitor-only.
4. **Trigger** via the signed Site Clinic scheduler (or the repo-owned GitHub
   workflow pattern already used by `blog-writer-*`), not an ad-hoc cron.
5. **Truth boundary** — scheduler dispatch is not success. Success = the run
   completed, a correlated proof exists, the `job_runs` row is terminal, and
   (for sends) downstream delivery is confirmed. `liveSendEnabled` stays
   `false` until the operator approves the first batch.

## Provenance

Engine extracted from `ada-audit-tool` (`src/automation/dailyPipeline.ts`, `src/email/addressValidation.ts`, `src/email/outreachComplianceHeaders.ts`, `src/automation/pipelineExecutionTracking.ts`). The ADA-specific scan/score qualifier and audit email were replaced by the `qualifier` and `emailTemplate` slots.
