export interface BackendContactRecord {
  id: string;
  name: string;
  title: string;
  company: string;
  email: string;
  phone: string;
  category: string;
  starred: boolean;
  source?: string;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export function normalizeContactPhoneDigits(phone?: string | null): string;
export function normalizeContactRow(row: any): BackendContactRecord;
export function ensureContactsSchema(pool: any): Promise<void>;
export function upsertContactRecord(
  pool: any,
  payload: any,
  memoryContacts?: any[],
  deletedContactIds?: Set<string>,
  extraTargets?: { deals?: any[]; ledger?: any[] } | null
): Promise<BackendContactRecord>;
export function deleteContactRecord(
  pool: any,
  contactId: string,
  memoryContacts?: any[],
  deletedContactIds?: Set<string>
): Promise<void>;
export function listContactsRecords(
  pool: any,
  memoryContacts?: any[],
  deletedContactIds?: Set<string>
): Promise<BackendContactRecord[]>;
export function resolveOrCreateContactForDeal(
  pool: any,
  dealPayload: any,
  memoryContacts?: any[],
  deletedContactIds?: Set<string>
): Promise<string | null | undefined>;
export function backfillContactsForUnlinkedDeals(
  pool: any,
  memoryContacts?: any[],
  deletedContactIds?: Set<string>
): Promise<void>;
