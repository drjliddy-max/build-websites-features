import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  assessEmailAddressCandidate,
  assessEmailAddressCandidateForLead,
  normalizeLeadDomain,
} from '../src/recipientValidation.js';

test('accepts a normal business email', () => {
  assert.equal(assessEmailAddressCandidate('owner@acmewidgets.com').valid, true);
});

test('rejects junk/vendor domains scraped from page source', () => {
  // The 2026-06-10 incident class: font attribution + builder boilerplate.
  assert.equal(assessEmailAddressCandidate('team@latofonts.com').reason, 'junk_domain');
  assert.equal(assessEmailAddressCandidate('hello@wixpress.com').reason, 'junk_domain');
});

test('rejects template placeholder addresses', () => {
  assert.equal(assessEmailAddressCandidate('name@company.com').reason, 'placeholder_email');
  assert.equal(assessEmailAddressCandidate('your-name@your-domain.com').reason, 'placeholder_email');
});

test('rejects noreply / unsubscribe / asset-like addresses', () => {
  assert.equal(assessEmailAddressCandidate('noreply@realbiz.com').reason, 'noreply_email');
  assert.equal(assessEmailAddressCandidate('unsubscribe@realbiz.com').reason, 'unsubscribe_email');
  assert.equal(assessEmailAddressCandidate('logo@thing.png').reason, 'asset_like_email');
});

test('normalizes mailto: + query + casing', () => {
  assert.equal(
    assessEmailAddressCandidate('mailto:Owner@Acme.com?subject=hi').normalized,
    'owner@acme.com',
  );
});

test('normalizeLeadDomain strips scheme + www + path', () => {
  assert.equal(normalizeLeadDomain('https://www.acmewidgets.com/contact'), 'acmewidgets.com');
});

test('layer 3: role mailbox on a FOREIGN domain is rejected', () => {
  // creative@medullallc.com scraped from an agency footer on acmewidgets.com.
  const a = assessEmailAddressCandidateForLead('creative@medullallc.com', 'acmewidgets.com');
  assert.equal(a.valid, false);
  assert.equal(a.reason, 'lead_domain_mismatch');
});

test('layer 3: role mailbox on the LEAD\'s OWN domain is accepted', () => {
  const a = assessEmailAddressCandidateForLead('info@acmewidgets.com', 'acmewidgets.com');
  assert.equal(a.valid, true);
});

test('layer 3: freemail is accepted (legit small-biz contact)', () => {
  assert.equal(assessEmailAddressCandidateForLead('acmewidgets@gmail.com', 'acmewidgets.com').valid, true);
});

test('layer 3: personal address on a foreign corporate domain is accepted', () => {
  // The real engaged-recipient class (e.g. a person on their brokerage domain).
  const a = assessEmailAddressCandidateForLead('alexandra.sierra@compass.com', 'alexasierra.com');
  assert.equal(a.valid, true);
});
