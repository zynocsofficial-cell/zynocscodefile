-- ==============================================================================
-- ZYNOCS ENTERPRISE DATABASE SCHEMA (PostgreSQL 18)
-- Database: zynocs_enterprise
-- Port: 8800
-- ==============================================================================

-- 1. Users Master Table (Central Identity)
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(150) NOT NULL,
    phone VARCHAR(50),
    is_2fa_enabled BOOLEAN DEFAULT FALSE,
    two_factor_secret VARCHAR(255),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Multi-Subdomain Role Memberships
CREATE TABLE IF NOT EXISTS user_roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    subdomain VARCHAR(50) NOT NULL, -- 'directors', 'work', 'client', 'sponsors', 'ads', 'main'
    role VARCHAR(50) NOT NULL,      -- 'DIRECTOR', 'CHAIRPERSON', 'CEO', 'ENGINEER', 'PM', 'CLIENT', 'SPONSOR', 'ADOPS'
    department VARCHAR(100),        -- 'Executive Board', 'Architecture', 'AdOps', 'Client'
    status VARCHAR(20) DEFAULT 'ACTIVE', -- 'ACTIVE', 'REVOKED', 'SUSPENDED'
    assigned_at TIMESTAMPTZ DEFAULT NOW(),
    revoked_at TIMESTAMPTZ,
    UNIQUE(user_id, subdomain, role)
);

-- 3. Contact Inquiries Table (zynocs.com/contact)
CREATE TABLE IF NOT EXISTS contact_inquiries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reference_id VARCHAR(50) UNIQUE NOT NULL,
    name VARCHAR(150) NOT NULL,
    email VARCHAR(255) NOT NULL,
    company VARCHAR(150),
    service_domain VARCHAR(100) NOT NULL,
    budget_scope VARCHAR(50) NOT NULL,
    timeline VARCHAR(50) NOT NULL,
    message TEXT NOT NULL,
    nda_requested BOOLEAN DEFAULT TRUE,
    status VARCHAR(30) DEFAULT 'TRIAGE_QUEUED',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Enterprise Client Projects (client.zynocs.com)
CREATE TABLE IF NOT EXISTS client_projects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    contract_id VARCHAR(50) UNIQUE NOT NULL,
    client_user_id UUID REFERENCES users(id),
    project_name VARCHAR(200) NOT NULL,
    status VARCHAR(50) DEFAULT 'IN_PROGRESS',
    staging_url VARCHAR(255),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. Sponsor Campaigns (sponsors.zynocs.com)
CREATE TABLE IF NOT EXISTS sponsor_campaigns (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sponsor_user_id UUID REFERENCES users(id),
    campaign_name VARCHAR(200) NOT NULL,
    budget_usd NUMERIC(10, 2) NOT NULL,
    impressions INT DEFAULT 0,
    clicks INT DEFAULT 0,
    status VARCHAR(30) DEFAULT 'ACTIVE',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 6. Master Contacts Directory (Central Customer Hub)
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

-- 7. CRM Client Deal Pipeline (directors.zynocs.com & Contact Intake)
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
    is_hot BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 7. Position & Per-User App Permissions Matrix
CREATE TABLE IF NOT EXISTS role_permissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role_key VARCHAR(80) NOT NULL,
    allowed_apps JSONB NOT NULL DEFAULT '[]'::jsonb,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 10. Unified Omnichannel AI Bot Sessions (Homepage Chatbot + WhatsApp Cloud API)
CREATE TABLE IF NOT EXISTS bot_sessions (
    session_id VARCHAR(120) PRIMARY KEY,
    channel VARCHAR(30) NOT NULL DEFAULT 'web_chat',
    messages JSONB NOT NULL DEFAULT '[]'::jsonb,
    lead_data JSONB NOT NULL DEFAULT '{}'::jsonb,
    lead_forwarded BOOLEAN DEFAULT FALSE,
    lead_deal_id VARCHAR(100),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 11. Corporate Accounts & Treasury Ledger (Connected to contacts.id)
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

-- 12. Corporate Documents & Legal Vault (Connected to contacts.id)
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

-- 13. Delivery Tasks Kanban (Connected to contacts.id)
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

-- 14. Team Member Assignments per Contact (Connected to contacts.id & users)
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

-- ==============================================================================
-- INITIAL FOUNDER & SEED DATA
-- ==============================================================================

INSERT INTO users (id, email, password_hash, full_name, is_2fa_enabled)
VALUES 
    ('11111111-1111-1111-1111-111111111111', 'mohammedkhaja@zynocs.com', '$2b$10$9XJSAMgLuyIj.iNDJV16S.DOmWWSA0qhZ02IJYUuF7i0/L1P0Jn9q', 'Mohammed Khaja Moinuddin', TRUE)
ON CONFLICT (email) DO UPDATE 
SET password_hash = EXCLUDED.password_hash, full_name = EXCLUDED.full_name;

-- Assign Full Enterprise Subdomain Permissions
INSERT INTO user_roles (user_id, subdomain, role, department, status)
VALUES 
    ('11111111-1111-1111-1111-111111111111', 'directors', 'CHAIRPERSON_FOUNDER', 'Executive Board', 'ACTIVE'),
    ('11111111-1111-1111-1111-111111111111', 'work', 'DIRECTOR', 'Executive Board', 'ACTIVE'),
    ('11111111-1111-1111-1111-111111111111', 'main', 'SUPER_ADMIN', 'Central Identity', 'ACTIVE'),
    ('11111111-1111-1111-1111-111111111111', 'client', 'CLIENT_ENTERPRISE_EXECUTIVE', 'Executive Board', 'ACTIVE'),
    ('11111111-1111-1111-1111-111111111111', 'sponsors', 'SPONSOR_DIRECTOR', 'Executive Board', 'ACTIVE'),
    ('11111111-1111-1111-1111-111111111111', 'ads', 'ADOPS_OPERATOR', 'Executive Board', 'ACTIVE')
ON CONFLICT (user_id, subdomain, role) DO UPDATE SET status = 'ACTIVE';
