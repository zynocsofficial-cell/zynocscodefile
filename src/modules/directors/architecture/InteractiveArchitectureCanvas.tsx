import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  ZoomIn,
  ZoomOut,
  RotateCcw,
  ArrowLeft,
  Database,
  Shield,
  Code2,
  Users,
  Briefcase,
  Table,
  Network,
  Layers,
  XCircle,
  RefreshCw,
  Cpu,
  Server,
  Globe,
  Activity,
  FileCode2,
  Box,
  CheckCircle2,
  X
} from 'lucide-react';
import buildSnapshot from 'virtual:zynocs-architecture';
import type {
  SystemArchitectureSnapshot,
  ArchDatabaseTable
} from '../../../../server/architectureScanner';

export type CanvasViewMode =
  | 'main'
  | 'endpoints'
  | 'postgres'
  | 'dns'
  | 'directors'
  | 'work'
  | 'client'
  | 'bcrypt'
  | 'gatekeeper';

interface LiveTableSchema {
  name: string;
  rowCount: number;
  columns: Array<{ name: string; type: string }>;
}

interface LiveRuntimeInfo {
  nodeVersion?: string;
  platform?: string;
  uptimeSeconds?: number;
  dbConnected: boolean;
  dbName?: string | null;
  pgVersion?: string | null;
  dbHost?: string;
}

const SUBDOMAIN_META: Record<
  string,
  { domain: string; label: string; audience: string; gate: string; tier: string; border: string; accent: string }
> = {
  directors: {
    domain: 'directors.zynocs.com',
    label: 'Executive Boardroom & Governance',
    audience: 'Chairperson, CEO, Directors',
    gate: 'Zero-HR Gate',
    tier: 'Restricted (Tier 1)',
    border: 'border-cyan-500/40',
    accent: 'text-cyan-300'
  },
  work: {
    domain: 'work.zynocs.com',
    label: 'Internal Workplace Operations',
    audience: 'Engineering, HR, Finance, PM',
    gate: 'SSO Token Mesh',
    tier: 'Internal (Tier 2)',
    border: 'border-emerald-500/40',
    accent: 'text-emerald-300'
  },
  client: {
    domain: 'client.zynocs.com',
    label: 'Client Engagement Portal',
    audience: 'Enterprise Clients & CTOs',
    gate: 'Tenant Firewall',
    tier: 'Client Isolated (Tier 3)',
    border: 'border-blue-500/40',
    accent: 'text-blue-300'
  },
  ads: {
    domain: 'ads.zynocs.com',
    label: 'Ad Operations & Yield Telemetry',
    audience: 'AdOps Operators & Engineers',
    gate: 'Header Bidding Gate',
    tier: 'Operations (Tier 4)',
    border: 'border-pink-500/40',
    accent: 'text-pink-300'
  },
  sponsors: {
    domain: 'sponsors.zynocs.com',
    label: 'Strategic Sponsor Brand Hub',
    audience: 'Corporate Brand Partners',
    gate: 'Partner Hub',
    tier: 'Partner Verified (Tier 5)',
    border: 'border-amber-500/40',
    accent: 'text-amber-300'
  },
  landing: {
    domain: 'zynocs.com',
    label: 'Public Brand Portal & Lead Intake',
    audience: 'Visitors, Leads & Applicants',
    gate: 'Vercel Edge CDN',
    tier: 'Global Edge',
    border: 'border-slate-700',
    accent: 'text-slate-300'
  },
  auth: {
    domain: 'auth.zynocs.com',
    label: 'Central Identity & Cryptographic Gate',
    audience: 'All Subdomains (Bcrypt + Postgres)',
    gate: 'Zero-Trust Auth',
    tier: 'Core Security',
    border: 'border-purple-500/40',
    accent: 'text-purple-300'
  }
};

const METHOD_BADGE: Record<string, string> = {
  GET: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  POST: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
  PUT: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  PATCH: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  DELETE: 'bg-rose-500/15 text-rose-300 border-rose-500/30'
};

export const InteractiveArchitectureCanvas: React.FC = () => {
  const [viewMode, setViewMode] = useState<CanvasViewMode>('main');
  const [zoom, setZoom] = useState<number>(0.92);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [startPan, setStartPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [inspectedNode, setInspectedNode] = useState<string | null>(null);

  const [snapshot, setSnapshot] = useState<SystemArchitectureSnapshot>(buildSnapshot);
  const [liveTables, setLiveTables] = useState<LiveTableSchema[]>([]);
  const [runtimeInfo, setRuntimeInfo] = useState<LiveRuntimeInfo>({ dbConnected: false });
  const [syncing, setSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const canvasRef = useRef<HTMLDivElement>(null);

  const syncLiveArchitecture = async () => {
    setSyncing(true);
    try {
      const res = await fetch('/api/architecture');
      if (res.ok) {
        const data = await res.json();
        if (data?.snapshot) {
          setSnapshot(data.snapshot);
        }
        if (Array.isArray(data?.liveTables)) {
          setLiveTables(data.liveTables);
        }
        if (data?.runtime) {
          setRuntimeInfo(data.runtime);
        }
        setLastSyncedAt(data?.timestamp || new Date().toISOString());
      }
    } catch {
      // Fallback gracefully to build-time snapshot
    } finally {
      setSyncing(false);
    }
  };

  useEffect(() => {
    void syncLiveArchitecture();
  }, []);

  // Merge build-time SQL table definitions with live PostgreSQL information_schema tables
  const mergedTables = useMemo(() => {
    const map = new Map<
      string,
      ArchDatabaseTable & { isLive?: boolean; rowCount?: number }
    >();

    for (const tbl of snapshot.databaseTables) {
      map.set(tbl.name, { ...tbl, isLive: false });
    }

    for (const live of liveTables) {
      const existing = map.get(live.name);
      if (existing) {
        map.set(live.name, {
          ...existing,
          isLive: true,
          rowCount: live.rowCount,
          columns:
            existing.columns.length > 0
              ? existing.columns
              : live.columns.map((c) => ({ name: c.name, type: c.type, isPrimary: c.name === 'id' }))
        });
      } else {
        map.set(live.name, {
          name: live.name,
          source: 'PostgreSQL Live Introspection',
          isLive: true,
          rowCount: live.rowCount,
          columns: live.columns.map((c) => ({ name: c.name, type: c.type, isPrimary: c.name === 'id' }))
        });
      }
    }

    return Array.from(map.values());
  }, [snapshot.databaseTables, liveTables]);

  const handleMouseDown = (e: React.MouseEvent) => {
    if (viewMode !== 'main') return;
    if ((e.target as HTMLElement).closest('.canvas-interactive-node')) return;
    setIsPanning(true);
    setStartPan({ x: e.clientX - pan.x, y: e.clientY - pan.y });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isPanning) return;
    setPan({
      x: e.clientX - startPan.x,
      y: e.clientY - startPan.y
    });
  };

  const handleMouseUp = () => {
    setIsPanning(false);
  };

  const handleResetZoom = () => {
    setZoom(0.92);
    setPan({ x: 0, y: 0 });
  };

  const formattedBuildDate = useMemo(() => {
    try {
      return new Date(snapshot.builtAt).toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return snapshot.builtAt;
    }
  }, [snapshot.builtAt]);

  return (
    <div className="w-full flex flex-col rounded-2xl sm:rounded-3xl bg-[#050811] border border-[#141e2e] shadow-2xl overflow-hidden select-none animate-fade-in font-sans">
      {/* ========================================================================= */}
      {/* 1. TOP UNIFIED TOOLBAR: Auto-Sync Breadcrumbs, Views & Controls           */}
      {/* ========================================================================= */}
      <div className="px-3.5 sm:px-5 py-3.5 bg-[#090f1a] border-b border-[#141e2e] flex flex-col gap-3 relative z-20">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Left: Title / Back Button */}
          <div className="flex items-center gap-2.5 min-w-0">
            {viewMode !== 'main' ? (
              <button
                onClick={() => {
                  setViewMode('main');
                  handleResetZoom();
                  setInspectedNode(null);
                }}
                className="px-3 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow-md shadow-cyan-500/20 transition-all cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Master Flow</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-pulse shadow-[0_0_8px_rgba(34,211,238,0.8)] shrink-0" />
                <span className="font-mono text-cyan-400 font-bold text-xs uppercase tracking-wider truncate">
                  Live System Architecture
                </span>
              </div>
            )}

            <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-[10px] font-mono font-bold">
              <CheckCircle2 className="w-3 h-3" />
              Auto-Synced Build • {formattedBuildDate}
            </span>
          </div>

          {/* Right: Live Refresh & Zoom Controls */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={syncLiveArchitecture}
              disabled={syncing}
              title="Re-scan live database & backend routes"
              className="px-2.5 py-1.5 rounded-xl bg-[#0d1524] hover:bg-[#132036] border border-[#1a2638] text-xs font-mono text-cyan-300 flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">{syncing ? 'Scanning...' : 'Sync Live DB'}</span>
            </button>

            {viewMode === 'main' && (
              <div className="flex items-center gap-1 bg-[#0d1524] p-1 rounded-xl border border-[#1a2638]">
                <button
                  onClick={() => setZoom((z) => Math.max(0.5, z - 0.1))}
                  title="Zoom Out"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="text-[11px] font-mono text-slate-300 px-1.5 min-w-[40px] text-center font-bold">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  onClick={() => setZoom((z) => Math.min(1.5, z + 0.1))}
                  title="Zoom In"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={handleResetZoom}
                  title="Reset Zoom & Pan"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Navigation View Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {[
            { id: 'main', label: 'Master Flowchart', icon: Layers },
            { id: 'endpoints', label: `APIs & Modules (${snapshot.endpoints.length})`, icon: Server },
            { id: 'postgres', label: `PostgreSQL Schema (${mergedTables.length})`, icon: Database },
            { id: 'dns', label: `DNS & Subdomains (${snapshot.modules.length})`, icon: Network },
            { id: 'directors', label: `Directors (${snapshot.directorsApps.length} Apps)`, icon: Shield },
            { id: 'work', label: 'Workplace Mesh', icon: Users },
            { id: 'client', label: 'Client Engagement', icon: Briefcase }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => {
                setViewMode(tab.id as CanvasViewMode);
                handleResetZoom();
                setInspectedNode(null);
              }}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-mono transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === tab.id
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 font-bold shadow-sm'
                  : 'text-slate-400 hover:text-white hover:bg-slate-900 border border-transparent'
              }`}
            >
              <tab.icon className="w-3.5 h-3.5 shrink-0" />
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {/* Live Telemetry Summary Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#141e2e] text-[11px] font-mono text-slate-400">
          <div className="flex flex-wrap items-center gap-3">
            <span className="flex items-center gap-1.5">
              <span
                className={`w-2 h-2 rounded-full ${
                  runtimeInfo.dbConnected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                }`}
              />
              <span>
                DB:{' '}
                <strong className={runtimeInfo.dbConnected ? 'text-emerald-300' : 'text-amber-300'}>
                  {runtimeInfo.dbConnected
                    ? `${runtimeInfo.pgVersion || 'PostgreSQL'} (${runtimeInfo.dbName || 'connected'})`
                    : 'Build Snapshot Schema'}
                </strong>
              </span>
            </span>
            <span className="hidden md:inline text-slate-600">|</span>
            <span>
              Modules: <strong className="text-white">{snapshot.modules.length}</strong>
            </span>
            <span>
              Apps: <strong className="text-cyan-300">{snapshot.directorsApps.length}</strong>
            </span>
            <span>
              Services: <strong className="text-teal-300">{snapshot.services.length}</strong>
            </span>
            <span>
              API Routes: <strong className="text-emerald-300">{snapshot.endpoints.length}</strong>
            </span>
            <span>
              Tables: <strong className="text-purple-300">{mergedTables.length}</strong>
            </span>
          </div>

          <span className="text-[10px] text-slate-500">
            v{snapshot.version} {lastSyncedAt ? `• Live checked` : ''}
          </span>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 2. INTERACTIVE ARCHITECTURE VIEWPORT                                      */}
      {/* ========================================================================= */}
      <div
        ref={canvasRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        className={`relative w-full ${
          viewMode === 'main'
            ? `h-[76vh] min-h-[640px] overflow-auto cursor-${isPanning ? 'grabbing' : 'grab'}`
            : 'min-h-[600px] overflow-y-auto'
        } bg-[#050811] bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:24px_24px]`}
      >
        {/* ======================================================================= */}
        {/* VIEW A: MASTER FLOWCHART (Auto-annotated with live build metrics)       */}
        {/* ======================================================================= */}
        {viewMode === 'main' && (
          <div
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transformOrigin: 'top center',
              transition: isPanning ? 'none' : 'transform 0.15s ease-out'
            }}
            className="w-full min-w-[1060px] flex flex-col items-center pt-10 pb-28 px-10"
          >
            {/* Node 1: Public Portal & Auth Entry */}
            <div
              onClick={() => setInspectedNode('login_root')}
              className="canvas-interactive-node px-7 py-3 rounded-xl bg-[#0f172a] border border-slate-700 hover:border-cyan-400 text-white font-mono text-xs font-bold shadow-xl text-center transition-all cursor-pointer hover:shadow-cyan-500/10 hover:scale-[1.02]"
            >
              <span>Public Edge & User Auth (`zynocs.com`)</span>
              <span className="block text-[10px] text-cyan-400 font-normal mt-0.5">
                {snapshot.endpoints.length} Active Backend API Endpoints • Click to Inspect
              </span>
            </div>

            <div className="w-0.5 h-8 bg-slate-600 relative">
              <div className="w-0 h-0 border-l-[4px] border-l-transparent border-r-[4px] border-r-transparent border-t-[6px] border-t-slate-400 absolute bottom-0 left-1/2 -translate-x-1/2" />
            </div>

            {/* Node 2: Bcrypt Cryptographic Check */}
            <div
              onClick={() => setViewMode('bcrypt')}
              className="canvas-interactive-node group px-7 py-3 rounded-xl bg-[#0f172a] border border-slate-700 hover:border-cyan-400 text-white font-mono text-xs font-bold shadow-xl text-center transition-all cursor-pointer hover:shadow-cyan-500/10 hover:scale-[1.02] flex items-center gap-2"
            >
              <span>1. Check Password Hash (bcryptjs)</span>
              <span className="text-[10px] text-cyan-400 font-normal bg-cyan-950/60 px-1.5 py-0.5 rounded border border-cyan-500/30">
                Inspect Crypto
              </span>
            </div>

            <div className="w-0.5 h-8 bg-slate-600 relative">
              <div className="w-0 h-0 border-l-[4px] border-l-transparent border-r-[4px] border-r-transparent border-t-[6px] border-t-slate-400 absolute bottom-0 left-1/2 -translate-x-1/2" />
            </div>

            {/* Node 3: Live Database Layer */}
            <div
              onClick={() => setViewMode('postgres')}
              className="canvas-interactive-node group px-8 py-3.5 rounded-xl bg-[#0f172a] border border-slate-700 hover:border-cyan-400 text-white font-mono text-xs font-bold shadow-xl text-center transition-all cursor-pointer hover:shadow-cyan-500/10 hover:scale-[1.02] flex items-center gap-2"
            >
              <Database className="w-3.5 h-3.5 text-cyan-400" />
              <span>
                2. Query {runtimeInfo.pgVersion || 'PostgreSQL'} ({mergedTables.length} Live Tables)
              </span>
              <span className="text-[10px] text-cyan-400 font-normal bg-cyan-950/60 px-2 py-0.5 rounded-full border border-cyan-500/30">
                Open Schema
              </span>
            </div>

            <div className="w-0.5 h-10 bg-slate-600 relative">
              <div className="w-0 h-0 border-l-[4px] border-l-transparent border-r-[4px] border-r-transparent border-t-[6px] border-t-slate-400 absolute bottom-0 left-1/2 -translate-x-1/2" />
            </div>

            {/* Node 4: Decision Diamond - Status Gate */}
            <div className="relative w-full flex items-center justify-center my-4">
              <div className="absolute right-[50%] mr-24 flex items-center">
                <div
                  onClick={() => setViewMode('gatekeeper')}
                  className="canvas-interactive-node px-4 py-2.5 rounded-xl bg-[#1c0b11] border border-red-500/60 hover:border-red-400 text-red-300 font-mono text-xs font-bold shadow-xl flex items-center gap-2 cursor-pointer hover:scale-105 transition-all whitespace-nowrap"
                >
                  <XCircle className="w-4 h-4 text-red-400 shrink-0" />
                  <span>Access Denied: Account Revoked</span>
                </div>

                <div className="w-20 h-0.5 bg-slate-600 relative flex items-center justify-center">
                  <span className="absolute -top-4 text-[10px] font-mono text-slate-400 whitespace-nowrap font-bold">
                    No (REVOKED)
                  </span>
                  <div className="w-0 h-0 border-t-[4px] border-t-transparent border-b-[4px] border-b-transparent border-r-[6px] border-r-slate-400 absolute left-0" />
                </div>
              </div>

              <div
                onClick={() => setViewMode('gatekeeper')}
                className="canvas-interactive-node group w-36 h-36 border border-slate-700 hover:border-cyan-400 bg-[#0f172a] rotate-45 flex items-center justify-center transition-all cursor-pointer hover:shadow-cyan-500/10 hover:scale-105 shadow-2xl shrink-0"
              >
                <div className="-rotate-45 text-center px-2">
                  <span className="text-[11px] font-mono font-bold text-white block">
                    Is status == 'ACTIVE'?
                  </span>
                  <span className="text-[9px] text-cyan-400 font-mono block opacity-0 group-hover:opacity-100 transition-opacity">
                    Inspect Gate
                  </span>
                </div>
              </div>
            </div>

            <div className="w-0.5 h-14 bg-slate-600 relative">
              <span className="absolute left-2.5 top-3 text-[10px] font-mono text-emerald-400 font-bold">
                Yes
              </span>
              <div className="w-0 h-0 border-l-[4px] border-l-transparent border-r-[4px] border-r-transparent border-t-[6px] border-t-slate-400 absolute bottom-0 left-1/2 -translate-x-1/2" />
            </div>

            {/* Node 5: Subdomain & App Router */}
            <div className="relative flex flex-col items-center my-2">
              <div
                onClick={() => setViewMode('dns')}
                className="canvas-interactive-node group w-36 h-36 border border-slate-700 hover:border-cyan-400 bg-[#0f172a] rotate-45 flex items-center justify-center transition-all cursor-pointer hover:scale-105 shadow-2xl"
              >
                <div className="-rotate-45 text-center px-2">
                  <span className="text-xs font-mono font-bold text-white block">
                    Subdomain Router
                  </span>
                  <span className="text-[9px] text-cyan-400 font-mono block mt-0.5">
                    {snapshot.modules.length} Modules
                  </span>
                </div>
              </div>

              {/* Multi-Branch Split */}
              <div className="w-[1020px] flex justify-between relative mt-8 gap-4">
                <svg className="absolute -top-8 left-0 w-full h-8 pointer-events-none" style={{ overflow: 'visible' }}>
                  <path d="M 510 -10 L 510 15 L 150 15 L 150 40" fill="none" stroke="#64748b" strokeWidth="1.5" />
                  <path d="M 510 -10 L 510 40" fill="none" stroke="#64748b" strokeWidth="1.5" />
                  <path d="M 510 -10 L 510 15 L 870 15 L 870 40" fill="none" stroke="#64748b" strokeWidth="1.5" />
                </svg>

                {/* BRANCH A: directors.zynocs.com */}
                <div className="w-72 flex flex-col items-center">
                  <span
                    onClick={() => setViewMode('directors')}
                    className="canvas-interactive-node text-xs font-mono text-cyan-400 font-bold mb-3 hover:underline cursor-pointer"
                  >
                    directors.zynocs.com
                  </span>

                  <div
                    onClick={() => setViewMode('directors')}
                    className="canvas-interactive-node group w-32 h-32 border border-slate-700 hover:border-cyan-400 bg-[#0f172a] rotate-45 flex items-center justify-center transition-all cursor-pointer hover:scale-105 shadow-xl my-4"
                  >
                    <div className="-rotate-45 text-center px-2">
                      <span className="text-[11px] font-mono font-bold text-white block">
                        Director Boardroom
                      </span>
                      <span className="text-[9px] text-cyan-400 font-mono block">
                        {snapshot.directorsApps.length} Live Apps
                      </span>
                    </div>
                  </div>

                  <div className="w-full flex justify-between gap-2 mt-4 text-[10px] font-mono">
                    <div
                      onClick={() => setViewMode('directors')}
                      className="canvas-interactive-node flex-1 p-2.5 rounded-xl bg-emerald-950/40 border border-emerald-500/40 text-emerald-300 font-bold text-center cursor-pointer hover:scale-105 transition-all shadow-md"
                    >
                      <span className="block text-emerald-400 font-bold">Authorized</span>
                      <span>Inspect {snapshot.directorsApps.length} Apps</span>
                    </div>
                    <div
                      onClick={() => setViewMode('endpoints')}
                      className="canvas-interactive-node flex-1 p-2.5 rounded-xl bg-cyan-950/40 border border-cyan-500/40 text-cyan-300 font-bold text-center cursor-pointer hover:scale-105 transition-all shadow-md"
                    >
                      <span className="block text-cyan-400 font-bold">CRM Sync</span>
                      <span>/api/crm/leads</span>
                    </div>
                  </div>
                </div>

                {/* BRANCH B: work.zynocs.com */}
                <div className="w-96 flex flex-col items-center">
                  <span
                    onClick={() => setViewMode('work')}
                    className="canvas-interactive-node text-xs font-mono text-emerald-400 font-bold mb-3 hover:underline cursor-pointer"
                  >
                    work.zynocs.com
                  </span>

                  <div
                    onClick={() => setViewMode('work')}
                    className="canvas-interactive-node group w-32 h-32 border border-slate-700 hover:border-emerald-400 bg-[#0f172a] rotate-45 flex items-center justify-center transition-all cursor-pointer hover:scale-105 shadow-xl my-4"
                  >
                    <div className="-rotate-45 text-center px-2">
                      <span className="text-[11px] font-mono font-bold text-white block">
                        Services & Pods
                      </span>
                      <span className="text-[9px] text-emerald-400 font-mono block">
                        {snapshot.services.length} Core Services
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 mt-4 w-full">
                    <div
                      onClick={() => setViewMode('endpoints')}
                      className="canvas-interactive-node p-2.5 rounded-xl bg-[#0f172a] border border-slate-800 hover:border-emerald-500/50 text-[10px] font-mono text-slate-300 cursor-pointer hover:scale-105 transition-all shadow-md"
                    >
                      <span className="text-slate-500 block">Backend APIs</span>
                      <span className="text-emerald-300 font-bold block mt-0.5">
                        {snapshot.endpoints.length} Active Routes
                      </span>
                    </div>
                    <div
                      onClick={() => setViewMode('postgres')}
                      className="canvas-interactive-node p-2.5 rounded-xl bg-[#0f172a] border border-slate-800 hover:border-cyan-500/50 text-[10px] font-mono text-slate-300 cursor-pointer hover:scale-105 transition-all shadow-md"
                    >
                      <span className="text-slate-500 block">Persistence</span>
                      <span className="text-cyan-300 font-bold block mt-0.5">
                        {mergedTables.length} SQL Tables
                      </span>
                    </div>
                  </div>
                </div>

                {/* BRANCH C: client / ads / sponsors */}
                <div className="w-72 flex flex-col items-center">
                  <span
                    onClick={() => setViewMode('client')}
                    className="canvas-interactive-node text-xs font-mono text-blue-400 font-bold mb-3 hover:underline cursor-pointer"
                  >
                    client • ads • sponsors
                  </span>

                  <div className="w-0.5 h-16 bg-slate-600 relative my-4">
                    <div className="w-0 h-0 border-l-[4px] border-l-transparent border-r-[4px] border-r-transparent border-t-[6px] border-t-slate-400 absolute bottom-0 left-1/2 -translate-x-1/2" />
                  </div>

                  <div
                    onClick={() => setViewMode('dns')}
                    className="canvas-interactive-node p-3.5 rounded-xl bg-blue-950/40 border border-blue-500/40 hover:border-blue-400 text-blue-300 font-mono text-xs font-bold shadow-xl text-center cursor-pointer hover:scale-105 transition-all w-full space-y-1"
                  >
                    <Globe className="w-4 h-4 text-blue-400 mx-auto" />
                    <span className="block">External & Partner Portals</span>
                    <span className="text-[10px] text-blue-300/80 block font-normal">
                      {snapshot.edgeConfig.rewrites.length} Edge Rewrites • Vercel + Supabase
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ======================================================================= */}
        {/* VIEW B: AUTO-DISCOVERED APIs, SERVICES, STACK & EDGE TOPOLOGY           */}
        {/* ======================================================================= */}
        {viewMode === 'endpoints' && (
          <div className="w-full max-w-6xl mx-auto px-3.5 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 animate-fade-in">
            <div className="text-center space-y-1">
              <span className="text-xs font-mono font-bold text-cyan-400 uppercase tracking-wider">
                Auto-Generated Build Manifest ({snapshot.appName} v{snapshot.version})
              </span>
              <h3 className="text-xl sm:text-2xl font-bold text-white">
                APIs, Frontend Services & Runtime Stack
              </h3>
              <p className="text-xs text-slate-400 font-mono">
                Scanned automatically from source files on build • Built {formattedBuildDate}
              </p>
            </div>

            {/* Section 1: API Routes */}
            <div className="space-y-3">
              <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                <Server className="w-4 h-4 text-cyan-400" />
                Discovered Backend & Serverless Endpoints ({snapshot.endpoints.length})
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {snapshot.endpoints.map((ep) => (
                  <div
                    key={ep.path}
                    className="p-4 rounded-2xl bg-[#0a101d] border border-[#1a2840] hover:border-cyan-500/40 space-y-2.5 shadow-xl transition-all"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-xs font-bold font-mono text-white">{ep.path}</span>
                      <div className="flex items-center gap-1 flex-wrap">
                        {ep.methods.map((m) => (
                          <span
                            key={m}
                            className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border ${
                              METHOD_BADGE[m] || 'bg-slate-800 text-slate-300 border-slate-700'
                            }`}
                          >
                            {m}
                          </span>
                        ))}
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-300 font-mono">{ep.description}</p>
                    <div className="text-[10px] text-slate-500 font-mono truncate">
                      Source: {ep.source}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Section 2: Frontend Services */}
            <div className="space-y-3">
              <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                <Activity className="w-4 h-4 text-teal-400" />
                Client Services (`src/services`) ({snapshot.services.length})
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {snapshot.services.map((srv) => (
                  <div
                    key={srv.file}
                    className="p-4 rounded-2xl bg-[#0a101d] border border-teal-500/30 space-y-2 shadow-xl"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold font-mono text-teal-300">{srv.name}</span>
                      <span className="text-[9px] font-mono text-slate-500">{srv.exports.length} exports</span>
                    </div>
                    <p className="text-[11px] text-slate-300 font-mono line-clamp-2">{srv.description}</p>
                    {srv.exports.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-1">
                        {srv.exports.map((ex) => (
                          <span
                            key={ex}
                            className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300"
                          >
                            {ex}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Section 3: Stack & Edge Rewrites */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="p-4 rounded-2xl bg-[#0a101d] border border-[#1a2840] space-y-3">
                <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-purple-400" />
                  Core Stack (`package.json`)
                </h4>
                <div className="flex flex-wrap gap-2">
                  {snapshot.stack.map((dep) => (
                    <span
                      key={dep.name}
                      className="px-2.5 py-1 rounded-xl bg-slate-900 border border-slate-800 text-[11px] font-mono text-slate-200"
                    >
                      {dep.name} <span className="text-cyan-400">{dep.version}</span>
                    </span>
                  ))}
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-[#0a101d] border border-[#1a2840] space-y-3">
                <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                  <Globe className="w-4 h-4 text-blue-400" />
                  Edge Routing (`vercel.json` • {snapshot.edgeConfig.framework})
                </h4>
                <div className="space-y-1.5 text-[11px] font-mono">
                  {snapshot.edgeConfig.rewrites.map((r, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-900/70 border border-slate-800"
                    >
                      <span className="text-slate-300">{r.source}</span>
                      <span className="text-cyan-400">-&gt; {r.destination}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ======================================================================= */}
        {/* VIEW C: DYNAMIC POSTGRESQL SCHEMA & LIVE DB INTROSPECTION               */}
        {/* ======================================================================= */}
        {viewMode === 'postgres' && (
          <div className="w-full max-w-6xl mx-auto px-3.5 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 animate-fade-in">
            <div className="text-center space-y-1">
              <span className="text-xs font-mono font-bold text-cyan-400 uppercase tracking-wider">
                {runtimeInfo.dbConnected
                  ? `${runtimeInfo.pgVersion || 'PostgreSQL'} Live Cluster Connected`
                  : 'Auto-Parsed Database Schema Definitions'}
              </span>
              <h3 className="text-xl sm:text-2xl font-bold text-white">
                Database Relational Schema & Persistence ({mergedTables.length} Tables)
              </h3>
              <p className="text-xs text-slate-400 font-mono">
                Target: <span className="text-cyan-300">{runtimeInfo.dbHost || 'PostgreSQL / Supabase'}</span> • Database:{' '}
                <span className="text-emerald-400">{runtimeInfo.dbName || 'zynocs_enterprise'}</span>
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 w-full">
              {mergedTables.map((tbl) => (
                <div
                  key={tbl.name}
                  className={`p-4 rounded-2xl bg-[#0a101d] border shadow-xl space-y-2.5 ${
                    tbl.isLive ? 'border-emerald-500/40' : 'border-cyan-500/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2">
                    <span className="text-xs font-bold font-mono text-white flex items-center gap-1.5 min-w-0 truncate">
                      <Table className={`w-3.5 h-3.5 shrink-0 ${tbl.isLive ? 'text-emerald-400' : 'text-cyan-400'}`} />
                      <span className="truncate">{tbl.name}</span>
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      {typeof tbl.rowCount === 'number' && (
                        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-500/30">
                          {tbl.rowCount} rows
                        </span>
                      )}
                      <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-cyan-950 text-cyan-300 border border-cyan-500/30">
                        {tbl.columns.length} cols
                      </span>
                    </div>
                  </div>

                  <div className="text-[11px] font-mono space-y-1 text-slate-300 max-h-48 overflow-y-auto pr-1">
                    {tbl.columns.map((col) => (
                      <div key={col.name} className="flex justify-between gap-2">
                        <span
                          className={
                            col.isPrimary
                              ? 'text-cyan-400 font-bold truncate'
                              : col.isForeign
                              ? 'text-amber-300 truncate'
                              : 'truncate'
                          }
                        >
                          {col.name}
                          {col.isPrimary ? ' [PK]' : col.isForeign ? ' [FK]' : ''}
                        </span>
                        <span className="text-slate-500 shrink-0">{col.type}</span>
                      </div>
                    ))}
                  </div>

                  <div className="pt-1 border-t border-slate-800/70 text-[10px] font-mono text-slate-500 truncate">
                    Source: {tbl.source}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ======================================================================= */}
        {/* VIEW D: DNS TOPOLOGY & AUTO-SCANNED MODULES                             */}
        {/* ======================================================================= */}
        {viewMode === 'dns' && (
          <div className="w-full max-w-6xl mx-auto px-3.5 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 animate-fade-in">
            <div className="text-center space-y-1">
              <span className="text-xs font-mono font-bold text-cyan-400 uppercase tracking-wider">
                Auto-Discovered Subdomain Modules (`src/modules/*`)
              </span>
              <h3 className="text-xl sm:text-2xl font-bold text-white">
                Multi-Subdomain Edge Routing & Module Map
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 w-full">
              {snapshot.modules.map((mod) => {
                const meta = SUBDOMAIN_META[mod.id] || {
                  domain: `${mod.id}.zynocs.com`,
                  label: `${mod.name} Portal Module`,
                  audience: 'Authorized Personnel',
                  gate: 'Role Gate',
                  tier: 'Auto-Detected Module',
                  border: 'border-slate-700',
                  accent: 'text-slate-300'
                };

                return (
                  <div
                    key={mod.id}
                    className={`p-4 rounded-2xl bg-[#0a101d] border ${meta.border} space-y-2.5 font-mono text-xs shadow-xl`}
                  >
                    <div className="flex justify-between items-center gap-2">
                      <span className="font-bold text-white text-sm truncate">{meta.domain}</span>
                      <span className="text-[10px] px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300 shrink-0">
                        {meta.tier}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300">{meta.label}</p>
                    <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1 border-t border-slate-800/80">
                      <span>Path: {mod.path}</span>
                      <span className={`font-bold ${meta.accent}`}>{mod.fileCount} files</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ======================================================================= */}
        {/* VIEW E: DIRECTORS BOARDROOM & AUTO-DISCOVERED APPS                      */}
        {/* ======================================================================= */}
        {viewMode === 'directors' && (
          <div className="w-full max-w-5xl mx-auto px-3.5 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 animate-fade-in">
            <div className="text-center space-y-1">
              <span className="text-xs font-mono font-bold text-cyan-400 uppercase tracking-wider">
                directors.zynocs.com • Auto-Discovered Applications
              </span>
              <h3 className="text-xl sm:text-2xl font-bold text-white">
                Executive Boardroom & {snapshot.directorsApps.length} Active Enterprise Apps
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
              {snapshot.directorsApps.map((app) => (
                <div
                  key={app.file}
                  className="p-3.5 rounded-2xl bg-[#0a101d] border border-cyan-500/30 space-y-1.5 font-mono text-xs shadow-lg"
                >
                  <div className="flex items-center gap-2 text-cyan-300 font-bold">
                    <Box className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{app.name}</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[10px] text-slate-500 truncate">
                    <FileCode2 className="w-3 h-3 shrink-0" />
                    <span className="truncate">{app.file}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ======================================================================= */}
        {/* VIEW F: WORKPLACE MESH                                                  */}
        {/* ======================================================================= */}
        {viewMode === 'work' && (
          <div className="w-full max-w-4xl mx-auto px-3.5 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 animate-fade-in">
            <div className="text-center space-y-1">
              <span className="text-xs font-mono font-bold text-emerald-400 uppercase tracking-wider">
                work.zynocs.com Department Mesh
              </span>
              <h3 className="text-xl sm:text-2xl font-bold text-white">
                Departmental RBAC Isolation & Operational Telemetry
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 w-full">
              <div className="p-4 rounded-2xl bg-[#0a101d] border border-emerald-500/40 space-y-2 font-mono text-xs">
                <span className="text-emerald-400 font-bold flex items-center gap-2">
                  <Code2 className="w-4 h-4" />
                  Engineering & CRM Sync Mesh
                </span>
                <p className="text-slate-300 text-[11px]">
                  Live build synchronization across {snapshot.modules.length} subdomain portals and {snapshot.services.length} client services.
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-[#0a101d] border border-purple-500/40 space-y-2 font-mono text-xs">
                <span className="text-purple-400 font-bold flex items-center gap-2">
                  <Users className="w-4 h-4" />
                  HR & Instant Revocation Console
                </span>
                <p className="text-slate-300 text-[11px]">
                  Enforces `user_roles.status` checks directly against PostgreSQL so revoked accounts are halted immediately.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* ======================================================================= */}
        {/* VIEW G: CLIENT ENGAGEMENT                                               */}
        {/* ======================================================================= */}
        {viewMode === 'client' && (
          <div className="w-full max-w-4xl mx-auto px-3.5 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 animate-fade-in">
            <div className="text-center space-y-1">
              <span className="text-xs font-mono font-bold text-blue-400 uppercase tracking-wider">
                client.zynocs.com Portal
              </span>
              <h3 className="text-xl sm:text-2xl font-bold text-white">
                Client Engagement & Contact Lead Pipeline
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 w-full">
              <div className="p-4 rounded-2xl bg-[#0a101d] border border-blue-500/40 space-y-2 text-xs font-mono">
                <span className="text-blue-400 font-bold block">1. Public Contact Intake</span>
                <p className="text-slate-300 text-[11px]">
                  Submissions on `zynocs.com` automatically push leads via `POST /api/crm/leads` into the Directors CRM pipeline.
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-[#0a101d] border border-blue-500/40 space-y-2 text-xs font-mono">
                <span className="text-blue-400 font-bold block">2. Tenant Scoping</span>
                <p className="text-slate-300 text-[11px]">
                  Clients access scoped projects via `client_projects` without cross-tenant visibility.
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-[#0a101d] border border-blue-500/40 space-y-2 text-xs font-mono">
                <span className="text-blue-400 font-bold block">3. Audit & Immutable WAL</span>
                <p className="text-slate-300 text-[11px]">
                  Every deal transition and access grant is recorded by `auditLogService`.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* ======================================================================= */}
        {/* VIEW H: BCRYPT & CRYPTO SUB-ARCHITECTURE                                */}
        {/* ======================================================================= */}
        {viewMode === 'bcrypt' && (
          <div className="w-full max-w-4xl mx-auto px-3.5 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 animate-fade-in">
            <div className="text-center space-y-1">
              <span className="text-xs font-mono font-bold text-cyan-400 uppercase tracking-wider">
                Cryptographic Verification Engine (`api/auth/login.ts`)
              </span>
              <h3 className="text-xl sm:text-2xl font-bold text-white">
                Bcrypt 10-Round Salted Verification (Strict DB-Only Auth)
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 w-full">
              <div className="p-4 rounded-2xl bg-[#0a101d] border border-slate-700 space-y-2 text-xs font-mono">
                <span className="text-cyan-400 font-bold block">1. Zero Frontend Secrets</span>
                <p className="text-slate-300 text-[11px]">
                  No hardcoded credentials exist in client or serverless code; authentication strictly requires live PostgreSQL verification.
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-[#0a101d] border border-cyan-500/40 space-y-2 text-xs font-mono">
                <span className="text-cyan-400 font-bold block">2. Bcryptjs Cost Factor 10</span>
                <p className="text-slate-300 text-[11px]">
                  Verifies salted hashes stored in `users.password_hash` via `bcryptjs.compare`.
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-[#0a101d] border border-slate-700 space-y-2 text-xs font-mono">
                <span className="text-cyan-400 font-bold block">3. Role & Subdomain Check</span>
                <p className="text-slate-300 text-[11px]">
                  Cross-references `user_roles` for active clearance matching the requested subdomain portal.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* ======================================================================= */}
        {/* VIEW I: ZERO-TRUST GATEKEEPER                                           */}
        {/* ======================================================================= */}
        {viewMode === 'gatekeeper' && (
          <div className="w-full max-w-4xl mx-auto px-3.5 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 animate-fade-in">
            <div className="text-center space-y-1">
              <span className="text-xs font-mono font-bold text-amber-400 uppercase tracking-wider">
                Zero-Trust Gatekeeper Layer
              </span>
              <h3 className="text-xl sm:text-2xl font-bold text-white">
                Real-Time Status Evaluation & Subdomain Clearance
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 w-full">
              <div className="p-4 rounded-2xl bg-[#0a101d] border border-amber-500/40 space-y-2 text-xs font-mono">
                <span className="text-amber-400 font-bold block">1. Active Status Gate</span>
                <p className="text-slate-300 text-[11px]">
                  Queries `user_roles.status = 'ACTIVE'` directly in PostgreSQL on authentication.
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-[#0a101d] border border-red-500/40 space-y-2 text-xs font-mono">
                <span className="text-red-400 font-bold block">2. 403 Forbidden Blocker</span>
                <p className="text-slate-300 text-[11px]">
                  Blocks portal access with HTTP 403 when active role clearance for the target subdomain is absent or revoked.
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-[#0a101d] border border-emerald-500/40 space-y-2 text-xs font-mono">
                <span className="text-emerald-400 font-bold block">3. Authorized Forwarding</span>
                <p className="text-slate-300 text-[11px]">
                  Routes verified executives and staff directly to their scoped portal view.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* NODE INSPECTOR MODAL (When clicking Root Entry Node)                      */}
      {/* ========================================================================= */}
      {inspectedNode === 'login_root' && (
        <div
          onClick={() => setInspectedNode(null)}
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-md w-full rounded-2xl bg-[#090f1a] border border-cyan-500/30 p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold font-mono text-white">Live System Build Snapshot</h4>
              <button
                onClick={() => setInspectedNode(null)}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs font-mono text-slate-300">
              <div className="flex justify-between">
                <span className="text-slate-500">App Version:</span>
                <span className="text-white">v{snapshot.version}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Built At:</span>
                <span className="text-cyan-300">{formattedBuildDate}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Subdomain Modules:</span>
                <span className="text-emerald-300">{snapshot.modules.length}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">API Endpoints:</span>
                <span className="text-cyan-300">{snapshot.endpoints.length}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">SQL Tables:</span>
                <span className="text-purple-300">{mergedTables.length}</span>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => {
                  setInspectedNode(null);
                  setViewMode('endpoints');
                }}
                className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs cursor-pointer"
              >
                Explore All APIs & Modules
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
