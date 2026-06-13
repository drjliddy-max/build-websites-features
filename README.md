# build-websites-features

The reusable **feature library** Site Clinic uses to build sites.

[Site Clinic](https://siteclinic.io) is the parent product and the operating system for everything website. Two sibling packages support it:

- **[build-websites-tools](https://github.com/drjliddy-max/build-websites-tools)** — the build-time *enforcement engine* (the four gates). "Does this site still meet the standard?"
- **build-websites-features** (this repo) — the *feature library*. "We need feature X. It's already built. Pull it in."

Each time we build a feature once, it gets captured here as a droppable, documented module so the next site build is assembly, not re-invention.

## How features are consumed

Same proven pattern as the gates: a **tagged GitHub pin**, never `file:../` (a deploy-time bomb on Vercel) and never a subfolder pin.

```bash
npm install "github:drjliddy-max/build-websites-features#v0.1.0"   # runtime dependency, NOT --save-dev
npx bwf add speaker-outreach ./outreach   # scaffold the feature into your repo
```

`dist/` is committed so a GitHub-pinned install needs no build step on the consumer's host.

`bwf add <feature> <targetDir>` copies the feature's engine in, writes starter slot files you fill with site-specific logic, and prints the next steps. The engine is shared (pinned); only the **slots** (your site's specifics) live in your repo.

## Feature anatomy

Every feature is a self-contained directory under `features/`:

```
features/<name>/
  README.md          # what it does, the slots you fill, install steps
  src/               # the shared engine (do not edit per-site — pinned)
  slots/*.example.ts # the swap points: copied into the consumer to be filled
  schema.sql         # any persistence the feature needs
  scaffold.mjs       # `bwf add` delegates here
  __tests__/         # engine tests
```

The line between **engine** (shared, pinned, identical for every consumer) and **slots** (site-specific, copied into the consumer) is the whole design. See [CATALOG.md](./CATALOG.md) for what's available.

## Maturity / extract rule

A feature lands here when the same capability is needed a second time (the portfolio "extract before duplicate" rule). The first consumer proves it; the second consumer is why it's extracted. `speaker-outreach` was extracted from the proven ada-audit-tool seeder.
