/**
 * Shared Master Contacts Synchronization Service
 * Central customer hub coordinating localStorage, cross-component events, and /api/contacts persistence.
 */
import { readLocalDeals, upsertDealToBackend, writeLocalDeals, type SyncableDeal } from './crmSyncService';
import { accountsSync } from './workspaceSyncService';

export type ContactCategory = 'Client' | 'Vendor' | 'Investor / Board' | 'Partner';

export interface ContactRecord {
  id: string;
  name: string;
  title: string;
  company: string;
  email: string;
  phone: string;
  category: ContactCategory;
  starred?: boolean;
  source?: string;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export const CONTACTS_STORAGE_KEY = 'zynocs_contacts_v4';
export const CONTACTS_UPDATED_EVENT = 'zynocs-contacts-updated';

export const DEFAULT_CONTACTS: ContactRecord[] = [
  {
    id: 'c-1',
    name: 'Mohammed Khaja Moinuddin',
    title: 'Co-Founder & Chairperson',
    company: 'Zynocs Enterprise',
    email: 'mohammed@zynocs.com',
    phone: '+91 90000 00000',
    category: 'Investor / Board',
    starred: true,
    source: 'seed'
  },
  {
    id: 'c-2',
    name: 'Yousuf Mohammed Jaleel',
    title: 'Co-Founder & Chief Executive Officer',
    company: 'Zynocs Enterprise',
    email: 'yousuf@zynocs.com',
    phone: '+91 98765 43210',
    category: 'Investor / Board',
    starred: true,
    source: 'seed'
  }
];

interface PendingContactMutation {
  version: number;
  deleted?: boolean;
  contact?: ContactRecord;
}

let contactMutationVersion = 0;
const pendingContactMutations = new Map<string, PendingContactMutation>();
const localDeletedContactIds = new Set<string>();

export function normalizeContactPhoneDigits(phone?: string): string {
  const digits = String(phone || '').replace(/\D/g, '');
  return digits.length > 10 ? digits.slice(-10) : digits;
}

export function readLocalContacts(): ContactRecord[] {
  try {
    const saved = localStorage.getItem(CONTACTS_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) {
    console.error('Failed to read contacts from storage:', e);
  }
  return DEFAULT_CONTACTS;
}

export function writeLocalContacts(contacts: ContactRecord[], dispatchEvent = true): void {
  try {
    localStorage.setItem(CONTACTS_STORAGE_KEY, JSON.stringify(contacts));
    if (dispatchEvent) {
      window.dispatchEvent(new Event(CONTACTS_UPDATED_EVENT));
    }
  } catch (e) {
    console.error('Failed to write contacts to storage:', e);
  }
}

export function findMatchingLocalContact(
  criteria: { contactId?: string; email?: string; phone?: string; company?: string },
  contacts: ContactRecord[] = readLocalContacts()
): ContactRecord | undefined {
  if (criteria.contactId) {
    const byId = contacts.find((c) => c.id === criteria.contactId);
    if (byId) return byId;
  }

  const emailNorm = (criteria.email || '').trim().toLowerCase();
  if (emailNorm) {
    const byEmail = contacts.find((c) => (c.email || '').trim().toLowerCase() === emailNorm);
    if (byEmail) return byEmail;
  }

  const phoneDigits = normalizeContactPhoneDigits(criteria.phone);
  if (phoneDigits.length >= 7) {
    const byPhone = contacts.find((c) => {
      const d = normalizeContactPhoneDigits(c.phone);
      return d.length >= 7 && d === phoneDigits;
    });
    if (byPhone) return byPhone;
  }

  const companyNorm = (criteria.company || '').trim().toLowerCase();
  if (companyNorm && companyNorm !== 'enterprise' && companyNorm !== 'inbound enterprise lead') {
    const byCompany = contacts.find((c) => (c.company || '').trim().toLowerCase() === companyNorm);
    if (byCompany) return byCompany;
  }

  return undefined;
}

export async function upsertContactToBackend(contact: ContactRecord): Promise<ContactRecord> {
  const version = ++contactMutationVersion;
  localDeletedContactIds.delete(contact.id);
  pendingContactMutations.set(contact.id, { version, contact });

  try {
    const res = await fetch('/api/contacts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(contact)
    });
    if (res.ok) {
      const data = await res.json().catch(() => null);
      if (pendingContactMutations.get(contact.id)?.version === version) {
        pendingContactMutations.delete(contact.id);
      }
      if (data?.contact?.id) {
        return data.contact as ContactRecord;
      }
    }
  } catch (err) {
    console.warn('Backend contact upsert failed (kept locally):', err);
  }
  return contact;
}

export async function bulkSyncContactsToBackend(contacts: ContactRecord[]): Promise<void> {
  if (!contacts.length) return;
  try {
    await fetch('/api/contacts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contacts: contacts.map((c) => ({ ...c, propagate: false })) })
    });
  } catch (err) {
    console.warn('Backend bulk contact sync failed:', err);
  }
}

export async function deleteContactFromBackend(contactId: string): Promise<void> {
  const version = ++contactMutationVersion;
  localDeletedContactIds.add(contactId);
  pendingContactMutations.set(contactId, { version, deleted: true });

  try {
    const res = await fetch(`/api/contacts?id=${encodeURIComponent(contactId)}`, {
      method: 'DELETE'
    });
    if (res.ok && pendingContactMutations.get(contactId)?.version === version) {
      pendingContactMutations.delete(contactId);
    }
  } catch (err) {
    console.warn('Backend contact delete failed (kept locally):', err);
  }
}

export async function fetchAndMergeBackendContacts(
  currentContacts: ContactRecord[]
): Promise<ContactRecord[] | null> {
  const startVersion = contactMutationVersion;

  try {
    const res = await fetch('/api/contacts');
    if (!res.ok) return null;
    const data = await res.json();

    if (startVersion !== contactMutationVersion) {
      return null;
    }

    if (!data?.success || !Array.isArray(data.contacts)) {
      return null;
    }

    const deletedSet = new Set<string>([
      ...localDeletedContactIds,
      ...(Array.isArray(data.deletedIds) ? data.deletedIds : [])
    ]);

    const serverContacts = data.contacts as ContactRecord[];
    const serverIds = new Set(serverContacts.map((c) => c.id));
    const localOnly = currentContacts.filter((c) => c?.id && !deletedSet.has(c.id) && !serverIds.has(c.id));

    // Migrate any local-only contacts (from before PostgreSQL contacts table existed) automatically
    if (localOnly.length > 0) {
      void bulkSyncContactsToBackend(localOnly);
    }

    const map = new Map<string, ContactRecord>();
    for (const c of serverContacts) {
      if (c?.id && !deletedSet.has(c.id)) {
        map.set(c.id, c);
      }
    }
    for (const c of localOnly) {
      map.set(c.id, c);
    }

    for (const [id, pending] of pendingContactMutations.entries()) {
      if (pending.deleted) {
        map.delete(id);
      } else if (pending.contact) {
        map.set(id, pending.contact);
      }
    }

    const merged = Array.from(map.values());
    if (JSON.stringify(currentContacts) === JSON.stringify(merged)) {
      return null;
    }

    writeLocalContacts(merged, true);
    return merged;
  } catch {
    return null;
  }
}

function isUsablePhone(phone?: string): boolean {
  if (!phone) return false;
  const clean = phone.trim().toLowerCase();
  return Boolean(clean) && clean !== 'intake via web form' && clean !== '+1 (555) 000-0000';
}

/**
 * Propagates an updated Contact's company/name/phone to all linked CRM Deals and Accounts Ledger entries
 * so the customer name stays consistent across the entire portal.
 */
export function propagateContactToLinkedRecords(
  updatedContact: ContactRecord,
  options: { skipDealId?: string; previousName?: string; previousCompany?: string } = {}
): { updatedDeals: SyncableDeal[] } {
  const displayEntity =
    updatedContact.company && updatedContact.company !== 'Enterprise'
      ? updatedContact.company
      : updatedContact.name;
  const usablePhone = isUsablePhone(updatedContact.phone) ? updatedContact.phone.trim() : undefined;
  const contactDigits = normalizeContactPhoneDigits(usablePhone);
  const prevNames = new Set(
    [options.previousName, options.previousCompany, updatedContact.name, updatedContact.company]
      .map((s) => (s || '').trim().toLowerCase())
      .filter((s) => Boolean(s) && s !== 'enterprise' && s !== 'inbound enterprise lead')
  );

  const existingDeals = readLocalDeals<SyncableDeal>();
  let dealsChanged = false;
  const nextDeals = existingDeals.map((d) => {
    if (d.id === options.skipDealId) return d;

    const directMatch = d.contactId === updatedContact.id;
    const unlinkedFallbackMatch =
      !d.contactId &&
      ((contactDigits.length >= 7 && normalizeContactPhoneDigits(d.mobileNumber) === contactDigits) ||
        prevNames.has((d.company || '').trim().toLowerCase()));

    if (!directMatch && !unlinkedFallbackMatch) return d;

    const nextMobile = usablePhone || d.mobileNumber;
    if (
      d.contactId === updatedContact.id &&
      d.company === displayEntity &&
      d.mobileNumber === nextMobile &&
      d.contactName === updatedContact.name
    ) {
      return d;
    }

    dealsChanged = true;
    const patched: SyncableDeal = {
      ...d,
      contactId: updatedContact.id,
      company: displayEntity,
      contactName: updatedContact.name,
      contactEmail: updatedContact.email || d.contactEmail,
      mobileNumber: nextMobile
    };
    void upsertDealToBackend({ ...patched, syncContact: false } as SyncableDeal);
    return patched;
  });

  if (dealsChanged) {
    writeLocalDeals(nextDeals, true);
  }

  const existingLedger = accountsSync.readLocal();
  let ledgerChanged = false;
  const nextLedger = existingLedger.map((entry) => {
    if (entry.contactId !== updatedContact.id || entry.entity === displayEntity) return entry;
    ledgerChanged = true;
    const patched = { ...entry, entity: displayEntity };
    void accountsSync.upsertBackend(patched);
    return patched;
  });

  if (ledgerChanged) {
    accountsSync.writeLocal(nextLedger, true);
  }

  return { updatedDeals: nextDeals };
}

/**
 * Updates the linked Contact record when a CRM deal's company/client name or mobile number is edited,
 * then propagates that name change across Contacts, other Deals, and Accounts.
 */
export async function syncContactFromDealEdit(params: {
  contactId?: string;
  prevCompany: string;
  nextCompany: string;
  nextMobile?: string;
  dealId: string;
}): Promise<ContactRecord | undefined> {
  const contacts = readLocalContacts();
  const target =
    (params.contactId ? contacts.find((c) => c.id === params.contactId) : undefined) ||
    findMatchingLocalContact(
      { phone: params.nextMobile, company: params.prevCompany },
      contacts
    ) ||
    findMatchingLocalContact({ company: params.nextCompany }, contacts);

  if (!target) return undefined;

  const prevCompNorm = (params.prevCompany || '').trim().toLowerCase();
  const curNameNorm = (target.name || '').trim().toLowerCase();
  const curCompNorm = (target.company || '').trim().toLowerCase();

  // If the contact's name was equal to the previous company/deal name (e.g. ALPHABET / ALPHABET),
  // rename contact.name too so it updates everywhere in Contacts, Documents, and Tasks.
  const shouldRenameContactPerson =
    Boolean(curNameNorm) && (curNameNorm === prevCompNorm || curNameNorm === curCompNorm);

  const updatedContact: ContactRecord = {
    ...target,
    name: shouldRenameContactPerson ? params.nextCompany : target.name,
    company: params.nextCompany,
    phone: params.nextMobile ? params.nextMobile : target.phone,
    updatedAt: new Date().toISOString()
  };

  const nextContacts = contacts.map((c) => (c.id === updatedContact.id ? updatedContact : c));
  writeLocalContacts(nextContacts, true);
  propagateContactToLinkedRecords(updatedContact, {
    skipDealId: params.dealId,
    previousName: target.name,
    previousCompany: target.company
  });
  await upsertContactToBackend(updatedContact);
  return updatedContact;
}
