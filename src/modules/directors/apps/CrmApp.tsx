import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Plus,
  Search,
  Clock,
  Check,
  MoreHorizontal,
  Flame,
  DollarSign,
  Filter,
  X,
  RotateCcw,
  Trash2,
  ArrowRight,
  TrendingUp,
  CheckCircle2,
  Building2,
  Calendar,
  Sparkles,
  XCircle,
  Phone,
  UserCheck,
  Pencil
} from 'lucide-react';
import { auditLogService } from '@/services/auditLogService';
import {
  CRM_STORAGE_KEY,
  CRM_UPDATED_EVENT,
  deleteDealFromBackend,
  fetchAndMergeBackendDeals,
  formatDealUsd,
  readLocalDeals,
  upsertDealToBackend,
  writeLocalDeals
} from '@/services/crmSyncService';
import {
  CONTACTS_UPDATED_EVENT,
  fetchAndMergeBackendContacts,
  findMatchingLocalContact,
  readLocalContacts,
  syncContactFromDealEdit,
  type ContactRecord
} from '@/services/contactsSyncService';

export type StageId = 'lead' | 'qualified' | 'proposal' | 'negotiation' | 'won' | 'lost';

export interface CrmDeal {
  id: string;
  contactId?: string;
  contactName?: string;
  contactEmail?: string;
  company: string;
  title: string;
  mobileNumber?: string;
  amount: number; // exact USD dollars (e.g. 999 or 25000)
  stage: StageId;
  probability: number; // e.g. 10, 30, 55, 75, 100, 0
  date: string;
  assignee: string; // e.g. SK, AO, DN, JL, MT
  avatarColor: string;
  assigneeColor: string;
  isHot?: boolean;
  isOverdue?: boolean;
  overdueText?: string;
  wonDate?: string;
}

interface ColumnMeta {
  id: StageId;
  label: string;
  defaultProbability: number;
  dotColor: string;
  shadowColor: string;
}

const COLUMNS: ColumnMeta[] = [
  { id: 'lead', label: 'Lead', defaultProbability: 10, dotColor: 'bg-[#14b8a6]', shadowColor: 'shadow-[0_0_6px_#14b8a6]' },
  { id: 'qualified', label: 'Qualified', defaultProbability: 30, dotColor: 'bg-[#14b8a6]', shadowColor: 'shadow-[0_0_6px_#14b8a6]' },
  { id: 'proposal', label: 'Proposal', defaultProbability: 55, dotColor: 'bg-[#14b8a6]', shadowColor: 'shadow-[0_0_6px_#14b8a6]' },
  { id: 'negotiation', label: 'Negotiation', defaultProbability: 75, dotColor: 'bg-[#14b8a6]', shadowColor: 'shadow-[0_0_6px_#14b8a6]' },
  { id: 'won', label: 'Won', defaultProbability: 100, dotColor: 'bg-[#10b981]', shadowColor: 'shadow-[0_0_6px_#10b981]' },
  { id: 'lost', label: 'Lost', defaultProbability: 0, dotColor: 'bg-[#f43f5e]', shadowColor: 'shadow-[0_0_6px_#f43f5e]' }
];

const INITIAL_DEALS: CrmDeal[] = [];

const LOCAL_STORAGE_KEY = 'zynocs_crm_pipeline_v6';

// Smooth Number Counter Component with easing animation
const AnimatedAmount: React.FC<{
  value: number;
  prefix?: string;
  suffix?: string;
  className?: string;
}> = ({ value, prefix = '', suffix = '', className = '' }) => {
  const [displayValue, setDisplayValue] = useState(value);
  const prevValueRef = useRef(value);

  useEffect(() => {
    const startValue = prevValueRef.current;
    const endValue = value;
    if (Math.abs(startValue - endValue) < 0.01) {
      setDisplayValue(endValue);
      return;
    }

    prevValueRef.current = endValue;
    const duration = 500; // ms
    const startTime = performance.now();

    const animate = (currentTime: number) => {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);
      // Cubic ease out
      const easeProgress = 1 - Math.pow(1 - progress, 3);
      const current = startValue + (endValue - startValue) * easeProgress;
      setDisplayValue(current);

      if (progress < 1) {
        requestAnimationFrame(animate);
      } else {
        setDisplayValue(endValue);
      }
    };

    const animId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(animId);
  }, [value]);

  const formatted =
    Math.abs(displayValue - value) < 0.5
      ? formatDealUsd(value)
      : `$${Math.round(displayValue).toLocaleString('en-US')}`;

  return (
    <span className={`inline-block tabular-nums transition-colors duration-200 ${className}`}>
      {prefix}{formatted}{suffix}
    </span>
  );
};

export const CrmApp: React.FC = () => {
  const [deals, setDeals] = useState<CrmDeal[]>(() => {
    const saved = readLocalDeals<CrmDeal>();
    return saved.length > 0 ? saved : INITIAL_DEALS;
  });
  const dealsRef = useRef<CrmDeal[]>(deals);
  const [contacts, setContacts] = useState<ContactRecord[]>(() => readLocalContacts());
  const contactsRef = useRef<ContactRecord[]>(contacts);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedAssignee, setSelectedAssignee] = useState<string>('all');
  const [activeJumpStage, setActiveJumpStage] = useState<StageId>('lead');
  const columnRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [moveMenu, setMoveMenu] = useState<{
    deal: CrmDeal;
    top: number;
    left: number;
  } | null>(null);

  // Drag and Drop States
  const [draggedDealId, setDraggedDealId] = useState<string | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<StageId | null>(null);

  // Selected deal for inspection modal
  const [activeDeal, setActiveDeal] = useState<CrmDeal | null>(null);
  const [editCompany, setEditCompany] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [isEditingHeader, setIsEditingHeader] = useState(false);
  const [editAmount, setEditAmount] = useState('');
  const [editMobile, setEditMobile] = useState('');
  const [editContactId, setEditContactId] = useState('');
  const [editSaved, setEditSaved] = useState(false);

  // Create deal modal state
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [newContactId, setNewContactId] = useState('');
  const [newCompany, setNewCompany] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newMobileNumber, setNewMobileNumber] = useState('');
  const [newAmount, setNewAmount] = useState('');
  const [newStage, setNewStage] = useState<StageId>('lead');
  const [newAssignee, setNewAssignee] = useState('MK');
  const [newIsHot, setNewIsHot] = useState(false);

  useEffect(() => {
    if (activeDeal) {
      setEditCompany(activeDeal.company || '');
      setEditTitle(activeDeal.title || '');
      setIsEditingHeader(false);
      setEditAmount(activeDeal.amount > 0 ? String(activeDeal.amount) : '');
      setEditMobile(activeDeal.mobileNumber || '');
      const matched = findMatchingLocalContact(
        {
          contactId: activeDeal.contactId,
          phone: activeDeal.mobileNumber,
          company: activeDeal.company
        },
        contactsRef.current
      );
      setEditContactId(activeDeal.contactId || matched?.id || '');
      setEditSaved(false);
    }
  }, [activeDeal?.id]);

  // Listen for real-time external updates (e.g. from public Contact form, backend API, or other tabs)
  useEffect(() => {
    let isMounted = true;

    const handleSync = () => {
      try {
        const saved = localStorage.getItem(CRM_STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          setDeals((prev) => {
            if (JSON.stringify(prev) === saved) return prev;
            dealsRef.current = parsed;
            return parsed;
          });
        }
      } catch (e) {
        console.error('Failed to sync CRM deals from storage:', e);
      }
    };

    const syncContacts = () => {
      const latest = readLocalContacts();
      setContacts((prev) => {
        if (JSON.stringify(prev) === JSON.stringify(latest)) return prev;
        contactsRef.current = latest;
        return latest;
      });
    };

    const fetchBackendLeads = async () => {
      const [merged, mergedContacts] = await Promise.all([
        fetchAndMergeBackendDeals(dealsRef.current),
        fetchAndMergeBackendContacts(contactsRef.current)
      ]);
      if (merged && isMounted) {
        dealsRef.current = merged;
        setDeals(merged);
      }
      if (mergedContacts && isMounted) {
        contactsRef.current = mergedContacts;
        setContacts(mergedContacts);
      }
    };

    // Initial fetch
    fetchBackendLeads();

    window.addEventListener('storage', handleSync);
    window.addEventListener(CRM_UPDATED_EVENT, handleSync);
    window.addEventListener(CONTACTS_UPDATED_EVENT, syncContacts);
    window.addEventListener('focus', fetchBackendLeads);

    // Poll every 3 seconds while CrmApp is mounted to bridge Incognito and cross-subdomain windows
    const pollId = setInterval(fetchBackendLeads, 3000);

    return () => {
      isMounted = false;
      window.removeEventListener('storage', handleSync);
      window.removeEventListener(CRM_UPDATED_EVENT, handleSync);
      window.removeEventListener(CONTACTS_UPDATED_EVENT, syncContacts);
      window.removeEventListener('focus', fetchBackendLeads);
      clearInterval(pollId);
    };
  }, []);

  // Keep ref and localStorage synchronized
  useEffect(() => {
    dealsRef.current = deals;
    writeLocalDeals(deals, false);
    if (activeDeal && !isEditingHeader) {
      const updatedActive = deals.find((d) => d.id === activeDeal.id);
      if (
        updatedActive &&
        (updatedActive.company !== activeDeal.company ||
          updatedActive.title !== activeDeal.title ||
          updatedActive.mobileNumber !== activeDeal.mobileNumber ||
          updatedActive.contactId !== activeDeal.contactId)
      ) {
        setActiveDeal(updatedActive);
        setEditCompany(updatedActive.company || '');
        setEditTitle(updatedActive.title || '');
        if (updatedActive.contactId) setEditContactId(updatedActive.contactId);
      }
    }
  }, [deals]);

  // Shared stage transition helper (used by both Drag & Drop and Quick Move)
  const transitionDealStage = (dealId: string, targetStage: StageId) => {
    const existingDeal = dealsRef.current.find((d) => d.id === dealId);
    if (!existingDeal) return;

    const targetMeta = COLUMNS.find((c) => c.id === targetStage);
    const prob = targetMeta ? targetMeta.defaultProbability : existingDeal.probability;

    let dateStr = existingDeal.date;
    const today = new Date();
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

    if (targetStage === 'won' && !existingDeal.wonDate) {
      dateStr = `Won ${monthNames[today.getMonth()]} ${today.getDate()}`;
    } else if (targetStage === 'lost' && !existingDeal.date.startsWith('Lost')) {
      dateStr = `Lost ${monthNames[today.getMonth()]} ${today.getDate()}`;
    } else if (targetStage !== 'won' && targetStage !== 'lost' && (existingDeal.date.startsWith('Won ') || existingDeal.date.startsWith('Lost '))) {
      dateStr = 'Today';
    }

    const updatedDeal: CrmDeal = {
      ...existingDeal,
      stage: targetStage,
      probability: prob,
      date: dateStr,
      wonDate: targetStage === 'won' ? dateStr : undefined
    };

    if (existingDeal.stage !== targetStage) {
      auditLogService.logAction({
        actor: {
          name: existingDeal.assignee === 'MK' ? 'Mohammed Khaja Moinuddin' : 'Alex Rivera',
          email: existingDeal.assignee === 'MK' ? 'mohammed@zynocs.com' : 'alex.rivera@zynocs.com',
          role: existingDeal.assignee === 'MK' ? 'Founder & Chairperson' : 'Lead Account Executive',
          department: 'Sales & Client Acquisition',
          avatarInitials: existingDeal.assignee || 'SE'
        },
        category: 'CRM_PIPELINE',
        action: 'DEAL_STAGE_TRANSITION',
        entity: `CrmDeal #${existingDeal.company}`,
        summary: `Moved enterprise lead '${existingDeal.company} - ${existingDeal.title}' from stage '${existingDeal.stage.toUpperCase()}' to '${targetStage.toUpperCase()}' (${formatDealUsd(existingDeal.amount)})`,
        details: { fromStage: existingDeal.stage, toStage: targetStage, amount: existingDeal.amount },
        node: 'work.zynocs.com',
        severity: targetStage === 'won' ? 'SUCCESS' : targetStage === 'lost' ? 'WARNING' : 'INFO'
      });
    }

    const nextDeals = dealsRef.current.map((d) => (d.id === dealId ? updatedDeal : d));
    dealsRef.current = nextDeals;
    setDeals(nextDeals);
    writeLocalDeals(nextDeals, true);
    void upsertDealToBackend(updatedDeal);
  };

  // Drag handlers
  const handleDragStart = (e: React.DragEvent, dealId: string) => {
    setDraggedDealId(dealId);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', dealId);
  };

  const handleDragOver = (e: React.DragEvent, colId: StageId) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverColumn !== colId) {
      setDragOverColumn(colId);
    }
  };

  const handleDragLeave = (e: React.DragEvent, colId: StageId) => {
    e.preventDefault();
    if (dragOverColumn === colId) {
      setDragOverColumn(null);
    }
  };

  const handleDrop = (e: React.DragEvent, targetStage: StageId) => {
    e.preventDefault();
    setDragOverColumn(null);
    const dealId = draggedDealId || e.dataTransfer.getData('text/plain');
    if (dealId) {
      transitionDealStage(dealId, targetStage);
    }
    setDraggedDealId(null);
  };

  const handleDragEnd = () => {
    setDraggedDealId(null);
    setDragOverColumn(null);
  };

  // Quick Move Action
  const handleQuickMove = (dealId: string, targetStage: StageId) => {
    transitionDealStage(dealId, targetStage);
  };

  const handleDeleteDeal = (dealId: string) => {
    const nextDeals = dealsRef.current.filter((d) => d.id !== dealId);
    dealsRef.current = nextDeals;
    setDeals(nextDeals);
    setActiveDeal(null);
    writeLocalDeals(nextDeals, true);
    void deleteDealFromBackend(dealId);
  };

  const commitActiveDealEdits = async () => {
    if (!activeDeal) return;

    const nextCompany = editCompany.trim() || activeDeal.company;
    const nextTitle = editTitle.trim() || activeDeal.title;
    const parsed = parseFloat(editAmount);
    const nextAmount = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
    const nextMobile = editMobile.trim() || undefined;
    const nextContactId = editContactId.trim() || undefined;

    const targetContactId =
      nextContactId ||
      findMatchingLocalContact(
        {
          contactId: activeDeal.contactId,
          phone: nextMobile || activeDeal.mobileNumber,
          company: activeDeal.company
        },
        contactsRef.current
      )?.id;

    const updatedDeal: CrmDeal = {
      ...activeDeal,
      company: nextCompany,
      title: nextTitle,
      amount: nextAmount,
      mobileNumber: nextMobile,
      contactId: targetContactId
    };

    const nextDeals = dealsRef.current.map((d) => (d.id === activeDeal.id ? updatedDeal : d));
    dealsRef.current = nextDeals;
    setDeals(nextDeals);
    setActiveDeal(updatedDeal);
    setEditCompany(nextCompany);
    setEditTitle(nextTitle);
    if (targetContactId) setEditContactId(targetContactId);
    setIsEditingHeader(false);
    writeLocalDeals(nextDeals, true);

    auditLogService.logAction({
      actor: {
        name: updatedDeal.assignee === 'MK' ? 'Mohammed Khaja Moinuddin' : 'Alex Rivera',
        email: updatedDeal.assignee === 'MK' ? 'mohammed@zynocs.com' : 'alex.rivera@zynocs.com',
        role: updatedDeal.assignee === 'MK' ? 'Founder & Chairperson' : 'Lead Account Executive',
        department: 'Sales & Client Acquisition',
        avatarInitials: updatedDeal.assignee || 'SE'
      },
      category: 'CRM_PIPELINE',
      action: 'DEAL_UPDATED',
      entity: `CrmDeal #${updatedDeal.company}`,
      summary: `Updated deal '${updatedDeal.company} - ${updatedDeal.title}' (${formatDealUsd(nextAmount)})`,
      details: { company: nextCompany, title: nextTitle, amount: nextAmount, ...(nextMobile ? { mobileNumber: nextMobile } : {}) },
      node: 'work.zynocs.com',
      severity: 'INFO'
    });

    setEditSaved(true);
    setTimeout(() => setEditSaved(false), 2000);

    // Sync Contact FIRST, then Deal sequentially so backend /api/contacts & /api/crm/leads never race
    if (targetContactId) {
      await syncContactFromDealEdit({
        contactId: targetContactId,
        prevCompany: activeDeal.company,
        nextCompany,
        nextMobile,
        dealId: activeDeal.id
      });
    }

    await upsertDealToBackend({
      ...updatedDeal,
      syncContact: true,
      prevCompany: activeDeal.company
    } as CrmDeal);
  };

  const handleSaveDealEdits = (e: React.FormEvent) => {
    e.preventDefault();
    void commitActiveDealEdits();
  };

  const handleCreateDeal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCompany.trim() || !newTitle.trim()) return;

    const parsedRaw = parseFloat(newAmount);
    const parsedAmount = Number.isFinite(parsedRaw) && parsedRaw >= 0 ? parsedRaw : 0;
    const stageMeta = COLUMNS.find((c) => c.id === newStage);

    const colors = [
      'bg-[#9a3412] text-[#ffedd5]',
      'bg-[#14532d] text-[#dcfce7]',
      'bg-[#155e75] text-[#cffafe]',
      'bg-[#1e40af] text-[#dbeafe]',
      'bg-[#6b21a8] text-[#f3e8ff]',
      'bg-[#881337] text-[#ffe4e6]'
    ];
    const randomColor = colors[Math.floor(Math.random() * colors.length)];
    const isMK = newAssignee === 'MK';

    const trimmedMobile = newMobileNumber.trim();
    const chosenContact = newContactId
      ? contactsRef.current.find((c) => c.id === newContactId)
      : findMatchingLocalContact(
          { phone: trimmedMobile, company: newCompany.trim() },
          contactsRef.current
        );

    const newDealItem: CrmDeal = {
      id: `deal-${Date.now()}`,
      contactId: chosenContact?.id || (newContactId || undefined),
      contactName: chosenContact?.name,
      contactEmail: chosenContact?.email,
      company: newCompany.trim(),
      title: newTitle.trim(),
      mobileNumber: trimmedMobile || undefined,
      amount: parsedAmount,
      stage: newStage,
      probability: stageMeta ? stageMeta.defaultProbability : 10,
      date: newStage === 'won' ? 'Won Today' : newStage === 'lost' ? 'Lost Today' : 'Today',
      assignee: newAssignee,
      avatarColor: randomColor,
      assigneeColor: isMK ? 'bg-cyan-500/10 text-cyan-400 border-cyan-500/30' : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
      isHot: newIsHot
    };

    const nextDeals = [newDealItem, ...dealsRef.current];
    dealsRef.current = nextDeals;
    setDeals(nextDeals);
    writeLocalDeals(nextDeals, true);
    void upsertDealToBackend(newDealItem);

    auditLogService.logAction({
      actor: {
        name: isMK ? 'Mohammed Khaja Moinuddin' : 'Alex Rivera',
        email: isMK ? 'mohammed@zynocs.com' : 'alex.rivera@zynocs.com',
        role: isMK ? 'Founder & Chairperson' : 'Lead Account Executive',
        department: 'Sales & Client Acquisition',
        avatarInitials: newAssignee || 'SE'
      },
      category: 'CRM_PIPELINE',
      action: 'DEAL_CREATED',
      entity: `CrmDeal #${newDealItem.company}`,
      summary: `Created new deal '${newDealItem.company} - ${newDealItem.title}' with pipeline value ${formatDealUsd(parsedAmount)} in stage '${newStage.toUpperCase()}'`,
      details: { stage: newStage, amount: parsedAmount, ...(trimmedMobile ? { mobileNumber: trimmedMobile } : {}) },
      node: 'work.zynocs.com',
      severity: 'INFO'
    });

    setCreateModalOpen(false);
    setNewContactId('');
    setNewCompany('');
    setNewTitle('');
    setNewMobileNumber('');
    setNewAmount('');
    setNewStage('lead');
    setNewIsHot(false);
  };

  // Filter deals
  const filteredDeals = deals.filter((deal) => {
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      deal.company.toLowerCase().includes(q) ||
      deal.title.toLowerCase().includes(q) ||
      (deal.mobileNumber || '').toLowerCase().includes(q);
    const matchesAssignee = selectedAssignee === 'all' || deal.assignee === selectedAssignee;
    return matchesSearch && matchesAssignee;
  });

  // Calculate totals
  const totalPipelineValue = deals.reduce((sum, d) => sum + d.amount, 0);
  const wonValue = deals.filter((d) => d.stage === 'won').reduce((sum, d) => sum + d.amount, 0);
  const lostValue = deals.filter((d) => d.stage === 'lost').reduce((sum, d) => sum + d.amount, 0);
  const activeDeals = deals.filter((d) => d.stage !== 'won' && d.stage !== 'lost');
  const weightedValue = activeDeals.reduce((sum, d) => sum + (d.amount * d.probability) / 100, 0);

  return (
    <div className="space-y-4 sm:space-y-6 select-none animate-fade-in font-sans min-w-0">

      {/* Top Header & Telemetry Bar */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 p-4 sm:p-5 rounded-2xl sm:rounded-3xl bg-[#090f1a] border border-[#182334] shadow-2xl backdrop-blur-xl">
        <div className="space-y-1.5 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full bg-[#14b8a6] animate-pulse shadow-[0_0_8px_#14b8a6] shrink-0" />
            <span className="font-mono text-[#14b8a6] font-bold uppercase tracking-wider text-[10px] sm:text-[11px] bg-[#0c1f25] px-2.5 py-0.5 rounded-full border border-[#14b8a6]/30">
              Interactive 6-Stage Pipeline
            </span>
            <span className="text-xs text-slate-400 font-mono hidden sm:inline">
              Smooth Drag & Drop • Animated Totals
            </span>
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight flex items-center gap-2">
            Client Deal Pipeline
          </h2>
        </div>

        {/* Financial Metrics Strip with Smooth Rolling Numbers */}
        <div className="flex flex-col sm:flex-row xl:items-center gap-2.5 sm:gap-3 w-full xl:w-auto">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5 flex-1 xl:flex-initial">
            <div className="px-3 sm:px-3.5 py-2 rounded-xl bg-[#0e1724] border border-[#1c293d] space-y-0.5 min-w-0">
              <span className="text-[9px] sm:text-[10px] font-mono text-slate-400 uppercase tracking-wider block truncate">Total Pipeline</span>
              <span className="text-sm sm:text-base font-bold text-white font-mono block">
                <AnimatedAmount value={totalPipelineValue} />
              </span>
            </div>

            <div className="px-3 sm:px-3.5 py-2 rounded-xl bg-[#0e1724] border border-[#1c293d] space-y-0.5 min-w-0">
              <span className="text-[9px] sm:text-[10px] font-mono text-slate-400 uppercase tracking-wider block truncate">Active Weighted</span>
              <span className="text-sm sm:text-base font-bold text-cyan-400 font-mono block">
                <AnimatedAmount value={weightedValue} />
              </span>
            </div>

            <div className="px-3 sm:px-3.5 py-2 rounded-xl bg-[#0e1724] border border-[#1c293d] space-y-0.5 min-w-0">
              <span className="text-[9px] sm:text-[10px] font-mono text-emerald-400 uppercase tracking-wider block truncate">Closed & Won</span>
              <span className="text-sm sm:text-base font-bold text-emerald-400 font-mono block">
                <AnimatedAmount value={wonValue} />
              </span>
            </div>

            <div className="px-3 sm:px-3.5 py-2 rounded-xl bg-[#0e1724] border border-[#1c293d] space-y-0.5 min-w-0">
              <span className="text-[9px] sm:text-[10px] font-mono text-rose-400 uppercase tracking-wider block truncate">Closed & Lost</span>
              <span className="text-sm sm:text-base font-bold text-rose-400 font-mono block">
                <AnimatedAmount value={lostValue} />
              </span>
            </div>
          </div>

          <div className="flex items-center shrink-0">
            <button
              onClick={() => setCreateModalOpen(true)}
              className="w-full sm:w-auto justify-center px-4 py-2.5 rounded-xl bg-[#14b8a6] hover:bg-[#0d9488] text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow-lg shadow-[#14b8a6]/25 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Add Deal</span>
            </button>
          </div>
        </div>
      </div>

      {/* Search Bar & Mobile/Tablet Stage Filter Pills */}
      <div className="flex flex-col gap-3 px-0.5 sm:px-1">
        <div className="flex items-center justify-between gap-3">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search deals or client..."
              className="w-full bg-[#090f1a] border border-[#182334] rounded-xl pl-9 pr-8 py-2.5 sm:py-2 text-sm sm:text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#14b8a6] transition-all font-mono"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <span className="text-[11px] font-mono text-slate-500 hidden md:inline xl:hidden shrink-0">
            Swipe columns or tap ••• to move stage
          </span>
        </div>

        {/* Mobile & Tablet Horizontal Stage Quick-Jump Bar (Hidden on xl desktop) */}
        <div className="flex xl:hidden items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {COLUMNS.map((col) => {
            const count = filteredDeals.filter((d) => d.stage === col.id).length;
            const isActive = activeJumpStage === col.id;
            return (
              <button
                key={col.id}
                type="button"
                onClick={() => {
                  setActiveJumpStage(col.id);
                  columnRefs.current[col.id]?.scrollIntoView({
                    behavior: 'smooth',
                    inline: 'start',
                    block: 'nearest'
                  });
                }}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-mono font-bold whitespace-nowrap border transition-all flex items-center gap-1.5 shrink-0 cursor-pointer ${isActive
                    ? col.id === 'lost'
                      ? 'bg-rose-500 text-white border-rose-500 shadow-md shadow-rose-500/20'
                      : 'bg-[#14b8a6] text-slate-950 border-[#14b8a6] shadow-md shadow-[#14b8a6]/20'
                    : 'bg-[#090f1a] text-slate-400 border-[#182334] hover:text-white hover:border-slate-700'
                  }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-slate-950' : col.dotColor}`} />
                <span>{col.label}</span>
                <span className={`text-[10px] ${isActive ? 'opacity-80' : 'text-slate-500'}`}>({count})</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 6-COLUMN KANBAN BOARD (Vertical Side-by-Side Columns on Mobile, Tablet & Desktop) */}
      {/* ========================================================================= */}
      <div className="flex xl:grid xl:grid-cols-6 gap-3.5 overflow-x-auto xl:overflow-visible snap-x snap-mandatory pb-4 no-scrollbar">
        {COLUMNS.map((col) => {
          const colDeals = filteredDeals.filter((d) => d.stage === col.id);
          const colTotal = colDeals.reduce((sum, d) => sum + d.amount, 0);
          const isOver = dragOverColumn === col.id;
          const isLostCol = col.id === 'lost';
          const isWonCol = col.id === 'won';

          return (
            <div
              key={col.id}
              ref={(el) => {
                columnRefs.current[col.id] = el;
              }}
              onDragOver={(e) => handleDragOver(e, col.id)}
              onDragLeave={(e) => handleDragLeave(e, col.id)}
              onDrop={(e) => handleDrop(e, col.id)}
              className={`w-[82vw] max-w-[330px] sm:w-[300px] lg:w-[310px] xl:w-auto xl:max-w-none shrink-0 snap-start flex flex-col rounded-2xl bg-[#090f1a] border transition-all duration-300 min-w-0 min-h-[480px] sm:min-h-[540px] xl:min-h-[580px] ${isOver
                  ? isLostCol
                    ? 'border-rose-500 bg-[#160c12] ring-2 ring-rose-500/40 shadow-xl shadow-rose-500/10 scale-[1.01]'
                    : 'border-[#14b8a6] bg-[#0c1624] ring-2 ring-[#14b8a6]/40 shadow-xl shadow-[#14b8a6]/10 scale-[1.01]'
                  : 'border-[#162030]'
                }`}
            >
              {/* Column Header with Smooth Counter */}
              <div className="p-3.5 border-b border-[#141e2e] space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`w-2 h-2 rounded-full shrink-0 ${col.dotColor} ${col.shadowColor}`} />
                    <span className="text-sm font-bold text-slate-200 tracking-tight truncate">
                      {col.label}
                    </span>
                  </div>

                  <span className={`px-2 py-0.5 rounded-md text-[11px] font-mono font-bold border transition-colors shrink-0 ${isLostCol
                      ? 'bg-rose-950/40 border-rose-500/30 text-rose-300'
                      : isWonCol
                        ? 'bg-emerald-950/40 border-emerald-500/30 text-emerald-300'
                        : 'bg-[#141d2b] border-[#1f2d40] text-slate-300'
                    }`}>
                    {colDeals.length}
                  </span>
                </div>

                <div className="text-xs font-mono pl-4">
                  <AnimatedAmount
                    value={colTotal}
                    className={
                      isWonCol
                        ? 'text-[#2dd4bf] font-bold'
                        : isLostCol
                          ? 'text-rose-400 font-bold'
                          : 'text-slate-400'
                    }
                  />
                </div>
              </div>

              {/* Column Cards Drop Area with Smooth Transitions */}
              <div className="p-2.5 flex-1 space-y-2.5 overflow-y-auto max-h-[540px] xl:max-h-[780px]">
                {colDeals.map((deal) => {
                  const isDragging = draggedDealId === deal.id;
                  const isMenuOpen = moveMenu?.deal.id === deal.id;

                  return (
                    <div
                      key={deal.id}
                      draggable={true}
                      onDragStart={(e) => handleDragStart(e, deal.id)}
                      onDragEnd={handleDragEnd}
                      onClick={() => setActiveDeal(deal)}
                      className={`group relative p-3.5 rounded-xl bg-[#111927] border border-[#1b283b] hover:border-slate-700 hover:shadow-xl hover:shadow-black/40 transition-all duration-300 ease-out cursor-pointer xl:cursor-grab xl:active:cursor-grabbing min-w-0 ${isDragging ? 'opacity-30 scale-95 ring-2 ring-[#14b8a6]' : ''
                        } ${isMenuOpen ? 'border-slate-600' : ''} ${isLostCol ? 'hover:border-rose-500/40' : ''}`}
                    >
                      {/* Top Row: Avatar Initial + Company & Deal Title + Three-Dot Move Trigger */}
                      <div className="flex items-start justify-between gap-2 min-w-0">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {/* Company Letter Initial Circle */}
                          <div className={`w-7 h-7 sm:w-6 sm:h-6 rounded-md flex items-center justify-center text-xs font-bold shrink-0 shadow-sm ${deal.avatarColor}`}>
                            {deal.company.charAt(0)}
                          </div>

                          <div className="min-w-0">
                            <span className="text-[11px] text-slate-400 truncate block leading-tight">
                              {deal.company}
                            </span>
                            <span className="text-xs font-bold text-white block truncate leading-tight mt-0.5 group-hover:text-[#2dd4bf] transition-colors">
                              {deal.title}
                            </span>
                          </div>
                        </div>

                        {/* Three Dots Popover Button (Opens MOVE TO Menu) */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (isMenuOpen) {
                              setMoveMenu(null);
                              return;
                            }
                            const rect = e.currentTarget.getBoundingClientRect();
                            const menuWidth = 208;
                            const menuHeight = 276;
                            const openUpward = rect.bottom + 6 + menuHeight > window.innerHeight - 12 && rect.top > menuHeight;
                            const top = openUpward
                              ? Math.max(12, rect.top - menuHeight - 6)
                              : Math.min(rect.bottom + 6, window.innerHeight - menuHeight - 12);
                            const left = Math.min(
                              Math.max(12, rect.right - menuWidth),
                              window.innerWidth - menuWidth - 12
                            );
                            setMoveMenu({ deal, top, left });
                          }}
                          className={`p-1.5 rounded-lg transition-colors shrink-0 -mr-0.5 -mt-0.5 cursor-pointer ${isMenuOpen
                              ? 'bg-[#1f2c40] text-white'
                              : 'text-slate-400 hover:text-white bg-[#172132]/70 hover:bg-[#1f2c40]'
                            }`}
                          title="Move Stage"
                          aria-label={`Move ${deal.company} stage`}
                        >
                          <MoreHorizontal className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                        </button>
                      </div>

                      {/* Middle Row: Amount & Probability */}
                      <div className="flex items-baseline justify-between mt-3 mb-1 gap-2">
                        {deal.amount > 0 ? (
                          <span className={`text-base font-extrabold font-mono tracking-tight ${isWonCol ? 'text-[#2dd4bf]' : isLostCol ? 'text-rose-400' : 'text-white'
                            }`}>
                            {formatDealUsd(deal.amount)}
                          </span>
                        ) : (
                          <span className="text-[11px] font-mono font-semibold text-amber-300/90 bg-amber-500/10 border border-amber-500/25 px-2 py-0.5 rounded-md">
                            Pending Value
                          </span>
                        )}

                        <span className={`text-[11px] font-mono shrink-0 ${isLostCol ? 'text-rose-400/80' : 'text-slate-400'}`}>
                          {deal.probability}% likely
                        </span>
                      </div>

                      {deal.mobileNumber && (
                        <div className="flex items-center gap-1.5 text-[11px] font-mono text-slate-300 mt-1 truncate">
                          <Phone className="w-3 h-3 text-teal-400 shrink-0" />
                          <span className="truncate">{deal.mobileNumber}</span>
                        </div>
                      )}

                      {(() => {
                        const linkedContact = deal.contactId
                          ? contacts.find((c) => c.id === deal.contactId)
                          : undefined;
                        if (!linkedContact) return null;
                        return (
                          <div className="flex items-center gap-1.5 text-[10px] font-mono text-cyan-300/90 mt-1 truncate">
                            <UserCheck className="w-3 h-3 text-cyan-400 shrink-0" />
                            <span className="truncate">Contact: {linkedContact.name}</span>
                          </div>
                        );
                      })()}

                      {/* Progress Bar */}
                      <div className="w-full h-1 bg-[#1a2536] rounded-full overflow-hidden my-2">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ease-out ${isLostCol ? 'bg-rose-500/60' : 'bg-[#2dd4bf]'
                            }`}
                          style={{ width: `${deal.probability}%` }}
                        />
                      </div>

                      {/* Bottom Row: Date / Hot / Overdue Badge */}
                      <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                        <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                          <span className={`text-[11px] font-mono flex items-center gap-1 ${isLostCol ? 'text-rose-400/80' : 'text-slate-400'
                            }`}>
                            <Clock className="w-3 h-3 text-slate-500 shrink-0" />
                            <span className="truncate">{deal.date}</span>
                          </span>

                          {deal.isHot && !isLostCol && (
                            <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold font-mono bg-[#450a0a] text-[#f87171] border border-[#ef4444]/30 flex items-center gap-0.5 shrink-0">
                              <Flame className="w-2.5 h-2.5 fill-[#f87171]" />
                              <span>Hot</span>
                            </span>
                          )}

                          {deal.isOverdue && !isLostCol && (
                            <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold font-mono bg-[#450a0a] text-[#f87171] border border-[#ef4444]/30 shrink-0">
                              {deal.overdueText || 'Overdue'}
                            </span>
                          )}

                          {isLostCol && (
                            <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold font-mono bg-rose-950/40 text-rose-300 border border-rose-500/30 shrink-0">
                              Lost
                            </span>
                          )}
                        </div>
                      </div>

                    </div>
                  );
                })}

                {/* Empty State / Drop Target Indicator */}
                {colDeals.length === 0 && (
                  <div className={`h-36 rounded-xl border-2 border-dashed flex flex-col items-center justify-center p-4 text-center transition-all duration-300 ${isOver
                      ? isLostCol
                        ? 'border-rose-500 bg-[#1a0e14] text-rose-400'
                        : 'border-[#14b8a6] bg-[#0c1624] text-[#14b8a6]'
                      : 'border-[#182334] text-slate-600'
                    }`}>
                    <span className="text-xs font-mono font-medium">Drop deal here</span>
                    <span className="text-[10px] text-slate-500 mt-1">Updates stage to {col.label}</span>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* ========================================================================= */}
      {/* INSPECT / EDIT DEAL MODAL */}
      {/* ========================================================================= */}
      {activeDeal && (
        <div
          onClick={() => setActiveDeal(null)}
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-end sm:items-center justify-center p-2.5 sm:p-4 overflow-y-auto animate-fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="p-4 sm:p-7 rounded-2xl bg-[#090f1a] border border-[#1f2d40] shadow-2xl max-w-lg w-full max-h-[90dvh] overflow-y-auto space-y-4 sm:space-y-5 shadow-cyan-950/40 relative"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0 flex-1">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-sm font-bold shadow-md shrink-0 ${activeDeal.avatarColor}`}>
                  {(isEditingHeader ? editCompany : activeDeal.company).charAt(0) || 'D'}
                </div>

                {isEditingHeader ? (
                  <div className="min-w-0 flex-1 space-y-2 bg-[#0e1724] p-3 rounded-xl border border-teal-500/30">
                    <div>
                      <label className="text-[10px] font-mono text-slate-400 uppercase block mb-1">
                        Client / Company Name
                      </label>
                      <input
                        type="text"
                        value={editCompany}
                        onChange={(e) => setEditCompany(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void commitActiveDealEdits();
                          } else if (e.key === 'Escape') {
                            setEditCompany(activeDeal.company);
                            setEditTitle(activeDeal.title);
                            setIsEditingHeader(false);
                          }
                        }}
                        autoFocus
                        placeholder="Client or company name"
                        className="w-full bg-[#090f1a] border border-[#1f2d40] rounded-lg px-2.5 py-1.5 text-sm font-bold text-white focus:outline-none focus:border-[#14b8a6]"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-mono text-slate-400 uppercase block mb-1">
                        Requirement / Deal Title
                      </label>
                      <input
                        type="text"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void commitActiveDealEdits();
                          } else if (e.key === 'Escape') {
                            setEditCompany(activeDeal.company);
                            setEditTitle(activeDeal.title);
                            setIsEditingHeader(false);
                          }
                        }}
                        placeholder="Project requirement or scope"
                        className="w-full bg-[#090f1a] border border-[#1f2d40] rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-200 focus:outline-none focus:border-[#14b8a6]"
                      />
                    </div>
                    <div className="flex items-center justify-end gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditCompany(activeDeal.company);
                          setEditTitle(activeDeal.title);
                          setIsEditingHeader(false);
                        }}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-mono text-slate-400 hover:text-white cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => void commitActiveDealEdits()}
                        className="px-3 py-1 rounded-lg bg-[#14b8a6] hover:bg-[#0d9488] text-slate-950 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Check className="w-3 h-3" />
                        <span>Save</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="text-base sm:text-lg font-bold text-white leading-tight break-words">
                        {activeDeal.company}
                      </h3>
                      <button
                        type="button"
                        onClick={() => setIsEditingHeader(true)}
                        title="Edit name & requirement"
                        aria-label="Edit deal name and requirement"
                        className="p-1.5 rounded-lg bg-slate-800/80 hover:bg-teal-500/20 text-slate-300 hover:text-teal-300 border border-slate-700/80 hover:border-teal-500/40 transition-all shrink-0 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <span
                      onClick={() => setIsEditingHeader(true)}
                      title="Click to edit requirement"
                      className="text-xs text-slate-400 hover:text-slate-200 font-mono block break-words mt-0.5 cursor-pointer transition-colors"
                    >
                      {activeDeal.title}
                    </span>
                  </div>
                )}
              </div>

              <button
                onClick={() => setActiveDeal(null)}
                className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Stage Quick Switcher (All 6 Stages) */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-mono text-slate-400 uppercase tracking-wider block font-bold">
                Move Stage:
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-1.5 sm:gap-1 bg-[#0e1724] p-1.5 sm:p-1 rounded-xl border border-[#1c293d]">
                {COLUMNS.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => {
                      handleQuickMove(activeDeal.id, c.id);
                      setActiveDeal((prev) => prev ? { ...prev, stage: c.id, probability: c.defaultProbability } : null);
                    }}
                    className={`py-2 sm:py-1.5 px-1.5 text-[11px] sm:text-[10px] font-mono rounded-lg transition-all font-bold whitespace-nowrap cursor-pointer ${activeDeal.stage === c.id
                        ? c.id === 'lost'
                          ? 'bg-rose-500 text-white shadow-md shadow-rose-500/20'
                          : 'bg-[#14b8a6] text-slate-950 shadow-md shadow-[#14b8a6]/20'
                        : 'text-slate-400 hover:text-white hover:bg-slate-800'
                      }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Deal Details & Inline Valuation / Contact Update Form */}
            <form onSubmit={handleSaveDealEdits} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 sm:p-3.5 rounded-2xl bg-[#0e1724] border border-[#1c293d] text-xs font-mono">
                <div>
                  <label className="text-slate-400 block text-[10px] uppercase tracking-wider mb-1 font-bold">
                    Deal Value (USD)
                  </label>
                  <div className="relative">
                    <DollarSign className="w-3.5 h-3.5 text-emerald-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={editAmount}
                      onChange={(e) => setEditAmount(e.target.value)}
                      placeholder="Set value (e.g. 999)"
                      className="w-full bg-[#090f1a] border border-[#1f2d40] rounded-xl pl-8 pr-2.5 py-2 text-sm sm:text-xs text-white font-mono placeholder-slate-500 focus:outline-none focus:border-[#14b8a6]"
                    />
                  </div>
                  <span className="text-[10px] text-slate-500 mt-1 block">
                    {parseFloat(editAmount) > 0 ? `${formatDealUsd(parseFloat(editAmount))} USD` : 'Pending valuation ($0)'}
                  </span>
                </div>

                <div>
                  <label className="text-slate-400 block text-[10px] uppercase tracking-wider mb-1 font-bold">
                    Mobile / WhatsApp
                  </label>
                  <div className="relative">
                    <Phone className="w-3.5 h-3.5 text-teal-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="tel"
                      value={editMobile}
                      onChange={(e) => setEditMobile(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full bg-[#090f1a] border border-[#1f2d40] rounded-xl pl-8 pr-2.5 py-2 text-sm sm:text-xs text-white font-mono placeholder-slate-500 focus:outline-none focus:border-[#14b8a6]"
                    />
                  </div>
                  {activeDeal.mobileNumber && (
                    <a
                      href={`tel:${activeDeal.mobileNumber.replace(/[^\d+]/g, '')}`}
                      className="inline-flex items-center gap-1 text-[10px] text-teal-400 hover:text-teal-300 mt-1"
                    >
                      <Phone className="w-2.5 h-2.5" />
                      <span>Tap to call {activeDeal.mobileNumber}</span>
                    </a>
                  )}
                </div>

                <div>
                  <span className="text-slate-500 block text-[10px]">Win Probability</span>
                  <span className={`text-sm font-bold block mt-0.5 ${activeDeal.stage === 'lost' ? 'text-rose-400' : 'text-[#2dd4bf]'}`}>
                    {activeDeal.probability}%
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px]">Target Date</span>
                  <span className="text-xs sm:text-sm font-bold text-slate-200 block mt-0.5">{activeDeal.date}</span>
                </div>
                <div className="sm:col-span-2 pt-1 border-t border-[#182334]">
                  <label className="text-slate-400 block text-[10px] uppercase tracking-wider mb-1 font-bold flex items-center gap-1.5">
                    <UserCheck className="w-3 h-3 text-cyan-400" />
                    <span>Linked Contact Profile</span>
                  </label>
                  <select
                    value={editContactId}
                    onChange={(e) => setEditContactId(e.target.value)}
                    className="w-full bg-[#090f1a] border border-[#1f2d40] rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-[#14b8a6]"
                  >
                    <option value="">Auto-create / match contact on save</option>
                    {contacts.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} — {c.company} {c.phone ? `(${c.phone})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2">
                {editSaved && (
                  <span className="text-xs font-mono text-emerald-400 flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" /> Saved to CRM
                  </span>
                )}
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-teal-300 border border-teal-500/30 text-xs font-bold transition-all cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </form>

            {/* Actions */}
            <div className="pt-2 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
              <button
                onClick={() => handleDeleteDeal(activeDeal.id)}
                className="px-4 py-2.5 sm:py-2 rounded-xl bg-red-950/40 hover:bg-red-900/40 text-red-400 border border-red-500/30 text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Deal</span>
              </button>

              <button
                onClick={() => setActiveDeal(null)}
                className="px-5 py-2.5 sm:py-2 rounded-xl bg-[#14b8a6] hover:bg-[#0d9488] text-slate-950 font-bold text-xs shadow-md shadow-[#14b8a6]/25 transition-all cursor-pointer text-center"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* CREATE NEW DEAL MODAL */}
      {/* ========================================================================= */}
      {createModalOpen && (
        <div
          onClick={() => setCreateModalOpen(false)}
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-end sm:items-center justify-center p-2.5 sm:p-4 overflow-y-auto animate-fade-in"
        >
          <form
            onSubmit={handleCreateDeal}
            onClick={(e) => e.stopPropagation()}
            className="p-4 sm:p-7 rounded-2xl bg-[#090f1a] border border-[#1f2d40] shadow-2xl max-w-lg w-full max-h-[90dvh] overflow-y-auto space-y-4 sm:space-y-5 shadow-cyan-950/40 relative animate-scale-in"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 pb-3.5 sm:pb-4 border-b border-[#141e2e]">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-teal-500/10 border border-teal-500/20 flex items-center justify-center text-[#14b8a6] shrink-0">
                  <Building2 className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-bold text-white tracking-tight">Create New Client Deal</h3>
                  <p className="text-[11px] sm:text-xs text-slate-400">Record a new enterprise client account into the active pipeline.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="text-slate-400 hover:text-white p-1.5 sm:p-1 rounded-lg hover:bg-slate-800/60 transition-colors shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Inputs */}
            <div className="space-y-3.5 sm:space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5 flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Link Customer Contact</span>
                </label>
                <select
                  value={newContactId}
                  onChange={(e) => {
                    const selectedId = e.target.value;
                    setNewContactId(selectedId);
                    const found = contacts.find((c) => c.id === selectedId);
                    if (found) {
                      if (!newCompany.trim()) setNewCompany(found.company || found.name);
                      if (!newMobileNumber.trim() && found.phone && found.phone !== 'Intake via Web Form') {
                        setNewMobileNumber(found.phone);
                      }
                    }
                  }}
                  className="w-full bg-[#0c1524] border border-[#1c293d] rounded-xl px-3.5 py-2.5 text-sm sm:text-xs text-white font-mono focus:outline-none focus:border-[#14b8a6]"
                >
                  <option value="">Auto-create / match contact from details below</option>
                  {contacts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} — {c.company} {c.phone ? `(${c.phone})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Client / Company Name <span className="text-teal-400">*</span>
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-500">
                    <Building2 className="w-4 h-4" />
                  </div>
                  <input
                    type="text"
                    required
                    value={newCompany}
                    onChange={(e) => setNewCompany(e.target.value)}
                    placeholder="e.g. Acme Corporation"
                    className="w-full bg-[#0c1524] border border-[#1c293d] rounded-xl pl-10 pr-3.5 py-2.5 text-sm sm:text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#14b8a6] focus:ring-1 focus:ring-[#14b8a6]/25 transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Mobile Number
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-500">
                    <Phone className="w-4 h-4" />
                  </div>
                  <input
                    type="tel"
                    value={newMobileNumber}
                    onChange={(e) => setNewMobileNumber(e.target.value)}
                    placeholder="e.g. +91 98765 43210"
                    className="w-full bg-[#0c1524] border border-[#1c293d] rounded-xl pl-10 pr-3.5 py-2.5 text-sm sm:text-xs text-white font-mono placeholder-slate-500 focus:outline-none focus:border-[#14b8a6] focus:ring-1 focus:ring-[#14b8a6]/25 transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Deal Scope / Project Title <span className="text-teal-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Enterprise Cloud & AI Infrastructure Modernization"
                  className="w-full bg-[#0c1524] border border-[#1c293d] rounded-xl px-3.5 py-2.5 text-sm sm:text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#14b8a6] focus:ring-1 focus:ring-[#14b8a6]/25 transition-all"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Deal Value (USD)
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-500">
                      <DollarSign className="w-4 h-4 text-emerald-400" />
                    </div>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={newAmount}
                      onChange={(e) => setNewAmount(e.target.value)}
                      placeholder="0 (optional, e.g. 999)"
                      className="w-full bg-[#0c1524] border border-[#1c293d] rounded-xl pl-10 pr-3.5 py-2.5 text-sm sm:text-xs text-white font-mono placeholder-slate-500 focus:outline-none focus:border-[#14b8a6] focus:ring-1 focus:ring-[#14b8a6]/25 transition-all"
                    />
                  </div>
                  <span className="text-[10px] text-slate-500 font-mono mt-1 block">Leave blank for Pending Value, or enter exact USD (e.g. 999)</span>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Pipeline Stage
                  </label>
                  <select
                    value={newStage}
                    onChange={(e) => setNewStage(e.target.value as StageId)}
                    className="w-full bg-[#0c1524] border border-[#1c293d] rounded-xl px-3.5 py-2.5 text-sm sm:text-xs text-white focus:outline-none focus:border-[#14b8a6] focus:ring-1 focus:ring-[#14b8a6]/25 transition-all cursor-pointer"
                  >
                    {COLUMNS.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label} ({c.defaultProbability}%)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Priority Toggle Card */}
              <label
                htmlFor="hotDeal"
                className={`flex items-center justify-between gap-3 p-3 sm:p-3.5 rounded-xl border transition-all cursor-pointer ${newIsHot
                    ? 'bg-amber-500/10 border-amber-500/30'
                    : 'bg-[#0c1524] border-[#1c293d] hover:border-slate-700'
                  }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${newIsHot ? 'bg-amber-500/20 text-amber-400' : 'bg-slate-800 text-slate-400'
                    }`}>
                    <Flame className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white">Mark as High-Priority / Hot Deal</div>
                    <div className="text-[11px] text-slate-400">Highlights this deal with priority badges on executive telemetry</div>
                  </div>
                </div>
                <input
                  type="checkbox"
                  id="hotDeal"
                  checked={newIsHot}
                  onChange={(e) => setNewIsHot(e.target.checked)}
                  className="w-4 h-4 rounded bg-[#090f1a] border-slate-700 text-amber-500 focus:ring-0 focus:ring-offset-0 cursor-pointer shrink-0"
                />
              </label>
            </div>

            {/* Actions */}
            <div className="pt-3 border-t border-[#141e2e] flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 hover:text-white hover:bg-slate-800 text-xs font-semibold transition-all text-center cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-400 hover:to-emerald-400 text-slate-950 font-bold text-xs shadow-lg shadow-teal-500/20 transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Add Deal to Pipeline
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ========================================================================= */}
      {/* FLOATING "MOVE TO" POPOVER MENU (Triggered by Card ••• Button) */}
      {/* ========================================================================= */}
      {moveMenu && typeof document !== 'undefined' && createPortal(
        <>
          <div
            className="fixed inset-0 z-[9998]"
            onClick={() => setMoveMenu(null)}
          />
          <div
            style={{ top: `${moveMenu.top}px`, left: `${moveMenu.left}px` }}
            onClick={(e) => e.stopPropagation()}
            className="fixed z-[9999] w-52 rounded-2xl bg-[#111923]/98 backdrop-blur-xl border border-[#243247] shadow-[0_20px_50px_rgba(0,0,0,0.85)] py-2 animate-fade-in"
          >
            <div className="px-4 pt-1 pb-2 text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400">
              Move To
            </div>
            <div className="space-y-0.5 px-1.5">
              {COLUMNS.map((col) => {
                const isCurrent = moveMenu.deal.stage === col.id;
                return (
                  <button
                    key={col.id}
                    type="button"
                    disabled={isCurrent}
                    onClick={() => {
                      if (isCurrent) return;
                      handleQuickMove(moveMenu.deal.id, col.id);
                      setMoveMenu(null);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-xs font-medium transition-colors ${isCurrent
                        ? 'text-slate-400/80 cursor-default'
                        : 'text-slate-100 hover:bg-[#1a2535] hover:text-white cursor-pointer'
                      }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${col.dotColor} ${isCurrent ? 'opacity-50' : ''
                        }`}
                    />
                    <span className="truncate">
                      {col.label}
                      {isCurrent && (
                        <span className="text-slate-500 font-normal"> · current</span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </>,
        document.body
      )}

    </div>
  );
};
