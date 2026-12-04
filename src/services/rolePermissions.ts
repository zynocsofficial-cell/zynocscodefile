/**
 * Centralized Zynocs Position Catalog & RBAC Permission Matrix
 * Maps organizational positions (CEO, CFO, PM, UI/UX, Frontend, Backend, etc.)
 * to their subdomain portal, department, work perspective, and allowed workspace apps.
 */

import { SubdomainId } from '@/types';

export type WorkspaceAppId =
  | 'dashboard'
  | 'crm'
  | 'documents'
  | 'meetings'
  | 'contacts'
  | 'employees'
  | 'access_control'
  | 'helpdesk'
  | 'tasks'
  | 'code_repos'
  | 'accounts'
  | 'architecture'
  | 'links'
  | 'roles_preview'
  | 'logs'
  | 'profile'
  | 'freelancers';

export type WorkRoleTemplate = 'engineer' | 'hr' | 'accountant' | 'pm';

export interface PositionPreset {
  roleKey: string;
  label: string;
  tier: 'Executive' | 'Management' | 'Engineering & Design' | 'Operations & Finance' | 'External / Partner';
  subdomain: SubdomainId;
  department: string;
  workRole?: WorkRoleTemplate;
  description: string;
  allowedApps: WorkspaceAppId[];
}

export const ALL_WORKSPACE_APPS: Array<{ id: WorkspaceAppId; label: string; group: 'Core' | 'Engineering' | 'Operations' | 'Governance' }> = [
  { id: 'dashboard', label: 'Executive Dashboard', group: 'Core' },
  { id: 'crm', label: 'CRM & Client Pipeline', group: 'Core' },
  { id: 'tasks', label: 'Tasks & Sprint Kanban', group: 'Engineering' },
  { id: 'code_repos', label: 'Code Repos & CI/CD', group: 'Engineering' },
  { id: 'architecture', label: 'Architecture & Designs', group: 'Engineering' },
  { id: 'documents', label: 'Documents Vault', group: 'Operations' },
  { id: 'meetings', label: 'Meetings & Calendar', group: 'Operations' },
  { id: 'helpdesk', label: 'Help Desk & Escalations', group: 'Operations' },
  { id: 'contacts', label: 'Contacts Directory', group: 'Operations' },
  { id: 'accounts', label: 'Accounts & Treasury', group: 'Governance' },
  { id: 'employees', label: 'Employees Directory', group: 'Governance' },
  { id: 'freelancers', label: 'Freelancers Network', group: 'Governance' },
  { id: 'access_control', label: 'Access Control (IAM)', group: 'Governance' },
  { id: 'roles_preview', label: 'Role Previewer', group: 'Governance' },
  { id: 'logs', label: 'Activity Log (Audit)', group: 'Governance' },
  { id: 'links', label: 'Important Links', group: 'Operations' },
  { id: 'profile', label: 'Profile & Settings', group: 'Core' }
];

const ALL_APP_IDS: WorkspaceAppId[] = ALL_WORKSPACE_APPS.map((a) => a.id);

export const POSITION_CATALOG: PositionPreset[] = [
  {
    roleKey: 'CHAIRPERSON_FOUNDER',
    label: 'Founder & Chairperson',
    tier: 'Executive',
    subdomain: 'directors',
    department: 'Executive Board',
    description: 'Full master root governance across every subdomain, application, IAM policy, and ledger.',
    allowedApps: ALL_APP_IDS
  },
  {
    roleKey: 'FOUNDER_CEO',
    label: 'Chief Executive Officer (CEO)',
    tier: 'Executive',
    subdomain: 'directors',
    department: 'Executive Board',
    description: 'Company-wide executive authority across revenue, client deals, operations, and workforce.',
    allowedApps: ALL_APP_IDS
  },
  {
    roleKey: 'CFO',
    label: 'Chief Financial Officer (CFO)',
    tier: 'Executive',
    subdomain: 'directors',
    department: 'Finance & Treasury',
    workRole: 'accountant',
    description: 'Financial oversight: Treasury Ledger, Executive Revenue Cockpit, Won CRM deals, Documents & Logs.',
    allowedApps: ['dashboard', 'accounts', 'crm', 'documents', 'meetings', 'contacts', 'logs', 'profile']
  },
  {
    roleKey: 'CTO',
    label: 'Chief Technology Officer (CTO)',
    tier: 'Executive',
    subdomain: 'directors',
    department: 'Engineering & Architecture',
    workRole: 'engineer',
    description: 'Technology oversight: System Architecture, Code Repos, Sprints, Help Desk, Employees & IAM.',
    allowedApps: ['dashboard', 'architecture', 'code_repos', 'tasks', 'helpdesk', 'documents', 'employees', 'meetings', 'logs', 'profile']
  },
  {
    roleKey: 'PROJECT_MANAGER',
    label: 'Project Manager / Scrum Lead',
    tier: 'Management',
    subdomain: 'work',
    department: 'Product & Agile Execution',
    workRole: 'pm',
    description: 'Sprint delivery, Kanban boards, client milestones, team scheduling, and CRM handoff.',
    allowedApps: ['tasks', 'meetings', 'documents', 'helpdesk', 'contacts', 'code_repos', 'architecture', 'links', 'profile']
  },
  {
    roleKey: 'UI_UX_DESIGNER',
    label: 'UI / UX Product Designer',
    tier: 'Engineering & Design',
    subdomain: 'work',
    department: 'UI/UX & Product Design',
    workRole: 'engineer',
    description: 'Design tokens, system layouts, interactive UI specs, sprint tasks, and design review meetings.',
    allowedApps: ['architecture', 'tasks', 'documents', 'meetings', 'links', 'profile']
  },
  {
    roleKey: 'FRONTEND_DEVELOPER',
    label: 'Frontend Software Developer',
    tier: 'Engineering & Design',
    subdomain: 'work',
    department: 'Frontend Engineering',
    workRole: 'engineer',
    description: 'Frontend React/UI codebases, Git PRs, sprint tasks, design specs, and bug escalations.',
    allowedApps: ['tasks', 'code_repos', 'architecture', 'documents', 'helpdesk', 'meetings', 'links', 'profile']
  },
  {
    roleKey: 'BACKEND_DEVELOPER',
    label: 'Backend Software Developer',
    tier: 'Engineering & Design',
    subdomain: 'work',
    department: 'Backend Systems Engineering',
    workRole: 'engineer',
    description: 'APIs, PostgreSQL schemas, server infrastructure, code repos, sprint tickets, and incident desk.',
    allowedApps: ['tasks', 'code_repos', 'architecture', 'helpdesk', 'documents', 'meetings', 'links', 'profile']
  },
  {
    roleKey: 'FULLSTACK_DEVELOPER',
    label: 'Full-Stack Software Engineer',
    tier: 'Engineering & Design',
    subdomain: 'work',
    department: 'Full-Stack Engineering',
    workRole: 'engineer',
    description: 'End-to-end delivery across UI, APIs, DB schemas, Git repos, and production escalations.',
    allowedApps: ['tasks', 'code_repos', 'architecture', 'helpdesk', 'documents', 'meetings', 'links', 'profile']
  },
  {
    roleKey: 'HR_MANAGER',
    label: 'HR & People Operations Lead',
    tier: 'Operations & Finance',
    subdomain: 'work',
    department: 'Human Resources & Talent',
    workRole: 'hr',
    description: 'Workforce roster, onboarding, freelancers network, and personnel policy documents.',
    allowedApps: ['employees', 'freelancers', 'contacts', 'documents', 'meetings', 'profile']
  },
  {
    roleKey: 'FINANCE_ACCOUNTANT',
    label: 'Accountant / Finance Controller',
    tier: 'Operations & Finance',
    subdomain: 'work',
    department: 'Finance & Treasury',
    workRole: 'accountant',
    description: 'Accounts payable/receivable, vendor invoices, payroll disbursements, and compliance docs.',
    allowedApps: ['accounts', 'documents', 'contacts', 'meetings', 'profile']
  },
  {
    roleKey: 'CLIENT_ENTERPRISE_EXECUTIVE',
    label: 'Enterprise Client Stakeholder',
    tier: 'External / Partner',
    subdomain: 'client',
    department: 'Client Organization',
    description: 'Isolated client portal for scoped contracts, deliverables, audits, and billing invoices.',
    allowedApps: ['documents', 'meetings', 'helpdesk', 'profile']
  },
  {
    roleKey: 'ADOPS_OPERATOR',
    label: 'AdOps Campaign Operator',
    tier: 'External / Partner',
    subdomain: 'ads',
    department: 'Ad Operations & Yield',
    description: 'Programmatic inventory telemetry, ad slot yield management, and CTR performance.',
    allowedApps: ['profile']
  },
  {
    roleKey: 'SPONSOR_DIRECTOR',
    label: 'Strategic Brand Sponsor',
    tier: 'External / Partner',
    subdomain: 'sponsors',
    department: 'Brand Partnerships',
    description: 'Corporate sponsorship reach, keynote analytics, and partner deliverables portal.',
    allowedApps: ['profile']
  }
];

const MASTER_ROOT_ROLES = new Set([
  'CHAIRPERSON_FOUNDER',
  'FOUNDER_CEO',
  'CEO',
  'DIRECTOR',
  'SUPER_ADMIN'
]);

export function getPositionPreset(roleKey?: string): PositionPreset {
  const clean = (roleKey || '').toUpperCase().trim();
  const exact = POSITION_CATALOG.find((p) => p.roleKey === clean);
  if (exact) return exact;

  if (clean === 'SUPER_ADMIN') {
    return {
      ...POSITION_CATALOG[0],
      roleKey: 'SUPER_ADMIN',
      label: 'Super Administrator',
      subdomain: 'main',
      department: 'Central Identity'
    };
  }
  if (clean.includes('CHAIRPERSON') || clean.includes('CEO') || clean === 'DIRECTOR') {
    return POSITION_CATALOG[0];
  }
  if (clean.includes('ADOPS')) return POSITION_CATALOG.find((p) => p.roleKey === 'ADOPS_OPERATOR')!;
  if (clean.includes('SPONSOR')) return POSITION_CATALOG.find((p) => p.roleKey === 'SPONSOR_DIRECTOR')!;
  if (clean.includes('CLIENT')) return POSITION_CATALOG.find((p) => p.roleKey === 'CLIENT_ENTERPRISE_EXECUTIVE')!;
  if (clean.includes('CFO')) return POSITION_CATALOG.find((p) => p.roleKey === 'CFO')!;
  if (clean.includes('CTO')) return POSITION_CATALOG.find((p) => p.roleKey === 'CTO')!;
  if (clean.includes('PROJECT') || clean.includes('PM') || clean.includes('SCRUM')) {
    return POSITION_CATALOG.find((p) => p.roleKey === 'PROJECT_MANAGER')!;
  }
  if (clean.includes('UI') || clean.includes('UX') || clean.includes('DESIGN')) {
    return POSITION_CATALOG.find((p) => p.roleKey === 'UI_UX_DESIGNER')!;
  }
  if (clean.includes('FRONTEND')) {
    return POSITION_CATALOG.find((p) => p.roleKey === 'FRONTEND_DEVELOPER')!;
  }
  if (clean.includes('BACKEND')) {
    return POSITION_CATALOG.find((p) => p.roleKey === 'BACKEND_DEVELOPER')!;
  }
  if (clean.includes('HR') || clean.includes('PEOPLE')) {
    return POSITION_CATALOG.find((p) => p.roleKey === 'HR_MANAGER')!;
  }
  if (clean.includes('FINANCE') || clean.includes('ACCOUNT')) {
    return POSITION_CATALOG.find((p) => p.roleKey === 'FINANCE_ACCOUNTANT')!;
  }
  return POSITION_CATALOG.find((p) => p.roleKey === 'FULLSTACK_DEVELOPER')!;
}

export function isMasterRootRole(roleKey?: string): boolean {
  return MASTER_ROOT_ROLES.has((roleKey || '').toUpperCase().trim());
}

export function getAllowedAppsForRole(
  roleKey?: string,
  customAllowedApps?: string[] | null
): WorkspaceAppId[] {
  if (isMasterRootRole(roleKey)) {
    return ALL_APP_IDS;
  }
  if (Array.isArray(customAllowedApps) && customAllowedApps.length > 0) {
    return customAllowedApps as WorkspaceAppId[];
  }
  return getPositionPreset(roleKey).allowedApps;
}

export function resolveWorkRoleFromUser(roleKey?: string, department?: string): WorkRoleTemplate {
  const combined = `${roleKey || ''} ${department || ''}`.toUpperCase();
  if (combined.includes('CFO') || combined.includes('FINANCE') || combined.includes('ACCOUNT') || combined.includes('TREASURY')) {
    return 'accountant';
  }
  if (combined.includes('HR') || combined.includes('PEOPLE') || combined.includes('TALENT')) {
    return 'hr';
  }
  if (combined.includes('PM') || combined.includes('PROJECT') || combined.includes('SCRUM') || combined.includes('PRODUCT MANAGER')) {
    return 'pm';
  }
  return 'engineer';
}
