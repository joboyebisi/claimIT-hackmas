// Resend Transactional Email Sprites Connector Client (Zero Email API Keys on Sprite!)
// Routes POST /emails through Fly.io's native `resend` connector gateway.
// Every dispatched email is also logged in the in-app Email Delivery Outbox (zero raw bank PII).

import { randomUUID } from 'node:crypto';

export class ResendEmailConnector {
  constructor(gateway, { defaultFrom = 'claimIT Finance <expenses@onboarding.resend.dev>' } = {}) {
    this.gateway = gateway;
    this.defaultFrom = process.env.CLAIMIT_FROM_EMAIL || defaultFrom;
  }

  async sendEmail({ template = 'notification', to, subject, text, html = null, from = null, metadata = {} }) {
    const recipient = String(to ?? '').trim();
    if (!recipient) throw new Error('Email recipient is required.');
    const sender = String(from || this.defaultFrom).trim();
    const safeHtml = html || `<div style="font-family:Inter,system-ui,sans-serif;color:#101828;max-width:560px;line-height:1.55"><p>${String(text ?? '').replace(/\n/g, '<br>')}</p><hr style="border:0;border-top:1px solid #e4e7ec;margin:20px 0"><p style="font-size:12px;color:#667085">Sent securely via claimIT Sprite · Zero credentials stored on compute · Never reply with bank account numbers.</p></div>`;

    const res = await this.gateway.call(
      'resend',
      {
        method: 'POST',
        path: '/emails',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: sender,
          to: [recipient],
          subject,
          text,
          html: safeHtml
        }),
        summary: `Send ${template} email to ${recipient}: "${String(subject).slice(0, 48)}"`
      },
      async () => ({ id: `em_${randomUUID().slice(0, 10)}` })
    );

    const record = {
      emailId: res.data?.id ?? `em_${randomUUID().slice(0, 10)}`,
      template,
      from: sender,
      to: recipient,
      subject,
      preview: String(text ?? '').slice(0, 260),
      mode: res.mode,
      status: res.ok ? 'delivered' : 'failed',
      metadata,
      sentAt: new Date().toISOString()
    };

    return { ok: res.ok, mode: res.mode, record, trace: res.trace };
  }
}
