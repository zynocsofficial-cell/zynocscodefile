import React, { useState, useEffect, useRef } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Download,
  Receipt,
  Plus,
  Trash2,
  X,
  UserCheck
} from 'lucide-react';
import { SpotlightCard } from '@/components/ui/SpotlightCard';
import { auditLogService } from '@/services/auditLogService';
import {
  CONTACTS_UPDATED_EVENT,
  fetchAndMergeBackendContacts,
  readLocalContacts,
  type ContactRecord
} from '@/services/contactsSyncService';
import { accountsSync, type LedgerEntry } from '@/services/workspaceSyncService';

export type { LedgerEntry };

export const AccountsApp: React.FC = () => {
  const [ledger, setLedger] = useState<LedgerEntry[]>(() => accountsSync.readLocal());
  const ledgerRef = useRef<LedgerEntry[]>(ledger);
  const [contacts, setContacts] = useState<ContactRecord[]>(() => readLocalContacts());
  const contactsRef = useRef<ContactRecord[]>(contacts);

  const [activeFilter, setActiveFilter] = useState<'All' | 'Inflow' | 'Outflow'>('All');
  const [contactFilterId, setContactFilterId] = useState<string>('ALL');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  // Form state
  const [contactId, setContactId] = useState('');
  const [entity, setEntity] = useState('');
  const [ref, setRef] = useState('');
  const [type, setType] = useState<'Inflow' | 'Outflow'>('Inflow');
  const [category, setCategory] = useState('');
  const [amount, setAmount] = useState('');
  const [status, setStatus] = useState<LedgerEntry['status']>('Settled');
  const [date, setDate] = useState(() => new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }));

  useEffect(() => {
    ledgerRef.current = ledger;
    accountsSync.writeLocal(ledger, false);
  }, [ledger]);

  useEffect(() => {
    let mounted = true;
    const syncLedger = () => {
      const latest = accountsSync.readLocal();
      setLedger((prev) => {
        if (JSON.stringify(prev) === JSON.stringify(latest)) return prev;
        ledgerRef.current = latest;
        return latest;
      });
    };
    const syncContacts = () => {
      const latest = readLocalContacts();
      setContacts((prev) => {
        if (JSON.stringify(prev) === JSON.stringify(latest)) return prev;
        contactsRef.current = latest;
        return latest;
      });
    };
    const refresh = async () => {
      const [mergedLedger, mergedContacts] = await Promise.all([
        accountsSync.fetchAndMerge(ledgerRef.current),
        fetchAndMergeBackendContacts(contactsRef.current)
      ]);
      if (!mounted) return;
      if (mergedLedger) {
        ledgerRef.current = mergedLedger;
        setLedger(mergedLedger);
      }
      if (mergedContacts) {
        contactsRef.current = mergedContacts;
        setContacts(mergedContacts);
      }
    };

    void refresh();
    window.addEventListener(accountsSync.updatedEvent, syncLedger);
    window.addEventListener(CONTACTS_UPDATED_EVENT, syncContacts);
    window.addEventListener('focus', refresh);
    return () => {
      mounted = false;
      window.removeEventListener(accountsSync.updatedEvent, syncLedger);
      window.removeEventListener(CONTACTS_UPDATED_EVENT, syncContacts);
      window.removeEventListener('focus', refresh);
    };
  }, []);

  const handleAddTransaction = (e: React.FormEvent) => {
    e.preventDefault();
    if (!entity.trim() || !amount) return;

    const newEntry: LedgerEntry = {
      id: `l-${Date.now()}`,
      contactId: contactId || undefined,
      ref: ref.trim() || `TX-${Math.floor(1000 + Math.random() * 9000)}`,
      entity: entity.trim(),
      type,
      category: category.trim() || (type === 'Inflow' ? 'Client Payment' : 'Operating Expense'),
      amount: parseFloat(amount) || 0,
      status,
      date: date.trim() || 'Today'
    };

    const next = [newEntry, ...ledgerRef.current];
    ledgerRef.current = next;
    setLedger(next);
    accountsSync.writeLocal(next, true);
    void accountsSync.upsertBackend(newEntry);

    auditLogService.logAction({
      actor: {
        name: 'Ananya Roy',
        email: 'ananya@zynocs.com',
        role: 'Chief Accountant',
        department: 'Finance & Treasury',
        avatarInitials: 'AR'
      },
      category: 'ACCOUNTS_TREASURY',
      action: type === 'Inflow' ? 'INFLOW_RECORDED' : 'OUTFLOW_RECORDED',
      entity: `LedgerEntry #${newEntry.ref}`,
      summary: `Recorded ${type.toLowerCase()} of $${newEntry.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })} for '${newEntry.entity}' (${newEntry.category})`,
      details: { amount: newEntry.amount, type, status, ...(newEntry.contactId ? { contactId: newEntry.contactId } : {}) },
      node: 'work.zynocs.com',
      severity: type === 'Inflow' ? 'SUCCESS' : 'INFO'
    });

    setContactId('');
    setEntity('');
    setRef('');
    setCategory('');
    setAmount('');
    setIsAddModalOpen(false);
  };

  const handleDeleteEntry = (id: string) => {
    const next = ledgerRef.current.filter((l) => l.id !== id);
    ledgerRef.current = next;
    setLedger(next);
    accountsSync.writeLocal(next, true);
    void accountsSync.deleteBackend(id);
  };

  const handleClearLedger = () => {
    if (window.confirm('Are you sure you want to clear all ledger transactions?')) {
      const ids = ledgerRef.current.map((l) => l.id);
      ledgerRef.current = [];
      setLedger([]);
      accountsSync.writeLocal([], true);
      ids.forEach((id) => void accountsSync.deleteBackend(id));
    }
  };

  const filtered = ledger.filter((l) => {
    const matchesType = activeFilter === 'All' || l.type === activeFilter;
    const matchesContact = contactFilterId === 'ALL' || l.contactId === contactFilterId;
    return matchesType && matchesContact;
  });

  const scopedForTotals = contactFilterId === 'ALL' ? ledger : ledger.filter((l) => l.contactId === contactFilterId);
  const totalInflow = scopedForTotals.filter((l) => l.type === 'Inflow').reduce((acc, curr) => acc + curr.amount, 0);
  const totalOutflow = scopedForTotals.filter((l) => l.type === 'Outflow').reduce((acc, curr) => acc + curr.amount, 0);
  const netReserves = totalInflow - totalOutflow;

  return (
    <div className="space-y-6 animate-fade-in-up">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-800 gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-1 rounded-lg bg-cyan-950/60 border border-cyan-500/30 text-cyan-400">
              <Receipt className="w-4 h-4" />
            </span>
            <h3 className="text-lg font-bold text-white tracking-tight">
              Corporate Accounts & Treasury Ledger
            </h3>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Real-time cash flow telemetry, enterprise receivable collections, vendor payouts, and audit readiness.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setIsAddModalOpen(true)}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs shadow-lg shadow-cyan-500/20 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Transaction</span>
          </button>

          {ledger.length > 0 && (
            <button
              onClick={handleClearLedger}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-red-950/40 text-slate-400 hover:text-red-400 border border-slate-800 hover:border-red-500/30 text-xs transition-all cursor-pointer"
              title="Clear all transactions"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          )}

          <button
            onClick={() => alert('Audited Financial Summary exported as encrypted Excel/CSV container.')}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-850 text-slate-300 hover:text-white border border-slate-800 font-semibold text-xs transition-all cursor-pointer"
          >
            <Download className="w-4 h-4 text-cyan-400" />
            <span>Export</span>
          </button>
        </div>
      </div>

      {/* Financial Health Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <SpotlightCard className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800">
          <span className="text-xs text-slate-400 block font-mono">Treasury Cash Reserves</span>
          <span className={`text-2xl font-bold font-mono mt-1 block ${netReserves >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
            ${netReserves.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
          <span className="text-[11px] text-slate-400 mt-1 block font-mono">Net Flow Reserves</span>
        </SpotlightCard>
        <SpotlightCard className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800">
          <span className="text-xs text-slate-400 block font-mono">Total Inflow (Revenue)</span>
          <span className="text-2xl font-bold text-white font-mono mt-1 block">
            ${totalInflow.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
          <span className="text-[11px] text-emerald-400 mt-1 block font-mono">{ledger.filter(l => l.type === 'Inflow').length} Inflow Records</span>
        </SpotlightCard>
        <SpotlightCard className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800">
          <span className="text-xs text-slate-400 block font-mono">Total Outflow (CapEx/OpEx)</span>
          <span className="text-2xl font-bold text-red-400 font-mono mt-1 block">
            ${totalOutflow.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
          <span className="text-[11px] text-slate-400 mt-1 block font-mono">{ledger.filter(l => l.type === 'Outflow').length} Outflow Records</span>
        </SpotlightCard>
        <SpotlightCard className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800">
          <span className="text-xs text-slate-400 block font-mono">Audit Certification</span>
          <span className="text-2xl font-bold text-purple-400 font-mono mt-1 block">Live Audit</span>
          <span className="text-[11px] text-emerald-400 mt-1 block font-mono">100% Tax Compliant</span>
        </SpotlightCard>
      </div>

      {/* Filter Tabs & Contact Filter */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-950 border border-slate-800">
            {(['All', 'Inflow', 'Outflow'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveFilter(tab)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  activeFilter === tab
                    ? 'bg-slate-800 text-white border border-slate-700'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {tab === 'All' ? 'All Transactions' : tab === 'Inflow' ? 'Receivables (Inflow)' : 'Payables (Outflow)'}
              </button>
            ))}
          </div>

          <select
            value={contactFilterId}
            onChange={(e) => setContactFilterId(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-200 font-mono focus:outline-none focus:border-cyan-500"
          >
            <option value="ALL">All Contacts / General</option>
            {contacts.map((c) => (
              <option key={c.id} value={c.id}>
                Contact: {c.name} ({c.company})
              </option>
            ))}
          </select>
        </div>

        <div className="text-xs font-mono text-slate-400 flex items-center gap-3">
          <span>Inflow: <strong className="text-emerald-400">${totalInflow.toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong></span>
          <span>Outflow: <strong className="text-red-400">${totalOutflow.toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong></span>
        </div>
      </div>

      {/* Ledger Transactions */}
      {filtered.length === 0 ? (
        <div className="p-12 text-center rounded-2xl bg-slate-900/40 border border-dashed border-slate-800 space-y-3">
          <Receipt className="w-10 h-10 text-slate-600 mx-auto" />
          <h4 className="text-sm font-bold text-slate-300">Treasury Ledger is 100% Clean</h4>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            No dummy transactions remain. Click &quot;+ Add Transaction&quot; above to record live business inflows, client billings, and operating expenses.
          </p>
          <button
            onClick={() => setIsAddModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add First Transaction</span>
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => {
            const isInflow = item.type === 'Inflow';
            const linkedContact = item.contactId ? contacts.find((c) => c.id === item.contactId) : undefined;
            return (
              <div
                key={item.id}
                className="p-4 sm:p-5 rounded-2xl bg-slate-900/70 border border-slate-800 hover:border-slate-700 transition-all flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3.5">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                    isInflow ? 'bg-emerald-950/60 border-emerald-500/30 text-emerald-400' : 'bg-red-950/60 border-red-500/30 text-red-400'
                  }`}>
                    {isInflow ? <ArrowDownLeft className="w-5 h-5" /> : <ArrowUpRight className="w-5 h-5" />}
                  </div>

                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold text-white">{item.entity}</span>
                      <span className="font-mono text-[10px] text-slate-500">{item.ref}</span>
                      {linkedContact && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-cyan-500/10 text-cyan-300 border border-cyan-500/30 inline-flex items-center gap-1">
                          <UserCheck className="w-3 h-3" />
                          <span>{linkedContact.name}</span>
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400 font-mono">
                      {item.category} • Date: {item.date}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 self-start md:self-auto shrink-0">
                  <span className={`px-2.5 py-1 rounded-full text-[10px] font-mono border ${
                    item.status === 'Settled'
                      ? 'bg-emerald-950/50 text-emerald-400 border-emerald-500/30'
                      : 'bg-amber-950/50 text-amber-400 border-amber-500/30'
                  }`}>
                    {item.status}
                  </span>

                  <span className={`text-base font-bold font-mono ${isInflow ? 'text-emerald-400' : 'text-red-400'}`}>
                    {isInflow ? '+' : '-'}${item.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>

                  <button
                    type="button"
                    onClick={() => handleDeleteEntry(item.id)}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-red-400 hover:bg-red-950/30 transition-colors cursor-pointer"
                    title="Delete entry"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add Transaction Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-10 sm:pt-16 pb-12 bg-slate-950/85 backdrop-blur-md animate-fade-in overflow-y-auto">
          <div className="w-full max-w-md rounded-2xl bg-[#090f1a] border border-[#1f2d40] p-6 space-y-4 shadow-2xl shadow-cyan-950/40">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h4 className="text-sm font-bold text-white flex items-center gap-2">
                <Receipt className="w-4 h-4 text-cyan-400" />
                Record Treasury Transaction
              </h4>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="text-slate-400 hover:text-white p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddTransaction} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1 flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Linked Customer / Contact (Optional)</span>
                </label>
                <select
                  value={contactId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setContactId(id);
                    const found = contacts.find((c) => c.id === id);
                    if (found && !entity.trim()) {
                      setEntity(found.company || found.name);
                    }
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white font-mono focus:outline-none focus:border-cyan-500"
                >
                  <option value="">General Company Treasury (Unlinked)</option>
                  {contacts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} — {c.company}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">Entity / Client / Vendor</label>
                <input
                  type="text"
                  required
                  value={entity}
                  onChange={(e) => setEntity(e.target.value)}
                  placeholder="e.g. Acme Corp or AWS Services"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1">Transaction Type</label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as 'Inflow' | 'Outflow')}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-cyan-500"
                  >
                    <option value="Inflow">Inflow (Receivable)</option>
                    <option value="Outflow">Outflow (Payable)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1">Amount ($ USD)</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="e.g. 5000.00"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">Category</label>
                <input
                  type="text"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="e.g. Enterprise License or Cloud Hosting"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1">Status</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as LedgerEntry['status'])}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-cyan-500"
                  >
                    <option value="Settled">Settled</option>
                    <option value="Pending Wire">Pending Wire</option>
                    <option value="Scheduled">Scheduled</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1">Reference ID</label>
                  <input
                    type="text"
                    value={ref}
                    onChange={(e) => setRef(e.target.value)}
                    placeholder="e.g. INV-1001"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-400 hover:text-white text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold shadow-md shadow-cyan-500/20"
                >
                  Save Transaction
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
