// WorkOS Sprites Connector Client (M5Stack StopWatch Hack-mas Partner Prize)
// Capabilities (zero WorkOS API keys stored on the Sprite!):
// 1. Directory Sync — resolves live org hierarchy, departments, and automatic independent manager routing
// 2. Enterprise RBAC Role Mapping from WorkOS Directory Groups
// 3. Immutable WorkOS Audit Log Event Streaming (BEC holds, bank unmasks, legal holds, approvals, batch releases)

const SANDBOX_DIRECTORY = Object.freeze({
  organization: {
    id: 'org_01CLAIMITHACKMAS',
    name: 'Acme Research & Cloud Ltd',
    ssoProvider: 'WorkOS AuthKit · Okta SAML 2.0'
  },
  users: [
    {
      id: 'acct-alex',
      workosId: 'directory_user_01ALEX',
      name: 'Alex Rivera',
      email: 'alex.rivera@acme.io',
      title: 'Principal Cloud Engineer',
      department: 'Platform Engineering',
      costCentre: 'ENG-PLAT',
      managerId: 'acct-samira',
      backupManagerId: 'acct-maya',
      roles: ['employee'],
      groups: ['employees', 'engineering']
    },
    {
      id: 'acct-samira',
      workosId: 'directory_user_01SAMIRA',
      name: 'Samira Patel',
      email: 'samira.patel@acme.io',
      title: 'VP Engineering & Budget Holder',
      department: 'Platform Engineering',
      costCentre: 'ENG-PLAT',
      managerId: 'acct-maya',
      backupManagerId: 'acct-elena',
      roles: ['employee', 'approver'],
      groups: ['employees', 'budget-holders']
    },
    {
      id: 'acct-maya',
      workosId: 'directory_user_01MAYA',
      name: 'Maya Chen',
      email: 'maya.chen@acme.io',
      title: 'Head of Operations',
      department: 'Operations & Delivery',
      costCentre: 'OPS-UK',
      managerId: 'acct-samira',
      backupManagerId: 'acct-elena',
      roles: ['employee', 'approver'],
      groups: ['employees', 'budget-holders']
    },
    {
      id: 'acct-marcus',
      workosId: 'directory_user_01MARCUS',
      name: 'Marcus Sterling',
      email: 'marcus.sterling@acme.io',
      title: 'Finance Operations Lead',
      department: 'Finance & Treasury',
      costCentre: 'OPS-UK',
      managerId: 'acct-elena',
      backupManagerId: 'acct-maya',
      roles: ['finance', 'admin'],
      groups: ['finance-ops', 'claimit-admins']
    },
    {
      id: 'acct-elena',
      workosId: 'directory_user_01ELENA',
      name: 'Elena Vance',
      email: 'elena.vance@acme.io',
      title: 'General Counsel & Compliance Officer',
      department: 'Legal & Governance',
      costCentre: 'OPS-UK',
      managerId: 'acct-maya',
      backupManagerId: 'acct-samira',
      roles: ['legal', 'auditor', 'admin'],
      groups: ['legal-counsel', 'auditors', 'claimit-admins']
    }
  ]
});

export class WorkOSConnector {
  constructor(gateway) {
    this.gateway = gateway;
    this.organizationId = process.env.WORKOS_ORG_ID || SANDBOX_DIRECTORY.organization.id;
    this.streamedEvents = [];
  }

  async syncDirectory() {
    const res = await this.gateway.call(
      'workos',
      {
        method: 'GET',
        path: `/directory_users?limit=50`,
        summary: 'Sync WorkOS Directory users, org-chart managers & RBAC groups'
      },
      async () => ({
        organization: SANDBOX_DIRECTORY.organization,
        data: SANDBOX_DIRECTORY.users
      })
    );

    const rawUsers = res.data?.data ?? SANDBOX_DIRECTORY.users;
    const users = rawUsers.map(u => {
      if (u.roles) return u;
      const groups = (u.groups ?? []).map(g => String(g.name ?? g).toLowerCase());
      const roles = ['employee'];
      if (groups.some(g => g.includes('approver') || g.includes('budget'))) roles.push('approver');
      if (groups.some(g => g.includes('finance'))) roles.push('finance');
      if (groups.some(g => g.includes('legal'))) roles.push('legal');
      if (groups.some(g => g.includes('audit'))) roles.push('auditor');
      if (groups.some(g => g.includes('admin'))) roles.push('admin');
      return {
        id: u.idp_id || u.id,
        workosId: u.id,
        name: `${u.first_name ?? ''} ${u.last_name ?? ''}`.trim() || u.email,
        email: u.email,
        title: u.job_title ?? 'Staff',
        department: u.custom_attributes?.department ?? 'Operations',
        costCentre: u.custom_attributes?.costCentre ?? 'OPS-UK',
        managerId: u.custom_attributes?.managerId ?? 'acct-samira',
        backupManagerId: 'acct-maya',
        roles,
        groups
      };
    });

    return {
      ok: true,
      mode: res.mode,
      organization: res.data?.organization ?? SANDBOX_DIRECTORY.organization,
      users,
      trace: res.trace
    };
  }

  async emitAuditEvent({ action, actorId, actorName, targetType, targetId, metadata = {} }) {
    const payload = {
      organization_id: this.organizationId,
      event: {
        action: `claimit.${action}`,
        occurred_at: new Date().toISOString(),
        actor: { id: actorId, name: actorName || actorId, type: 'user' },
        targets: [{ id: String(targetId || 'workspace'), type: targetType || 'claim' }],
        context: { location: 'fly-sprite-internal', user_agent: 'claimIT-Sprite/1.0' },
        metadata
      }
    };

    const res = await this.gateway.call(
      'workos',
      {
        method: 'POST',
        path: '/audit_logs/events',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        summary: `Stream WorkOS Audit Log event: claimit.${action} (${targetId || 'workspace'})`
      },
      async () => ({ success: true, eventId: `wos_evt_${Date.now().toString(36)}` })
    );

    const record = {
      eventId: res.data?.eventId ?? `wos_evt_${Date.now().toString(36)}`,
      action: `claimit.${action}`,
      actorId,
      targetId,
      metadata,
      occurredAt: payload.event.occurred_at,
      mode: res.mode
    };
    this.streamedEvents.unshift(record);
    return { ok: true, mode: res.mode, record, trace: res.trace };
  }
}
