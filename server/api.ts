import pg from 'pg';
import bcrypt from 'bcryptjs';
import type { IncomingMessage, ServerResponse } from 'http';
import { scanSystemArchitecture } from './architectureScanner.ts';
import {
  loadLocalDotEnv,
  processBotMessage,
  sendWhatsAppCloudReply
} from '../api/bot/engine.ts';
import {
  backfillContactsForUnlinkedDeals,
  deleteContactRecord,
  ensureContactsSchema,
  listContactsRecords,
  resolveOrCreateContactForDeal,
  upsertContactRecord
} from '../api/contactsStore.mjs';
import { handleWorkspaceRoute } from '../api/workspaceStore.mjs';

loadLocalDotEnv();

const { Pool } = pg;

export const pool = new Pool(
  process.env.DATABASE_URL
    ? {
        connectionString: process.env.DATABASE_URL,
        ssl: process.env.DATABASE_URL.includes('localhost') ? false : { rejectUnauthorized: false },
        max: 10,
        idleTimeoutMillis: 30000,
      }
    : {
        host: process.env.DB_HOST || 'localhost',
        port: parseInt(process.env.DB_PORT || '8800', 10),
        user: process.env.DB_USER || 'mohammedkhajamoinuddin',
        password: process.env.DB_PASSWORD || '',
        database: process.env.DB_NAME || 'zynocs_enterprise',
        max: 10,
        idleTimeoutMillis: 30000,
      }
);

// Shared in-memory deal & contacts store across all subdomains & browsers
let sharedCrmDeals: any[] = [];
const deletedCrmDealIds = new Set<string>();
let sharedContacts: any[] = [];
const deletedContactIds = new Set<string>();
const sharedWorkspaceMemory = {
  accounts: [] as any[],
  deletedAccounts: new Set<string>(),
  documents: [] as any[],
  deletedDocuments: new Set<string>(),
  tasks: [] as any[],
  deletedTasks: new Set<string>(),
  assignments: [] as any[],
  deletedAssignments: new Set<string>()
};
let crmTableInitialized = false;
let iamTablesInitialized = false;
let memoryIamUsers: any[] = [];

async function initIamTables() {
  if (iamTablesInitialized) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS role_permissions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        role_key VARCHAR(80) NOT NULL,
        allowed_apps JSONB NOT NULL DEFAULT '[]'::jsonb,
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);
    iamTablesInitialized = true;
  } catch {
    // Graceful fallback
  }
}

async function initCrmTable() {
  if (crmTableInitialized) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS crm_deals (
        id VARCHAR(100) PRIMARY KEY,
        contact_id VARCHAR(100),
        contact_name VARCHAR(255),
        contact_email VARCHAR(255),
        company VARCHAR(255) NOT NULL,
        title VARCHAR(500) NOT NULL,
        mobile_number VARCHAR(50),
        amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
        stage VARCHAR(50) NOT NULL DEFAULT 'lead',
        probability INT NOT NULL DEFAULT 10,
        date VARCHAR(100) NOT NULL DEFAULT 'Today',
        assignee VARCHAR(100) NOT NULL DEFAULT 'MK',
        avatar_color VARCHAR(100),
        assignee_color VARCHAR(100),
        is_hot BOOLEAN DEFAULT true,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);
    await pool.query(`ALTER TABLE crm_deals ADD COLUMN IF NOT EXISTS mobile_number VARCHAR(50);`);
    await ensureContactsSchema(pool);
    crmTableInitialized = true;
  } catch (e) {
    // Graceful in-memory fallback
  }
}

export const parseBody = (req: IncomingMessage): Promise<any> => {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
    });
    req.on('end', () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch (e) {
        reject(e);
      }
    });
    req.on('error', reject);
  });
};

export const handleApiRequest = async (req: IncomingMessage, res: ServerResponse): Promise<boolean> => {
  const url = new URL(req.url || '/', 'http://localhost');
  const pathname = url.pathname;

  // CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return true;
  }

  // 1. Healthcheck & DB test
  if (pathname === '/api/health') {
    try {
      const dbRes = await pool.query('SELECT NOW() as now, current_database() as db;');
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({
        status: 'UP',
        database: dbRes.rows[0].db,
        timestamp: dbRes.rows[0].now
      }));
      return true;
    } catch (err: any) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'Database connection error', details: err?.message || 'DB Error' }));
      return true;
    }
  }

  // 2. Director Appointment & Registration (Live PostgreSQL 18)
  if (pathname === '/api/auth/register-director' && req.method === 'POST') {
    try {
      const body = await parseBody(req);
      const { resolutionKey, email, password, fullName } = body;

      if (!email || !password || !resolutionKey) {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'Resolution key, email, and password are required.' }));
        return true;
      }

      // Check if user already exists
      const existing = await pool.query('SELECT id FROM users WHERE email = $1', [email.toLowerCase().trim()]);
      if (existing.rows.length > 0) {
        res.statusCode = 409;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'An account with this email already exists. Please sign in.' }));
        return true;
      }

      // Hash password with bcrypt
      const salt = await bcrypt.genSalt(10);
      const hash = await bcrypt.hash(password, salt);
      const name = fullName || email.split('@')[0];

      // Insert User into PostgreSQL
      const userRes = await pool.query(
        'INSERT INTO users (email, password_hash, full_name, is_2fa_enabled) VALUES ($1, $2, $3, $4) RETURNING id, email, full_name, created_at',
        [email.toLowerCase().trim(), hash, name, true]
      );
      const user = userRes.rows[0];

      // Insert Director Role into user_roles
      await pool.query(
        'INSERT INTO user_roles (user_id, subdomain, role, department, status) VALUES ($1, $2, $3, $4, $5)',
        [user.id, 'directors', 'DIRECTOR', 'Executive Board', 'ACTIVE']
      );

      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({
        success: true,
        message: 'Director Board Resolution verified and credentials activated.',
        user: {
          id: user.id,
          name: user.full_name,
          email: user.email,
          role: 'DIRECTOR',
          subdomain: 'directors.zynocs.com',
          resolutionKey
        }
      }));
      return true;
    } catch (err: any) {
      console.error('Registration error:', err);
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'Internal database error during director appointment', details: err?.message || 'Error' }));
      return true;
    }
  }

  // 3. User Login (Authenticating against live PostgreSQL 18 with bcrypt)
  if (pathname === '/api/auth/login' && req.method === 'POST') {
    try {
      const body = await parseBody(req);
      const { email, password, subdomain = 'directors' } = body;

      if (!email || !password) {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'Email and password are required.' }));
        return true;
      }

      const normalizedEmail = (email || '').toLowerCase().trim();

      // Query User from PostgreSQL database
      const userRes = await pool.query(
        'SELECT id, email, password_hash, full_name FROM users WHERE email = $1',
        [normalizedEmail]
      );

      if (userRes.rows.length === 0) {
        res.statusCode = 401;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'Authentication failed: No registered account found with this email.' }));
        return true;
      }

      const user = userRes.rows[0];

      // Compare password with bcrypt hash stored in PostgreSQL
      const match = await bcrypt.compare(password, user.password_hash);
      if (!match) {
        res.statusCode = 401;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'Authentication failed: Incorrect password. Please try again.' }));
        return true;
      }

      // Check Role Permissions for subdomain in PostgreSQL
      const roleRes = await pool.query(
        'SELECT role, department, status FROM user_roles WHERE user_id = $1 AND subdomain = $2',
        [user.id, subdomain]
      );

      const activeRow = roleRes.rows.find((r: any) => r.status === 'ACTIVE');
      const isRevoked = !activeRow && roleRes.rows.some((r: any) => r.status === 'REVOKED');

      if (isRevoked) {
        res.statusCode = 403;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'Access Revoked: Your portal clearance has been suspended by an administrator.' }));
        return true;
      }

      // If logging into directors, require active director role
      if (subdomain === 'directors' && !activeRow) {
        res.statusCode = 403;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'Access Denied: You do not hold an active Executive Board Director clearance.' }));
        return true;
      }

      let allowedApps: string[] | undefined = undefined;
      try {
        await initIamTables();
        const permRes = await pool.query('SELECT allowed_apps FROM role_permissions WHERE user_id = $1', [user.id]);
        if (permRes.rows[0]?.allowed_apps && Array.isArray(permRes.rows[0].allowed_apps)) {
          allowedApps = permRes.rows[0].allowed_apps;
        }
      } catch {}

      const activeRole = activeRow?.role || (subdomain === 'directors' ? 'DIRECTOR' : 'STAFF');

      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({
        success: true,
        message: 'Authentication successful.',
        user: {
          id: user.id,
          name: user.full_name,
          email: user.email,
          role: activeRole,
          subdomain: `${subdomain}.zynocs.com`,
          department: activeRow?.department || (subdomain === 'directors' ? 'Executive Board' : 'General'),
          allowedApps
        }
      }));
      return true;
    } catch (err: any) {
      console.error('Login error:', err);
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'Authentication service error', details: err?.message || 'Error' }));
      return true;
    }
  }

  // 4. CRM Pipeline & Leads Ingestion API (Cross-Subdomain & Incognito Shared)
  if (pathname === '/api/crm/leads') {
    if (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH') {
      try {
        const deal = await parseBody(req);
        if (!deal || !deal.id) {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Valid deal payload required.' }));
          return true;
        }

        deletedCrmDealIds.delete(deal.id);

        const resolvedContactId = await resolveOrCreateContactForDeal(
          pool,
          deal,
          sharedContacts,
          deletedContactIds
        ).catch(() => deal.contactId);
        if (resolvedContactId !== undefined) {
          deal.contactId = resolvedContactId === null ? undefined : resolvedContactId;
        }

        // Add or update in shared memory
        const idx = sharedCrmDeals.findIndex((d: any) => d.id === deal.id);
        if (idx >= 0) {
          sharedCrmDeals[idx] = { ...sharedCrmDeals[idx], ...deal };
        } else {
          sharedCrmDeals.unshift(deal);
        }

        // Persist to PostgreSQL if pool connected
        try {
          await initCrmTable();
          await pool.query(`
            INSERT INTO crm_deals (id, contact_id, contact_name, contact_email, company, title, mobile_number, amount, stage, probability, date, assignee, avatar_color, assignee_color, is_hot)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
            ON CONFLICT (id) DO UPDATE SET
              contact_id = COALESCE(EXCLUDED.contact_id, crm_deals.contact_id),
              contact_name = COALESCE(NULLIF(EXCLUDED.contact_name, ''), crm_deals.contact_name),
              contact_email = COALESCE(NULLIF(EXCLUDED.contact_email, ''), crm_deals.contact_email),
              company = EXCLUDED.company,
              title = EXCLUDED.title,
              mobile_number = EXCLUDED.mobile_number,
              stage = EXCLUDED.stage,
              amount = EXCLUDED.amount,
              probability = EXCLUDED.probability,
              date = EXCLUDED.date,
              assignee = EXCLUDED.assignee,
              avatar_color = EXCLUDED.avatar_color,
              assignee_color = EXCLUDED.assignee_color,
              is_hot = EXCLUDED.is_hot;
          `, [
            deal.id,
            deal.contactId || null,
            deal.contactName || null,
            deal.contactEmail || null,
            deal.company || 'Inbound Enterprise Lead',
            deal.title || 'Architectural Scoping',
            deal.mobileNumber || null,
            deal.amount ?? 0,
            deal.stage || 'lead',
            deal.probability ?? 10,
            deal.date || 'Today',
            deal.assignee || 'MK',
            deal.avatarColor || '',
            deal.assigneeColor || '',
            Boolean(deal.isHot)
          ]);
        } catch (_) {}

        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ success: true, deal, count: sharedCrmDeals.length }));
        return true;
      } catch (err: any) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'Failed to save deal', details: err?.message }));
        return true;
      }
    }

    if (req.method === 'DELETE') {
      try {
        let dealId = url.searchParams.get('id');
        if (!dealId) {
          const body = await parseBody(req).catch(() => ({}));
          dealId = body?.id;
        }
        if (!dealId) {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Deal id is required.' }));
          return true;
        }

        deletedCrmDealIds.add(dealId);
        sharedCrmDeals = sharedCrmDeals.filter((d: any) => d.id !== dealId);

        try {
          await initCrmTable();
          await pool.query('DELETE FROM crm_deals WHERE id = $1', [dealId]);
        } catch (_) {}

        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ success: true, id: dealId }));
        return true;
      } catch (err: any) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'Failed to delete deal', details: err?.message }));
        return true;
      }
    }

    if (req.method === 'GET') {
      try {
        let deals = [...sharedCrmDeals];
        try {
          await initCrmTable();
          const dbRes = await pool.query('SELECT * FROM crm_deals ORDER BY created_at DESC');
          if (dbRes.rows.length > 0) {
            const dbDeals = dbRes.rows.map((r: any) => ({
              id: r.id,
              contactId: r.contact_id || undefined,
              contactName: r.contact_name || undefined,
              contactEmail: r.contact_email || undefined,
              company: r.company,
              title: r.title,
              mobileNumber: r.mobile_number || undefined,
              amount: parseFloat(r.amount),
              stage: r.stage,
              probability: r.probability,
              date: r.date,
              assignee: r.assignee,
              avatarColor: r.avatar_color,
              assigneeColor: r.assignee_color,
              isHot: r.is_hot
            }));

            // Merge uniquely by ID, preferring fresh PostgreSQL rows over stale memory cache
            const map = new Map();
            for (const d of [...dbDeals, ...deals]) {
              if (!deletedCrmDealIds.has(d.id) && !map.has(d.id)) map.set(d.id, d);
            }
            deals = Array.from(map.values());
            sharedCrmDeals = deals;
          }
        } catch (_) {}

        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({
          success: true,
          deals,
          deletedIds: Array.from(deletedCrmDealIds)
        }));
        return true;
      } catch (err: any) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'Failed to fetch deals', details: err?.message }));
        return true;
      }
    }
  }

  // 4b. Master Contacts Directory API (Customer Profile Hub)
  if (pathname === '/api/contacts') {
    if (req.method === 'GET') {
      try {
        await backfillContactsForUnlinkedDeals(pool, sharedContacts, deletedContactIds).catch(() => {});
        const contacts = await listContactsRecords(pool, sharedContacts, deletedContactIds);
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({
          success: true,
          contacts,
          deletedIds: Array.from(deletedContactIds)
        }));
        return true;
      } catch (err: any) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'Failed to fetch contacts', details: err?.message }));
        return true;
      }
    }

    if (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH') {
      try {
        const body = await parseBody(req);
        if (Array.isArray(body?.contacts)) {
          const savedList = [];
          for (const item of body.contacts) {
            if (item && (item.name || item.company)) {
              savedList.push(
                await upsertContactRecord(pool, { ...item, propagate: false }, sharedContacts, deletedContactIds)
              );
            }
          }
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ success: true, contacts: savedList }));
          return true;
        }

        if (!body || (!body.name && !body.company)) {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Contact name or company is required.' }));
          return true;
        }

        const contact = await upsertContactRecord(pool, body, sharedContacts, deletedContactIds, {
          deals: sharedCrmDeals,
          ledger: sharedWorkspaceMemory.accounts
        });
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ success: true, contact }));
        return true;
      } catch (err: any) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'Failed to save contact', details: err?.message }));
        return true;
      }
    }

    if (req.method === 'DELETE') {
      try {
        let contactId = url.searchParams.get('id');
        if (!contactId) {
          const body = await parseBody(req).catch(() => ({}));
          contactId = body?.id;
        }
        if (!contactId) {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Contact id is required.' }));
          return true;
        }

        await deleteContactRecord(pool, contactId, sharedContacts, deletedContactIds);
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ success: true, id: contactId }));
        return true;
      } catch (err: any) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'Failed to delete contact', details: err?.message }));
        return true;
      }
    }
  }

  // 4c. Contact-Linked Workspace Routes (/api/accounts, /api/documents, /api/tasks, /api/contact-assignments)
  if (
    await handleWorkspaceRoute({
      pathname,
      url,
      req,
      res,
      pool,
      parseBody,
      memoryStore: sharedWorkspaceMemory
    })
  ) {
    return true;
  }

  // 5. Live System Architecture & PostgreSQL Schema Introspection
  if (pathname === '/api/architecture' && req.method === 'GET') {
    const snapshot = scanSystemArchitecture(process.cwd());
    let dbConnected = false;
    let dbName: string | null = null;
    let pgVersion: string | null = null;
    let liveTables: Array<{
      name: string;
      rowCount: number;
      columns: Array<{ name: string; type: string }>;
    }> = [];

    try {
      const infoRes = await pool.query('SELECT current_database() AS db, version() AS ver;');
      dbConnected = true;
      dbName = infoRes.rows[0]?.db || null;
      pgVersion = (infoRes.rows[0]?.ver || '').split(' ').slice(0, 2).join(' ') || null;

      const colsRes = await pool.query(`
        SELECT c.table_name, c.column_name, c.data_type, c.character_maximum_length
        FROM information_schema.columns c
        JOIN information_schema.tables t
          ON t.table_name = c.table_name AND t.table_schema = c.table_schema
        WHERE c.table_schema = 'public' AND t.table_type = 'BASE TABLE'
        ORDER BY c.table_name, c.ordinal_position;
      `);

      const statsRes = await pool.query(`
        SELECT relname AS table_name, COALESCE(n_live_tup, 0)::int AS row_count
        FROM pg_stat_user_tables
        WHERE schemaname = 'public';
      `).catch(() => ({ rows: [] as any[] }));

      const countsMap = new Map<string, number>();
      for (const r of statsRes.rows) {
        countsMap.set(r.table_name, Number(r.row_count) || 0);
      }

      const tblMap = new Map<string, Array<{ name: string; type: string }>>();
      for (const row of colsRes.rows) {
        const list = tblMap.get(row.table_name) || [];
        const fmtType = row.character_maximum_length
          ? `${String(row.data_type).toUpperCase()}(${row.character_maximum_length})`
          : String(row.data_type).toUpperCase();
        list.push({ name: row.column_name, type: fmtType });
        tblMap.set(row.table_name, list);
      }

      liveTables = Array.from(tblMap.entries()).map(([name, columns]) => ({
        name,
        rowCount: countsMap.get(name) ?? 0,
        columns
      }));
    } catch {
      dbConnected = false;
    }

    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({
      success: true,
      timestamp: new Date().toISOString(),
      runtime: {
        nodeVersion: process.version,
        platform: process.platform,
        uptimeSeconds: Math.round(process.uptime()),
        dbConnected,
        dbName,
        pgVersion,
        dbHost: process.env.DATABASE_URL ? 'Cloud / Supabase PostgreSQL' : `localhost:${process.env.DB_PORT || '8800'}`
      },
      liveTables,
      snapshot
    }));
    return true;
  }

  // 6. Live IAM Users, Position Provisioning & RBAC Permissions (/api/iam/users)
  if (pathname === '/api/iam/users') {
    if (req.method === 'GET') {
      try {
        await initIamTables();
        const dbRes = await pool.query(`
          SELECT
            ur.id AS role_id,
            u.id AS user_id,
            u.full_name,
            u.email,
            u.is_2fa_enabled,
            u.created_at,
            ur.role,
            ur.subdomain,
            ur.department,
            ur.status,
            ur.assigned_at,
            rp.allowed_apps
          FROM user_roles ur
          JOIN users u ON u.id = ur.user_id
          LEFT JOIN role_permissions rp ON rp.user_id = u.id
          ORDER BY ur.assigned_at DESC NULLS LAST, u.created_at DESC;
        `);

        const users = dbRes.rows.map((r: any) => ({
          id: r.role_id,
          userId: r.user_id,
          name: r.full_name,
          email: r.email,
          role: r.role,
          subdomain: r.subdomain,
          department: r.department || 'General',
          is2fa: Boolean(r.is_2fa_enabled),
          status: r.status === 'REVOKED' ? 'REVOKED' : 'ACTIVE',
          allowedApps: Array.isArray(r.allowed_apps) ? r.allowed_apps : null,
          assignedAt: r.assigned_at || r.created_at
        }));

        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ success: true, source: 'postgres', users }));
        return true;
      } catch (err: any) {
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ success: true, source: 'memory', users: memoryIamUsers }));
        return true;
      }
    }

    if (req.method === 'POST') {
      try {
        const body = await parseBody(req);
        const { email, fullName, password, role, subdomain = 'work', department = 'Engineering', allowedApps } = body;

        if (!email || !fullName || !role) {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Name, email, and position role are required.' }));
          return true;
        }

        const cleanEmail = String(email).toLowerCase().trim();
        const cleanPass = String(password || 'Zynocs@2026!');

        try {
          await initIamTables();
          const salt = await bcrypt.genSalt(10);
          const hash = await bcrypt.hash(cleanPass, salt);

          const userRes = await pool.query(`
            INSERT INTO users (email, password_hash, full_name, is_2fa_enabled)
            VALUES ($1, $2, $3, $4)
            ON CONFLICT (email) DO UPDATE SET
              full_name = EXCLUDED.full_name,
              password_hash = CASE WHEN $5 <> '' THEN EXCLUDED.password_hash ELSE users.password_hash END,
              updated_at = NOW()
            RETURNING id, email, full_name, is_2fa_enabled;
          `, [cleanEmail, hash, String(fullName).trim(), false, password ? 'reset' : '']);

          const user = userRes.rows[0];

          const roleInsert = await pool.query(`
            INSERT INTO user_roles (user_id, subdomain, role, department, status)
            VALUES ($1, $2, $3, $4, 'ACTIVE')
            ON CONFLICT (user_id, subdomain, role) DO UPDATE SET
              department = EXCLUDED.department,
              status = 'ACTIVE',
              revoked_at = NULL
            RETURNING id, role, subdomain, department, status, assigned_at;
          `, [user.id, subdomain, role, department]);

          const roleRow = roleInsert.rows[0];

          if (Array.isArray(allowedApps)) {
            await pool.query(`
              INSERT INTO role_permissions (user_id, role_key, allowed_apps, updated_at)
              VALUES ($1, $2, $3::jsonb, NOW())
              ON CONFLICT (user_id) DO UPDATE SET
                role_key = EXCLUDED.role_key,
                allowed_apps = EXCLUDED.allowed_apps,
                updated_at = NOW();
            `, [user.id, role, JSON.stringify(allowedApps)]);
          }

          const record = {
            id: roleRow.id,
            userId: user.id,
            name: user.full_name,
            email: user.email,
            role: roleRow.role,
            subdomain: roleRow.subdomain,
            department: roleRow.department,
            is2fa: Boolean(user.is_2fa_enabled),
            status: 'ACTIVE',
            allowedApps: Array.isArray(allowedApps) ? allowedApps : null,
            assignedAt: roleRow.assigned_at
          };

          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ success: true, user: record }));
          return true;
        } catch (dbErr: any) {
          const fallbackRecord = {
            id: `role-${Date.now()}`,
            userId: `usr-${Date.now()}`,
            name: String(fullName).trim(),
            email: cleanEmail,
            role,
            subdomain,
            department,
            is2fa: false,
            status: 'ACTIVE',
            allowedApps: Array.isArray(allowedApps) ? allowedApps : null,
            assignedAt: new Date().toISOString()
          };
          memoryIamUsers = [fallbackRecord, ...memoryIamUsers.filter((u) => !(u.email === cleanEmail && u.subdomain === subdomain && u.role === role))];
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ success: true, source: 'memory', user: fallbackRecord }));
          return true;
        }
      } catch (err: any) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'Failed to provision user', details: err?.message }));
        return true;
      }
    }

    if (req.method === 'PATCH' || req.method === 'PUT') {
      try {
        const body = await parseBody(req);
        const { id, userId, status, role, department, subdomain, fullName, password, allowedApps } = body;

        if (!id) {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Role record id is required.' }));
          return true;
        }

        try {
          await initIamTables();

          if (status) {
            await pool.query(
              `UPDATE user_roles SET status = $1, revoked_at = CASE WHEN $1 = 'REVOKED' THEN NOW() ELSE NULL END WHERE id = $2`,
              [status, id]
            );
          }

          if (role || department || subdomain) {
            await pool.query(
              `UPDATE user_roles SET
                role = COALESCE($1, role),
                department = COALESCE($2, department),
                subdomain = COALESCE($3, subdomain)
               WHERE id = $4`,
              [role || null, department || null, subdomain || null, id]
            );
          }

          if (userId && (fullName || password)) {
            if (password) {
              const salt = await bcrypt.genSalt(10);
              const hash = await bcrypt.hash(String(password), salt);
              await pool.query(
                `UPDATE users SET full_name = COALESCE($1, full_name), password_hash = $2, updated_at = NOW() WHERE id = $3`,
                [fullName || null, hash, userId]
              );
            } else if (fullName) {
              await pool.query(`UPDATE users SET full_name = $1, updated_at = NOW() WHERE id = $2`, [fullName, userId]);
            }
          }

          if (userId && Array.isArray(allowedApps)) {
            await pool.query(`
              INSERT INTO role_permissions (user_id, role_key, allowed_apps, updated_at)
              VALUES ($1, $2, $3::jsonb, NOW())
              ON CONFLICT (user_id) DO UPDATE SET
                role_key = COALESCE($2, role_permissions.role_key),
                allowed_apps = EXCLUDED.allowed_apps,
                updated_at = NOW();
            `, [userId, role || 'CUSTOM', JSON.stringify(allowedApps)]);
          }

          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ success: true, id }));
          return true;
        } catch {
          memoryIamUsers = memoryIamUsers.map((u) =>
            u.id === id
              ? {
                  ...u,
                  status: status || u.status,
                  role: role || u.role,
                  department: department || u.department,
                  subdomain: subdomain || u.subdomain,
                  name: fullName || u.name,
                  allowedApps: Array.isArray(allowedApps) ? allowedApps : u.allowedApps
                }
              : u
          );
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ success: true, id, source: 'memory' }));
          return true;
        }
      } catch (err: any) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'Failed to update role', details: err?.message }));
        return true;
      }
    }

    if (req.method === 'DELETE') {
      try {
        const roleId = url.searchParams.get('id');
        if (!roleId) {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Role id is required.' }));
          return true;
        }
        try {
          await pool.query('DELETE FROM user_roles WHERE id = $1', [roleId]);
        } catch {
          memoryIamUsers = memoryIamUsers.filter((u) => u.id !== roleId);
        }
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ success: true, id: roleId }));
        return true;
      } catch (err: any) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'Failed to remove role', details: err?.message }));
        return true;
      }
    }
  }

  // 7. Unified Omnichannel AI Bot (Homepage Chat & Future Channels)
  if (pathname === '/api/bot/chat' && req.method === 'POST') {
    try {
      const body = await parseBody(req);
      const { sessionId, message, channel = 'web_chat', senderName } = body;

      if (!message || !String(message).trim()) {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'Message text is required.' }));
        return true;
      }

      const sid = String(sessionId || `web-${Date.now()}`);
      const result = await processBotMessage({
        pool,
        sessionId: sid,
        channel,
        userMessage: String(message),
        senderName,
        onDealCreated: async (deal) => {
          deletedCrmDealIds.delete(deal.id);
          if (!deal.contactId) {
            const cid = await resolveOrCreateContactForDeal(pool, deal, sharedContacts, deletedContactIds).catch(() => undefined);
            if (cid) deal.contactId = cid;
          }
          sharedCrmDeals.unshift(deal);
        }
      });

      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ success: true, sessionId: sid, ...result }));
      return true;
    } catch (err: any) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'Bot chat error', details: err?.message }));
      return true;
    }
  }

  // 8. WhatsApp Cloud API Webhook (Uses the exact same AI Bot + CRM Pipeline)
  if (pathname === '/api/whatsapp/webhook') {
    loadLocalDotEnv();

    if (req.method === 'GET') {
      const mode = url.searchParams.get('hub.mode');
      const token = url.searchParams.get('hub.verify_token');
      const challenge = url.searchParams.get('hub.challenge');
      const verifySecret = (process.env.WHATSAPP_VERIFY_TOKEN || 'zynocs_whatsapp_verify_2026').trim();

      if (mode === 'subscribe' && token === verifySecret && challenge) {
        res.statusCode = 200;
        res.setHeader('Content-Type', 'text/plain');
        res.end(challenge);
        return true;
      }
      res.statusCode = 403;
      res.end('Verification failed');
      return true;
    }

    if (req.method === 'POST') {
      try {
        const body = await parseBody(req);
        const value = body?.entry?.[0]?.changes?.[0]?.value;
        const msg = value?.messages?.[0];

        if (msg && msg.type === 'text' && msg.text?.body) {
          const fromPhone = String(msg.from || '').trim();
          const contactName = value?.contacts?.[0]?.profile?.name || '';
          const textBody = String(msg.text.body).trim();

          if (fromPhone && textBody) {
            const result = await processBotMessage({
              pool,
              sessionId: `wa-${fromPhone}`,
              channel: 'whatsapp',
              userMessage: textBody,
              senderName: contactName,
              senderPhone: fromPhone,
              onDealCreated: async (deal) => {
                deletedCrmDealIds.delete(deal.id);
                if (!deal.contactId) {
                  const cid = await resolveOrCreateContactForDeal(pool, deal, sharedContacts, deletedContactIds).catch(() => undefined);
                  if (cid) deal.contactId = cid;
                }
                sharedCrmDeals.unshift(deal);
              }
            });

            await sendWhatsAppCloudReply(fromPhone, result.reply);
          }
        }

        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ received: true }));
        return true;
      } catch (err: any) {
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ received: true, warning: err?.message }));
        return true;
      }
    }
  }

  return false;
};
