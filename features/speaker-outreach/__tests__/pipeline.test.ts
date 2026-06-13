import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runSpeakerOutreach, getReserveTarget } from '../src/pipeline.js';
import type { SpeakerOutreachSlots } from '../src/pipeline.js';
import type { ComplianceConfig } from '../src/compliance.js';
import type { DiscoveredOrg, Lead, RunMeta, SpeakerOutreachConfig } from '../src/types.js';

// Minimal in-memory LeadStore + stub slots to exercise the engine.
function makeStore() {
  const leads: Lead[] = [];
  const contacted = new Set<string>();
  let nextId = 1;
  return {
    leads,
    contacted,
    async upsertDiscovered(org: DiscoveredOrg) {
      const existing = leads.find((l) => l.domain === org.domain);
      if (existing) return { id: existing.id, isNew: false };
      const lead: Lead = {
        id: nextId++, businessName: org.businessName, domain: org.domain,
        websiteUrl: org.websiteUrl, email: null, candidateEmails: org.candidateEmails,
        sourceQuery: org.sourceQuery, status: 'new', discoveredAt: '2026-01-01T00:00:00Z',
      };
      leads.push(lead);
      return { id: lead.id, isNew: true };
    },
    async listByStatus(status: Lead['status'], limit: number) {
      return leads.filter((l) => l.status === status).slice(0, limit);
    },
    async updateAssessment(id: Lead['id'], patch: Partial<Lead> & { assessedAt: string }) {
      const lead = leads.find((l) => l.id === id);
      if (lead) Object.assign(lead, patch);
    },
    async countReady() {
      return leads.filter((l) => l.status === 'qualified' && l.email && !contacted.has(l.domain)).length;
    },
    async isDomainContacted(domain: string) {
      return contacted.has(domain);
    },
    async reserveDomainSend(_id: Lead['id'], domain: string) {
      if (contacted.has(domain)) return 'already' as const;
      return 'reserved' as const;
    },
    async markContacted(id: Lead['id'], domain: string) {
      contacted.add(domain);
      const lead = leads.find((l) => l.id === id);
      if (lead) lead.status = 'contacted';
    },
  };
}

const compliance: ComplianceConfig = {
  unsubscribeBaseUrl: 'https://example.test',
  unsubscribeMailto: 'unsub@example.test',
  postalAddress: '1 Test St, Testville',
  senderName: 'Test Sender',
};

function makeSlots(store: ReturnType<typeof makeStore>, sent: string[]): SpeakerOutreachSlots {
  return {
    store: store as unknown as SpeakerOutreachSlots['store'],
    discovery: {
      async search() {
        return [
          { businessName: 'Acme Org', domain: 'acmeorg.com', websiteUrl: 'https://acmeorg.com', candidateEmails: ['events@acmeorg.com'], sourceQuery: 'leadership keynote' },
          { businessName: 'Beta Group', domain: 'betagroup.com', websiteUrl: 'https://betagroup.com', candidateEmails: ['owner@betagroup.com'], sourceQuery: 'culture speaker' },
        ];
      },
    },
    qualifier: {
      async assess({ recipient }) {
        return { qualified: recipient !== null, fitScore: 80, reason: 'fit' };
      },
    },
    emailTemplate: {
      build(lead: Lead) {
        return { subject: `Hi ${lead.businessName}`, html: '<p>hi</p>', text: 'hi' };
      },
    },
    transport: {
      async send(msg) {
        sent.push(msg.to);
        return { providerId: `prov_${sent.length}` };
      },
    },
  };
}

const baseConfig: SpeakerOutreachConfig = { dailySendCap: 10, liveSendEnabled: false };
const meta: RunMeta = { jobKey: 'speaker-outreach-test', idempotencyKey: 'test-1', triggerSource: 'manual' };

test('getReserveTarget honors the 500 floor', () => {
  assert.equal(getReserveTarget({ dailySendCap: 10, liveSendEnabled: false }), 500);
  assert.equal(getReserveTarget({ dailySendCap: 10, liveSendEnabled: false, reserveTargetCount: 100, reserveTargetMultiplier: 3 }), 100);
});

test('dry-run (kill-switch off) qualifies + builds reserve but sends nothing', async () => {
  const store = makeStore();
  const sent: string[] = [];
  const summary = await runSpeakerOutreach({ config: baseConfig, compliance, queries: [{ query: 'x' }], slots: makeSlots(store, sent), meta });
  assert.equal(summary.discovered, 2);
  assert.equal(summary.qualified, 2);
  assert.equal(summary.emailsSent, 0);         // fail-closed: no sends
  assert.equal(sent.length, 0);
  assert.equal(summary.reserveReady, 2);        // both qualified candidates warm in reserve
  assert.equal(summary.dryRun, true);
});

test('live send delivers, then send-once guard blocks a repeat run', async () => {
  const store = makeStore();
  const sent: string[] = [];
  const liveConfig = { ...baseConfig, liveSendEnabled: true };

  const first = await runSpeakerOutreach({ config: liveConfig, compliance, queries: [{ query: 'x' }], slots: makeSlots(store, sent), meta: { ...meta, idempotencyKey: 'run-a' } });
  assert.equal(first.emailsSent, 2);
  assert.equal(sent.length, 2);

  // Second run: same domains already contacted -> send-once guard skips them.
  const second = await runSpeakerOutreach({ config: liveConfig, compliance, queries: [{ query: 'x' }], slots: makeSlots(store, sent), meta: { ...meta, idempotencyKey: 'run-b' } });
  assert.equal(second.emailsSent, 0);
  assert.equal(sent.length, 2);                 // unchanged: no domain contacted twice
});
