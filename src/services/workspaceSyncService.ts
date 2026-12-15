/**
 * Shared Synchronization Service for Contact-Connected Workspace Modules:
 * - Accounts Ledger (Income & Expenses)
 * - Corporate Documents Vault
 * - Delivery Tasks Kanban
 * - Contact Team Assignments
 */

export interface LedgerEntry {
  id: string;
  contactId?: string;
  ref: string;
  entity: string;
  type: 'Inflow' | 'Outflow';
  category: string;
  amount: number;
  status: 'Settled' | 'Scheduled' | 'Pending Wire';
  date: string;
  notes?: string;
}

export interface CorporateDocument {
  id: string;
  contactId?: string;
  title: string;
  category: 'Governance' | 'Legal & NDAs' | 'Technical Architecture' | 'Financial & CapTable' | 'HR & Policies';
  referenceNo: string;
  effectiveDate: string;
  status: 'Executed' | 'Ratified' | 'Archived' | 'In Review';
  confidentiality: 'Board Eyes Only' | 'Strictly Confidential' | 'Internal Enterprise';
  signatories: string[];
  summary: string;
  content: string;
}

export interface TaskItem {
  id: string;
  contactId?: string;
  title: string;
  description: string;
  assignee: string;
  column: 'Backlog' | 'In Progress' | 'Review & QA' | 'Completed';
  priority: 'P0 Blocker' | 'P1 High' | 'P2 Normal';
  points: number;
  dueDate: string;
}

export interface ContactAssignment {
  id: string;
  contactId: string;
  userId: string;
  userName: string;
  userEmail?: string;
  roleLabel: string;
  assignedBy?: string;
  createdAt?: string;
}

export interface TeamMemberOption {
  id: string;
  name: string;
  email: string;
  role: string;
  department?: string;
}

interface PendingOp<T> {
  version: number;
  deleted?: boolean;
  item?: T;
}

export interface SyncChannel<T extends { id: string }> {
  storageKey: string;
  updatedEvent: string;
  readLocal: () => T[];
  writeLocal: (items: T[], dispatchEvent?: boolean) => void;
  upsertBackend: (item: T) => Promise<T>;
  deleteBackend: (id: string) => Promise<void>;
  fetchAndMerge: (currentItems: T[]) => Promise<T[] | null>;
}

function createSyncChannel<T extends { id: string }>(config: {
  endpoint: string;
  pluralKey: string;
  singleKey: string;
  storageKey: string;
  updatedEvent: string;
}): SyncChannel<T> {
  let versionCounter = 0;
  const pending = new Map<string, PendingOp<T>>();
  const localDeleted = new Set<string>();

  const readLocal = (): T[] => {
    try {
      const saved = localStorage.getItem(config.storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {
      console.error(`Failed to read ${config.storageKey}:`, e);
    }
    return [];
  };

  const writeLocal = (items: T[], dispatchEvent = true): void => {
    try {
      localStorage.setItem(config.storageKey, JSON.stringify(items));
      if (dispatchEvent) {
        window.dispatchEvent(new Event(config.updatedEvent));
      }
    } catch (e) {
      console.error(`Failed to write ${config.storageKey}:`, e);
    }
  };

  const upsertBackend = async (item: T): Promise<T> => {
    const version = ++versionCounter;
    localDeleted.delete(item.id);
    pending.set(item.id, { version, item });

    try {
      const res = await fetch(config.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(item)
      });
      if (res.ok) {
        const data = await res.json().catch(() => null);
        if (pending.get(item.id)?.version === version) {
          pending.delete(item.id);
        }
        if (data?.[config.singleKey]?.id) {
          return data[config.singleKey] as T;
        }
      }
    } catch (err) {
      console.warn(`Backend upsert failed for ${config.endpoint}:`, err);
    }
    return item;
  };

  const deleteBackend = async (id: string): Promise<void> => {
    const version = ++versionCounter;
    localDeleted.add(id);
    pending.set(id, { version, deleted: true });

    try {
      const res = await fetch(`${config.endpoint}?id=${encodeURIComponent(id)}`, {
        method: 'DELETE'
      });
      if (res.ok && pending.get(id)?.version === version) {
        pending.delete(id);
      }
    } catch (err) {
      console.warn(`Backend delete failed for ${config.endpoint}:`, err);
    }
  };

  const fetchAndMerge = async (currentItems: T[]): Promise<T[] | null> => {
    const startVersion = versionCounter;
    try {
      const res = await fetch(config.endpoint);
      if (!res.ok) return null;
      const data = await res.json();
      if (startVersion !== versionCounter) return null;
      const serverItems: T[] | undefined = data?.[config.pluralKey];
      if (!data?.success || !Array.isArray(serverItems)) return null;

      const deletedSet = new Set<string>([
        ...localDeleted,
        ...(Array.isArray(data.deletedIds) ? data.deletedIds : [])
      ]);

      const serverIds = new Set(serverItems.map((i) => i.id));
      const localOnly = currentItems.filter((i) => i?.id && !deletedSet.has(i.id) && !serverIds.has(i.id));

      // Auto-migrate existing localStorage records into PostgreSQL once
      if (localOnly.length > 0) {
        void fetch(config.endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ [config.pluralKey]: localOnly })
        }).catch(() => {});
      }

      const map = new Map<string, T>();
      for (const item of serverItems) {
        if (item?.id && !deletedSet.has(item.id)) map.set(item.id, item);
      }
      for (const item of localOnly) {
        map.set(item.id, item);
      }
      for (const [id, op] of pending.entries()) {
        if (op.deleted) map.delete(id);
        else if (op.item) map.set(id, op.item);
      }

      const merged = Array.from(map.values());
      if (JSON.stringify(currentItems) === JSON.stringify(merged)) return null;
      writeLocal(merged, true);
      return merged;
    } catch {
      return null;
    }
  };

  return {
    storageKey: config.storageKey,
    updatedEvent: config.updatedEvent,
    readLocal,
    writeLocal,
    upsertBackend,
    deleteBackend,
    fetchAndMerge
  };
}

export const accountsSync = createSyncChannel<LedgerEntry>({
  endpoint: '/api/accounts',
  pluralKey: 'entries',
  singleKey: 'entry',
  storageKey: 'zynocs_accounts_ledger_v6',
  updatedEvent: 'zynocs-accounts-updated'
});

export const documentsSync = createSyncChannel<CorporateDocument>({
  endpoint: '/api/documents',
  pluralKey: 'documents',
  singleKey: 'document',
  storageKey: 'zynocs_corporate_documents_v6',
  updatedEvent: 'zynocs-documents-updated'
});

export const tasksSync = createSyncChannel<TaskItem>({
  endpoint: '/api/tasks',
  pluralKey: 'tasks',
  singleKey: 'task',
  storageKey: 'zynocs_tasks_v6',
  updatedEvent: 'zynocs-tasks-updated'
});

export const assignmentsSync = createSyncChannel<ContactAssignment>({
  endpoint: '/api/contact-assignments',
  pluralKey: 'assignments',
  singleKey: 'assignment',
  storageKey: 'zynocs_contact_assignments_v1',
  updatedEvent: 'zynocs-assignments-updated'
});

const FALLBACK_TEAM_MEMBERS: TeamMemberOption[] = [
  { id: '11111111-1111-1111-1111-111111111111', name: 'Mohammed Khaja Moinuddin', email: 'mohammedkhaja@zynocs.com', role: 'Co-Founder & Chairperson', department: 'Executive Board' },
  { id: '22222222-2222-2222-2222-222222222222', name: 'Yousuf Mohammed Jaleel', email: 'yousuf@zynocs.com', role: 'Co-Founder & CEO', department: 'Executive Board' },
  { id: 'staff-alex', name: 'Alex Rivera', email: 'alex.rivera@zynocs.com', role: 'Lead Account Executive', department: 'Sales & Client Acquisition' },
  { id: 'staff-ananya', name: 'Ananya Roy', email: 'ananya@zynocs.com', role: 'Chief Accountant', department: 'Finance & Treasury' }
];

export async function fetchAssignableTeamMembers(): Promise<TeamMemberOption[]> {
  try {
    const res = await fetch('/api/iam/users');
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data?.users) && data.users.length > 0) {
        const map = new Map<string, TeamMemberOption>();
        for (const u of data.users) {
          const opt: TeamMemberOption = {
            id: String(u.id || u.email),
            name: String(u.full_name || u.fullName || u.name || u.email),
            email: String(u.email || ''),
            role: String(u.role_key || u.role || 'Team Member'),
            department: String(u.department || '')
          };
          map.set(opt.email.toLowerCase() || opt.id, opt);
        }
        for (const fb of FALLBACK_TEAM_MEMBERS) {
          const key = fb.email.toLowerCase();
          if (!map.has(key)) map.set(key, fb);
        }
        return Array.from(map.values());
      }
    }
  } catch {
    // Fallback below
  }
  return FALLBACK_TEAM_MEMBERS;
}
