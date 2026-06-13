#!/usr/bin/env node
// scaffold.mjs — `bwf add speaker-outreach <targetDir>` delegates here.
//
// Copies the example slot files into the consumer (to be filled with
// site-specific logic) and writes a starter run config. The ENGINE is NOT
// copied — it stays in the pinned package and is imported. Only the
// site-specific slots live in the consumer.

import { existsSync, mkdirSync, copyFileSync, writeFileSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const featureDir = path.dirname(fileURLToPath(import.meta.url));
const targetArg = process.argv[2] ?? '.';
const target = path.resolve(process.cwd(), targetArg);
const slotsOut = path.join(target, 'speaker-outreach');

mkdirSync(slotsOut, { recursive: true });

// Copy the two seam slots, stripping the `.example` so they become live files.
for (const name of ['qualifier', 'emailTemplate']) {
  const src = path.join(featureDir, 'slots', `${name}.example.ts`);
  const dst = path.join(slotsOut, `${name}.ts`);
  if (existsSync(dst)) {
    console.log(`• kept existing ${path.relative(target, dst)} (not overwritten)`);
  } else {
    copyFileSync(src, dst);
    console.log(`• wrote ${path.relative(target, dst)}`);
  }
}

// Starter run config (fail-closed: liveSendEnabled false).
const runConfig = path.join(slotsOut, 'run.config.json');
if (!existsSync(runConfig)) {
  writeFileSync(
    runConfig,
    JSON.stringify(
      {
        jobKey: 'speaker-outreach-CHANGE_ME',  // site-specific, e.g. speaker-outreach-jeffrystein — never a shared generic key
        implementationStatus: 'monitor-only',   // not-live until scheduler dispatch + correlated proof are wired
        dailySendCap: 10,
        liveSendEnabled: false,                  // stays false until operator-approved
        minFitScore: 50,
        reserveTargetCount: 500,                 // keep 500 validated candidates warm, replenished between runs
        reserveTargetMultiplier: 3,
        bccAddress: 'CHANGE_ME@example.com',
        canaryAddress: 'CHANGE_ME@example.com',
        compliance: {
          unsubscribeBaseUrl: 'https://CHANGE_ME',
          unsubscribeMailto: 'CHANGE_ME@example.com',
          postalAddress: 'CHANGE_ME — real physical postal address (CAN-SPAM)',
          senderName: 'CHANGE_ME',
        },
        queries: [
          { query: 'CHANGE_ME topic keyword', geo: 'Los Angeles, CA', limit: 25 },
        ],
      },
      null,
      2,
    ) + '\n',
  );
  console.log(`• wrote ${path.relative(target, runConfig)}`);
}

// Copy the schema for the consumer's DB setup.
const schemaSrc = path.join(featureDir, 'schema.sql');
const schemaDst = path.join(slotsOut, 'schema.sql');
if (!existsSync(schemaDst)) {
  copyFileSync(schemaSrc, schemaDst);
  console.log(`• wrote ${path.relative(target, schemaDst)}`);
}

console.log(`
✓ speaker-outreach scaffolded into ${path.relative(process.cwd(), slotsOut)}/

Next:
  1. Pin the engine (runtime dependency, NOT -D):
       npm i "github:drjliddy-max/build-websites-features#v0.1.0"
  2. Fill the two slots: speaker-outreach/qualifier.ts (what qualifies)
                         speaker-outreach/emailTemplate.ts (the intro copy)
  3. Edit run.config.json (CHANGE_ME fields + real postal address).
  4. Implement the infra slots (discovery, transport, store, tracker) — see
     ${readFileSync(path.join(featureDir, 'README.md'), 'utf8').split('\\n')[0].replace(/^#\\s*/, '')} README.
  5. Register as a tracked automation in site-monitor automationRegistry and
     trigger via the signed scheduler. Keep liveSendEnabled=false until the
     first batch is approved.
`);
