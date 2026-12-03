import type { IncomingMessage, ServerResponse } from 'http';
import pg from 'pg';
import loginHandler from './auth/login.js';

const { Pool } = pg;

let crmPool: any = null;
let crmTableReady = false;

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
  crmTableReady = true;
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
        } catch (err) {
          console.error('CRM fetch DB error:', err);
        }
      }
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ success: true, deals }));
      return;
    }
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

  // Fallback 404
  res.statusCode = 404;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify({ error: 'API endpoint not found', path: pathname }));
}
