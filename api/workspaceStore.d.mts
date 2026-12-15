export function ensureWorkspaceSchema(pool: any): Promise<void>;

export function listLedgerEntries(pool: any, memoryList?: any[], deletedIds?: Set<string>): Promise<any[]>;
export function upsertLedgerEntry(pool: any, payload: any, memoryList?: any[], deletedIds?: Set<string>): Promise<any>;
export function deleteLedgerEntry(pool: any, id: string, memoryList?: any[], deletedIds?: Set<string>): Promise<void>;

export function listDocuments(pool: any, memoryList?: any[], deletedIds?: Set<string>): Promise<any[]>;
export function upsertDocument(pool: any, payload: any, memoryList?: any[], deletedIds?: Set<string>): Promise<any>;
export function deleteDocument(pool: any, id: string, memoryList?: any[], deletedIds?: Set<string>): Promise<void>;

export function listTasks(pool: any, memoryList?: any[], deletedIds?: Set<string>): Promise<any[]>;
export function upsertTask(pool: any, payload: any, memoryList?: any[], deletedIds?: Set<string>): Promise<any>;
export function deleteTask(pool: any, id: string, memoryList?: any[], deletedIds?: Set<string>): Promise<void>;

export function listContactAssignments(
  pool: any,
  memoryList?: any[],
  deletedIds?: Set<string>,
  contactIdFilter?: string | null
): Promise<any[]>;
export function upsertContactAssignment(pool: any, payload: any, memoryList?: any[], deletedIds?: Set<string>): Promise<any>;
export function deleteContactAssignment(pool: any, id: string, memoryList?: any[], deletedIds?: Set<string>): Promise<void>;

export function handleWorkspaceRoute(params: {
  pathname: string;
  url: URL;
  req: any;
  res: any;
  pool: any;
  parseBody: (req: any) => Promise<any>;
  memoryStore?: {
    accounts: any[];
    deletedAccounts: Set<string>;
    documents: any[];
    deletedDocuments: Set<string>;
    tasks: any[];
    deletedTasks: Set<string>;
    assignments: any[];
    deletedAssignments: Set<string>;
  };
}): Promise<boolean>;
