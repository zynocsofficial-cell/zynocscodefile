import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  Shield,
  Key,
  UserCheck,
  UserX,
  Search,
  Activity,
  Plus,
  Edit3,
  Trash2,
  X,
  Check,
  RefreshCw,
  Lock,
  Sparkles,
  Copy,
  Layers,
  Users,
  ChevronDown
} from 'lucide-react';
import { SpotlightCard } from '@/components/ui/SpotlightCard';
import { auditLogService } from '@/services/auditLogService';
import {
  ALL_WORKSPACE_APPS,
  POSITION_CATALOG,
  WorkspaceAppId,
  getPositionPreset,
  isMasterRootRole
} from '@/services/rolePermissions';
import { SubdomainId } from '@/types';

export interface IamUserRoleRecord {
  id: string;
  userId?: string;
  name: string;
  email: string;
  role: string;
  subdomain: string;
  department: string;
  is2fa: boolean;
  status: 'ACTIVE' | 'REVOKED';
  allowedApps?: WorkspaceAppId[] | null;
  assignedAt?: string;
}

const SUBDOMAIN_OPTIONS: Array<{ id: SubdomainId; label: string }> = [
  { id: 'directors', label: 'directors.zynocs.com (Executive)' },
  { id: 'work', label: 'work.zynocs.com (Staff & Engineering)' },
  { id: 'client', label: 'client.zynocs.com (Client Portal)' },
  { id: 'ads', label: 'ads.zynocs.com (Ad Operations)' },
  { id: 'sponsors', label: 'sponsors.zynocs.com (Partners)' },
  { id: 'main', label: 'main / Central Identity' }
];

export const AccessControlApp: React.FC = () => {
  const [userRoles, setUserRoles] = useState<IamUserRoleRecord[]>([]);
  const [dataSource, setDataSource] = useState<'postgres' | 'memory' | 'loading'>('loading');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterPortal, setFilterPortal] = useState<'all' | 'directors' | 'work' | 'external' | 'revoked'>('all');
  const [expandedEmails, setExpandedEmails] = useState<Record<string, boolean>>({});
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Modal State (Provision New User OR Edit Existing User)
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<IamUserRoleRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  // Form fields
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [selectedPresetKey, setSelectedPresetKey] = useState('FRONTEND_DEVELOPER');
  const [roleKey, setRoleKey] = useState('FRONTEND_DEVELOPER');
  const [subdomain, setSubdomain] = useState<SubdomainId>('work');
  const [department, setDepartment] = useState('Frontend Engineering');
  const [allowedApps, setAllowedApps] = useState<WorkspaceAppId[]>(
    getPositionPreset('FRONTEND_DEVELOPER').allowedApps
  );
  const [copiedCreds, setCopiedCreds] = useState(false);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  const loadIamUsers = async () => {
    setDataSource('loading');
    try {
      const res = await fetch('/api/iam/users');
      if (res.ok) {
        const data = await res.json();
        if (data?.success && Array.isArray(data.users)) {
          setUserRoles(data.users);
          setDataSource(data.source === 'postgres' ? 'postgres' : 'memory');
          return;
        }
      }
    } catch {
      // Fallback gracefully
    }
    setDataSource('memory');
  };

  useEffect(() => {
    void loadIamUsers();
  }, []);

  const applyPositionPreset = (key: string) => {
    setSelectedPresetKey(key);
    const preset = getPositionPreset(key);
    setRoleKey(preset.roleKey);
    setSubdomain(preset.subdomain);
    setDepartment(preset.department);
    setAllowedApps([...preset.allowedApps]);
  };

  const generateStrongPassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$';
    let pass = 'Zyn!';
    for (let i = 0; i < 8; i++) {
      pass += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setPassword(pass);
  };

  const openProvisionModal = () => {
    setEditingRecord(null);
    setFullName('');
    setEmail('');
    setPassword('');
    setFormError('');
    setCopiedCreds(false);
    applyPositionPreset('FRONTEND_DEVELOPER');
    setModalOpen(true);
  };

  const openEditModal = (rec: IamUserRoleRecord) => {
    setEditingRecord(rec);
    setFullName(rec.name);
    setEmail(rec.email);
    setPassword('');
    setFormError('');
    setCopiedCreds(false);
    const preset = getPositionPreset(rec.role);
    setSelectedPresetKey(preset.roleKey);
    setRoleKey(rec.role);
    setSubdomain((rec.subdomain.replace('.zynocs.com', '') as SubdomainId) || 'work');
    setDepartment(rec.department || preset.department);
    setAllowedApps(
      Array.isArray(rec.allowedApps) && rec.allowedApps.length > 0
        ? rec.allowedApps
        : [...preset.allowedApps]
    );
    setModalOpen(true);
  };

  const toggleAllowedApp = (appId: WorkspaceAppId) => {
    setAllowedApps((prev) =>
      prev.includes(appId) ? prev.filter((a) => a !== appId) : [...prev, appId]
    );
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!fullName.trim() || !email.trim() || !roleKey.trim()) {
      setFormError('Full name, corporate email, and role key are required.');
      return;
    }
    if (!editingRecord && (!password.trim() || password.trim().length < 6)) {
      setFormError('Initial password must be at least 6 characters.');
      return;
    }

    setSaving(true);
    try {
      if (editingRecord) {
        const res = await fetch('/api/iam/users', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: editingRecord.id,
            userId: editingRecord.userId,
            fullName: fullName.trim(),
            password: password.trim() || undefined,
            role: roleKey.trim().toUpperCase(),
            department: department.trim(),
            subdomain,
            allowedApps
          })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setFormError(data.error || 'Failed to update role assignment.');
          return;
        }
        auditLogService.logAction({
          actor: {
            name: 'Zynocs IAM Admin',
            email: 'mohammedkhaja@zynocs.com',
            role: 'CHAIRPERSON_FOUNDER',
            department: 'Executive Board',
            avatarInitials: 'KM'
          },
          category: 'ACCESS_IAM',
          action: 'ROLE_PERMISSIONS_UPDATED',
          entity: `${fullName.trim()} (${email.trim()})`,
          summary: `Updated position to '${roleKey.trim().toUpperCase()}' on ${subdomain}.zynocs.com (${allowedApps.length} apps permitted)`,
          node: 'directors.zynocs.com',
          severity: 'INFO'
        });
        showToast(`Updated access & permissions for ${fullName.trim()}`);
      } else {
        const res = await fetch('/api/iam/users', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fullName: fullName.trim(),
            email: email.trim().toLowerCase(),
            password: password.trim(),
            role: roleKey.trim().toUpperCase(),
            department: department.trim(),
            subdomain,
            allowedApps
          })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setFormError(data.error || 'Failed to create team member login.');
          return;
        }
        auditLogService.logAction({
          actor: {
            name: 'Zynocs IAM Admin',
            email: 'mohammedkhaja@zynocs.com',
            role: 'CHAIRPERSON_FOUNDER',
            department: 'Executive Board',
            avatarInitials: 'KM'
          },
          category: 'ACCESS_IAM',
          action: 'USER_PROVISIONED',
          entity: `${fullName.trim()} (${email.trim()})`,
          summary: `Provisioned '${roleKey.trim().toUpperCase()}' login for ${fullName.trim()} on ${subdomain}.zynocs.com`,
          node: 'directors.zynocs.com',
          severity: 'SUCCESS'
        });
        showToast(`Provisioned ${roleKey.trim().toUpperCase()} account for ${fullName.trim()}`);
      }

      setModalOpen(false);
      await loadIamUsers();
    } catch (err: any) {
      setFormError(err?.message || 'Network error while saving IAM record.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleRevoke = async (rec: IamUserRoleRecord) => {
    const nextStatus = rec.status === 'ACTIVE' ? 'REVOKED' : 'ACTIVE';
    setUserRoles((prev) =>
      prev.map((u) => (u.id === rec.id ? { ...u, status: nextStatus } : u))
    );

    try {
      await fetch('/api/iam/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: rec.id, status: nextStatus })
      });
      auditLogService.logAction({
        actor: {
          name: 'Zynocs IAM Admin',
          email: 'mohammedkhaja@zynocs.com',
          role: 'CHAIRPERSON_FOUNDER',
          department: 'Executive Board',
          avatarInitials: 'KM'
        },
        category: 'ACCESS_IAM',
        action: nextStatus === 'REVOKED' ? 'ACCESS_REVOKED' : 'ACCESS_RESTORED',
        entity: `${rec.name} (${rec.role})`,
        summary: `${nextStatus === 'REVOKED' ? 'Revoked' : 'Restored'} ${rec.subdomain} access for ${rec.email}`,
        node: 'directors.zynocs.com',
        severity: nextStatus === 'REVOKED' ? 'WARNING' : 'SUCCESS'
      });
      showToast(
        nextStatus === 'REVOKED'
          ? `Access revoked in DB for ${rec.name}`
          : `Access restored in DB for ${rec.name}`
      );
    } catch {
      showToast(`Status updated locally for ${rec.name}`);
    }
  };

  const handleDeleteRole = async (rec: IamUserRoleRecord) => {
    if (isMasterRootRole(rec.role) && rec.email.includes('zynocs.com')) {
      showToast('Founder root clearances cannot be deleted from the UI.');
      return;
    }
    if (!window.confirm(`Remove ${rec.role} clearance for ${rec.name} (${rec.subdomain})?`)) {
      return;
    }
    setUserRoles((prev) => prev.filter((u) => u.id !== rec.id));
    try {
      await fetch(`/api/iam/users?id=${encodeURIComponent(rec.id)}`, {
        method: 'DELETE'
      });
      showToast(`Removed ${rec.role} assignment for ${rec.name}`);
    } catch {
      // Ignore
    }
  };

  const filtered = useMemo(() => {
    return userRoles.filter((u) => {
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q) ||
        u.department.toLowerCase().includes(q) ||
        u.subdomain.toLowerCase().includes(q);

      if (!matchesSearch) return false;
      if (filterPortal === 'revoked') return u.status === 'REVOKED';
      if (filterPortal === 'directors') return u.subdomain.startsWith('directors');
      if (filterPortal === 'work') return u.subdomain.startsWith('work');
      if (filterPortal === 'external') {
        return ['client', 'ads', 'sponsors'].some((s) => u.subdomain.startsWith(s));
      }
      return true;
    });
  }, [userRoles, searchQuery, filterPortal]);

  // Group clearances by person (email) so each person gets 1 clean unified card
  const groupedUsers = useMemo(() => {
    const PRIORITY: Record<string, number> = { directors: 0, main: 1, work: 2, client: 3, sponsors: 4, ads: 5 };
    const map = new Map<string, IamUserRoleRecord[]>();

    for (const rec of filtered) {
      const key = rec.email.toLowerCase();
      const list = map.get(key) || [];
      list.push(rec);
      map.set(key, list);
    }

    return Array.from(map.entries()).map(([emailKey, roles]) => {
      const sortedRoles = [...roles].sort((a, b) => {
        const subA = a.subdomain.replace('.zynocs.com', '');
        const subB = b.subdomain.replace('.zynocs.com', '');
        return (PRIORITY[subA] ?? 9) - (PRIORITY[subB] ?? 9);
      });
      const primary = sortedRoles[0];
      const activeCount = sortedRoles.filter((r) => r.status === 'ACTIVE').length;
      return {
        emailKey,
        primary,
        roles: sortedRoles,
        activeCount,
        allRevoked: activeCount === 0
      };
    });
  }, [filtered]);

  const handleToggleRevokeAll = async (roles: IamUserRoleRecord[], personName: string, shouldRevoke: boolean) => {
    const nextStatus = shouldRevoke ? 'REVOKED' : 'ACTIVE';
    const ids = new Set(roles.map((r) => r.id));

    setUserRoles((prev) =>
      prev.map((u) => (ids.has(u.id) ? { ...u, status: nextStatus } : u))
    );

    try {
      await Promise.all(
        roles.map((r) =>
          fetch('/api/iam/users', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: r.id, status: nextStatus })
          })
        )
      );
      showToast(
        shouldRevoke
          ? `Revoked all ${roles.length} clearances for ${personName}`
          : `Restored all ${roles.length} clearances for ${personName}`
      );
    } catch {
      showToast(`Updated clearances for ${personName}`);
    }
  };

  const uniqueActiveUsers = new Set(userRoles.filter((u) => u.status === 'ACTIVE').map((u) => u.email)).size;
  const uniquePositions = new Set(userRoles.map((u) => u.role)).size;
  const revokedCount = userRoles.filter((u) => u.status === 'REVOKED').length;

  return (
    <div className="space-y-6 animate-fade-in-up">
      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed top-6 right-6 z-50 bg-slate-900 border border-cyan-500/40 text-cyan-300 text-xs px-4 py-3 rounded-xl shadow-2xl flex items-center gap-2 font-mono">
          <Activity className="w-4 h-4 text-cyan-400" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between pb-4 border-b border-slate-800 gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="p-1.5 rounded-lg bg-cyan-950/60 border border-cyan-500/30 text-cyan-400">
              <Key className="w-4 h-4" />
            </span>
            <h3 className="text-lg sm:text-xl font-bold text-white tracking-tight">
              Unified Organization IAM & Position Control
            </h3>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold border ${
                dataSource === 'postgres'
                  ? 'bg-emerald-950/60 border-emerald-500/30 text-emerald-400'
                  : 'bg-amber-950/60 border-amber-500/30 text-amber-300'
              }`}
            >
              {dataSource === 'postgres' ? 'PostgreSQL Live Synced' : dataSource === 'loading' ? 'Syncing...' : 'Local Memory Mode'}
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Provision CEO, CFO, Project Manager, UI/UX, Frontend & Backend developer logins, customize per-app permissions, or revoke access instantly.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            onClick={loadIamUsers}
            className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 text-xs font-mono flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${dataSource === 'loading' ? 'animate-spin' : ''}`} />
            <span>Refresh DB</span>
          </button>

          <button
            onClick={openProvisionModal}
            className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow-lg shadow-cyan-500/20 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Provision Position / User</span>
          </button>
        </div>
      </div>

      {/* IAM Security Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <SpotlightCard className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800">
          <span className="text-xs text-slate-400 block font-mono">Active Team Accounts</span>
          <span className="text-2xl font-bold text-white font-mono mt-1 block">{uniqueActiveUsers} Users</span>
          <span className="text-[11px] text-emerald-400 mt-1 block font-mono">{userRoles.length} Role Clearances</span>
        </SpotlightCard>
        <SpotlightCard className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800">
          <span className="text-xs text-slate-400 block font-mono">Active Positions</span>
          <span className="text-2xl font-bold text-cyan-400 font-mono mt-1 block">{uniquePositions} Roles</span>
          <span className="text-[11px] text-slate-400 mt-1 block font-mono">{POSITION_CATALOG.length} Position Templates</span>
        </SpotlightCard>
        <SpotlightCard className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800">
          <span className="text-xs text-slate-400 block font-mono">Revoked Clearances</span>
          <span className="text-2xl font-bold text-rose-400 font-mono mt-1 block">{revokedCount} Suspended</span>
          <span className="text-[11px] text-slate-400 mt-1 block font-mono">Blocked at Login Gate</span>
        </SpotlightCard>
        <SpotlightCard className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800">
          <span className="text-xs text-slate-400 block font-mono">RBAC Enforcement</span>
          <span className="text-2xl font-bold text-emerald-400 font-mono mt-1 block">Strict</span>
          <span className="text-[11px] text-slate-400 mt-1 block font-mono">Bcrypt + `user_roles`</span>
        </SpotlightCard>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative w-full md:max-w-md">
          <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by name, email, role (CFO, UI/UX, PM), or subdomain..."
            className="w-full bg-slate-950/80 border border-slate-800 rounded-xl pl-10 pr-4 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500 font-mono"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {[
            { id: 'all', label: 'All' },
            { id: 'directors', label: 'Executive (Directors)' },
            { id: 'work', label: 'Team (Work)' },
            { id: 'external', label: 'Clients & Partners' },
            { id: 'revoked', label: `Revoked (${revokedCount})` }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilterPortal(tab.id as any)}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-mono font-semibold border whitespace-nowrap transition-all cursor-pointer ${
                filterPortal === tab.id
                  ? 'bg-cyan-500/20 border-cyan-500/40 text-cyan-300'
                  : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* User & Position Clearance List (Grouped 1 Card Per Person) */}
      <div className="space-y-3">
        {groupedUsers.length === 0 ? (
          <div className="p-8 rounded-2xl border border-dashed border-slate-800 text-center space-y-2">
            <Users className="w-8 h-8 text-slate-600 mx-auto" />
            <p className="text-sm font-bold text-slate-300">No matching IAM role clearances</p>
            <p className="text-xs text-slate-500 font-mono">
              Click "Provision Position / User" above to create logins for your CEO, CFO, PM, UI/UX, or engineering staff.
            </p>
          </div>
        ) : (
          groupedUsers.map((group) => {
            const { primary, roles, activeCount, allRevoked, emailKey } = group;
            const primaryPreset = getPositionPreset(primary.role);
            const appCount = isMasterRootRole(primary.role)
              ? ALL_WORKSPACE_APPS.length
              : Array.isArray(primary.allowedApps) && primary.allowedApps.length > 0
              ? primary.allowedApps.length
              : primaryPreset.allowedApps.length;
            const isExpanded = Boolean(expandedEmails[emailKey]);
            const hasMultipleRoles = roles.length > 1;

            return (
              <div
                key={emailKey}
                className={`p-4 sm:p-5 rounded-2xl border transition-all space-y-3.5 ${
                  allRevoked
                    ? 'bg-red-950/20 border-red-500/30'
                    : 'bg-slate-900/70 border-slate-800 hover:border-slate-700'
                }`}
              >
                {/* Top Person Summary Row */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`text-sm sm:text-base font-bold ${allRevoked ? 'line-through text-red-300' : 'text-white'}`}>
                        {primary.name}
                      </span>
                      <span className="text-xs text-slate-400 font-mono">• {primary.email}</span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-slate-800 text-slate-300">
                        {primary.department}
                      </span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-cyan-950/60 border border-cyan-500/30 text-cyan-300">
                        {appCount} Apps Permitted
                      </span>
                    </div>

                    <p className="text-xs text-slate-400 font-mono">
                      Primary Position: <strong className="text-white">{primary.role}</strong> ({primaryPreset.label}) •{' '}
                      <span className="text-cyan-300">
                        {roles.length === 1
                          ? primary.subdomain.includes('.zynocs.com')
                            ? primary.subdomain
                            : `${primary.subdomain}.zynocs.com`
                          : `${activeCount}/${roles.length} Portals Active`}
                      </span>
                    </p>
                  </div>

                  {/* Card Actions */}
                  <div className="flex items-center gap-2 flex-wrap shrink-0">
                    <span
                      className={`px-2.5 py-1 rounded-full text-[10px] font-mono font-bold border ${
                        allRevoked
                          ? 'bg-red-950/60 text-red-400 border-red-500/40'
                          : activeCount < roles.length
                          ? 'bg-amber-950/60 text-amber-300 border-amber-500/40'
                          : 'bg-emerald-950/60 text-emerald-400 border-emerald-500/30'
                      }`}
                    >
                      {allRevoked ? 'REVOKED' : activeCount < roles.length ? 'PARTIAL ACTIVE' : 'ACTIVE'}
                    </span>

                    <button
                      onClick={() => openEditModal(primary)}
                      className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-cyan-400" />
                      <span>Edit Role & Apps</span>
                    </button>

                    {hasMultipleRoles ? (
                      <button
                        onClick={() =>
                          setExpandedEmails((prev) => ({ ...prev, [emailKey]: !prev[emailKey] }))
                        }
                        className="px-3 py-1.5 rounded-xl bg-cyan-950/50 hover:bg-cyan-950/80 text-cyan-300 border border-cyan-500/30 text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
                      >
                        <span>Manage Portals ({roles.length})</span>
                        <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
                      </button>
                    ) : (
                      <>
                        <button
                          onClick={() => handleToggleRevoke(primary)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
                            allRevoked
                              ? 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                              : 'bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30'
                          }`}
                        >
                          {allRevoked ? <UserCheck className="w-3.5 h-3.5" /> : <UserX className="w-3.5 h-3.5" />}
                          <span>{allRevoked ? 'Restore' : 'Revoke'}</span>
                        </button>

                        {!(isMasterRootRole(primary.role) && primary.email.includes('zynocs.com')) && (
                          <button
                            onClick={() => handleDeleteRole(primary)}
                            title="Delete role clearance"
                            className="p-1.5 rounded-xl bg-slate-900 hover:bg-red-950/50 text-slate-500 hover:text-red-400 border border-slate-800 hover:border-red-500/30 transition-all cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {/* Compact Portal Badges Row when person holds multiple portal clearances */}
                {hasMultipleRoles && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-800/70">
                    {roles.map((r) => {
                      const portalName = r.subdomain.includes('.zynocs.com')
                        ? r.subdomain
                        : `${r.subdomain}.zynocs.com`;
                      const revoked = r.status === 'REVOKED';
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => openEditModal(r)}
                          title={`Click to edit ${portalName} (${r.role})`}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-mono border transition-all cursor-pointer ${
                            revoked
                              ? 'bg-red-950/30 border-red-500/30 text-red-300 line-through'
                              : 'bg-slate-950/80 border-slate-800 hover:border-cyan-500/40 text-slate-300 hover:text-white'
                          }`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${revoked ? 'bg-red-400' : 'bg-emerald-400'}`} />
                          <span className="font-semibold text-cyan-300">{portalName}</span>
                          <span className="text-slate-500">({r.role})</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Expanded Per-Portal Management List (only when clicked) */}
                {hasMultipleRoles && isExpanded && (
                  <div className="pt-2 space-y-2 animate-fade-in">
                    <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 pb-1">
                      <span>Individual Portal Clearances for {primary.name}</span>
                      <button
                        type="button"
                        onClick={() => handleToggleRevokeAll(roles, primary.name, !allRevoked)}
                        className={`px-2.5 py-1 rounded-lg font-bold border cursor-pointer ${
                          allRevoked
                            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                            : 'bg-red-500/10 border-red-500/30 text-red-400'
                        }`}
                      >
                        {allRevoked ? 'Restore All Portals' : 'Revoke All Portals'}
                      </button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {roles.map((r) => {
                        const revoked = r.status === 'REVOKED';
                        const preset = getPositionPreset(r.role);
                        const portalUrl = r.subdomain.includes('.zynocs.com')
                          ? r.subdomain
                          : `${r.subdomain}.zynocs.com`;
                        return (
                          <div
                            key={r.id}
                            className={`p-3 rounded-xl border flex items-center justify-between gap-2 text-xs font-mono ${
                              revoked ? 'bg-red-950/20 border-red-500/30' : 'bg-slate-950/70 border-slate-800'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-cyan-300 font-bold truncate">{portalUrl}</div>
                              <div className="text-[11px] text-slate-400 truncate">
                                {r.role} • {preset.label}
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                onClick={() => openEditModal(r)}
                                className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] cursor-pointer"
                              >
                                Edit
                              </button>
                              <button
                                onClick={() => handleToggleRevoke(r)}
                                className={`px-2 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                                  revoked
                                    ? 'bg-emerald-500/15 text-emerald-400'
                                    : 'bg-red-500/15 text-red-400'
                                }`}
                              >
                                {revoked ? 'Restore' : 'Revoke'}
                              </button>
                              {!(isMasterRootRole(r.role) && r.email.includes('zynocs.com')) && (
                                <button
                                  onClick={() => handleDeleteRole(r)}
                                  className="p-1 rounded-lg text-slate-500 hover:text-red-400 cursor-pointer"
                                  title="Delete portal assignment"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Provision / Edit Position & App Permissions Modal (Rendered in document.body Portal for full-screen fit) */}
      {modalOpen && typeof document !== 'undefined' && createPortal(
        <div
          onClick={() => setModalOpen(false)}
          className="fixed inset-0 z-[9999] bg-slate-950/85 backdrop-blur-md flex items-end sm:items-center justify-center p-2 sm:p-6 animate-fade-in"
        >
          <form
            onSubmit={handleSaveUser}
            onClick={(e) => e.stopPropagation()}
            className="rounded-2xl sm:rounded-3xl bg-[#090f1a] border border-[#1f2d40] shadow-2xl max-w-3xl w-full max-h-[92dvh] sm:max-h-[88dvh] flex flex-col overflow-hidden relative"
          >
            {/* Sticky Modal Header */}
            <div className="shrink-0 px-4 sm:px-6 py-4 border-b border-slate-800 bg-[#090f1a] flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400 shrink-0">
                  <Shield className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-sm sm:text-base font-bold text-white truncate">
                    {editingRecord ? `Edit Position & Permissions: ${editingRecord.name}` : 'Provision New Team Position Login'}
                  </h4>
                  <p className="text-[11px] sm:text-xs text-slate-400">
                    Assign role, portal subdomain, credentials, and allowed applications in one place.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5 space-y-5">
              {formError && (
                <div className="p-3 rounded-xl bg-red-950/50 border border-red-500/40 text-red-300 text-xs font-mono">
                  {formError}
                </div>
              )}

              {/* Step 1: Position Preset Picker */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-cyan-300 uppercase tracking-wider font-mono">
                  1. Choose Organizational Position Preset
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-40 sm:max-h-48 overflow-y-auto pr-1">
                  {POSITION_CATALOG.map((preset) => {
                    const selected = selectedPresetKey === preset.roleKey;
                    return (
                      <button
                        key={preset.roleKey}
                        type="button"
                        onClick={() => applyPositionPreset(preset.roleKey)}
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                          selected
                            ? 'bg-cyan-500/15 border-cyan-500 text-white shadow-sm'
                            : 'bg-[#0d1626] border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <div className="text-xs font-bold truncate">{preset.label}</div>
                        <div className="text-[10px] font-mono text-slate-400 truncate mt-0.5">
                          {preset.subdomain}.zynocs.com • {preset.allowedApps.length} apps
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 2: Identity & Credentials */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Riya Patel"
                    className="w-full bg-[#0c1524] border border-slate-800 rounded-xl px-3.5 py-2.5 sm:py-2 text-sm sm:text-xs text-white focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Corporate Email *</label>
                  <input
                    type="email"
                    required
                    disabled={Boolean(editingRecord)}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="riya@zynocs.com"
                    className="w-full bg-[#0c1524] border border-slate-800 rounded-xl px-3.5 py-2.5 sm:py-2 text-sm sm:text-xs text-white focus:outline-none focus:border-cyan-500 disabled:opacity-60"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    {editingRecord ? 'Reset Password (optional)' : 'Initial Password *'}
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      required={!editingRecord}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={editingRecord ? 'Leave blank to keep existing' : 'Min 6 chars'}
                      className="w-full bg-[#0c1524] border border-slate-800 rounded-xl px-3.5 py-2.5 sm:py-2 text-sm sm:text-xs text-white font-mono focus:outline-none focus:border-cyan-500"
                    />
                    <button
                      type="button"
                      onClick={generateStrongPassword}
                      className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-300 text-xs font-mono shrink-0 cursor-pointer"
                      title="Generate strong password"
                    >
                      Gen
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Target Subdomain Portal *</label>
                  <select
                    value={subdomain}
                    onChange={(e) => setSubdomain(e.target.value as SubdomainId)}
                    className="w-full bg-[#0c1524] border border-slate-800 rounded-xl px-3.5 py-2.5 sm:py-2 text-sm sm:text-xs text-white focus:outline-none focus:border-cyan-500"
                  >
                    {SUBDOMAIN_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Role Identifier Key *</label>
                  <input
                    type="text"
                    required
                    value={roleKey}
                    onChange={(e) => setRoleKey(e.target.value.toUpperCase())}
                    placeholder="FRONTEND_DEVELOPER"
                    className="w-full bg-[#0c1524] border border-slate-800 rounded-xl px-3.5 py-2.5 sm:py-2 text-sm sm:text-xs text-white font-mono focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Department</label>
                  <input
                    type="text"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    placeholder="Frontend Engineering"
                    className="w-full bg-[#0c1524] border border-slate-800 rounded-xl px-3.5 py-2.5 sm:py-2 text-sm sm:text-xs text-white focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              {/* Step 3: Per-App Permission Checkboxes */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label className="text-xs font-bold text-cyan-300 uppercase tracking-wider font-mono flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5" />
                    <span>2. Permitted Workspace Applications ({allowedApps.length})</span>
                  </label>
                  <div className="flex items-center gap-3 text-[11px] font-mono">
                    <button
                      type="button"
                      onClick={() => setAllowedApps(ALL_WORKSPACE_APPS.map((a) => a.id))}
                      className="text-cyan-400 hover:underline cursor-pointer"
                    >
                      Select All
                    </button>
                    <button
                      type="button"
                      onClick={() => setAllowedApps(['profile'])}
                      className="text-slate-400 hover:underline cursor-pointer"
                    >
                      Minimal
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 p-3 rounded-2xl bg-[#0c1524] border border-slate-800">
                  {ALL_WORKSPACE_APPS.map((app) => {
                    const checked = isMasterRootRole(roleKey) || allowedApps.includes(app.id);
                    return (
                      <button
                        key={app.id}
                        type="button"
                        disabled={isMasterRootRole(roleKey)}
                        onClick={() => toggleAllowedApp(app.id)}
                        className={`flex items-center gap-2 px-2.5 py-2 rounded-xl border text-left text-[11px] font-mono transition-all cursor-pointer disabled:opacity-70 ${
                          checked
                            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                            : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-700'
                        }`}
                      >
                        <span
                          className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                            checked ? 'bg-emerald-500 border-emerald-500 text-slate-950' : 'border-slate-700'
                          }`}
                        >
                          {checked && <Check className="w-3 h-3 stroke-[3]" />}
                        </span>
                        <span className="truncate">{app.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {email && password && (
                <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs font-mono">
                  <span className="text-slate-300 truncate">
                    Share Login: <strong className="text-white">{email}</strong> / <strong className="text-cyan-300">{password}</strong> ({subdomain}.zynocs.com)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(
                        `Portal: https://${subdomain}.zynocs.com\nEmail: ${email}\nPassword: ${password}\nPosition: ${roleKey}`
                      );
                      setCopiedCreds(true);
                      setTimeout(() => setCopiedCreds(false), 2000);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-cyan-300 hover:text-white flex items-center justify-center gap-1 shrink-0 cursor-pointer"
                  >
                    {copiedCreds ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedCreds ? 'Copied' : 'Copy Credentials'}</span>
                  </button>
                </div>
              )}
            </div>

            {/* Sticky Modal Footer */}
            <div className="shrink-0 px-4 sm:px-6 py-3.5 border-t border-slate-800 bg-[#070c16] flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 hover:text-white text-xs font-semibold cursor-pointer text-center"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs shadow-lg shadow-cyan-500/20 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <Sparkles className="w-4 h-4" />
                <span>{saving ? 'Saving to PostgreSQL...' : editingRecord ? 'Save Position Changes' : 'Create Login & Assign Apps'}</span>
              </button>
            </div>
          </form>
        </div>,
        document.body
      )}
    </div>
  );
};
