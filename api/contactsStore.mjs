/**
 * Shared Contacts Master Store & CRM Auto-Linking Helpers
 * Used by server/api.ts (Render / Vite dev), api/index.ts (Vercel), and api/bot/engine.ts.
 */

export function normalizeContactPhoneDigits(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  return digits.length > 10 ? digits.slice(-10) : digits;
}

export function normalizeContactRow(r) {
  return {
    id: r.id,
    name: r.name,
    title: r.title || 'Client Stakeholder',
    company: r.company || 'Enterprise',
    email: r.email || '',
    phone: r.phone || '',
    category: r.category || 'Client',
    starred: Boolean(r.starred),
    source: r.source || 'manual',
    notes: r.notes || '',
    createdAt: r.created_at ? new Date(r.created_at).toISOString() : undefined,
    updatedAt: r.updated_at ? new Date(r.updated_at).toISOString() : undefined
  };
}

let schemaReady = false;

export async function ensureContactsSchema(pool) {
  if (!pool || schemaReady) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS contacts (
      id VARCHAR(100) PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      title VARCHAR(255) NOT NULL DEFAULT 'Client Stakeholder',
      company VARCHAR(255) NOT NULL DEFAULT 'Enterprise',
      email VARCHAR(255) DEFAULT '',
      phone VARCHAR(80) DEFAULT '',
      category VARCHAR(80) NOT NULL DEFAULT 'Client',
      starred BOOLEAN DEFAULT FALSE,
      source VARCHAR(80) DEFAULT 'manual',
      notes TEXT DEFAULT '',
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);
  await pool.query(`ALTER TABLE crm_deals ADD COLUMN IF NOT EXISTS contact_id VARCHAR(100);`).catch(() => {});
  await pool.query(`ALTER TABLE crm_deals ADD COLUMN IF NOT EXISTS contact_name VARCHAR(255);`).catch(() => {});
  await pool.query(`ALTER TABLE crm_deals ADD COLUMN IF NOT EXISTS contact_email VARCHAR(255);`).catch(() => {});
  schemaReady = true;
}

function generateContactId() {
  return `c-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function isGenericCompany(company) {
  const clean = String(company || '').trim().toLowerCase();
  return !clean || clean === 'enterprise' || clean === 'inbound enterprise lead' || clean === 'inbound client';
}

function isPlaceholderPhone(phone) {
  const clean = String(phone || '').trim().toLowerCase();
  return !clean || clean === 'intake via web form' || clean === '+1 (555) 000-0000';
}

function findContactMatchInList(list, { contactId, email, phone, company }) {
  if (contactId) {
    const byId = list.find((c) => c.id === contactId);
    if (byId) return byId;
  }

  const normEmail = String(email || '').trim().toLowerCase();
  if (normEmail) {
    const byEmail = list.find((c) => String(c.email || '').trim().toLowerCase() === normEmail);
    if (byEmail) return byEmail;
  }

  const normDigits = normalizeContactPhoneDigits(phone);
  if (normDigits.length >= 7) {
    const byPhone = list.find((c) => {
      if (isPlaceholderPhone(c.phone)) return false;
      const cDigits = normalizeContactPhoneDigits(c.phone);
      return cDigits.length >= 7 && cDigits === normDigits;
    });
    if (byPhone) return byPhone;
  }

  const normCompany = String(company || '').trim().toLowerCase();
  if (!isGenericCompany(normCompany)) {
    const byCompany = list.find((c) => String(c.company || '').trim().toLowerCase() === normCompany);
    if (byCompany) return byCompany;
  }

  return null;
}

function propagateContactToMemoryStores(normalizedContact, extraTargets) {
  if (!extraTargets) return;
  const companyLabel =
    normalizedContact.company && normalizedContact.company !== 'Enterprise'
      ? normalizedContact.company
      : normalizedContact.name;
  const validPhone = !isPlaceholderPhone(normalizedContact.phone) ? normalizedContact.phone : '';

  if (Array.isArray(extraTargets.deals)) {
    for (let i = 0; i < extraTargets.deals.length; i++) {
      const d = extraTargets.deals[i];
      if (d && d.contactId === normalizedContact.id) {
        extraTargets.deals[i] = {
          ...d,
          company: companyLabel,
          contactName: normalizedContact.name,
          ...(normalizedContact.email ? { contactEmail: normalizedContact.email } : {}),
          ...(validPhone ? { mobileNumber: validPhone } : {})
        };
      }
    }
  }

  if (Array.isArray(extraTargets.ledger)) {
    for (let i = 0; i < extraTargets.ledger.length; i++) {
      const entry = extraTargets.ledger[i];
      if (entry && entry.contactId === normalizedContact.id) {
        extraTargets.ledger[i] = {
          ...entry,
          entity: companyLabel
        };
      }
    }
  }
}

export async function upsertContactRecord(
  pool,
  payload,
  memoryContacts = [],
  deletedContactIds = new Set(),
  extraTargets = null
) {
  const cleanContact = {
    id: String(payload.id || generateContactId()),
    name: String(payload.name || payload.company || 'Client Contact').trim() || 'Client Contact',
    title: String(payload.title || 'Client Stakeholder').trim() || 'Client Stakeholder',
    company: String(payload.company || 'Enterprise').trim() || 'Enterprise',
    email: String(payload.email || '').trim(),
    phone: String(payload.phone || '').trim(),
    category: String(payload.category || 'Client').trim() || 'Client',
    starred: Boolean(payload.starred),
    source: String(payload.source || 'manual').trim() || 'manual',
    notes: String(payload.notes || ''),
    createdAt: payload.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  deletedContactIds.delete(cleanContact.id);

  const memIdx = memoryContacts.findIndex((c) => c.id === cleanContact.id);
  if (memIdx >= 0) {
    memoryContacts[memIdx] = { ...memoryContacts[memIdx], ...cleanContact };
  } else {
    memoryContacts.unshift(cleanContact);
  }

  if (payload.propagate !== false) {
    propagateContactToMemoryStores(cleanContact, extraTargets);
  }

  if (pool) {
    try {
      await ensureContactsSchema(pool);
      const dbRes = await pool.query(
        `
        INSERT INTO contacts (id, name, title, company, email, phone, category, starred, source, notes, updated_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW())
        ON CONFLICT (id) DO UPDATE SET
          name = EXCLUDED.name,
          title = EXCLUDED.title,
          company = EXCLUDED.company,
          email = EXCLUDED.email,
          phone = EXCLUDED.phone,
          category = EXCLUDED.category,
          starred = EXCLUDED.starred,
          source = CASE WHEN contacts.source = 'manual' OR contacts.source IS NULL THEN EXCLUDED.source ELSE contacts.source END,
          notes = EXCLUDED.notes,
          updated_at = NOW()
        RETURNING *;
        `,
        [
          cleanContact.id,
          cleanContact.name,
          cleanContact.title,
          cleanContact.company,
          cleanContact.email,
          cleanContact.phone,
          cleanContact.category,
          cleanContact.starred,
          cleanContact.source,
          cleanContact.notes
        ]
      );
      if (dbRes.rows.length > 0) {
        const normalized = normalizeContactRow(dbRes.rows[0]);
        const idxAfter = memoryContacts.findIndex((c) => c.id === normalized.id);
        if (idxAfter >= 0) memoryContacts[idxAfter] = normalized;
        if (payload.propagate !== false) {
          propagateContactToMemoryStores(normalized, extraTargets);
          const companyLabel =
            normalized.company && normalized.company !== 'Enterprise'
              ? normalized.company
              : normalized.name;
          const validPhone = !isPlaceholderPhone(normalized.phone) ? normalized.phone : '';
          await pool
            .query(
              `
              UPDATE crm_deals
              SET company = $2,
                  contact_name = $3,
                  contact_email = CASE WHEN $4 <> '' THEN $4 ELSE contact_email END,
                  mobile_number = CASE WHEN $5 <> '' THEN $5 ELSE mobile_number END
              WHERE contact_id = $1;
            `,
              [normalized.id, companyLabel, normalized.name, normalized.email || '', validPhone]
            )
            .catch(() => {});
          await pool
            .query(
              `UPDATE ledger_entries SET entity = $2 WHERE contact_id = $1;`,
              [normalized.id, companyLabel]
            )
            .catch(() => {});
        }
        return normalized;
      }
    } catch (err) {
      // Fallback to in-memory
    }
  }

  return cleanContact;
}

export async function deleteContactRecord(pool, contactId, memoryContacts = [], deletedContactIds = new Set()) {
  deletedContactIds.add(contactId);
  for (let i = memoryContacts.length - 1; i >= 0; i--) {
    if (memoryContacts[i].id === contactId) {
      memoryContacts.splice(i, 1);
    }
  }

  if (pool) {
    try {
      await ensureContactsSchema(pool);
      await pool.query('DELETE FROM contacts WHERE id = $1', [contactId]);
      await pool.query('UPDATE crm_deals SET contact_id = NULL WHERE contact_id = $1', [contactId]).catch(() => {});
    } catch (err) {
      // Graceful fallback
    }
  }
}

export async function listContactsRecords(pool, memoryContacts = [], deletedContactIds = new Set()) {
  let contacts = memoryContacts.filter((c) => !deletedContactIds.has(c.id));

  if (pool) {
    try {
      await ensureContactsSchema(pool);
      const dbRes = await pool.query('SELECT * FROM contacts ORDER BY starred DESC, updated_at DESC, created_at DESC');
      const dbContacts = dbRes.rows.map(normalizeContactRow);

      const map = new Map();
      // Database rows always take priority over stale in-memory cache
      for (const c of [...dbContacts, ...contacts]) {
        if (!deletedContactIds.has(c.id) && !map.has(c.id)) {
          map.set(c.id, c);
        }
      }
      contacts = Array.from(map.values());
      memoryContacts.length = 0;
      memoryContacts.push(...contacts);
    } catch (err) {
      // Use memory fallback
    }
  }

  return contacts;
}

/**
 * Matches an existing Contact or creates a new Client Contact for an incoming/updated CRM deal.
 * Returns the resolved contactId (or undefined if contactId was explicitly cleared to null).
 */
export async function resolveOrCreateContactForDeal(pool, dealPayload, memoryContacts = [], deletedContactIds = new Set()) {
  if (!dealPayload) return undefined;

  // Allow explicit unlink if caller passes contactId: null
  if (dealPayload.contactId === null) {
    return null;
  }

  const allContacts = await listContactsRecords(pool, memoryContacts, deletedContactIds);

  const match = findContactMatchInList(allContacts, {
    contactId: dealPayload.contactId,
    email: dealPayload.contactEmail,
    phone: dealPayload.mobileNumber,
    company: dealPayload.company
  });

  if (match) {
    const incomingCompany = String(dealPayload.company || '').trim();
    const incomingContactName = String(dealPayload.contactName || '').trim();
    const shouldSyncContact = Boolean(dealPayload.syncContact);

    const needsCompany = shouldSyncContact && Boolean(incomingCompany) && incomingCompany !== match.company;
    const needsContactName = shouldSyncContact && Boolean(incomingContactName) && incomingContactName !== match.name;
    const needsPhone =
      (isPlaceholderPhone(match.phone) || shouldSyncContact) && !isPlaceholderPhone(dealPayload.mobileNumber);
    const needsEmail = !String(match.email || '').trim() && String(dealPayload.contactEmail || '').trim();

    if (needsCompany || needsContactName || needsPhone || needsEmail) {
      await upsertContactRecord(
        pool,
        {
          ...match,
          name: needsContactName ? incomingContactName : match.name,
          company: needsCompany ? incomingCompany : match.company,
          phone: needsPhone ? String(dealPayload.mobileNumber).trim() : match.phone,
          email: needsEmail ? String(dealPayload.contactEmail).trim() : match.email,
          propagate: false
        },
        memoryContacts,
        deletedContactIds
      );
    }

    return match.id;
  }

  const newName = String(dealPayload.contactName || dealPayload.company || 'Client Prospect').trim();
  const newCompany = String(dealPayload.company || 'Inbound Enterprise Lead').trim();
  const created = await upsertContactRecord(
    pool,
    {
      id: dealPayload.contactId || generateContactId(),
      name: newName,
      title: dealPayload.contactTitle || 'Client Stakeholder',
      company: newCompany,
      email: dealPayload.contactEmail || '',
      phone: dealPayload.mobileNumber || '',
      category: 'Client',
      starred: Boolean(dealPayload.isHot),
      source: dealPayload.source || 'crm_auto'
    },
    memoryContacts,
    deletedContactIds
  );

  return created.id;
}

/**
 * Links any historical crm_deals rows where contact_id IS NULL to matching/new Contacts.
 */
export async function backfillContactsForUnlinkedDeals(pool, memoryContacts = [], deletedContactIds = new Set()) {
  if (!pool) return;
  try {
    await ensureContactsSchema(pool);
    const unlinkedRes = await pool.query('SELECT * FROM crm_deals WHERE contact_id IS NULL ORDER BY created_at DESC LIMIT 100');
    if (unlinkedRes.rows.length === 0) return;

    for (const r of unlinkedRes.rows) {
      const contactId = await resolveOrCreateContactForDeal(
        pool,
        {
          company: r.company,
          mobileNumber: r.mobile_number,
          isHot: r.is_hot,
          source: 'crm_auto'
        },
        memoryContacts,
        deletedContactIds
      );
      if (contactId) {
        await pool.query('UPDATE crm_deals SET contact_id = $1 WHERE id = $2', [contactId, r.id]);
      }
    }
  } catch (err) {
    // Graceful skip if crm_deals doesn't exist yet
  }
}
