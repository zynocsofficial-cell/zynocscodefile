import React, { useState, useEffect, useRef } from 'react';
import {
  Plus,
  FolderKanban,
  Trash2,
  X,
  UserCheck
} from 'lucide-react';
import {
  CONTACTS_UPDATED_EVENT,
  fetchAndMergeBackendContacts,
  readLocalContacts,
  type ContactRecord
} from '@/services/contactsSyncService';
import {
  fetchAssignableTeamMembers,
  tasksSync,
  type TaskItem,
  type TeamMemberOption
} from '@/services/workspaceSyncService';

export type { TaskItem };

export const TasksApp: React.FC = () => {
  const [tasks, setTasks] = useState<TaskItem[]>(() => tasksSync.readLocal());
  const tasksRef = useRef<TaskItem[]>(tasks);
  const [contacts, setContacts] = useState<ContactRecord[]>(() => readLocalContacts());
  const contactsRef = useRef<ContactRecord[]>(contacts);
  const [teamMembers, setTeamMembers] = useState<TeamMemberOption[]>([]);

  const [contactFilterId, setContactFilterId] = useState<string>('ALL');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  // Form state
  const [newContactId, setNewContactId] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newAssignee, setNewAssignee] = useState('Mohammed Khaja Moinuddin');
  const [newPriority, setNewPriority] = useState<TaskItem['priority']>('P1 High');
  const [newPoints, setNewPoints] = useState(5);

  useEffect(() => {
    tasksRef.current = tasks;
    tasksSync.writeLocal(tasks, false);
  }, [tasks]);

  useEffect(() => {
    let mounted = true;
    const syncTasks = () => {
      const latest = tasksSync.readLocal();
      setTasks((prev) => {
        if (JSON.stringify(prev) === JSON.stringify(latest)) return prev;
        tasksRef.current = latest;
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
      const [mergedTasks, mergedContacts, members] = await Promise.all([
        tasksSync.fetchAndMerge(tasksRef.current),
        fetchAndMergeBackendContacts(contactsRef.current),
        fetchAssignableTeamMembers()
      ]);
      if (!mounted) return;
      if (mergedTasks) {
        tasksRef.current = mergedTasks;
        setTasks(mergedTasks);
      }
      if (mergedContacts) {
        contactsRef.current = mergedContacts;
        setContacts(mergedContacts);
      }
      setTeamMembers(members);
    };

    void refresh();
    window.addEventListener(tasksSync.updatedEvent, syncTasks);
    window.addEventListener(CONTACTS_UPDATED_EVENT, syncContacts);
    window.addEventListener('focus', refresh);
    return () => {
      mounted = false;
      window.removeEventListener(tasksSync.updatedEvent, syncTasks);
      window.removeEventListener(CONTACTS_UPDATED_EVENT, syncContacts);
      window.removeEventListener('focus', refresh);
    };
  }, []);

  const columns: TaskItem['column'][] = ['Backlog', 'In Progress', 'Review & QA', 'Completed'];

  const handleMoveTask = (taskId: string, targetCol: TaskItem['column']) => {
    const next = tasksRef.current.map((t) => (t.id === taskId ? { ...t, column: targetCol } : t));
    tasksRef.current = next;
    setTasks(next);
    tasksSync.writeLocal(next, true);
    const updated = next.find((t) => t.id === taskId);
    if (updated) void tasksSync.upsertBackend(updated);
  };

  const handleDeleteTask = (taskId: string) => {
    const next = tasksRef.current.filter((t) => t.id !== taskId);
    tasksRef.current = next;
    setTasks(next);
    tasksSync.writeLocal(next, true);
    void tasksSync.deleteBackend(taskId);
  };

  const handleCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    const newTask: TaskItem = {
      id: `task-${Date.now()}`,
      contactId: newContactId || undefined,
      title: newTitle.trim(),
      description: newDesc.trim() || 'Internal sprint deliverable.',
      assignee: newAssignee,
      column: 'Backlog',
      priority: newPriority,
      points: Number(newPoints) || 3,
      dueDate: new Date(Date.now() + 7 * 86400000).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    };

    const next = [newTask, ...tasksRef.current];
    tasksRef.current = next;
    setTasks(next);
    tasksSync.writeLocal(next, true);
    void tasksSync.upsertBackend(newTask);

    setNewContactId('');
    setNewTitle('');
    setNewDesc('');
    setIsAddModalOpen(false);
  };

  const handleClearTasks = () => {
    if (window.confirm('Are you sure you want to clear all tasks?')) {
      const ids = tasksRef.current.map((t) => t.id);
      tasksRef.current = [];
      setTasks([]);
      tasksSync.writeLocal([], true);
      ids.forEach((id) => void tasksSync.deleteBackend(id));
    }
  };

  const filteredTasks = tasks.filter((t) => contactFilterId === 'ALL' || t.contactId === contactFilterId);

  const getPriorityStyle = (priority: TaskItem['priority']) => {
    switch (priority) {
      case 'P0 Blocker':
        return 'bg-red-950/60 text-red-400 border-red-500/40 font-bold';
      case 'P1 High':
        return 'bg-amber-950/60 text-amber-400 border-amber-500/40';
      default:
        return 'bg-slate-800 text-slate-300 border-slate-700';
    }
  };

  return (
    <div className="space-y-6 animate-fade-in-up">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-800 gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-1 rounded-lg bg-cyan-950/60 border border-cyan-500/30 text-cyan-400">
              <FolderKanban className="w-4 h-4" />
            </span>
            <h3 className="text-lg font-bold text-white tracking-tight">
              Tasks & Sprint Delivery Kanban
            </h3>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Real-time agile sprint tracking, engineering blockers, story point velocity, and executive milestones.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={contactFilterId}
            onChange={(e) => setContactFilterId(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-200 font-mono focus:outline-none focus:border-cyan-500"
          >
            <option value="ALL">All Contacts / Internal</option>
            {contacts.map((c) => (
              <option key={c.id} value={c.id}>
                Contact: {c.name} ({c.company})
              </option>
            ))}
          </select>

          {tasks.length > 0 && (
            <button
              onClick={handleClearTasks}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-red-950/40 text-slate-400 hover:text-red-400 border border-slate-800 hover:border-red-500/30 text-xs transition-all cursor-pointer"
              title="Clear all sprint tasks"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          )}

          <button
            onClick={() => setIsAddModalOpen(true)}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs shadow-lg shadow-cyan-500/20 transition-all self-start sm:self-auto cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Create Task</span>
          </button>
        </div>
      </div>

      {/* Kanban Board Columns */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 items-start">
        {columns.map((col) => {
          const colTasks = filteredTasks.filter(t => t.column === col);
          const totalPoints = colTasks.reduce((acc, curr) => acc + curr.points, 0);

          return (
            <div key={col} className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                <span className="text-xs font-bold text-white uppercase tracking-wider font-mono flex items-center gap-1.5">
                  <span className={`w-2 h-2 rounded-full ${
                    col === 'Completed' ? 'bg-emerald-400' : col === 'In Progress' ? 'bg-cyan-400' : 'bg-slate-500'
                  }`} />
                  {col}
                </span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-400">
                  {colTasks.length} ({totalPoints} Pts)
                </span>
              </div>

              <div className="space-y-3 min-h-[300px]">
                {colTasks.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-600 font-mono border border-dashed border-slate-800/60 rounded-xl">
                    No tasks in {col}
                  </div>
                ) : (
                  colTasks.map((task) => (
                    <div
                      key={task.id}
                      className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 hover:border-slate-700 transition-all space-y-3 group"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-mono border ${getPriorityStyle(task.priority)}`}>
                          {task.priority}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-mono text-cyan-400 bg-cyan-950/50 px-2 py-0.5 rounded">
                            {task.points} Pts
                          </span>
                          <button
                            type="button"
                            onClick={() => handleDeleteTask(task.id)}
                            className="p-1 rounded text-slate-600 hover:text-red-400 transition-colors cursor-pointer"
                            title="Delete task"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>

                      <h4 className="text-xs font-bold text-white group-hover:text-cyan-300 transition-colors leading-snug">
                        {task.title}
                      </h4>

                      {(() => {
                        const linked = task.contactId ? contacts.find((c) => c.id === task.contactId) : undefined;
                        if (!linked) return null;
                        return (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono bg-cyan-500/10 text-cyan-300 border border-cyan-500/30">
                            <UserCheck className="w-3 h-3" />
                            <span>{linked.name}</span>
                          </span>
                        );
                      })()}

                      <p className="text-[11px] text-slate-400 leading-relaxed line-clamp-2">
                        {task.description}
                      </p>

                      <div className="pt-2 border-t border-slate-900 flex items-center justify-between text-[11px] font-mono text-slate-500">
                        <span>{task.assignee}</span>
                        <span>{task.dueDate}</span>
                      </div>

                      {/* Move Quick Actions */}
                      <div className="pt-2 flex items-center justify-end gap-1">
                        {columns.map((nextCol) => nextCol !== task.column && (
                          <button
                            key={nextCol}
                            onClick={() => handleMoveTask(task.id, nextCol)}
                            className="px-2 py-1 rounded bg-slate-900 hover:bg-slate-800 text-[10px] text-slate-400 hover:text-white transition-all font-mono cursor-pointer"
                          >
                            &rarr; {nextCol.split(' ')[0]}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Add Task Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-10 sm:pt-16 pb-12 bg-slate-950/85 backdrop-blur-md animate-fade-in overflow-y-auto">
          <div className="max-w-md w-full p-6 sm:p-7 rounded-2xl bg-[#090f1a] border border-[#1f2d40] shadow-2xl space-y-5 shadow-cyan-950/40 relative">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Plus className="w-4 h-4 text-cyan-400" />
                Create New Sprint Task
              </h3>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="text-slate-500 hover:text-white p-1 text-xs cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateTask} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1 flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Linked Customer / Contact (Optional)</span>
                </label>
                <select
                  value={newContactId}
                  onChange={(e) => setNewContactId(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white font-mono focus:outline-none focus:border-cyan-500"
                >
                  <option value="">Internal Team Task (Unlinked)</option>
                  {contacts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} — {c.company}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Task Title *</label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Implement Real-time WebSocket Gateway"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Technical acceptance criteria and goals..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-cyan-500 resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Priority</label>
                  <select
                    value={newPriority}
                    onChange={(e) => setNewPriority(e.target.value as any)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
                  >
                    <option value="P0 Blocker">P0 Blocker</option>
                    <option value="P1 High">P1 High</option>
                    <option value="P2 Normal">P2 Normal</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Story Points</label>
                  <input
                    type="number"
                    min="1"
                    max="21"
                    value={newPoints}
                    onChange={(e) => setNewPoints(Number(e.target.value))}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Assignee</label>
                <select
                  value={newAssignee}
                  onChange={(e) => setNewAssignee(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
                >
                  {teamMembers.length > 0 ? (
                    teamMembers.map((m) => (
                      <option key={m.id} value={m.name}>
                        {m.name} ({m.role})
                      </option>
                    ))
                  ) : (
                    <>
                      <option value="Mohammed Khaja Moinuddin">Mohammed Khaja Moinuddin (Co-Founder & Chairperson)</option>
                      <option value="Yousuf Mohammed Jaleel">Yousuf Mohammed Jaleel (Co-Founder & CEO)</option>
                    </>
                  )}
                  <option value="Unassigned / Team">Unassigned / Engineering Team</option>
                </select>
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
                  Create Task
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
