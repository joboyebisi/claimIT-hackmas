// Bonus Community Connectors from `superfly/sprites-connectors`:
// 1. AgentMail — forward e-receipts/invoices to your Sprite inbox for autonomous claim drafting
// 2. Stripe — read-only corporate billing / vendor invoice reconciliation

export class AgentMailConnector {
  constructor(gateway) {
    this.gateway = gateway;
    this.inboxId = process.env.AGENTMAIL_INBOX_ID || 'receipts@claimit-sprite.agentmail.to';
    this.processedMsgIds = new Set();
  }

  async pollForwardedReceipts() {
    const res = await this.gateway.call(
      'agentmail',
      {
        method: 'GET',
        path: `/v0/inboxes/${encodeURIComponent(this.inboxId)}/messages`,
        summary: `Poll AgentMail inbox (${this.inboxId}) for forwarded receipts`
      },
      async () => ({
        messages: this.processedMsgIds.has('am_msg_401')
          ? []
          : [
              {
                message_id: 'am_msg_401',
                from: 'billing@heathrowexpress.com',
                subject: 'Fwd: Heathrow Express Return E-Ticket — GBP 39.50',
                received_at: '2026-12-30T09:12:00Z',
                text: 'HEATHROW EXPRESS\nDate: 2026-12-30\nPaddington to Heathrow Terminal 5 Standard Return\nSubtotal: GBP 39.50\nVAT: GBP 0.00\nTotal Paid: GBP 39.50'
              }
            ]
      })
    );

    const messages = (res.data?.messages ?? []).filter(m => !this.processedMsgIds.has(m.message_id));
    return { ok: true, mode: res.mode, inboxId: this.inboxId, messages, trace: res.trace };
  }

  markProcessed(messageId) {
    this.processedMsgIds.add(messageId);
  }

  async sendStatusReply({ to, subject, text }) {
    const res = await this.gateway.call(
      'agentmail',
      {
        method: 'POST',
        path: `/v0/inboxes/${encodeURIComponent(this.inboxId)}/messages/send`,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: [to], subject, text }),
        summary: `Send AgentMail receipt confirmation to ${to}`
      },
      async () => ({ message_id: `am_sent_${Date.now().toString(36)}`, status: 'sent' })
    );
    return { ok: true, mode: res.mode, data: res.data, trace: res.trace };
  }
}

export class StripeReconcileConnector {
  constructor(gateway) {
    this.gateway = gateway;
  }

  async fetchRecentChargesAndInvoices() {
    const res = await this.gateway.call(
      'stripe',
      {
        method: 'GET',
        path: '/v1/charges?limit=10',
        summary: 'Read-only Stripe charge & vendor billing check for receipt reconciliation'
      },
      async () => ({
        data: [
          {
            id: 'ch_3QClaimIT001',
            amount: 11850,
            currency: 'gbp',
            description: 'LNER Rail London-Edinburgh',
            status: 'succeeded',
            created: 1798459200
          },
          {
            id: 'ch_3QClaimIT002',
            amount: 420000,
            currency: 'gbp',
            description: 'Northstar Cloud Advisory Ltd — INV-2026-884',
            status: 'succeeded',
            created: 1798545600
          }
        ]
      })
    );

    const charges = res.data?.data ?? [];
    return { ok: true, mode: res.mode, charges, trace: res.trace };
  }
}
