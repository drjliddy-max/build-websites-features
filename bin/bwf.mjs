#!/usr/bin/env node
// bwf — Build Websites Features CLI.
//
// Thin dispatcher. `bwf add <feature> <targetDir>` delegates to the named
// feature's own scaffold.mjs, which owns the copy-in + slot-wiring logic.
// Kept deliberately small so each feature controls its own install.

import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const here = path.dirname(fileURLToPath(import.meta.url));
const featuresDir = path.join(here, '..', 'features');

const [cmd, feature, targetDir] = process.argv.slice(2);

if (cmd !== 'add' || !feature) {
  console.log('Usage: bwf add <feature> <targetDir>');
  console.log('Run `bwf list` to see available features.');
  if (cmd === 'list') {
    const { readdirSync } = await import('node:fs');
    for (const name of readdirSync(featuresDir)) console.log(`  - ${name}`);
  }
  process.exit(cmd === 'list' ? 0 : 1);
}

const scaffold = path.join(featuresDir, feature, 'scaffold.mjs');
if (!existsSync(scaffold)) {
  console.error(`✗ Unknown feature "${feature}". No ${scaffold}.`);
  process.exit(1);
}

const result = spawnSync(
  process.execPath,
  [scaffold, targetDir ?? '.'],
  { stdio: 'inherit' },
);
process.exit(result.status ?? 1);
