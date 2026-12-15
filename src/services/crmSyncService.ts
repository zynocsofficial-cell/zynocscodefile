/**
 * Shared CRM Pipeline Synchronization Service
 * Coordinates localStorage, cross-tab/cross-component events, and /api/crm/leads persistence
 * with optimistic mutation versioning so background polls never overwrite user drag-and-drop updates.
 */

export type SyncStageId = 'lead' | 'qualified' | 'proposal' | 'negotiation' | 'won' | 'lost';

export interface SyncableDeal {
  id: string;
  contactId?: string;
  contactName?: string;
  contactEmail?: string;
  company: string;
  title: string;
  mobileNumber?: string;
  amount: number; // exact USD dollars (e.g. 999, 25000)
  stage: SyncStageId;
  probability: number;
  date: string;
  assignee: string;
  avatarColor?: string;
  assigneeColor?: string;
  isHot?: boolean;
  isOverdue?: boolean;
  overdueText?: string;
  wonDate?: string;
  closeInDays?: number;
}

export const CRM_STORAGE_KEY = 'zynocs_crm_pipeline_v6';
export const CRM_UPDATED_EVENT = 'zynocs-crm-updated';

/**
 * Formats an exact USD deal value cleanly without k-suffix abbreviation (e.g. $999, $25,000).
 */
export function formatDealUsd(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const hasCents = Math.abs(safe % 1) >= 0.005;
  return `$${safe.toLocaleString('en-US', {
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: 2
  })}`;
}

interface PendingMutation {
  version: number;
  deleted?: boolean;
  deal?: SyncableDeal;
}

let mutationVersion = 0;
const pendingMutations = new Map<string, PendingMutation>();
const localDeletedIds = new Set<string>();

export function readLocalDeals<T extends SyncableDeal = SyncableDeal>(): T[] {
  try {
    const saved = localStorage.getItem(CRM_STORAGE_KEY);
    return saved ? JSON.parse(saved) : [];
  } catch (e) {
    console.error('Failed to read CRM deals from storage:', e);
    return [];
  }
}

export function writeLocalDeals<T extends SyncableDeal = SyncableDeal>(deals: T[], dispatchEvent = true): void {
  try {
    localStorage.setItem(CRM_STORAGE_KEY, JSON.stringify(deals));
    if (dispatchEvent) {
      window.dispatchEvent(new Event(CRM_UPDATED_EVENT));
    }
  } catch (e) {
    console.error('Failed to write CRM deals to storage:', e);
  }
}

/**
 * Push a newly created or updated deal (e.g. stage change via drag & drop) to /api/crm/leads.
 */
export async function upsertDealToBackend<T extends SyncableDeal>(deal: T): Promise<void> {
  const version = ++mutationVersion;
  localDeletedIds.delete(deal.id);
  pendingMutations.set(deal.id, { version, deal });

  try {
    const res = await fetch('/api/crm/leads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(deal),
    });
    if (res.ok) {
      const data = await res.json().catch(() => null);
      if (pendingMutations.get(deal.id)?.version === version) {
        pendingMutations.delete(deal.id);
      }
      if (data?.deal?.contactId && data.deal.contactId !== deal.contactId) {
        const current = readLocalDeals<T>();
        const updated = current.map((d) =>
          d.id === deal.id ? { ...d, contactId: data.deal.contactId } : d
        );
        writeLocalDeals(updated, true);
      }
    }
  } catch (err) {
    console.warn('Backend CRM upsert failed (kept locally):', err);
  }
}

/**
 * Delete a deal from /api/crm/leads so background polls do not re-introduce it.
 */
export async function deleteDealFromBackend(dealId: string): Promise<void> {
  const version = ++mutationVersion;
  localDeletedIds.add(dealId);
  pendingMutations.set(dealId, { version, deleted: true });

  try {
    const res = await fetch(`/api/crm/leads?id=${encodeURIComponent(dealId)}`, {
      method: 'DELETE',
    });
    if (res.ok && pendingMutations.get(dealId)?.version === version) {
      pendingMutations.delete(dealId);
    }
  } catch (err) {
    console.warn('Backend CRM delete failed (kept locally):', err);
  }
}

/**
 * Fetch deals from /api/crm/leads and merge safely without reverting pending or newer mutations.
 */
export async function fetchAndMergeBackendDeals<T extends SyncableDeal>(
  currentDeals: T[]
): Promise<T[] | null> {
  const startVersion = mutationVersion;

  try {
    const res = await fetch('/api/crm/leads');
    if (!res.ok) return null;
    const data = await res.json();

    // Discard stale GET response if any local mutation happened while request was in flight
    if (startVersion !== mutationVersion) {
      return null;
    }

    if (!data?.success || !Array.isArray(data.deals)) {
      return null;
    }

    const deletedSet = new Set<string>([
      ...localDeletedIds,
      ...(Array.isArray(data.deletedIds) ? data.deletedIds : []),
    ]);

    const map = new Map<string, T>();

    // 1. Server deals (excluding deleted)
    for (const d of data.deals as T[]) {
      if (d?.id && !deletedSet.has(d.id)) {
        map.set(d.id, d);
      }
    }

    // 2. Preserve local deals not yet on server (and not deleted)
    for (const d of currentDeals) {
      if (d?.id && !deletedSet.has(d.id) && !map.has(d.id)) {
        map.set(d.id, d);
      }
    }

    // 3. Always win for any in-flight optimistic mutation
    for (const [id, pending] of pendingMutations.entries()) {
      if (pending.deleted) {
        map.delete(id);
      } else if (pending.deal) {
        map.set(id, pending.deal as T);
      }
    }

    const merged = Array.from(map.values());
    if (JSON.stringify(currentDeals) === JSON.stringify(merged)) {
      return null;
    }

    writeLocalDeals(merged, true);
    return merged;
  } catch {
    return null;
  }
}
