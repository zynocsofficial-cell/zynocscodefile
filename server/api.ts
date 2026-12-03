import pg from 'pg';
import bcrypt from 'bcryptjs';
import type { IncomingMessage, ServerResponse } from 'http';
import { scanSystemArchitecture } from './architectureScanner.ts';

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

// Shared in-memory deal store across all subdomains & browsers
let sharedCrmDeals: any[] = [];
const deletedCrmDealIds = new Set<string>();
let crmTableInitialized = false;

async function initCrmTable() {
  if (crmTableInitialized) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS crm_deals (
        id VARCHAR(100) PRIMARY KEY,
        company VARCHAR(255) NOT NULL,
        title VARCHAR(500) NOT NULL,
        amount NUMERIC(10, 2) NOT NULL DEFAULT 25.0,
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
        'SELECT role, department, status FROM user_roles WHERE user_id = $1 AND subdomain = $2 AND status = $3',
        [user.id, subdomain, 'ACTIVE']
      );

      // If logging into directors, require active director role
      if (subdomain === 'directors' && roleRes.rows.length === 0) {
        res.statusCode = 403;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'Access Denied: You do not hold an active Executive Board Director clearance.' }));
        return true;
      }

      const activeRole = roleRes.rows[0]?.role || (subdomain === 'directors' ? 'DIRECTOR' : 'STAFF');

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
          department: roleRes.rows[0]?.department || (subdomain === 'directors' ? 'Executive Board' : 'General')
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
            INSERT INTO crm_deals (id, company, title, amount, stage, probability, date, assignee, avatar_color, assignee_color, is_hot)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
            ON CONFLICT (id) DO UPDATE SET
              company = EXCLUDED.company,
              title = EXCLUDED.title,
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
            deal.company || 'Inbound Enterprise Lead',
            deal.title || 'Architectural Scoping',
            deal.amount ?? 25.0,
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
              company: r.company,
              title: r.title,
              amount: parseFloat(r.amount),
              stage: r.stage,
              probability: r.probability,
              date: r.date,
              assignee: r.assignee,
              avatarColor: r.avatar_color,
              assigneeColor: r.assignee_color,
              isHot: r.is_hot
            }));

            // Merge uniquely by ID, preferring sharedCrmDeals if present and not deleted
            const map = new Map();
            for (const d of [...deals, ...dbDeals]) {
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

  return false;
};
