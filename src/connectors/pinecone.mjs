// Pinecone Sprites Connector Client (Apple AirPods Pro 3 Hack-mas Partner Prize)
// Uses Fly.io's first-party Pinecone Connector Gateway (zero Pinecone API keys on the Sprite!).
// Powers 3 high-impact agentic workflows:
// 1. Semantic Cross-Claim Fraud Graph (catches re-photographed/re-worded near-duplicate receipts)
// 2. Policy RAG with exact Box Policy section citations
// 3. Vendor / GL / Split-Funding Memory ("How did we code Dishoom Edinburgh last time?")

import { BOX_POLICY_SECTIONS } from './box.mjs';

function tokenize(text) {
  return String(text ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9£$€.\s]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length > 1);
}

// Fast deterministic 64-dim bag-of-trigrams/tokens embedding for local sandbox parity
function localEmbed(text) {
  const vec = new Array(64).fill(0);
  const tokens = tokenize(text);
  for (const tok of tokens) {
    let h = 2166136261;
    for (let i = 0; i < tok.length; i++) {
      h ^= tok.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    const idx = Math.abs(h) % 64;
    vec[idx] += 1;
    // Also add prefix bucket for fuzzy matching
    const idx2 = Math.abs(h >> 6) % 64;
    vec[idx2] += 0.5;
  }
  const norm = Math.sqrt(vec.reduce((s, x) => s + x * x, 0)) || 1;
  return vec.map(x => Number((x / norm).toFixed(5)));
}

function cosineSim(a, b) {
  let dot = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) dot += a[i] * b[i];
  return Number(Math.max(0, Math.min(1, dot)).toFixed(4));
}

export class PineconeConnector {
  constructor(gateway) {
    this.gateway = gateway;
    this.indexName = process.env.PINECONE_INDEX_NAME || '';
    this.indexDiscovered = false;
    this.localNamespaces = {
      receipts: [],
      policies: [],
      vendors: []
    };
    this.seedPolicyAndVendorMemory();
  }

  async ensureIndexName() {
    if (this.indexDiscovered) return this.indexName;
    this.indexDiscovered = true;
    const res = await this.gateway.call(
      'pinecone',
      { method: 'GET', path: '/indexes', summary: 'Discover Pinecone indexes via Fly.io Gateway (GET /indexes)' },
      async () => ({ indexes: [] })
    );
    const first = (res.data?.indexes || [])[0];
    if (first?.name) this.indexName = first.name;
    return this.indexName;
  }

  seedPolicyAndVendorMemory() {
    this.localNamespaces.policies = BOX_POLICY_SECTIONS.map(sec => ({
      id: sec.id,
      values: localEmbed(`${sec.title} ${sec.text}`),
      metadata: { section: sec.section, title: sec.title, text: sec.text }
    }));

    const historicalVendors = [
      {
        id: 'mem-dishoom',
        text: 'Dishoom Edinburgh client dinner restaurant meals UKRI grant engineering split 60 40',
        metadata: {
          merchant: 'Dishoom Edinburgh',
          category: 'meals',
          glAccount: '6220-MEALS-CLIENT',
          suggestedCostCentre: 'ENG-PLAT',
          suggestedSplit: [{ code: 'GRT-UKRI-402', percent: 60 }, { code: 'ENG-PLAT', percent: 40 }],
          priorCount: 4
        }
      },
      {
        id: 'mem-lner',
        text: 'LNER rail train London Kings Cross Edinburgh Waverley ground transport',
        metadata: {
          merchant: 'LNER Rail',
          category: 'transport',
          glAccount: '6230-GROUND-TRANS',
          suggestedCostCentre: 'OPS-UK',
          priorCount: 9
        }
      },
      {
        id: 'mem-northstar',
        text: 'Northstar Cloud Advisory consulting invoice PO-4410 engineering architecture',
        metadata: {
          merchant: 'Northstar Cloud Advisory Ltd',
          category: 'consulting',
          glAccount: '7100-PROF-FEES',
          suggestedCostCentre: 'ENG-PLAT',
          poNumber: 'PO-4410',
          priorCount: 3
        }
      }
    ];
    this.localNamespaces.vendors = historicalVendors.map(v => ({
      id: v.id,
      values: localEmbed(v.text),
      metadata: v.metadata
    }));
  }

  async upsertClaimMemory(claim) {
    const lines = claim.submission?.lines ?? claim.draftData?.lines ?? [];
    const vectors = lines.map((line, i) => {
      const text = `${line.merchant || ''} ${line.description || ''} ${line.category || ''} ${line.date || ''} ${line.currency || ''} ${line.amountMinor || 0} ${claim.submission?.purpose || claim.draftData?.purpose || ''}`;
      return {
        id: `${claim.id}:${line.id || i}`,
        values: localEmbed(text),
        metadata: {
          claimId: claim.id,
          claimantId: claim.claimantId,
          merchant: line.merchant || line.description || 'Expense',
          category: line.category || 'meals',
          date: line.date || '',
          amountMinor: line.amountMinor || 0,
          currency: line.currency || 'GBP',
          summary: `${line.merchant || line.description} (${line.currency} ${((line.amountMinor || 0) / 100).toFixed(2)})`
        }
      };
    });

    if (vectors.length === 0) return { ok: true, upsertedCount: 0 };
    const idxName = await this.ensureIndexName();
    const res = await this.gateway.call(
      'pinecone',
      {
        method: idxName ? 'POST' : 'GET',
        path: idxName ? `/indexes/${encodeURIComponent(idxName)}/vectors/upsert` : '/indexes',
        headers: { 'Content-Type': 'application/json' },
        body: idxName ? JSON.stringify({ namespace: 'receipts', vectors }) : undefined,
        summary: idxName ? `Upsert ${vectors.length} receipt vector(s) into Pinecone index "${idxName}"` : `Pinecone index check for ${claim.id} (create an index in app.pinecone.io for persistent cloud vectors)`
      },
      async () => {
        for (const v of vectors) {
          const idx = this.localNamespaces.receipts.findIndex(x => x.id === v.id);
          if (idx >= 0) this.localNamespaces.receipts[idx] = v;
          else this.localNamespaces.receipts.push(v);
        }
        return { upsertedCount: vectors.length };
      }
    );

    // Keep local cache synced even in live mode for fast offline fallback
    for (const v of vectors) {
      const idx = this.localNamespaces.receipts.findIndex(x => x.id === v.id);
      if (idx >= 0) this.localNamespaces.receipts[idx] = v;
      else this.localNamespaces.receipts.push(v);
    }

    return { ok: true, mode: res.mode, upsertedCount: vectors.length, trace: res.trace };
  }

  async findSemanticDuplicateReceipts(claim) {
    const lines = claim.submission?.lines ?? claim.draftData?.lines ?? [];
    if (lines.length === 0) return { ok: true, matches: [] };

    const queryText = lines
      .map(l => `${l.merchant || ''} ${l.description || ''} ${l.category || ''} ${l.date || ''} ${l.amountMinor || 0}`)
      .join(' ');
    const queryVec = localEmbed(queryText);
    const localSearch = () => this.localNamespaces.receipts
      .filter(v => v.metadata.claimId !== claim.id)
      .map(v => ({ id: v.id, score: cosineSim(queryVec, v.values), metadata: v.metadata }))
      .filter(m => m.score >= 0.72)
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);

    const idxName = await this.ensureIndexName();
    const res = await this.gateway.call(
      'pinecone',
      {
        method: idxName ? 'POST' : 'GET',
        path: idxName ? `/indexes/${encodeURIComponent(idxName)}/query` : '/indexes',
        headers: { 'Content-Type': 'application/json' },
        body: idxName ? JSON.stringify({ namespace: 'receipts', vector: queryVec, topK: 5, includeMetadata: true }) : undefined,
        summary: `Query Pinecone semantic fraud graph for ${claim.id}`
      },
      async () => ({ matches: localSearch() })
    );

    const rawMatches = Array.isArray(res.data?.matches) && res.data.matches.length ? res.data.matches : localSearch();
    const matches = rawMatches.map(m => ({
      id: m.id,
      score: Number(m.score ?? 0),
      claimId: m.metadata?.claimId,
      claimantId: m.metadata?.claimantId,
      merchant: m.metadata?.merchant,
      summary: m.metadata?.summary
    }));

    return { ok: true, mode: res.mode, matches, trace: res.trace };
  }

  async queryPolicyRag(question) {
    const qVec = localEmbed(question);
    const localPolicy = () => this.localNamespaces.policies
      .map(v => ({ id: v.id, score: cosineSim(qVec, v.values), metadata: v.metadata }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);

    const idxName = await this.ensureIndexName();
    const res = await this.gateway.call(
      'pinecone',
      {
        method: idxName ? 'POST' : 'GET',
        path: idxName ? `/indexes/${encodeURIComponent(idxName)}/query` : '/indexes',
        headers: { 'Content-Type': 'application/json' },
        body: idxName ? JSON.stringify({ namespace: 'policies', vector: qVec, topK: 3, includeMetadata: true }) : undefined,
        summary: `Policy RAG query in Pinecone: "${String(question).slice(0, 48)}"`
      },
      async () => ({ matches: localPolicy() })
    );

    const hits = Array.isArray(res.data?.matches) && res.data.matches.length ? res.data.matches : localPolicy();
    return {
      ok: true,
      mode: res.mode,
      citations: hits.map(m => ({
        score: Number(m.score ?? 0),
        section: m.metadata?.section ?? '#general',
        title: m.metadata?.title ?? 'Policy Clause',
        text: m.metadata?.text ?? ''
      })),
      trace: res.trace
    };
  }

  async suggestVendorMemory(merchantOrText) {
    const qVec = localEmbed(merchantOrText);
    const res = await this.gateway.call(
      'pinecone',
      {
        method: 'POST',
        path: '/query',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ namespace: 'vendors', vector: qVec, topK: 2, includeMetadata: true }),
        summary: `Lookup historical GL/Split memory in Pinecone for "${String(merchantOrText).slice(0, 36)}"`
      },
      async () => {
        const scored = this.localNamespaces.vendors
          .map(v => ({ id: v.id, score: cosineSim(qVec, v.values), metadata: v.metadata }))
          .filter(m => m.score >= 0.25)
          .sort((a, b) => b.score - a.score)
          .slice(0, 2);
        return { matches: scored };
      }
    );

    return {
      ok: true,
      mode: res.mode,
      suggestions: (res.data?.matches ?? []).map(m => ({ score: m.score, ...m.metadata })),
      trace: res.trace
    };
  }
}
