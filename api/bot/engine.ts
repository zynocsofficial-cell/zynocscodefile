import fs from 'fs';
import path from 'path';

export interface BotMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface ExtractedLeadData {
  name?: string;
  company?: string;
  contact?: string;
  service?: string;
  problem?: string;
  readyToForward?: boolean;
}

export interface BotSessionRecord {
  sessionId: string;
  channel: 'web_chat' | 'whatsapp' | string;
  messages: BotMessage[];
  leadData: ExtractedLeadData;
  leadForwarded: boolean;
  leadDealId?: string | null;
}

export interface ProcessBotResult {
  reply: string;
  providerUsed: 'gemini' | 'openai' | 'guided';
  leadForwarded: boolean;
  leadDealId?: string | null;
  createdDeal?: any;
  leadData: ExtractedLeadData;
}

const memoryBotSessions = new Map<string, BotSessionRecord>();
let botTableReady = false;

const RELOADABLE_ENV_PREFIXES = ['AI_', 'GEMINI_', 'OPENAI_', 'WHATSAPP_'];

/**
 * Loads `.env` values into `process.env` for local Node / Vite dev execution.
 * On local environments, refreshes AI_* / GEMINI_* / OPENAI_* / WHATSAPP_* keys
 * from `.env` so switching providers in `.env` works immediately without restart.
 */
export function loadLocalDotEnv(): void {
  try {
    if (process.env.VERCEL || process.env.RENDER) return;
    const envPath = path.resolve(process.cwd(), '.env');
    if (!fs.existsSync(envPath)) return;

    const lines = fs.readFileSync(envPath, 'utf8').split('\n');
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eqIdx = line.indexOf('=');
      if (eqIdx <= 0) continue;

      const key = line.slice(0, eqIdx).trim();
      let val = line.slice(eqIdx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }

      const isBotKey = RELOADABLE_ENV_PREFIXES.some((p) => key.startsWith(p));
      if (isBotKey || !process.env[key]) {
        process.env[key] = val;
      }
    }
  } catch {
    // Ignore .env read errors in constrained runtimes
  }
}

async function ensureBotTables(pool: any): Promise<void> {
  if (!pool || botTableReady) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS bot_sessions (
        session_id VARCHAR(120) PRIMARY KEY,
        channel VARCHAR(30) NOT NULL DEFAULT 'web_chat',
        messages JSONB NOT NULL DEFAULT '[]'::jsonb,
        lead_data JSONB NOT NULL DEFAULT '{}'::jsonb,
        lead_forwarded BOOLEAN DEFAULT FALSE,
        lead_deal_id VARCHAR(100),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);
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
    botTableReady = true;
  } catch {
    // Graceful memory fallback
  }
}

async function loadSession(pool: any, sessionId: string, channel: string): Promise<BotSessionRecord> {
  if (pool) {
    try {
      await ensureBotTables(pool);
      const res = await pool.query('SELECT * FROM bot_sessions WHERE session_id = $1', [sessionId]);
      if (res.rows.length > 0) {
        const r = res.rows[0];
        return {
          sessionId: r.session_id,
          channel: r.channel || channel,
          messages: Array.isArray(r.messages) ? r.messages : [],
          leadData: r.lead_data && typeof r.lead_data === 'object' ? r.lead_data : {},
          leadForwarded: Boolean(r.lead_forwarded),
          leadDealId: r.lead_deal_id || null
        };
      }
    } catch {
      // Fall back to memory
    }
  }

  return (
    memoryBotSessions.get(sessionId) || {
      sessionId,
      channel,
      messages: [],
      leadData: {},
      leadForwarded: false,
      leadDealId: null
    }
  );
}

async function saveSession(pool: any, session: BotSessionRecord): Promise<void> {
  const trimmedMessages = session.messages.slice(-20);
  const nextSession = { ...session, messages: trimmedMessages };
  memoryBotSessions.set(session.sessionId, nextSession);

  if (pool) {
    try {
      await ensureBotTables(pool);
      await pool.query(
        `
        INSERT INTO bot_sessions (session_id, channel, messages, lead_data, lead_forwarded, lead_deal_id, updated_at)
        VALUES ($1, $2, $3::jsonb, $4::jsonb, $5, $6, NOW())
        ON CONFLICT (session_id) DO UPDATE SET
          channel = EXCLUDED.channel,
          messages = EXCLUDED.messages,
          lead_data = EXCLUDED.lead_data,
          lead_forwarded = EXCLUDED.lead_forwarded,
          lead_deal_id = EXCLUDED.lead_deal_id,
          updated_at = NOW();
      `,
        [
          nextSession.sessionId,
          nextSession.channel,
          JSON.stringify(nextSession.messages),
          JSON.stringify(nextSession.leadData),
          nextSession.leadForwarded,
          nextSession.leadDealId || null
        ]
      );
    } catch {
      // Keep memory copy
    }
  }
}

const SYSTEM_PROMPT = `You are Zynocs AI Intake Assistant, representing Zynocs Enterprise Software Engineering (https://zynocs.com, Contact: +91-6300438109, Sales@zynocs.com).
Services: Web Architecture, Mobile Ecosystems, Cloud Infrastructure, AI & Machine Learning, Cybersecurity, Data Engineering.
SLAs: Initial principal architect response < 12 hours, 100% IP ownership, Mutual NDA available on request.

Your goal is to talk politely, concisely, and helpfully with prospective clients across Website Chat and WhatsApp:
1. Answer any technical or service questions briefly and professionally.
2. Naturally ask for any missing qualification fields so we can route them to a Principal Architect & CRM Lead:
   - Name (and Company if any)
   - Contact info (Email or Phone — note if already chatting on WhatsApp we may already have phone, ask for email if helpful)
   - Which Service / Problem or project goal they need help with
3. Once you know BOTH a real project problem/requirement AND at least their name/company or contact info, set "readyToForward": true.

ALWAYS respond ONLY with valid JSON matching this exact structure:
{
  "reply": "Your helpful, concise reply to the user (max 3 short sentences).",
  "extractedLead": {
    "name": "string or empty",
    "company": "string or empty",
    "contact": "email or phone if provided, else empty",
    "service": "Web Architecture | Mobile Ecosystems | Cloud Infrastructure | AI & Machine Learning | Cybersecurity | Data Engineering | Enterprise Scoping",
    "problem": "concise 1-line summary of their problem/project scope, or empty",
    "readyToForward": true or false
  }
}`;

function parseAiJson(rawText: string): { reply: string; extractedLead?: ExtractedLeadData } | null {
  try {
    const cleaned = rawText
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    const parsed = JSON.parse(cleaned);
    if (parsed && typeof parsed.reply === 'string') {
      return parsed;
    }
  } catch {
    const match = rawText.match(/\{[\s\S]*\}/);
    if (match) {
      try {
        const parsed = JSON.parse(match[0]);
        if (parsed && typeof parsed.reply === 'string') return parsed;
      } catch {
        // Ignore
      }
    }
  }
  return null;
}

async function callGemini(
  messages: BotMessage[],
  knownLead: ExtractedLeadData
): Promise<{ reply: string; extractedLead?: ExtractedLeadData } | null> {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;

  const model = (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  const contents = messages.map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.content }]
  }));

  const contextNote = `\nAlready collected lead context so far: ${JSON.stringify(knownLead)}`;

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey
    },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: SYSTEM_PROMPT + contextNote }]
      },
      contents,
      generationConfig: {
        temperature: 0.4,
        responseMimeType: 'application/json'
      }
    })
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Gemini HTTP ${res.status}: ${errText.slice(0, 200)}`);
  }

  const data: any = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  if (!text) return null;

  return parseAiJson(text) || { reply: text };
}

async function callOpenAI(
  messages: BotMessage[],
  knownLead: ExtractedLeadData
): Promise<{ reply: string; extractedLead?: ExtractedLeadData } | null> {
  const apiKey = (process.env.OPENAI_API_KEY || '').trim();
  if (!apiKey) return null;

  const model = (process.env.OPENAI_MODEL || 'gpt-4o-mini').trim();
  const contextNote = `\nAlready collected lead context so far: ${JSON.stringify(knownLead)}`;

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model,
      temperature: 0.4,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: SYSTEM_PROMPT + contextNote },
        ...messages.map((m) => ({ role: m.role, content: m.content }))
      ]
    })
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`OpenAI HTTP ${res.status}: ${errText.slice(0, 200)}`);
  }

  const data: any = await res.json();
  const text = data?.choices?.[0]?.message?.content || '';
  if (!text) return null;

  return parseAiJson(text) || { reply: text };
}

function runGuidedFallback(
  userMessage: string,
  knownLead: ExtractedLeadData,
  channel: string
): { reply: string; extractedLead: ExtractedLeadData } {
  const updated: ExtractedLeadData = { ...knownLead };
  const msg = userMessage.trim();

  // Extract email or phone if present
  const emailMatch = msg.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const phoneMatch = msg.match(/\+?\d[\d\s-]{7,15}\d/);
  if (emailMatch) updated.contact = emailMatch[0];
  else if (phoneMatch && !updated.contact) updated.contact = phoneMatch[0].trim();

  // Detect service keyword
  const lower = msg.toLowerCase();
  if (!updated.service) {
    if (lower.includes('ai') || lower.includes('bot') || lower.includes('ml')) {
      updated.service = 'AI & Machine Learning';
    } else if (lower.includes('mobile') || lower.includes('app') || lower.includes('ios') || lower.includes('android')) {
      updated.service = 'Mobile Ecosystems';
    } else if (lower.includes('cloud') || lower.includes('aws') || lower.includes('devops')) {
      updated.service = 'Cloud Infrastructure';
    } else if (lower.includes('security') || lower.includes('audit')) {
      updated.service = 'Cybersecurity';
    } else if (lower.includes('data')) {
      updated.service = 'Data Engineering';
    } else if (lower.includes('web') || lower.includes('site') || lower.includes('saas') || lower.includes('crm')) {
      updated.service = 'Web Architecture';
    }
  }

  // Capture problem if message has substance and isn't just a short greeting/email
  const isGreeting = /^(hi|hello|hey|good morning|good evening|hlo|yo)\b[!.? ]*$/i.test(msg);
  if (!isGreeting && msg.length >= 12 && !emailMatch && !updated.problem) {
    updated.problem = msg.slice(0, 140);
  } else if (!isGreeting && msg.length >= 15 && !updated.problem) {
    updated.problem = msg.slice(0, 140);
  }

  // If user didn't give name yet and provided a short name-like reply when asked
  if (!updated.name && !isGreeting && !emailMatch && msg.split(' ').length <= 4 && updated.problem) {
    updated.name = msg;
  }

  if (!updated.problem) {
    return {
      reply:
        "Welcome to Zynocs! I can connect you directly with our Principal Architecture team. Could you briefly tell me what software problem or project you're looking to build (Web, Mobile, Cloud, AI, or Security)?",
      extractedLead: updated
    };
  }

  if (!updated.contact && channel !== 'whatsapp') {
    return {
      reply: `Got it — we can definitely help with ${updated.service || 'your project'}. What is your name and best work email or WhatsApp number so our lead architect can reach out within 12 hours?`,
      extractedLead: updated
    };
  }

  updated.readyToForward = true;
  return {
    reply: `Thank you${updated.name ? `, ${updated.name}` : ''}! I've logged your ${updated.service || 'Architecture'} request directly into our engineering CRM pipeline. Our Principal Architect will review it and reach out within 12 hours.`,
    extractedLead: updated
  };
}

export async function processBotMessage(params: {
  pool: any;
  sessionId: string;
  channel: 'web_chat' | 'whatsapp' | string;
  userMessage: string;
  senderName?: string;
  senderPhone?: string;
  onDealCreated?: (deal: any) => void | Promise<void>;
}): Promise<ProcessBotResult> {
  loadLocalDotEnv();

  const { pool, sessionId, channel, userMessage, senderName, senderPhone, onDealCreated } = params;
  const session = await loadSession(pool, sessionId, channel);

  if (senderName && !session.leadData.name) {
    session.leadData.name = senderName;
  }
  if (senderPhone && !session.leadData.contact) {
    session.leadData.contact = senderPhone;
  }

  session.messages.push({ role: 'user', content: userMessage.trim() });

  const primaryPref = (process.env.AI_PROVIDER || 'gemini').toLowerCase().trim();
  const fallbackPref = (process.env.AI_FALLBACK_PROVIDER || (primaryPref === 'openai' ? 'gemini' : 'openai')).toLowerCase().trim();

  const order: Array<'gemini' | 'openai'> = [];
  if (primaryPref === 'openai') {
    order.push('openai');
    if (fallbackPref === 'gemini') order.push('gemini');
  } else {
    order.push('gemini');
    if (fallbackPref === 'openai') order.push('openai');
  }

  let aiResult: { reply: string; extractedLead?: ExtractedLeadData } | null = null;
  let providerUsed: 'gemini' | 'openai' | 'guided' = 'guided';

  for (const prov of order) {
    try {
      const res =
        prov === 'gemini'
          ? await callGemini(session.messages, session.leadData)
          : await callOpenAI(session.messages, session.leadData);
      if (res && res.reply) {
        aiResult = res;
        providerUsed = prov;
        break;
      }
    } catch (err) {
      console.warn(`AI provider ${prov} failed, trying fallback if configured:`, err);
    }
  }

  if (!aiResult) {
    aiResult = runGuidedFallback(userMessage, session.leadData, channel);
    providerUsed = 'guided';
  }

  // Merge extracted lead fields
  if (aiResult.extractedLead) {
    const ex = aiResult.extractedLead;
    session.leadData = {
      name: ex.name?.trim() || session.leadData.name || '',
      company: ex.company?.trim() || session.leadData.company || '',
      contact: ex.contact?.trim() || session.leadData.contact || '',
      service: ex.service?.trim() || session.leadData.service || 'Web Architecture',
      problem: ex.problem?.trim() || session.leadData.problem || '',
      readyToForward: Boolean(ex.readyToForward || session.leadData.readyToForward)
    };
  }

  session.messages.push({ role: 'assistant', content: aiResult.reply });

  let createdDeal: any = null;
  const hasMinimumLead =
    Boolean(session.leadData.readyToForward) &&
    Boolean(session.leadData.problem) &&
    Boolean(session.leadData.name || session.leadData.company || session.leadData.contact);

  if (hasMinimumLead && !session.leadForwarded) {
    const channelLabel = channel === 'whatsapp' ? 'WhatsApp AI' : 'Web AI Bot';
    const companyName =
      session.leadData.company ||
      session.leadData.name ||
      session.leadData.contact ||
      `Inbound ${channelLabel} Lead`;
    const serviceLabel = session.leadData.service || 'Enterprise Scoping';
    const problemText = (session.leadData.problem || '').slice(0, 70);
    const dealId = `bot-${Date.now()}`;

    createdDeal = {
      id: dealId,
      company: companyName,
      title: `[${channelLabel}] ${serviceLabel}: ${problemText}`,
      amount: 25.0,
      stage: 'lead',
      probability: 10,
      date: 'Today',
      assignee: 'MK',
      avatarColor: channel === 'whatsapp' ? 'bg-[#14532d] text-[#dcfce7]' : 'bg-[#155e75] text-[#cffafe]',
      assigneeColor: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/30',
      isHot: true
    };

    if (pool) {
      try {
        await ensureBotTables(pool);
        await pool.query(
          `
          INSERT INTO crm_deals (id, company, title, amount, stage, probability, date, assignee, avatar_color, assignee_color, is_hot)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
          ON CONFLICT (id) DO NOTHING;
        `,
          [
            createdDeal.id,
            createdDeal.company,
            createdDeal.title,
            createdDeal.amount,
            createdDeal.stage,
            createdDeal.probability,
            createdDeal.date,
            createdDeal.assignee,
            createdDeal.avatarColor,
            createdDeal.assigneeColor,
            true
          ]
        );
      } catch {
        // Handled by memory callback
      }
    }

    if (onDealCreated) {
      await onDealCreated(createdDeal);
    }

    session.leadForwarded = true;
    session.leadDealId = dealId;
  }

  await saveSession(pool, session);

  return {
    reply: aiResult.reply,
    providerUsed,
    leadForwarded: session.leadForwarded,
    leadDealId: session.leadDealId,
    createdDeal,
    leadData: session.leadData
  };
}

export async function sendWhatsAppCloudReply(toPhone: string, text: string): Promise<boolean> {
  loadLocalDotEnv();
  const token = (process.env.WHATSAPP_TOKEN || '').trim();
  const phoneId = (process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
  if (!token || !phoneId || !toPhone || !text) return false;

  try {
    const res = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(phoneId)}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: toPhone,
        type: 'text',
        text: { body: text }
      })
    });
    return res.ok;
  } catch (err) {
    console.warn('WhatsApp Cloud API send failed:', err);
    return false;
  }
}
