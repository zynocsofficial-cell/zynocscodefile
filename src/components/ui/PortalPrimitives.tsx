import React from 'react';

/**
 * Unified Enterprise Design Tokens & Primitives
 * Consistent institutional obsidian-glass surface, 1px hairline borders, and typography across all Zynocs Portal apps.
 */

export const PORTAL_SURFACE =
  'rounded-2xl bg-[#090E1A]/90 border border-white/[0.08] shadow-[0_8px_32px_-8px_rgba(0,0,0,0.65)] backdrop-blur-xl';

export const PORTAL_CARD =
  'rounded-2xl bg-[#0A101D]/90 border border-white/[0.07] hover:border-cyan-400/30 shadow-[0_10px_30px_-10px_rgba(0,0,0,0.6)] transition-all duration-200';

export const PORTAL_INSET =
  'rounded-xl bg-[#050912]/90 border border-white/[0.06] shadow-inner shadow-black/40';

export const PORTAL_INPUT =
  'w-full bg-[#060B15] border border-white/[0.09] hover:border-white/[0.16] focus:border-cyan-400/70 focus:ring-2 focus:ring-cyan-400/15 rounded-xl px-3.5 py-2.5 text-xs sm:text-[13px] text-slate-100 placeholder-slate-500 focus:outline-none transition-all shadow-inner shadow-black/30';

export const PORTAL_SELECT =
  'w-full bg-[#060B15] border border-white/[0.09] hover:border-white/[0.16] focus:border-cyan-400/70 focus:ring-2 focus:ring-cyan-400/15 rounded-xl px-3.5 py-2.5 text-xs text-slate-100 focus:outline-none transition-all cursor-pointer';

export const PORTAL_LABEL =
  'block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5';

export const PORTAL_BTN_PRIMARY =
  'inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 via-teal-400 to-emerald-400 hover:brightness-110 text-slate-950 font-bold text-xs shadow-[0_8px_24px_-6px_rgba(34,211,238,0.45)] active:scale-[0.99] transition-all cursor-pointer';

export const PORTAL_BTN_SECONDARY =
  'inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.1] text-slate-200 hover:text-white font-semibold text-xs transition-all cursor-pointer';

export const PORTAL_BTN_DANGER =
  'inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-rose-300 hover:text-rose-200 font-semibold text-xs transition-all cursor-pointer';

interface EnterpriseModalProps {
  open: boolean;
  onClose: () => void;
  maxWidthClass?: string;
  children: React.ReactNode;
}

export const EnterpriseModal: React.FC<EnterpriseModalProps> = ({
  open,
  onClose,
  maxWidthClass = 'max-w-xl',
  children
}) => {
  if (!open) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-[#02050D]/80 backdrop-blur-xl flex items-end sm:items-center justify-center p-2.5 sm:p-5 overflow-y-auto animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`relative w-full ${maxWidthClass} max-h-[92dvh] overflow-y-auto rounded-2xl sm:rounded-3xl bg-gradient-to-b from-[#0C1322] to-[#070B14] border border-white/[0.1] shadow-[0_32px_100px_-15px_rgba(0,0,0,0.9),0_0_60px_-20px_rgba(34,211,238,0.12)] p-5 sm:p-7 space-y-5 animate-scale-in`}
      >
        {/* Specular top hairline sheen */}
        <div className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-cyan-400/50 to-transparent" />
        {children}
      </div>
    </div>
  );
};
