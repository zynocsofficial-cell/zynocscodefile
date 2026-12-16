import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Contact2,
  Search,
  Plus,
  Mail,
  Phone,
  Building2,
  Star,
  Trash2,
  Briefcase,
  MessageSquare,
  X,
  Check,
  FileText,
  DollarSign,
  Users,
  CheckSquare,
  ArrowDownLeft,
  ArrowUpRight,
  UserPlus,
  UserCheck
} from 'lucide-react';
import { SpotlightCard } from '@/components/ui/SpotlightCard';
import {
  CONTACTS_UPDATED_EVENT,
  deleteContactFromBackend,
  fetchAndMergeBackendContacts,
  normalizeContactPhoneDigits,
  propagateContactToLinkedRecords,
  readLocalContacts,
  upsertContactToBackend,
  writeLocalContacts,
  type ContactCategory,
  type ContactRecord
} from '@/services/contactsSyncService';
import {
  CRM_UPDATED_EVENT,
  fetchAndMergeBackendDeals,
  formatDealUsd,
  readLocalDeals,
  upsertDealToBackend,
  type SyncableDeal
} from '@/services/crmSyncService';
import {
  accountsSync,
  assignmentsSync,
  documentsSync,
  fetchAssignableTeamMembers,
  tasksSync,
  type ContactAssignment,
  type CorporateDocument,
  type LedgerEntry,
  type TaskItem,
  type TeamMemberOption
} from '@/services/workspaceSyncService';

export type { ContactRecord };

type WorkspaceTab = 'overview' | 'deals' | 'accounts' | 'documents' | 'tasks';

const STAGE_BADGE_MAP: Record<string, string> = {
  lead: 'bg-cyan-500/10 text-cyan-300 border-cyan-500/30',
  qualified: 'bg-indigo-500/10 text-indigo-300 border-indigo-500/30',
  proposal: 'bg-amber-500/10 text-amber-300 border-amber-500/30',
  negotiation: 'bg-purple-500/10 text-purple-300 border-purple-500/30',
  won: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30',
  lost: 'bg-rose-500/10 text-rose-300 border-rose-500/30'
};

const TEAM_ROLES = [
  'Account Lead',
  'Sales Executive',
  'Lead Engineer',
  'UI/UX Designer',
  'Finance / Billing',
  'Project Manager'
];

function hasDialablePhone(phone?: string): boolean {
  if (!phone) return false;
  const trimmed = phone.trim().toLowerCase();
  if (!trimmed || trimmed === 'intake via web form' || trimmed === '+1 (555) 000-0000') return false;
  return normalizeContactPhoneDigits(phone).length >= 7;
}

export const ContactsApp: React.FC = () => {
  const [contacts, setContacts] = useState<ContactRecord[]>(() => readLocalContacts());
  const contactsRef = useRef<ContactRecord[]>(contacts);

  const [deals, setDeals] = useState<SyncableDeal[]>(() => readLocalDeals());
  const dealsRef = useRef<SyncableDeal[]>(deals);

  const [ledger, setLedger] = useState<LedgerEntry[]>(() => accountsSync.readLocal());
  const ledgerRef = useRef<LedgerEntry[]>(ledger);

  const [documents, setDocuments] = useState<CorporateDocument[]>(() => documentsSync.readLocal());
  const docsRef = useRef<CorporateDocument[]>(documents);

  const [tasks, setTasks] = useState<TaskItem[]>(() => tasksSync.readLocal());
  const tasksRef = useRef<TaskItem[]>(tasks);

  const [assignments, setAssignments] = useState<ContactAssignment[]>(() => assignmentsSync.readLocal());
  const assignmentsRef = useRef<ContactAssignment[]>(assignments);

  const [teamRoster, setTeamRoster] = useState<TeamMemberOption[]>([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('ALL');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  // Selected contact 360 workspace modal state
  const [activeContact, setActiveContact] = useState<ContactRecord | null>(null);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [editForm, setEditForm] = useState<Partial<ContactRecord>>({});
  const [editSaved, setEditSaved] = useState(false);

  // Team Assignment inline state
  const [assignMemberId, setAssignMemberId] = useState('');
  const [assignRoleLabel, setAssignRoleLabel] = useState('Account Lead');

  // Inline Quick-Add Deal inside Contact 360
  const [quickDealTitle, setQuickDealTitle] = useState('');
  const [quickDealAmount, setQuickDealAmount] = useState('');

  // Inline Quick-Add Transaction inside Contact 360
  const [quickTxType, setQuickTxType] = useState<'Inflow' | 'Outflow'>('Inflow');
  const [quickTxCategory, setQuickTxCategory] = useState('');
  const [quickTxAmount, setQuickTxAmount] = useState('');
  const [quickTxStatus, setQuickTxStatus] = useState<LedgerEntry['status']>('Settled');

  // Inline Quick-Add Document inside Contact 360
  const [quickDocTitle, setQuickDocTitle] = useState('');
  const [quickDocCategory, setQuickDocCategory] = useState<CorporateDocument['category']>('Legal & NDAs');
  const [quickDocStatus, setQuickDocStatus] = useState<CorporateDocument['status']>('Executed');
  const [quickDocSummary, setQuickDocSummary] = useState('');
  const [expandedDocId, setExpandedDocId] = useState<string | null>(null);

  // Inline Quick-Add Task inside Contact 360
  const [quickTaskTitle, setQuickTaskTitle] = useState('');
  const [quickTaskAssignee, setQuickTaskAssignee] = useState('Mohammed Khaja Moinuddin');
  const [quickTaskPriority, setQuickTaskPriority] = useState<TaskItem['priority']>('P1 High');

  // Add contact modal state
  const [newName, setNewName] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newCompany, setNewCompany] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newCategory, setNewCategory] = useState<ContactCategory>('Client');
  const [newNotes, setNewNotes] = useState('');

  const categories = ['All', 'Client', 'Investor / Board', 'Vendor', 'Partner'];

  useEffect(() => {
    contactsRef.current = contacts;
    writeLocalContacts(contacts, false);
  }, [contacts]);

  useEffect(() => { dealsRef.current = deals; }, [deals]);
  useEffect(() => { ledgerRef.current = ledger; }, [ledger]);
  useEffect(() => { docsRef.current = documents; }, [documents]);
  useEffect(() => { tasksRef.current = tasks; }, [tasks]);
  useEffect(() => { assignmentsRef.current = assignments; }, [assignments]);

  // Synchronize Contacts + Deals + Accounts + Documents + Tasks + Team Assignments
  useEffect(() => {
    let mounted = true;

    const bindLocal = <T,>(
      reader: () => T[],
      setter: React.Dispatch<React.SetStateAction<T[]>>,
      refObj: React.MutableRefObject<T[]>
    ) => () => {
      const latest = reader();
      setter((prev) => {
        if (JSON.stringify(prev) === JSON.stringify(latest)) return prev;
        refObj.current = latest;
        return latest;
      });
    };

    const onContacts = bindLocal(readLocalContacts, setContacts, contactsRef);
    const onDeals = bindLocal(readLocalDeals, setDeals, dealsRef);
    const onLedger = bindLocal(accountsSync.readLocal, setLedger, ledgerRef);
    const onDocs = bindLocal(documentsSync.readLocal, setDocuments, docsRef);
    const onTasks = bindLocal(tasksSync.readLocal, setTasks, tasksRef);
    const onAssignments = bindLocal(assignmentsSync.readLocal, setAssignments, assignmentsRef);

    const refreshAll = async () => {
      const [c, d, l, doc, t, a, roster] = await Promise.all([
        fetchAndMergeBackendContacts(contactsRef.current),
        fetchAndMergeBackendDeals(dealsRef.current),
        accountsSync.fetchAndMerge(ledgerRef.current),
        documentsSync.fetchAndMerge(docsRef.current),
        tasksSync.fetchAndMerge(tasksRef.current),
        assignmentsSync.fetchAndMerge(assignmentsRef.current),
        fetchAssignableTeamMembers()
      ]);
      if (!mounted) return;
      if (c) { contactsRef.current = c; setContacts(c); }
      if (d) { dealsRef.current = d; setDeals(d); }
      if (l) { ledgerRef.current = l; setLedger(l); }
      if (doc) { docsRef.current = doc; setDocuments(doc); }
      if (t) { tasksRef.current = t; setTasks(t); }
      if (a) { assignmentsRef.current = a; setAssignments(a); }
      setTeamRoster(roster);
      if (roster.length > 0) {
        setAssignMemberId((prev) => prev || roster[0].id);
      }
    };

    void refreshAll();

    window.addEventListener(CONTACTS_UPDATED_EVENT, onContacts);
    window.addEventListener(CRM_UPDATED_EVENT, onDeals);
    window.addEventListener(accountsSync.updatedEvent, onLedger);
    window.addEventListener(documentsSync.updatedEvent, onDocs);
    window.addEventListener(tasksSync.updatedEvent, onTasks);
    window.addEventListener(assignmentsSync.updatedEvent, onAssignments);
    window.addEventListener('focus', refreshAll);

    const pollId = setInterval(refreshAll, 3000);
    return () => {
      mounted = false;
      window.removeEventListener(CONTACTS_UPDATED_EVENT, onContacts);
      window.removeEventListener(CRM_UPDATED_EVENT, onDeals);
      window.removeEventListener(accountsSync.updatedEvent, onLedger);
      window.removeEventListener(documentsSync.updatedEvent, onDocs);
      window.removeEventListener(tasksSync.updatedEvent, onTasks);
      window.removeEventListener(assignmentsSync.updatedEvent, onAssignments);
      window.removeEventListener('focus', refreshAll);
      clearInterval(pollId);
    };
  }, []);

  useEffect(() => {
    if (activeContact) {
      setEditForm({ ...activeContact });
      setEditSaved(false);
      setActiveTab('overview');
      setExpandedDocId(null);
    }
  }, [activeContact?.id]);

  // Index connected records per contactId
  const linkedDealsByContact = useMemo(() => {
    const map = new Map<string, SyncableDeal[]>();
    for (const c of contacts) map.set(c.id, []);

    for (const deal of deals) {
      if (deal.contactId && map.has(deal.contactId)) {
        map.get(deal.contactId)!.push(deal);
        continue;
      }
      const dealPhone = normalizeContactPhoneDigits(deal.mobileNumber);
      const dealCompany = (deal.company || '').trim().toLowerCase();
      const matched = contacts.find((c) => {
        if (dealPhone.length >= 7 && normalizeContactPhoneDigits(c.phone) === dealPhone) return true;
        if (dealCompany && dealCompany !== 'inbound enterprise lead' && (c.company || '').trim().toLowerCase() === dealCompany) {
          return true;
        }
        return false;
      });
      if (matched) map.get(matched.id)!.push(deal);
    }
    return map;
  }, [contacts, deals]);

  const groupByContact = <T extends { contactId?: string }>(items: T[]) => {
    const map = new Map<string, T[]>();
    for (const item of items) {
      if (!item.contactId) continue;
      const arr = map.get(item.contactId) || [];
      arr.push(item);
      map.set(item.contactId, arr);
    }
    return map;
  };

  const ledgerByContact = useMemo(() => groupByContact(ledger), [ledger]);
  const docsByContact = useMemo(() => groupByContact(documents), [documents]);
  const tasksByContact = useMemo(() => groupByContact(tasks), [tasks]);
  const assignmentsByContact = useMemo(() => groupByContact(assignments), [assignments]);

  const filtered = contacts.filter((c) => {
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      c.name.toLowerCase().includes(q) ||
      c.company.toLowerCase().includes(q) ||
      (c.email || '').toLowerCase().includes(q) ||
      (c.phone || '').toLowerCase().includes(q);
    const matchesCat = selectedCategory === 'All' || c.category === selectedCategory;
    const cAssigns = assignmentsByContact.get(c.id) || [];
    const matchesAssignee =
      assigneeFilter === 'ALL' ||
      (assigneeFilter === 'UNASSIGNED'
        ? cAssigns.length === 0
        : cAssigns.some((a) => a.userId === assigneeFilter || a.userName === assigneeFilter));
    return matchesSearch && matchesCat && matchesAssignee;
  });

  // Contact CRUD
  const handleCreateContact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() && !newCompany.trim()) return;

    const newContact: ContactRecord = {
      id: `c-${Date.now()}`,
      name: newName.trim() || newCompany.trim(),
      title: newTitle.trim() || 'Client Stakeholder',
      company: newCompany.trim() || 'Enterprise',
      email: newEmail.trim(),
      phone: newPhone.trim(),
      category: newCategory,
      starred: false,
      source: 'manual',
      notes: newNotes.trim()
    };

    const next = [newContact, ...contactsRef.current];
    contactsRef.current = next;
    setContacts(next);
    writeLocalContacts(next, true);
    void upsertContactToBackend(newContact);

    setNewName('');
    setNewTitle('');
    setNewCompany('');
    setNewEmail('');
    setNewPhone('');
    setNewNotes('');
    setIsAddModalOpen(false);
  };

  const handleSaveContactEdits = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeContact) return;

    const rawName = (editForm.name ?? activeContact.name).trim() || activeContact.name;
    const rawCompany = (editForm.company ?? activeContact.company).trim() || 'Enterprise';

    const nameChanged = rawName !== activeContact.name;
    const companyChanged = rawCompany !== activeContact.company;
    const wereMatched =
      activeContact.name.trim().toLowerCase() === activeContact.company.trim().toLowerCase() ||
      activeContact.company === 'Enterprise' ||
      activeContact.company === 'Inbound Enterprise Lead';

    // If Name & Company previously matched (e.g. ALPHABET / ALPHABET) and the user changed one,
    // keep both aligned so the customer card and CRM card stay 100% in sync.
    let finalName = rawName;
    let finalCompany = rawCompany;
    if (nameChanged && !companyChanged && wereMatched) {
      finalCompany = rawName;
    } else if (companyChanged && !nameChanged && activeContact.name.trim().toLowerCase() === activeContact.company.trim().toLowerCase()) {
      finalName = rawCompany;
    }

    const updated: ContactRecord = {
      ...activeContact,
      name: finalName,
      title: (editForm.title ?? activeContact.title).trim() || 'Client Stakeholder',
      company: finalCompany,
      email: (editForm.email ?? activeContact.email).trim(),
      phone: (editForm.phone ?? activeContact.phone).trim(),
      category: (editForm.category ?? activeContact.category) as ContactCategory,
      notes: (editForm.notes ?? activeContact.notes ?? '').trim(),
      updatedAt: new Date().toISOString()
    };

    const next = contactsRef.current.map((c) => (c.id === updated.id ? updated : c));
    contactsRef.current = next;
    setContacts(next);
    setActiveContact(updated);
    setEditForm({ ...updated });
    writeLocalContacts(next, true);

    setEditSaved(true);
    setTimeout(() => setEditSaved(false), 2000);

    await upsertContactToBackend(updated);
    const { updatedDeals } = propagateContactToLinkedRecords(updated, {
      previousName: activeContact.name,
      previousCompany: activeContact.company
    });
    dealsRef.current = updatedDeals;
    setDeals(updatedDeals);
  };

  const toggleStar = (id: string) => {
    const next = contactsRef.current.map((c) => (c.id === id ? { ...c, starred: !c.starred } : c));
    contactsRef.current = next;
    setContacts(next);
    writeLocalContacts(next, true);
    const updated = next.find((c) => c.id === id);
    if (updated) void upsertContactToBackend(updated);
    if (activeContact?.id === id && updated) setActiveContact(updated);
  };

  const handleDeleteContact = (id: string) => {
    const next = contactsRef.current.filter((c) => c.id !== id);
    contactsRef.current = next;
    setContacts(next);
    writeLocalContacts(next, true);
    void deleteContactFromBackend(id);
    if (activeContact?.id === id) setActiveContact(null);
  };

  // Team Assignment Handlers
  const handleAssignTeamMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeContact) return;
    const member = teamRoster.find((m) => m.id === assignMemberId) || teamRoster[0];
    if (!member) return;

    const assignment: ContactAssignment = {
      id: `assign-${activeContact.id}-${member.id}`,
      contactId: activeContact.id,
      userId: member.id,
      userName: member.name,
      userEmail: member.email,
      roleLabel: assignRoleLabel,
      assignedBy: 'Director'
    };

    const existingIdx = assignmentsRef.current.findIndex(
      (a) => a.contactId === activeContact.id && (a.userId === member.id || a.userName === member.name)
    );
    const next =
      existingIdx >= 0
        ? assignmentsRef.current.map((a, idx) => (idx === existingIdx ? { ...a, roleLabel: assignRoleLabel } : a))
        : [assignment, ...assignmentsRef.current];

    assignmentsRef.current = next;
    setAssignments(next);
    assignmentsSync.writeLocal(next, true);
    void assignmentsSync.upsertBackend(existingIdx >= 0 ? { ...assignmentsRef.current[existingIdx], roleLabel: assignRoleLabel } : assignment);
  };

  const handleRemoveAssignment = (id: string) => {
    const next = assignmentsRef.current.filter((a) => a.id !== id);
    assignmentsRef.current = next;
    setAssignments(next);
    assignmentsSync.writeLocal(next, true);
    void assignmentsSync.deleteBackend(id);
  };

  // Inline Quick-Add Handlers inside Contact 360
  const handleQuickAddDeal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeContact || !quickDealTitle.trim()) return;

    const parsed = parseFloat(quickDealAmount);
    const newDeal: SyncableDeal = {
      id: `deal-${Date.now()}`,
      contactId: activeContact.id,
      contactName: activeContact.name,
      contactEmail: activeContact.email,
      company: activeContact.company || activeContact.name,
      title: quickDealTitle.trim(),
      mobileNumber: hasDialablePhone(activeContact.phone) ? activeContact.phone : undefined,
      amount: Number.isFinite(parsed) && parsed >= 0 ? parsed : 0,
      stage: 'lead',
      probability: 10,
      date: 'Today',
      assignee: 'MK',
      avatarColor: 'bg-[#155e75] text-[#cffafe]',
      assigneeColor: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/30',
      isHot: true
    };

    const next = [newDeal, ...dealsRef.current];
    dealsRef.current = next;
    setDeals(next);
    localStorage.setItem('zynocs_crm_pipeline_v6', JSON.stringify(next));
    window.dispatchEvent(new Event(CRM_UPDATED_EVENT));
    void upsertDealToBackend(newDeal);

    setQuickDealTitle('');
    setQuickDealAmount('');
  };

  const handleQuickAddTransaction = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeContact || !quickTxAmount) return;

    const newEntry: LedgerEntry = {
      id: `l-${Date.now()}`,
      contactId: activeContact.id,
      ref: `TX-${Math.floor(1000 + Math.random() * 9000)}`,
      entity: activeContact.company || activeContact.name,
      type: quickTxType,
      category: quickTxCategory.trim() || (quickTxType === 'Inflow' ? 'Client Payment' : 'Project Expense'),
      amount: parseFloat(quickTxAmount) || 0,
      status: quickTxStatus,
      date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    };

    const next = [newEntry, ...ledgerRef.current];
    ledgerRef.current = next;
    setLedger(next);
    accountsSync.writeLocal(next, true);
    void accountsSync.upsertBackend(newEntry);

    setQuickTxCategory('');
    setQuickTxAmount('');
  };

  const handleQuickAddDoc = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeContact || !quickDocTitle.trim()) return;

    const newDoc: CorporateDocument = {
      id: `doc-${Date.now()}`,
      contactId: activeContact.id,
      title: quickDocTitle.trim(),
      category: quickDocCategory,
      referenceNo: `ZYN-DOC-${Math.floor(100 + Math.random() * 900)}`,
      effectiveDate: new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }),
      status: quickDocStatus,
      confidentiality: 'Strictly Confidential',
      signatories: [activeContact.name, 'Mohammed Khaja Moinuddin'],
      summary: quickDocSummary.trim() || `Client document linked to ${activeContact.name} (${activeContact.company}).`,
      content: `ZYNOCS ENTERPRISE CLIENT RECORD\nCLIENT: ${activeContact.name} (${activeContact.company})\nTITLE: ${quickDocTitle.trim()}\nDATE: ${new Date().toLocaleDateString()}\n\n${quickDocSummary.trim() || 'Linked directly via Contact 360 Workspace.'}`
    };

    const next = [newDoc, ...docsRef.current];
    docsRef.current = next;
    setDocuments(next);
    documentsSync.writeLocal(next, true);
    void documentsSync.upsertBackend(newDoc);

    setQuickDocTitle('');
    setQuickDocSummary('');
  };

  const handleQuickAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeContact || !quickTaskTitle.trim()) return;

    const newTask: TaskItem = {
      id: `task-${Date.now()}`,
      contactId: activeContact.id,
      title: quickTaskTitle.trim(),
      description: `Client deliverable for ${activeContact.name} (${activeContact.company}).`,
      assignee: quickTaskAssignee,
      column: 'Backlog',
      priority: quickTaskPriority,
      points: 3,
      dueDate: new Date(Date.now() + 7 * 86400000).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    };

    const next = [newTask, ...tasksRef.current];
    tasksRef.current = next;
    setTasks(next);
    tasksSync.writeLocal(next, true);
    void tasksSync.upsertBackend(newTask);

    setQuickTaskTitle('');
  };

  const handleMoveContactTask = (taskId: string, col: TaskItem['column']) => {
    const next = tasksRef.current.map((t) => (t.id === taskId ? { ...t, column: col } : t));
    tasksRef.current = next;
    setTasks(next);
    tasksSync.writeLocal(next, true);
    const updated = next.find((t) => t.id === taskId);
    if (updated) void tasksSync.upsertBackend(updated);
  };

  // Active Contact Computed Connections
  const activeDeals = activeContact ? linkedDealsByContact.get(activeContact.id) || [] : [];
  const activePipelineTotal = activeDeals.filter((d) => d.stage !== 'lost').reduce((s, d) => s + (Number(d.amount) || 0), 0);

  const activeLedger = activeContact ? ledgerByContact.get(activeContact.id) || [] : [];
  const activeInflow = activeLedger.filter((l) => l.type === 'Inflow').reduce((s, l) => s + l.amount, 0);
  const activeOutflow = activeLedger.filter((l) => l.type === 'Outflow').reduce((s, l) => s + l.amount, 0);
  const activeNetProfit = activeInflow - activeOutflow;

  const activeDocs = activeContact ? docsByContact.get(activeContact.id) || [] : [];
  const activeTasks = activeContact ? tasksByContact.get(activeContact.id) || [] : [];
  const activeAssignments = activeContact ? assignmentsByContact.get(activeContact.id) || [] : [];

  return (
    <div className="space-y-5 animate-fade-in-up">
      {/* Unified Customer Hub Banner */}
      <div className="p-4 rounded-2xl bg-slate-900/70 border border-cyan-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 flex items-center justify-center shrink-0">
            <Users className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-white flex items-center gap-2 flex-wrap">
              <span>Contact 360° Customer Hub</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-emerald-500/10 text-emerald-300 border border-emerald-500/30">
                {contacts.length} Profiles Connected
              </span>
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Every customer connects CRM Deals, Accounts (Income &amp; Expenses), Documents Vault, Tasks, and Assigned Team Members in one workspace.
            </p>
          </div>
        </div>
      </div>

      {/* Search, Category & Assignee Filters + Add Button */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search contacts by name, company, phone, or email..."
              className="w-full bg-slate-950/80 border border-slate-800 rounded-xl pl-10 pr-4 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
            />
          </div>

          <select
            value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
            className="px-3 py-2.5 rounded-xl bg-slate-950/80 border border-slate-800 text-xs text-slate-200 font-mono focus:outline-none focus:border-cyan-500"
          >
            <option value="ALL">All Team Assignments</option>
            <option value="UNASSIGNED">Unassigned Contacts</option>
            {teamRoster.map((m) => (
              <option key={m.id} value={m.id}>
                Assigned: {m.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-slate-800 text-white border border-slate-700'
                    : 'text-slate-400 hover:text-white bg-slate-950/60 border border-transparent'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <button
            onClick={() => setIsAddModalOpen(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs shadow-md shadow-cyan-500/20 transition-all shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Contact</span>
          </button>
        </div>
      </div>

      {/* Contacts Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.length === 0 ? (
          <div className="col-span-full p-8 rounded-2xl bg-slate-900/40 border border-dashed border-slate-800 text-center space-y-3">
            <div className="w-12 h-12 rounded-xl bg-slate-800/60 border border-slate-700/60 text-slate-400 flex items-center justify-center mx-auto">
              <Contact2 className="w-6 h-6 text-cyan-400" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-white">No Contacts Found</h4>
              <p className="text-xs text-slate-400 mt-0.5">
                No matching directory entries for the current query or team filter.
              </p>
            </div>
            <button
              onClick={() => setIsAddModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs transition-all cursor-pointer shadow-md shadow-cyan-500/20"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add New Contact</span>
            </button>
          </div>
        ) : (
          filtered.map((c) => {
            const cDeals = linkedDealsByContact.get(c.id) || [];
            const cDealsTotal = cDeals.filter((d) => d.stage !== 'lost').reduce((s, d) => s + (Number(d.amount) || 0), 0);
            const cLedger = ledgerByContact.get(c.id) || [];
            const cIn = cLedger.filter((l) => l.type === 'Inflow').reduce((s, l) => s + l.amount, 0);
            const cOut = cLedger.filter((l) => l.type === 'Outflow').reduce((s, l) => s + l.amount, 0);
            const cNet = cIn - cOut;
            const cDocs = docsByContact.get(c.id) || [];
            const cTasks = tasksByContact.get(c.id) || [];
            const cTeam = assignmentsByContact.get(c.id) || [];
            const canDial = hasDialablePhone(c.phone);

            return (
              <SpotlightCard
                key={c.id}
                onClick={() => setActiveContact(c)}
                className="p-5 rounded-2xl bg-slate-900/70 border border-slate-800 hover:border-cyan-500/40 flex flex-col justify-between space-y-4 cursor-pointer transition-all"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-cyan-950/60 border border-cyan-500/30 text-cyan-300 font-bold text-xs flex items-center justify-center shrink-0">
                        {c.name.split(' ').map((n) => n[0]).slice(0, 2).join('').toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <h4 className="text-sm font-bold text-white flex items-center gap-1.5 truncate">
                          <span className="truncate">{c.name}</span>
                          {c.starred && <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400 shrink-0" />}
                        </h4>
                        <span className="text-xs text-slate-400 block font-mono truncate">{c.title}</span>
                      </div>
                    </div>

                    <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-slate-800 text-slate-300 border border-slate-700 shrink-0">
                      {c.category}
                    </span>
                  </div>

                  <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/80 space-y-1.5 text-xs font-mono">
                    <div className="flex items-center gap-2 text-slate-300">
                      <Building2 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      <span className="truncate">{c.company}</span>
                    </div>
                    <div className="flex items-center gap-2 text-slate-300">
                      <Mail className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                      {c.email ? (
                        <a
                          href={`mailto:${c.email}`}
                          onClick={(e) => e.stopPropagation()}
                          className="text-cyan-400 hover:underline truncate"
                        >
                          {c.email}
                        </a>
                      ) : (
                        <span className="text-slate-500">No email recorded</span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-slate-300">
                      <Phone className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span className="truncate">{c.phone || 'No phone recorded'}</span>
                    </div>
                  </div>

                  {/* Connected Modules Summary Pills */}
                  <div className="grid grid-cols-2 gap-1.5 text-[10px] font-mono">
                    <div className="px-2.5 py-1.5 rounded-lg bg-slate-950/80 border border-slate-800/70 flex items-center justify-between">
                      <span className="text-slate-400 flex items-center gap-1">
                        <Briefcase className="w-3 h-3 text-teal-400" />
                        <span>{cDeals.length} Deals</span>
                      </span>
                      <span className="text-teal-300 font-bold">
                        {cDealsTotal > 0 ? formatDealUsd(cDealsTotal) : '—'}
                      </span>
                    </div>

                    <div className="px-2.5 py-1.5 rounded-lg bg-slate-950/80 border border-slate-800/70 flex items-center justify-between">
                      <span className="text-slate-400 flex items-center gap-1">
                        <DollarSign className="w-3 h-3 text-emerald-400" />
                        <span>Net</span>
                      </span>
                      <span className={`font-bold ${cLedger.length === 0 ? 'text-slate-500' : cNet >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {cLedger.length > 0 ? `${cNet >= 0 ? '+' : ''}${formatDealUsd(cNet)}` : '—'}
                      </span>
                    </div>

                    <div className="px-2.5 py-1.5 rounded-lg bg-slate-950/80 border border-slate-800/70 flex items-center justify-between text-slate-300">
                      <span className="flex items-center gap-1">
                        <FileText className="w-3 h-3 text-cyan-400" />
                        <span>{cDocs.length} Docs</span>
                      </span>
                      <span className="flex items-center gap-1">
                        <CheckSquare className="w-3 h-3 text-indigo-400" />
                        <span>{cTasks.length} Tasks</span>
                      </span>
                    </div>

                    <div className="px-2.5 py-1.5 rounded-lg bg-slate-950/80 border border-slate-800/70 flex items-center justify-between text-slate-300 truncate">
                      <span className="flex items-center gap-1 truncate">
                        <UserCheck className="w-3 h-3 text-amber-400 shrink-0" />
                        <span className="truncate">
                          {cTeam.length > 0 ? cTeam.map((t) => t.userName.split(' ')[0]).join(', ') : 'Unassigned'}
                        </span>
                      </span>
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleStar(c.id);
                      }}
                      className="text-[11px] text-slate-400 hover:text-white flex items-center gap-1 font-mono cursor-pointer"
                    >
                      <Star className={`w-3.5 h-3.5 ${c.starred ? 'text-amber-400 fill-amber-400' : 'text-slate-600'}`} />
                      <span>{c.starred ? 'Starred' : 'Star'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteContact(c.id);
                      }}
                      className="text-[11px] text-slate-500 hover:text-red-400 flex items-center gap-1 font-mono transition-colors cursor-pointer"
                      title="Delete Contact"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {canDial && (
                      <a
                        href={`https://wa.me/${c.phone.replace(/[^\d]/g, '')}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-950/60 hover:bg-emerald-900/60 border border-emerald-500/30 text-emerald-300 text-xs font-semibold flex items-center gap-1"
                        title="Open WhatsApp"
                      >
                        <MessageSquare className="w-3 h-3" />
                        <span>WA</span>
                      </a>
                    )}
                    {c.email && (
                      <a
                        href={`mailto:${c.email}`}
                        onClick={(e) => e.stopPropagation()}
                        className="px-2.5 py-1.5 rounded-lg bg-cyan-950/60 hover:bg-cyan-900/60 border border-cyan-500/30 text-cyan-300 text-xs font-semibold flex items-center gap-1"
                      >
                        <Mail className="w-3 h-3" />
                        <span>Email</span>
                      </a>
                    )}
                  </div>
                </div>
              </SpotlightCard>
            );
          })
        )}
      </div>

      {/* ===================================================================== */}
      {/* FULL CONTACT 360 WORKSPACE MODAL */}
      {/* ===================================================================== */}
      {activeContact && (
        <div
          onClick={() => setActiveContact(null)}
          className="fixed inset-0 z-50 flex items-start justify-center p-3 sm:p-6 pt-6 sm:pt-10 pb-12 bg-slate-950/85 backdrop-blur-md animate-fade-in overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-4xl w-full p-5 sm:p-7 rounded-2xl bg-[#090f1a] border border-[#1f2d40] shadow-2xl space-y-5 shadow-cyan-950/40 relative"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 pb-3.5 border-b border-slate-800">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-12 h-12 rounded-xl bg-cyan-950/60 border border-cyan-500/30 text-cyan-300 font-bold text-sm flex items-center justify-center shrink-0">
                  {activeContact.name.split(' ').map((n) => n[0]).slice(0, 2).join('').toUpperCase()}
                </div>
                <div className="min-w-0">
                  <h3 className="text-base sm:text-lg font-bold text-white flex items-center gap-2 flex-wrap">
                    <span className="truncate">{activeContact.name}</span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-slate-800 text-slate-300 border border-slate-700">
                      {activeContact.category}
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-cyan-500/10 text-cyan-300 border border-cyan-500/30 uppercase">
                      {activeContact.source || 'manual'}
                    </span>
                  </h3>
                  <p className="text-xs text-slate-400 font-mono truncate mt-0.5">
                    {activeContact.title} • {activeContact.company}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setActiveContact(null)}
                className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Live Financial & Operational Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800">
                <span className="text-[10px] font-mono text-slate-400 uppercase block">CRM Pipeline</span>
                <span className="text-sm font-bold text-teal-300 font-mono mt-0.5 block">
                  {activePipelineTotal > 0 ? formatDealUsd(activePipelineTotal) : `${activeDeals.length} Deals`}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800">
                <span className="text-[10px] font-mono text-slate-400 uppercase block">Income (Inflow)</span>
                <span className="text-sm font-bold text-emerald-400 font-mono mt-0.5 block">
                  +{formatDealUsd(activeInflow)}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800">
                <span className="text-[10px] font-mono text-slate-400 uppercase block">Expenses</span>
                <span className="text-sm font-bold text-rose-400 font-mono mt-0.5 block">
                  -{formatDealUsd(activeOutflow)}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800">
                <span className="text-[10px] font-mono text-slate-400 uppercase block">Net Profit</span>
                <span className={`text-sm font-bold font-mono mt-0.5 block ${activeNetProfit >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                  {activeNetProfit >= 0 ? '+' : ''}{formatDealUsd(activeNetProfit)}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 col-span-2 sm:col-span-1">
                <span className="text-[10px] font-mono text-slate-400 uppercase block">Team / Docs / Tasks</span>
                <span className="text-sm font-bold text-white font-mono mt-0.5 block">
                  {activeAssignments.length} / {activeDocs.length} / {activeTasks.length}
                </span>
              </div>
            </div>

            {/* Navigation Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 border-b border-slate-800">
              {([
                { id: 'overview', label: `Overview & Team (${activeAssignments.length})`, icon: Users },
                { id: 'deals', label: `CRM Deals (${activeDeals.length})`, icon: Briefcase },
                { id: 'accounts', label: `Accounts P&L (${activeLedger.length})`, icon: DollarSign },
                { id: 'documents', label: `Documents (${activeDocs.length})`, icon: FileText },
                { id: 'tasks', label: `Tasks (${activeTasks.length})`, icon: CheckSquare }
              ] as const).map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-all cursor-pointer ${
                      isActive
                        ? 'bg-cyan-500 text-slate-950 font-bold shadow-md shadow-cyan-500/20'
                        : 'text-slate-400 hover:text-white bg-slate-950/60 border border-slate-800/80'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* TAB 1: OVERVIEW & TEAM ASSIGNMENT */}
            {activeTab === 'overview' && (
              <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
                <form
                  onSubmit={handleSaveContactEdits}
                  className="lg:col-span-3 space-y-3 p-4 rounded-2xl bg-[#0e1724] border border-[#1c293d]"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400 font-bold">
                      Customer Profile Details
                    </span>
                    {editSaved && (
                      <span className="text-xs font-mono text-emerald-400 flex items-center gap-1">
                        <Check className="w-3.5 h-3.5" /> Saved
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Full Name</label>
                      <input
                        type="text"
                        required
                        value={editForm.name ?? ''}
                        onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Company</label>
                      <input
                        type="text"
                        value={editForm.company ?? ''}
                        onChange={(e) => setEditForm((f) => ({ ...f, company: e.target.value }))}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Email</label>
                      <input
                        type="email"
                        value={editForm.email ?? ''}
                        onChange={(e) => setEditForm((f) => ({ ...f, email: e.target.value }))}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-cyan-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Phone / WhatsApp</label>
                      <input
                        type="text"
                        value={editForm.phone ?? ''}
                        onChange={(e) => setEditForm((f) => ({ ...f, phone: e.target.value }))}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-cyan-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Title / Role</label>
                      <input
                        type="text"
                        value={editForm.title ?? ''}
                        onChange={(e) => setEditForm((f) => ({ ...f, title: e.target.value }))}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Category</label>
                      <select
                        value={editForm.category ?? 'Client'}
                        onChange={(e) => setEditForm((f) => ({ ...f, category: e.target.value as ContactCategory }))}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
                      >
                        <option value="Client">Client</option>
                        <option value="Investor / Board">Investor / Board</option>
                        <option value="Vendor">Vendor</option>
                        <option value="Partner">Partner</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Profile Notes</label>
                    <textarea
                      rows={2}
                      value={editForm.notes ?? ''}
                      onChange={(e) => setEditForm((f) => ({ ...f, notes: e.target.value }))}
                      placeholder="Client requirements, communication preferences..."
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500 resize-none"
                    />
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs cursor-pointer"
                    >
                      Save Profile
                    </button>
                  </div>
                </form>

                {/* Team Assignment Panel */}
                <div className="lg:col-span-2 space-y-3 p-4 rounded-2xl bg-[#0e1724] border border-[#1c293d] flex flex-col justify-between">
                  <div className="space-y-3">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400 font-bold flex items-center gap-1.5">
                      <UserPlus className="w-3.5 h-3.5 text-amber-400" />
                      <span>Assigned Team ({activeAssignments.length})</span>
                    </span>

                    <form onSubmit={handleAssignTeamMember} className="space-y-2">
                      <select
                        value={assignMemberId}
                        onChange={(e) => setAssignMemberId(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
                      >
                        {teamRoster.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} ({m.role})
                          </option>
                        ))}
                      </select>

                      <div className="flex items-center gap-2">
                        <select
                          value={assignRoleLabel}
                          onChange={(e) => setAssignRoleLabel(e.target.value)}
                          className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
                        >
                          {TEAM_ROLES.map((r) => (
                            <option key={r} value={r}>{r}</option>
                          ))}
                        </select>
                        <button
                          type="submit"
                          className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs cursor-pointer shrink-0"
                        >
                          Assign
                        </button>
                      </div>
                    </form>

                    <div className="space-y-2 max-h-56 overflow-y-auto pt-1">
                      {activeAssignments.length === 0 ? (
                        <div className="p-3 rounded-xl bg-slate-950/60 border border-dashed border-slate-800 text-[11px] font-mono text-slate-500">
                          No team members assigned to this customer yet.
                        </div>
                      ) : (
                        activeAssignments.map((a) => (
                          <div
                            key={a.id}
                            className="p-2.5 rounded-xl bg-slate-950/80 border border-slate-800 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <span className="text-xs font-bold text-white block truncate">{a.userName}</span>
                              <span className="text-[10px] font-mono text-amber-300 block">{a.roleLabel}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveAssignment(a.id)}
                              className="p-1 text-slate-500 hover:text-red-400 cursor-pointer"
                              title="Unassign member"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: LINKED CRM DEALS */}
            {activeTab === 'deals' && (
              <div className="space-y-4">
                <form onSubmit={handleQuickAddDeal} className="p-3.5 rounded-2xl bg-[#0e1724] border border-[#1c293d] flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                  <input
                    type="text"
                    required
                    value={quickDealTitle}
                    onChange={(e) => setQuickDealTitle(e.target.value)}
                    placeholder="New deal scope (e.g. Phase 2 Cloud Migration)..."
                    className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
                  />
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={quickDealAmount}
                    onChange={(e) => setQuickDealAmount(e.target.value)}
                    placeholder="USD (e.g. 999)"
                    className="sm:w-36 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-cyan-500"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold text-xs cursor-pointer shrink-0"
                  >
                    + Add Deal
                  </button>
                </form>

                {activeDeals.length === 0 ? (
                  <div className="p-6 rounded-xl bg-slate-950/60 border border-dashed border-slate-800 text-xs text-slate-400 font-mono text-center">
                    No CRM deals linked to {activeContact.name} yet.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-72 overflow-y-auto">
                    {activeDeals.map((d) => (
                      <div key={d.id} className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-bold text-white truncate">{d.title}</span>
                            <span className={`px-2 py-0.5 rounded-md text-[10px] font-mono uppercase border ${STAGE_BADGE_MAP[d.stage] || 'bg-slate-800 text-slate-300 border-slate-700'}`}>
                              {d.stage}
                            </span>
                          </div>
                          <span className="text-[11px] font-mono text-slate-400 block mt-0.5">
                            Assignee: {d.assignee} • {d.probability}% likely • {d.date}
                          </span>
                        </div>
                        <span className="text-sm font-bold font-mono text-emerald-400 shrink-0">
                          {d.amount > 0 ? formatDealUsd(d.amount) : 'Pending'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: ACCOUNTS (INCOME & EXPENSES) */}
            {activeTab === 'accounts' && (
              <div className="space-y-4">
                <form onSubmit={handleQuickAddTransaction} className="p-3.5 rounded-2xl bg-[#0e1724] border border-[#1c293d] grid grid-cols-1 sm:grid-cols-5 gap-2.5">
                  <select
                    value={quickTxType}
                    onChange={(e) => setQuickTxType(e.target.value as 'Inflow' | 'Outflow')}
                    className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
                  >
                    <option value="Inflow">Income (+ Inflow)</option>
                    <option value="Outflow">Expense (- Outflow)</option>
                  </select>
                  <input
                    type="text"
                    value={quickTxCategory}
                    onChange={(e) => setQuickTxCategory(e.target.value)}
                    placeholder="Category (e.g. Retainer, AWS)..."
                    className="sm:col-span-2 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
                  />
                  <input
                    type="number"
                    required
                    min="0"
                    step="0.01"
                    value={quickTxAmount}
                    onChange={(e) => setQuickTxAmount(e.target.value)}
                    placeholder="Amount ($ USD)"
                    className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-cyan-500"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs cursor-pointer"
                  >
                    + Log Entry
                  </button>
                </form>

                {activeLedger.length === 0 ? (
                  <div className="p-6 rounded-xl bg-slate-950/60 border border-dashed border-slate-800 text-xs text-slate-400 font-mono text-center">
                    No income or expenses recorded for {activeContact.name} yet.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-72 overflow-y-auto">
                    {activeLedger.map((item) => {
                      const isIn = item.type === 'Inflow';
                      return (
                        <div key={item.id} className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border ${isIn ? 'bg-emerald-950/60 border-emerald-500/30 text-emerald-400' : 'bg-rose-950/60 border-rose-500/30 text-rose-400'}`}>
                              {isIn ? <ArrowDownLeft className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
                            </div>
                            <div className="min-w-0">
                              <span className="text-xs font-bold text-white block truncate">
                                {item.category} <span className="text-slate-500 font-mono">({item.ref})</span>
                              </span>
                              <span className="text-[10px] font-mono text-slate-400">{item.status} • {item.date}</span>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className={`text-sm font-bold font-mono ${isIn ? 'text-emerald-400' : 'text-rose-400'}`}>
                              {isIn ? '+' : '-'}${item.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                const next = ledgerRef.current.filter((l) => l.id !== item.id);
                                ledgerRef.current = next;
                                setLedger(next);
                                accountsSync.writeLocal(next, true);
                                void accountsSync.deleteBackend(item.id);
                              }}
                              className="p-1 text-slate-500 hover:text-red-400 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* TAB 4: DOCUMENTS VAULT */}
            {activeTab === 'documents' && (
              <div className="space-y-4">
                <form onSubmit={handleQuickAddDoc} className="p-3.5 rounded-2xl bg-[#0e1724] border border-[#1c293d] space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <input
                      type="text"
                      required
                      value={quickDocTitle}
                      onChange={(e) => setQuickDocTitle(e.target.value)}
                      placeholder="Document title (e.g. Mutual NDA, MSA)..."
                      className="sm:col-span-2 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
                    />
                    <select
                      value={quickDocCategory}
                      onChange={(e) => setQuickDocCategory(e.target.value as CorporateDocument['category'])}
                      className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
                    >
                      <option value="Legal & NDAs">Legal &amp; NDAs</option>
                      <option value="Technical Architecture">Technical Architecture</option>
                      <option value="Financial & CapTable">Financial &amp; CapTable</option>
                      <option value="Governance">Governance</option>
                    </select>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      type="text"
                      value={quickDocSummary}
                      onChange={(e) => setQuickDocSummary(e.target.value)}
                      placeholder="Short clause/summary..."
                      className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
                    />
                    <select
                      value={quickDocStatus}
                      onChange={(e) => setQuickDocStatus(e.target.value as CorporateDocument['status'])}
                      className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
                    >
                      <option value="Executed">Executed</option>
                      <option value="In Review">In Review</option>
                      <option value="Ratified">Ratified</option>
                    </select>
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs cursor-pointer shrink-0"
                    >
                      + Attach Doc
                    </button>
                  </div>
                </form>

                {activeDocs.length === 0 ? (
                  <div className="p-6 rounded-xl bg-slate-950/60 border border-dashed border-slate-800 text-xs text-slate-400 font-mono text-center">
                    No documents linked to {activeContact.name} yet.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-72 overflow-y-auto">
                    {activeDocs.map((doc) => (
                      <div key={doc.id} className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800 space-y-2">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <span className="text-xs font-bold text-white block">{doc.title}</span>
                            <span className="text-[10px] font-mono text-slate-400">
                              {doc.category} • {doc.referenceNo} • <span className="text-emerald-400">{doc.status}</span>
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => setExpandedDocId((cur) => (cur === doc.id ? null : doc.id))}
                              className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-[10px] font-mono text-cyan-300 cursor-pointer"
                            >
                              {expandedDocId === doc.id ? 'Hide' : 'Read'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const next = docsRef.current.filter((d) => d.id !== doc.id);
                                docsRef.current = next;
                                setDocuments(next);
                                documentsSync.writeLocal(next, true);
                                void documentsSync.deleteBackend(doc.id);
                              }}
                              className="p-1 text-slate-500 hover:text-red-400 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        {expandedDocId === doc.id && (
                          <pre className="p-3 rounded-lg bg-slate-900/90 border border-slate-800 text-[11px] font-mono text-slate-300 whitespace-pre-wrap">
                            {doc.content || doc.summary}
                          </pre>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB 5: TASKS */}
            {activeTab === 'tasks' && (
              <div className="space-y-4">
                <form onSubmit={handleQuickAddTask} className="p-3.5 rounded-2xl bg-[#0e1724] border border-[#1c293d] grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                  <input
                    type="text"
                    required
                    value={quickTaskTitle}
                    onChange={(e) => setQuickTaskTitle(e.target.value)}
                    placeholder="New task for this client..."
                    className="sm:col-span-2 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
                  />
                  <select
                    value={quickTaskAssignee}
                    onChange={(e) => setQuickTaskAssignee(e.target.value)}
                    className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
                  >
                    {teamRoster.map((m) => (
                      <option key={m.id} value={m.name}>{m.name}</option>
                    ))}
                  </select>
                  <div className="flex gap-2">
                    <select
                      value={quickTaskPriority}
                      onChange={(e) => setQuickTaskPriority(e.target.value as TaskItem['priority'])}
                      className="w-24 bg-slate-950 border border-slate-800 rounded-xl px-2 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
                    >
                      <option value="P0 Blocker">P0</option>
                      <option value="P1 High">P1</option>
                      <option value="P2 Normal">P2</option>
                    </select>
                    <button
                      type="submit"
                      className="flex-1 px-3 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-bold text-xs cursor-pointer"
                    >
                      + Task
                    </button>
                  </div>
                </form>

                {activeTasks.length === 0 ? (
                  <div className="p-6 rounded-xl bg-slate-950/60 border border-dashed border-slate-800 text-xs text-slate-400 font-mono text-center">
                    No tasks linked to {activeContact.name} yet.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-72 overflow-y-auto">
                    {activeTasks.map((t) => (
                      <div key={t.id} className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-xs font-bold text-white block truncate">{t.title}</span>
                          <span className="text-[10px] font-mono text-slate-400">
                            {t.priority} • Assignee: {t.assignee} • Due {t.dueDate}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <select
                            value={t.column}
                            onChange={(e) => handleMoveContactTask(t.id, e.target.value as TaskItem['column'])}
                            className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-[11px] font-mono text-cyan-300 focus:outline-none"
                          >
                            <option value="Backlog">Backlog</option>
                            <option value="In Progress">In Progress</option>
                            <option value="Review & QA">Review &amp; QA</option>
                            <option value="Completed">Completed</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => {
                              const next = tasksRef.current.filter((x) => x.id !== t.id);
                              tasksRef.current = next;
                              setTasks(next);
                              tasksSync.writeLocal(next, true);
                              void tasksSync.deleteBackend(t.id);
                            }}
                            className="p-1 text-slate-500 hover:text-red-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Add Contact Modal */}
      {isAddModalOpen && (
        <div
          onClick={() => setIsAddModalOpen(false)}
          className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-10 sm:pt-16 pb-12 bg-slate-950/85 backdrop-blur-md animate-fade-in overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-md w-full p-6 sm:p-7 rounded-2xl bg-[#090f1a] border border-[#1f2d40] shadow-2xl space-y-5 shadow-cyan-950/40 relative"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Plus className="w-4 h-4 text-cyan-400" />
                Add New Contact
              </h3>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="text-slate-500 hover:text-white p-1 text-xs cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateContact} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. David Vance"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Job Title</label>
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Chief Technology Officer"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Company / Organization</label>
                <input
                  type="text"
                  value={newCompany}
                  onChange={(e) => setNewCompany(e.target.value)}
                  placeholder="e.g. Acme Cloud Corp"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Email</label>
                <input
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="dvance@acme.com"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-cyan-500 font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Phone / WhatsApp Number</label>
                <input
                  type="text"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-cyan-500 font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Category</label>
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as ContactCategory)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
                >
                  <option value="Client">Client</option>
                  <option value="Investor / Board">Investor / Board</option>
                  <option value="Vendor">Vendor</option>
                  <option value="Partner">Partner</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  placeholder="Optional customer notes..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-cyan-500 resize-none"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs text-slate-400 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs shadow-lg shadow-cyan-500/20 cursor-pointer"
                >
                  Save Contact
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
