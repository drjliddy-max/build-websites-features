# Feature Catalog

The "already built" list. One row per feature. Pull any of these into a site build via `npx bwf add <name> <targetDir>` after pinning this package.

| Feature | What it does | Slots (site-specific) | Status | First consumer |
|---|---|---|---|---|
| [speaker-outreach](./features/speaker-outreach/) | Discovers organizations that fit a person's offering, qualifies them, and runs compliant cold email outreach at a capped, ramping daily volume. Runs as a tracked automation (canonical truth = site-monitor `job_runs`). | `qualifier` (fit rules), `emailTemplate` (intro copy), `discovery` (search), `transport` (send), `store` (persistence), `tracker` (run ledger) | **v0.1.0 — engine + slots; consumers register monitor-only / no-fake-green; send disabled until operator-approved** | jeffrystein.com (`speaker-outreach-jeffrystein`) |

## Backlog (already shipped across the fleet, extract when next needed)

These exist in the fleet and are extract candidates the next time a new site needs them:

- **cookie-consent** — Google Consent Mode v2 banner + GA4 gating (shipped on jeffrystein, qirofit, liddy)
- **ga4-consent-bootstrap** — server-rendered consent-default gtag bootstrap that satisfies `gate-ai-instrumentation` (shipped fleet-wide)
- **blog-pipeline** — scheduled blog publishing with a reserve floor (shipped on jeffrystein, qirofit, liddy, participation-effect)
- **jsonld-schema** — Person/Organization/Service/WebSite JSON-LD blocks (shipped fleet-wide)
- **legal-pages** — privacy / terms / accessibility templates that pass the gates (shipped fleet-wide)

Extract rule: a backlog item graduates to a real `features/<name>/` module when a second site needs it, not before.
