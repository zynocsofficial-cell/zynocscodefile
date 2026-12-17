import type { IncomingMessage, ServerResponse } from 'http';
import pg from 'pg';
import bcrypt from 'bcryptjs';
import loginHandler from './auth/login.js';
import {
  loadLocalDotEnv,
  processBotMessage,
  sendWhatsAppCloudReply
} from './bot/engine.js';
import {
  backfillContactsForUnlinkedDeals,
  deleteContactRecord,
  ensureContactsSchema,
  listContactsRecords,
  resolveOrCreateContactForDeal,
  upsertContactRecord
} from './contactsStore.mjs';
import { handleWorkspaceRoute } from './workspaceStore.mjs';

const { Pool } = pg;

let crmPool: any = null;
let crmTableReady = false;
let iamTablesReady = false;

function getCrmPool() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) return null;
  if (!crmPool) {
    crmPool = new Pool({
      connectionString,
      ssl: connectionString.includes('localhost') ? false : { rejectUnauthorized: false },
      max: 5,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 5000,
    });
  }
  return crmPool;
}

async function ensureCrmTable(pool: any) {
  if (!pool || crmTableReady) return;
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
  crmTableReady = true;
}

async function ensureIamTables(pool: any) {
  if (!pool || iamTablesReady) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS role_permissions (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role_key VARCHAR(80) NOT NULL,
      allowed_apps JSONB NOT NULL DEFAULT '[]'::jsonb,
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);
  iamTablesReady = true;
}

const parseJsonBody = (req: IncomingMessage): Promise<any> => {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (chunk) => { data += chunk; });
    req.on('end', () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch {
        resolve({});
      }
    });
    req.on('error', () => resolve({}));
  });
};

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  // CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  const rawUrl = req.url || '/';
  const url = new URL(rawUrl, 'http://localhost');
  const pathname = url.pathname;

  // 1. Healthcheck
  if (pathname === '/api/health' || pathname === '/health') {
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({
      status: 'UP',
      uptime: process.uptime(),
      timestamp: new Date().toISOString()
    }));
    return;
  }

  // 2. Auth Login
  if (pathname.includes('/auth/login')) {
    return loginHandler(req, res);
  }

  // 3. CRM Leads (Cross-subdomain & Serverless PostgreSQL)
  if (pathname.includes('/crm/leads')) {
    const pool = getCrmPool();

    if (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH') {
      const deal = await parseJsonBody(req);
      if (!deal || !deal.id) {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'Valid deal payload required.' }));
        return;
      }

      if (pool) {
        try {
          await ensureCrmTable(pool);
          const resolvedContactId = await resolveOrCreateContactForDeal(pool, deal);
          if (resolvedContactId !== undefined) {
            deal.contactId = resolvedContactId === null ? undefined : resolvedContactId;
          }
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
        } catch (err) {
          console.error('CRM upsert DB error:', err);
        }
      }

      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ success: true, deal }));
      return;
    }

    if (req.method === 'DELETE') {
      let dealId = url.searchParams.get('id');
      if (!dealId) {
        const body = await parseJsonBody(req);
        dealId = body?.id;
      }
      if (!dealId) {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'Deal id is required.' }));
        return;
      }

      if (pool) {
        try {
          await ensureCrmTable(pool);
          await pool.query('DELETE FROM crm_deals WHERE id = $1', [dealId]);
        } catch (err) {
          console.error('CRM delete DB error:', err);
        }
      }

      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ success: true, id: dealId }));
      return;
    }

    if (req.method === 'GET') {
      let deals: any[] = [];
      if (pool) {
        try {
          await ensureCrmTable(pool);
          const dbRes = await pool.query('SELECT * FROM crm_deals ORDER BY created_at DESC');
          deals = dbRes.rows.map((r: any) => ({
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
        } catch (err) {
          console.error('CRM fetch DB error:', err);
        }
      }
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ success: true, deals }));
      return;
    }
  }

  // 3b. Master Contacts Directory (Customer Profile Hub)
  if (pathname.includes('/contacts')) {
    const pool = getCrmPool();

    if (req.method === 'GET') {
      let contacts: any[] = [];
      if (pool) {
        try {
          await backfillContactsForUnlinkedDeals(pool);
          contacts = await listContactsRecords(pool);
        } catch (err) {
          console.error('Contacts fetch DB error:', err);
        }
      }
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ success: true, contacts }));
      return;
    }

    if (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH') {
      const body = await parseJsonBody(req);
      if (Array.isArray(body?.contacts)) {
        const savedList = [];
        for (const item of body.contacts) {
          if (item && (item.name || item.company)) {
            savedList.push(await upsertContactRecord(pool, { ...item, propagate: false }));
          }
        }
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ success: true, contacts: savedList }));
        return;
      }

      if (!body || (!body.name && !body.company)) {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'Contact name or company is required.' }));
        return;
      }

      const contact = await upsertContactRecord(pool, body);
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ success: true, contact }));
      return;
    }

    if (req.method === 'DELETE') {
      let contactId = url.searchParams.get('id');
      if (!contactId) {
        const body = await parseJsonBody(req);
        contactId = body?.id;
      }
      if (!contactId) {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'Contact id is required.' }));
        return;
      }

      if (pool) {
        await deleteContactRecord(pool, contactId);
      }

      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ success: true, id: contactId }));
      return;
    }
  }

  // 3c. Contact-Linked Workspace Routes (/api/accounts, /api/documents, /api/tasks, /api/contact-assignments)
  if (
    await handleWorkspaceRoute({
      pathname,
      url,
      req,
      res,
      pool: getCrmPool(),
      parseBody: parseJsonBody,
      memoryStore: undefined
    })
  ) {
    return;
  }

  // 4. Live System Architecture & Database Introspection (Serverless)
  if (pathname.includes('/architecture') && req.method === 'GET') {
    const pool = getCrmPool();
    let dbConnected = false;
    let dbName: string | null = null;
    let pgVersion: string | null = null;
    let liveTables: Array<{
      name: string;
      rowCount: number;
      columns: Array<{ name: string; type: string }>;
    }> = [];

    if (pool) {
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
    }

    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({
      success: true,
      timestamp: new Date().toISOString(),
      runtime: {
        nodeVersion: process.version,
        platform: 'vercel-serverless',
        uptimeSeconds: Math.round(process.uptime()),
        dbConnected,
        dbName,
        pgVersion,
        dbHost: 'Cloud / Supabase PostgreSQL'
      },
      liveTables
    }));
    return;
  }

  // 5. IAM Users & Role Provisioning (/api/iam/users)
  if (pathname.includes('/iam/users')) {
    const pool = getCrmPool();
    if (!pool) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'DATABASE_URL not configured.' }));
      return;
    }

    await ensureIamTables(pool);

    if (req.method === 'GET') {
      try {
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
      } catch (err: any) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'Failed to load IAM users', details: err?.message }));
      }
      return;
    }

    if (req.method === 'POST') {
      try {
        const body = await parseJsonBody(req);
        const { email, fullName, password, role, subdomain = 'work', department = 'Engineering', allowedApps } = body;
        if (!email || !fullName || !role) {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Name, email, and role are required.' }));
          return;
        }
        const cleanEmail = String(email).toLowerCase().trim();
        const salt = await bcrypt.genSalt(10);
        const hash = await bcrypt.hash(String(password || 'Zynocs@2026!'), salt);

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

        const roleRow = roleInsert.rows[0];
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({
          success: true,
          user: {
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
          }
        }));
      } catch (err: any) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'Provisioning failed', details: err?.message }));
      }
      return;
    }

    if (req.method === 'PATCH' || req.method === 'PUT') {
      try {
        const body = await parseJsonBody(req);
        const { id, userId, status, role, department, subdomain, fullName, password, allowedApps } = body;
        if (!id) {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Role id required.' }));
          return;
        }
        if (status) {
          await pool.query(
            `UPDATE user_roles SET status = $1, revoked_at = CASE WHEN $1 = 'REVOKED' THEN NOW() ELSE NULL END WHERE id = $2`,
            [status, id]
          );
        }
        if (role || department || subdomain) {
          await pool.query(
            `UPDATE user_roles SET role = COALESCE($1, role), department = COALESCE($2, department), subdomain = COALESCE($3, subdomain) WHERE id = $4`,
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
      } catch (err: any) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'Update failed', details: err?.message }));
      }
      return;
    }

    if (req.method === 'DELETE') {
      const roleId = url.searchParams.get('id');
      if (!roleId) {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'Role id required.' }));
        return;
      }
      try {
        await pool.query('DELETE FROM user_roles WHERE id = $1', [roleId]);
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ success: true, id: roleId }));
      } catch (err: any) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'Delete failed', details: err?.message }));
      }
      return;
    }
  }

  // 6. Unified Omnichannel AI Bot (Homepage Chat & Future Channels)
  if (pathname.includes('/bot/chat') && req.method === 'POST') {
    const pool = getCrmPool();
    try {
      const body = await parseJsonBody(req);
      const { sessionId, message, channel = 'web_chat', senderName } = body;

      if (!message || !String(message).trim()) {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'Message text is required.' }));
        return;
      }

      const sid = String(sessionId || `web-${Date.now()}`);
      const result = await processBotMessage({
        pool,
        sessionId: sid,
        channel,
        userMessage: String(message),
        senderName
      });

      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ success: true, sessionId: sid, ...result }));
    } catch (err: any) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'Bot chat error', details: err?.message }));
    }
    return;
  }

  // 7. WhatsApp Cloud API Webhook (Shared AI Brain -> CRM Lead Pipeline)
  if (pathname.includes('/whatsapp/webhook')) {
    loadLocalDotEnv();
    const pool = getCrmPool();

    if (req.method === 'GET') {
      const mode = url.searchParams.get('hub.mode');
      const token = url.searchParams.get('hub.verify_token');
      const challenge = url.searchParams.get('hub.challenge');
      const verifySecret = (process.env.WHATSAPP_VERIFY_TOKEN || 'zynocs_whatsapp_verify_2026').trim();

      if (mode === 'subscribe' && token === verifySecret && challenge) {
        res.statusCode = 200;
        res.setHeader('Content-Type', 'text/plain');
        res.end(challenge);
        return;
      }
      res.statusCode = 403;
      res.end('Verification failed');
      return;
    }

    if (req.method === 'POST') {
      try {
        const body = await parseJsonBody(req);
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
              senderPhone: fromPhone
            });

            await sendWhatsAppCloudReply(fromPhone, result.reply);
          }
        }
      } catch {
        // Always return 200 to Meta webhook so it doesn't retry loop
      }
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ received: true }));
      return;
    }
  }

  // Fallback 404
  res.statusCode = 404;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify({ error: 'API endpoint not found', path: pathname }));
}
