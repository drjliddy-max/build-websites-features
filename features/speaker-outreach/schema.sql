-- speaker-outreach persistence.
--
-- Portable SQL (SQLite shown; the Postgres equivalent swaps AUTOINCREMENT for
-- a sequence/identity and TEXT timestamps for timestamptz). The production
-- portfolio target is Postgres; the LeadStore slot abstracts the dialect.
--
-- Three concerns: the leads themselves, the send-once guard (dedup across
-- runs), and the run ledger (the tracked-automation row, mirrors job_runs).

CREATE TABLE IF NOT EXISTS speaker_leads (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  business_name   TEXT,
  domain          TEXT NOT NULL,
  website_url     TEXT NOT NULL UNIQUE,
  email           TEXT,                 -- chosen, validated recipient (null until qualified)
  candidate_emails TEXT,                -- JSON array of raw candidates
  city            TEXT,
  state           TEXT,
  org_type        TEXT,
  source_query    TEXT,
  status          TEXT NOT NULL DEFAULT 'new',  -- new|assessed|qualified|contacted|booked|disqualified
  fit_score       INTEGER,
  fit_reason      TEXT,
  topic_match     TEXT,
  contact_role    TEXT,
  discovered_at   TEXT NOT NULL DEFAULT (datetime('now')),
  assessed_at     TEXT,
  contacted_at    TEXT,
  notes           TEXT
);
CREATE INDEX IF NOT EXISTS idx_speaker_leads_status ON speaker_leads(status);
CREATE INDEX IF NOT EXISTS idx_speaker_leads_domain ON speaker_leads(domain);

-- Send-once guard: one row per normalized domain ever reserved/sent.
CREATE TABLE IF NOT EXISTS speaker_send_guard (
  normalized_domain TEXT PRIMARY KEY,
  lead_id           INTEGER NOT NULL REFERENCES speaker_leads(id),
  recipient_email   TEXT NOT NULL,
  status            TEXT NOT NULL DEFAULT 'reserved',  -- reserved|sent
  reserved_at       TEXT NOT NULL DEFAULT (datetime('now')),
  sent_at           TEXT,
  provider_id       TEXT
);

-- OPTIONAL local run detail. NOT the source of truth.
--
-- The CANONICAL truth ledger is site-monitor's `job_runs` (written via the
-- RunTracker the consumer wires + a correlated proof artifact). This local
-- table is only for consumer-side convenience/detail and may lag or be
-- dropped entirely; never reconcile against it. Terminal success is the
-- job_runs row correlated to the proof, never scheduler dispatch and never
-- this table.
CREATE TABLE IF NOT EXISTS speaker_runs (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  job_key         TEXT NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  trigger_source  TEXT NOT NULL,
  correlation_id  TEXT,
  started_at      TEXT NOT NULL,
  completed_at    TEXT,
  heartbeat_at    TEXT,
  discovered      INTEGER DEFAULT 0,
  qualified       INTEGER DEFAULT 0,
  disqualified    INTEGER DEFAULT 0,
  emails_found    INTEGER DEFAULT 0,
  emails_sent     INTEGER DEFAULT 0,
  emails_failed   INTEGER DEFAULT 0,
  skipped         INTEGER DEFAULT 0,
  dry_run         INTEGER DEFAULT 1,
  errors_json     TEXT
);
CREATE INDEX IF NOT EXISTS idx_speaker_runs_job ON speaker_runs(job_key, started_at);
