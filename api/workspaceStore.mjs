/**
 * Shared PostgreSQL + Memory Store for Contact-Connected Modules:
 * - Accounts Treasury Ledger (ledger_entries)
 * - Documents Vault (corporate_documents)
 * - Delivery Tasks Kanban (tasks)
 * - Team Assignments (contact_assignments)
 */

let workspaceSchemaReady = false;

export async function ensureWorkspaceSchema(pool) {
  if (!pool || workspaceSchemaReady) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS ledger_entries (
      id VARCHAR(100) PRIMARY KEY,
      contact_id VARCHAR(100),
      ref VARCHAR(80) NOT NULL,
      entity VARCHAR(255) NOT NULL,
      type VARCHAR(20) NOT NULL DEFAULT 'Inflow',
      category VARCHAR(120) NOT NULL DEFAULT 'Client Payment',
      amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
      status VARCHAR(50) NOT NULL DEFAULT 'Settled',
      date VARCHAR(100) NOT NULL DEFAULT 'Today',
      notes TEXT DEFAULT '',
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS corporate_documents (
      id VARCHAR(100) PRIMARY KEY,
      contact_id VARCHAR(100),
      title VARCHAR(500) NOT NULL,
      category VARCHAR(100) NOT NULL DEFAULT 'Legal & NDAs',
      reference_no VARCHAR(100) NOT NULL,
      effective_date VARCHAR(100) NOT NULL,
      status VARCHAR(50) NOT NULL DEFAULT 'Executed',
      confidentiality VARCHAR(80) NOT NULL DEFAULT 'Strictly Confidential',
      signatories JSONB NOT NULL DEFAULT '[]'::jsonb,
      summary TEXT DEFAULT '',
      content TEXT DEFAULT '',
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS tasks (
      id VARCHAR(100) PRIMARY KEY,
      contact_id VARCHAR(100),
      title VARCHAR(500) NOT NULL,
      description TEXT DEFAULT '',
      assignee VARCHAR(255) NOT NULL DEFAULT 'Mohammed Khaja Moinuddin',
      col_status VARCHAR(50) NOT NULL DEFAULT 'Backlog',
      priority VARCHAR(50) NOT NULL DEFAULT 'P1 High',
      points INT NOT NULL DEFAULT 5,
      due_date VARCHAR(100) DEFAULT 'This Week',
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS contact_assignments (
      id VARCHAR(100) PRIMARY KEY,
      contact_id VARCHAR(100) NOT NULL,
      user_id VARCHAR(100) NOT NULL,
      user_name VARCHAR(255) NOT NULL,
      user_email VARCHAR(255) DEFAULT '',
      role_label VARCHAR(120) NOT NULL DEFAULT 'Account Lead',
      assigned_by VARCHAR(255) DEFAULT 'Director',
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);
  workspaceSchemaReady = true;
}

function mergeMemoryAndDb(memoryList, dbList, deletedIds) {
  const map = new Map();
  for (const item of [...memoryList, ...dbList]) {
    if (item?.id && !deletedIds.has(item.id) && !map.has(item.id)) {
      map.set(item.id, item);
    }
  }
  const merged = Array.from(map.values());
  memoryList.length = 0;
  memoryList.push(...merged);
  return merged;
}

function upsertMemory(memoryList, record, deletedIds) {
  deletedIds.delete(record.id);
  const idx = memoryList.findIndex((x) => x.id === record.id);
  if (idx >= 0) {
    memoryList[idx] = { ...memoryList[idx], ...record };
  } else {
    memoryList.unshift(record);
  }
}

function removeMemory(memoryList, id, deletedIds) {
  deletedIds.add(id);
  for (let i = memoryList.length - 1; i >= 0; i--) {
    if (memoryList[i].id === id) memoryList.splice(i, 1);
  }
}

/* ============================================================================
 * 1. ACCOUNTS LEDGER (INCOME & EXPENSES)
 * ========================================================================== */

function normalizeLedgerRow(r) {
  return {
    id: r.id,
    contactId: r.contact_id || undefined,
    ref: r.ref,
    entity: r.entity,
    type: r.type === 'Outflow' ? 'Outflow' : 'Inflow',
    category: r.category,
    amount: parseFloat(r.amount) || 0,
    status: r.status || 'Settled',
    date: r.date || 'Today',
    notes: r.notes || ''
  };
}

export async function listLedgerEntries(pool, memoryList = [], deletedIds = new Set()) {
  let list = memoryList.filter((x) => !deletedIds.has(x.id));
  if (pool) {
    try {
      await ensureWorkspaceSchema(pool);
      const res = await pool.query('SELECT * FROM ledger_entries ORDER BY created_at DESC');
      list = mergeMemoryAndDb(memoryList, res.rows.map(normalizeLedgerRow), deletedIds);
    } catch (_) {}
  }
  return list;
}

export async function upsertLedgerEntry(pool, payload, memoryList = [], deletedIds = new Set()) {
  const entry = {
    id: String(payload.id || `l-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`),
    contactId: payload.contactId || undefined,
    ref: String(payload.ref || `TX-${Math.floor(1000 + Math.random() * 9000)}`).trim(),
    entity: String(payload.entity || 'Enterprise Client').trim(),
    type: payload.type === 'Outflow' ? 'Outflow' : 'Inflow',
    category: String(payload.category || (payload.type === 'Outflow' ? 'Operating Expense' : 'Client Payment')).trim(),
    amount: Number.isFinite(Number(payload.amount)) ? Number(payload.amount) : 0,
    status: String(payload.status || 'Settled'),
    date: String(payload.date || 'Today'),
    notes: String(payload.notes || '')
  };

  upsertMemory(memoryList, entry, deletedIds);

  if (pool) {
    try {
      await ensureWorkspaceSchema(pool);
      const res = await pool.query(
        `
        INSERT INTO ledger_entries (id, contact_id, ref, entity, type, category, amount, status, date, notes)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        ON CONFLICT (id) DO UPDATE SET
          contact_id = EXCLUDED.contact_id,
          ref = EXCLUDED.ref,
          entity = EXCLUDED.entity,
          type = EXCLUDED.type,
          category = EXCLUDED.category,
          amount = EXCLUDED.amount,
          status = EXCLUDED.status,
          date = EXCLUDED.date,
          notes = EXCLUDED.notes
        RETURNING *;
        `,
        [
          entry.id,
          entry.contactId || null,
          entry.ref,
          entry.entity,
          entry.type,
          entry.category,
          entry.amount,
          entry.status,
          entry.date,
          entry.notes
        ]
      );
      if (res.rows.length > 0) return normalizeLedgerRow(res.rows[0]);
    } catch (_) {}
  }
  return entry;
}

export async function deleteLedgerEntry(pool, id, memoryList = [], deletedIds = new Set()) {
  removeMemory(memoryList, id, deletedIds);
  if (pool) {
    try {
      await ensureWorkspaceSchema(pool);
      await pool.query('DELETE FROM ledger_entries WHERE id = $1', [id]);
    } catch (_) {}
  }
}

/* ============================================================================
 * 2. DOCUMENTS VAULT
 * ========================================================================== */

function normalizeDocRow(r) {
  return {
    id: r.id,
    contactId: r.contact_id || undefined,
    title: r.title,
    category: r.category || 'Legal & NDAs',
    referenceNo: r.reference_no,
    effectiveDate: r.effective_date,
    status: r.status || 'Executed',
    confidentiality: r.confidentiality || 'Strictly Confidential',
    signatories: Array.isArray(r.signatories) ? r.signatories : [],
    summary: r.summary || '',
    content: r.content || ''
  };
}

export async function listDocuments(pool, memoryList = [], deletedIds = new Set()) {
  let list = memoryList.filter((x) => !deletedIds.has(x.id));
  if (pool) {
    try {
      await ensureWorkspaceSchema(pool);
      const res = await pool.query('SELECT * FROM corporate_documents ORDER BY created_at DESC');
      list = mergeMemoryAndDb(memoryList, res.rows.map(normalizeDocRow), deletedIds);
    } catch (_) {}
  }
  return list;
}

export async function upsertDocument(pool, payload, memoryList = [], deletedIds = new Set()) {
  const doc = {
    id: String(payload.id || `doc-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`),
    contactId: payload.contactId || undefined,
    title: String(payload.title || 'Untitled Agreement').trim(),
    category: String(payload.category || 'Legal & NDAs'),
    referenceNo: String(payload.referenceNo || `ZYN-DOC-${Math.floor(100 + Math.random() * 900)}`).trim(),
    effectiveDate: String(payload.effectiveDate || new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })),
    status: String(payload.status || 'Executed'),
    confidentiality: String(payload.confidentiality || 'Strictly Confidential'),
    signatories: Array.isArray(payload.signatories) ? payload.signatories : ['Mohammed Khaja Moinuddin', 'Yousuf Mohammed Jaleel'],
    summary: String(payload.summary || ''),
    content: String(payload.content || '')
  };

  upsertMemory(memoryList, doc, deletedIds);

  if (pool) {
    try {
      await ensureWorkspaceSchema(pool);
      const res = await pool.query(
        `
        INSERT INTO corporate_documents (id, contact_id, title, category, reference_no, effective_date, status, confidentiality, signatories, summary, content)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11)
        ON CONFLICT (id) DO UPDATE SET
          contact_id = EXCLUDED.contact_id,
          title = EXCLUDED.title,
          category = EXCLUDED.category,
          reference_no = EXCLUDED.reference_no,
          effective_date = EXCLUDED.effective_date,
          status = EXCLUDED.status,
          confidentiality = EXCLUDED.confidentiality,
          signatories = EXCLUDED.signatories,
          summary = EXCLUDED.summary,
          content = EXCLUDED.content
        RETURNING *;
        `,
        [
          doc.id,
          doc.contactId || null,
          doc.title,
          doc.category,
          doc.referenceNo,
          doc.effectiveDate,
          doc.status,
          doc.confidentiality,
          JSON.stringify(doc.signatories),
          doc.summary,
          doc.content
        ]
      );
      if (res.rows.length > 0) return normalizeDocRow(res.rows[0]);
    } catch (_) {}
  }
  return doc;
}

export async function deleteDocument(pool, id, memoryList = [], deletedIds = new Set()) {
  removeMemory(memoryList, id, deletedIds);
  if (pool) {
    try {
      await ensureWorkspaceSchema(pool);
      await pool.query('DELETE FROM corporate_documents WHERE id = $1', [id]);
    } catch (_) {}
  }
}

/* ============================================================================
 * 3. TASKS KANBAN
 * ========================================================================== */

function normalizeTaskRow(r) {
  return {
    id: r.id,
    contactId: r.contact_id || undefined,
    title: r.title,
    description: r.description || '',
    assignee: r.assignee || 'Mohammed Khaja Moinuddin',
    column: r.col_status || 'Backlog',
    priority: r.priority || 'P1 High',
    points: Number(r.points) || 3,
    dueDate: r.due_date || 'This Week'
  };
}

export async function listTasks(pool, memoryList = [], deletedIds = new Set()) {
  let list = memoryList.filter((x) => !deletedIds.has(x.id));
  if (pool) {
    try {
      await ensureWorkspaceSchema(pool);
      const res = await pool.query('SELECT * FROM tasks ORDER BY created_at DESC');
      list = mergeMemoryAndDb(memoryList, res.rows.map(normalizeTaskRow), deletedIds);
    } catch (_) {}
  }
  return list;
}

export async function upsertTask(pool, payload, memoryList = [], deletedIds = new Set()) {
  const task = {
    id: String(payload.id || `task-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`),
    contactId: payload.contactId || undefined,
    title: String(payload.title || 'Project Deliverable').trim(),
    description: String(payload.description || 'Internal sprint deliverable.'),
    assignee: String(payload.assignee || 'Mohammed Khaja Moinuddin'),
    column: String(payload.column || 'Backlog'),
    priority: String(payload.priority || 'P1 High'),
    points: Number(payload.points) || 3,
    dueDate: String(payload.dueDate || 'This Week')
  };

  upsertMemory(memoryList, task, deletedIds);

  if (pool) {
    try {
      await ensureWorkspaceSchema(pool);
      const res = await pool.query(
        `
        INSERT INTO tasks (id, contact_id, title, description, assignee, col_status, priority, points, due_date)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        ON CONFLICT (id) DO UPDATE SET
          contact_id = EXCLUDED.contact_id,
          title = EXCLUDED.title,
          description = EXCLUDED.description,
          assignee = EXCLUDED.assignee,
          col_status = EXCLUDED.col_status,
          priority = EXCLUDED.priority,
          points = EXCLUDED.points,
          due_date = EXCLUDED.due_date
        RETURNING *;
        `,
        [
          task.id,
          task.contactId || null,
          task.title,
          task.description,
          task.assignee,
          task.column,
          task.priority,
          task.points,
          task.dueDate
        ]
      );
      if (res.rows.length > 0) return normalizeTaskRow(res.rows[0]);
    } catch (_) {}
  }
  return task;
}

export async function deleteTask(pool, id, memoryList = [], deletedIds = new Set()) {
  removeMemory(memoryList, id, deletedIds);
  if (pool) {
    try {
      await ensureWorkspaceSchema(pool);
      await pool.query('DELETE FROM tasks WHERE id = $1', [id]);
    } catch (_) {}
  }
}

/* ============================================================================
 * 4. TEAM ASSIGNMENTS (contact_assignments)
 * ========================================================================== */

function normalizeAssignmentRow(r) {
  return {
    id: r.id,
    contactId: r.contact_id,
    userId: r.user_id,
    userName: r.user_name,
    userEmail: r.user_email || '',
    roleLabel: r.role_label || 'Account Lead',
    assignedBy: r.assigned_by || 'Director',
    createdAt: r.created_at ? new Date(r.created_at).toISOString() : undefined
  };
}

export async function listContactAssignments(pool, memoryList = [], deletedIds = new Set(), contactIdFilter = null) {
  let list = memoryList.filter((x) => !deletedIds.has(x.id));
  if (pool) {
    try {
      await ensureWorkspaceSchema(pool);
      const res = await pool.query('SELECT * FROM contact_assignments ORDER BY created_at DESC');
      list = mergeMemoryAndDb(memoryList, res.rows.map(normalizeAssignmentRow), deletedIds);
    } catch (_) {}
  }
  if (contactIdFilter) {
    return list.filter((a) => a.contactId === contactIdFilter);
  }
  return list;
}

export async function upsertContactAssignment(pool, payload, memoryList = [], deletedIds = new Set()) {
  const assignment = {
    id: String(payload.id || `assign-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`),
    contactId: String(payload.contactId || '').trim(),
    userId: String(payload.userId || payload.userName || '').trim(),
    userName: String(payload.userName || 'Team Member').trim(),
    userEmail: String(payload.userEmail || '').trim(),
    roleLabel: String(payload.roleLabel || 'Account Lead').trim(),
    assignedBy: String(payload.assignedBy || 'Director').trim(),
    createdAt: payload.createdAt || new Date().toISOString()
  };

  if (!assignment.contactId || !assignment.userId) {
    throw new Error('contactId and userId are required.');
  }

  // Prevent duplicate assignment of same user to same contact; update roleLabel instead
  const existing = memoryList.find(
    (a) => !deletedIds.has(a.id) && a.contactId === assignment.contactId && (a.userId === assignment.userId || a.userName === assignment.userName)
  );
  if (existing && existing.id !== assignment.id) {
    assignment.id = existing.id;
  }

  upsertMemory(memoryList, assignment, deletedIds);

  if (pool) {
    try {
      await ensureWorkspaceSchema(pool);
      const res = await pool.query(
        `
        INSERT INTO contact_assignments (id, contact_id, user_id, user_name, user_email, role_label, assigned_by)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        ON CONFLICT (id) DO UPDATE SET
          role_label = EXCLUDED.role_label,
          user_name = EXCLUDED.user_name,
          user_email = EXCLUDED.user_email,
          assigned_by = EXCLUDED.assigned_by
        RETURNING *;
        `,
        [
          assignment.id,
          assignment.contactId,
          assignment.userId,
          assignment.userName,
          assignment.userEmail,
          assignment.roleLabel,
          assignment.assignedBy
        ]
      );
      if (res.rows.length > 0) return normalizeAssignmentRow(res.rows[0]);
    } catch (_) {}
  }
  return assignment;
}

export async function deleteContactAssignment(pool, id, memoryList = [], deletedIds = new Set()) {
  removeMemory(memoryList, id, deletedIds);
  if (pool) {
    try {
      await ensureWorkspaceSchema(pool);
      await pool.query('DELETE FROM contact_assignments WHERE id = $1', [id]);
    } catch (_) {}
  }
}

/* ============================================================================
 * 5. SHARED ROUTE DISPATCHER FOR /api/accounts, /api/documents, /api/tasks, /api/contact-assignments
 * ========================================================================== */

function createFallbackMemory() {
  return {
    accounts: [],
    deletedAccounts: new Set(),
    documents: [],
    deletedDocuments: new Set(),
    tasks: [],
    deletedTasks: new Set(),
    assignments: [],
    deletedAssignments: new Set()
  };
}

export async function handleWorkspaceRoute({ pathname, url, req, res, pool, parseBody, memoryStore }) {
  const mem = memoryStore || createFallbackMemory();

  const resources = [
    {
      match: '/api/accounts',
      pluralKey: 'entries',
      singleKey: 'entry',
      list: () => listLedgerEntries(pool, mem.accounts, mem.deletedAccounts),
      upsert: (item) => upsertLedgerEntry(pool, item, mem.accounts, mem.deletedAccounts),
      remove: (id) => deleteLedgerEntry(pool, id, mem.accounts, mem.deletedAccounts),
      deletedIds: mem.deletedAccounts
    },
    {
      match: '/api/documents',
      pluralKey: 'documents',
      singleKey: 'document',
      list: () => listDocuments(pool, mem.documents, mem.deletedDocuments),
      upsert: (item) => upsertDocument(pool, item, mem.documents, mem.deletedDocuments),
      remove: (id) => deleteDocument(pool, id, mem.documents, mem.deletedDocuments),
      deletedIds: mem.deletedDocuments
    },
    {
      match: '/api/tasks',
      pluralKey: 'tasks',
      singleKey: 'task',
      list: () => listTasks(pool, mem.tasks, mem.deletedTasks),
      upsert: (item) => upsertTask(pool, item, mem.tasks, mem.deletedTasks),
      remove: (id) => deleteTask(pool, id, mem.tasks, mem.deletedTasks),
      deletedIds: mem.deletedTasks
    },
    {
      match: '/api/contact-assignments',
      pluralKey: 'assignments',
      singleKey: 'assignment',
      list: () =>
        listContactAssignments(
          pool,
          mem.assignments,
          mem.deletedAssignments,
          url.searchParams.get('contactId')
        ),
      upsert: (item) => upsertContactAssignment(pool, item, mem.assignments, mem.deletedAssignments),
      remove: (id) => deleteContactAssignment(pool, id, mem.assignments, mem.deletedAssignments),
      deletedIds: mem.deletedAssignments
    }
  ];

  const resource = resources.find((r) => pathname === r.match || pathname.endsWith(r.match));
  if (!resource) return false;

  try {
    if (req.method === 'GET') {
      const items = await resource.list();
      res.setHeader('Content-Type', 'application/json');
      res.end(
        JSON.stringify({
          success: true,
          [resource.pluralKey]: items,
          deletedIds: Array.from(resource.deletedIds)
        })
      );
      return true;
    }

    if (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH') {
      const body = await parseBody(req);
      const bulkList = body?.[resource.pluralKey] || (Array.isArray(body?.items) ? body.items : null);
      if (Array.isArray(bulkList)) {
        const saved = [];
        for (const item of bulkList) {
          if (item) saved.push(await resource.upsert(item));
        }
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ success: true, [resource.pluralKey]: saved }));
        return true;
      }

      if (!body || typeof body !== 'object') {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'Valid payload required.' }));
        return true;
      }

      const savedItem = await resource.upsert(body);
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ success: true, [resource.singleKey]: savedItem }));
      return true;
    }

    if (req.method === 'DELETE') {
      let id = url.searchParams.get('id');
      if (!id) {
        const body = await parseBody(req).catch(() => ({}));
        id = body?.id;
      }
      if (!id) {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'Record id is required.' }));
        return true;
      }

      await resource.remove(id);
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ success: true, id }));
      return true;
    }
  } catch (err) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'Workspace operation failed', details: err?.message }));
    return true;
  }

  return false;
}
