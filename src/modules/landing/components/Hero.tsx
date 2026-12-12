
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ArrowRight, Check, CheckCircle2, Layers, Sparkles, X } from 'lucide-react';
import { Section } from '@/types';
import { techStackData, TechDetail } from '../data/techStackData';

interface HeroProps {
  onNavigate: (section: Section) => void;
}

// Tech Chip Component
const TechChip = ({
  tech,
  onSelect,
  isDuplicate = false
}: {
  tech: TechDetail;
  onSelect: (tech: TechDetail) => void;
  isDuplicate?: boolean;
}) => {
  const Icon = tech.icon;
  return (
    <button
      type="button"
      onClick={() => onSelect(tech)}
      tabIndex={isDuplicate ? -1 : undefined}
      aria-hidden={isDuplicate ? true : undefined}
      aria-label={isDuplicate ? undefined : `View ${tech.name} architecture details`}
      className={`flex items-center space-x-2.5 px-3.5 sm:px-4 py-2 sm:py-2.5 min-h-[44px] rounded-full bg-slate-900/80 border border-slate-800/90 backdrop-blur-md shadow-sm min-w-max group/chip cursor-pointer transition-all duration-300 hover:bg-slate-800/95 hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 ${tech.hoverBorderClass} ${tech.hoverGlowClass}`}
    >
      <span className={`flex items-center justify-center w-6 h-6 rounded-full border shrink-0 transition-transform duration-300 group-hover/chip:scale-110 ${tech.iconBgClass}`}>
        <Icon className={`w-3.5 h-3.5 ${tech.iconColorClass}`} aria-hidden="true" />
      </span>
      <span className="text-slate-200 text-xs sm:text-sm font-medium group-hover/chip:text-white transition-colors">
        {tech.name}
      </span>
    </button>
  );
};

// Interactive Marquee Component
const InteractiveMarquee = ({
  items,
  baseSpeed = 0.5,
  initialDirection = 1,
  paused = false,
  onSelectTech
}: {
  items: TechDetail[];
  baseSpeed?: number;
  initialDirection?: number; // 1 for left, -1 for right
  paused?: boolean;
  onSelectTech: (tech: TechDetail) => void;
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [glowSide, setGlowSide] = useState<'none' | 'left' | 'right'>('none');

  // Physics refs
  const position = useRef(0);
  const speed = useRef(baseSpeed);
  const targetSpeed = useRef(baseSpeed);
  const direction = useRef(initialDirection); // 1 = moving left (content moves negative X)
  const isHovering = useRef(false);
  const isPausedRef = useRef(paused);
  const requestRef = useRef<number>(null);

  useEffect(() => {
    isPausedRef.current = paused;
    if (paused) {
      targetSpeed.current = 0;
    } else if (!isHovering.current) {
      targetSpeed.current = baseSpeed;
    }
  }, [paused, baseSpeed]);

  // Mouse handler
  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (!containerRef.current || isPausedRef.current) return;
    isHovering.current = true;

    const { left, width } = containerRef.current.getBoundingClientRect();
    const mouseX = e.clientX - left;
    const normalizedX = mouseX / width; // 0 (left) to 1 (right)

    // Interaction Logic:
    // Center (0.4 - 0.6): Pause/Slow
    // Left (< 0.15): Fast Left
    // Right (> 0.85): Fast Right

    if (normalizedX < 0.15) {
      targetSpeed.current = baseSpeed * 5;
      direction.current = 1;
      setGlowSide('left');
    } else if (normalizedX > 0.85) {
      targetSpeed.current = baseSpeed * 5;
      direction.current = -1;
      setGlowSide('right');
    } else if (normalizedX > 0.4 && normalizedX < 0.6) {
      targetSpeed.current = 0;
      setGlowSide('none');
    } else {
      targetSpeed.current = baseSpeed;
      setGlowSide('none');
    }
  }, [baseSpeed]);

  const handleMouseLeave = useCallback(() => {
    isHovering.current = false;
    targetSpeed.current = isPausedRef.current ? 0 : baseSpeed;
    direction.current = initialDirection;
    setGlowSide('none');
  }, [baseSpeed, initialDirection]);

  // Animation Loop
  useEffect(() => {
    let lastTime = performance.now();

    const animate = (time: number) => {
      const deltaTime = time - lastTime;
      lastTime = time;

      const lerpFactor = 0.05;
      speed.current += (targetSpeed.current - speed.current) * lerpFactor;

      const moveAmount = speed.current * (deltaTime / 16) * (direction.current === 1 ? -1 : 1);
      position.current += moveAmount;

      if (scrollerRef.current) {
        const width = scrollerRef.current.scrollWidth / 2;

        if (position.current <= -width) {
          position.current += width;
        } else if (position.current >= 0) {
          position.current -= width;
        }

        scrollerRef.current.style.transform = `translateX(${position.current}px)`;
      }

      requestRef.current = requestAnimationFrame(animate);
    };

    requestRef.current = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(requestRef.current!);
  }, []);

  return (
    <div
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="relative overflow-hidden py-1 group select-none"
    >
      {/* Dynamic Glows on Sides */}
      <div className={`absolute inset-y-0 left-0 w-32 bg-gradient-to-r from-brand-600/20 to-transparent z-10 transition-opacity duration-500 pointer-events-none ${glowSide === 'left' ? 'opacity-100' : 'opacity-0'}`}></div>
      <div className={`absolute inset-y-0 right-0 w-32 bg-gradient-to-l from-accent-600/20 to-transparent z-10 transition-opacity duration-500 pointer-events-none ${glowSide === 'right' ? 'opacity-100' : 'opacity-0'}`}></div>

      {/* Standard Fade Masks */}
      <div className="absolute inset-y-0 left-0 w-10 sm:w-24 bg-gradient-to-r from-[#020617] to-transparent z-20 pointer-events-none"></div>
      <div className="absolute inset-y-0 right-0 w-10 sm:w-24 bg-gradient-to-l from-[#020617] to-transparent z-20 pointer-events-none"></div>

      <div ref={scrollerRef} className="flex w-max space-x-3.5 sm:space-x-4 px-2">
        {/* Render 4 copies for smooth infinite scroll; only first copy stays in Tab order */}
        {[...items, ...items, ...items, ...items].map((tech, idx) => (
          <TechChip
            key={`${tech.id}-${idx}`}
            tech={tech}
            onSelect={onSelectTech}
            isDuplicate={idx >= items.length}
          />
        ))}
      </div>
    </div>
  );
};

export const Hero: React.FC<HeroProps> = ({ onNavigate }) => {
  const [textIndex, setTextIndex] = useState(0);
  const [selectedTech, setSelectedTech] = useState<TechDetail | null>(null);
  const techDialogRef = useRef<HTMLDialogElement>(null);
  const pressedBackdropRef = useRef(false);
  const rotatingTexts = ["Intelligence", "Precision", "Speed", "Security"];

  useEffect(() => {
    const interval = setInterval(() => {
      setTextIndex((prev) => (prev + 1) % rotatingTexts.length);
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const dialog = techDialogRef.current;
    if (!dialog) return;
    if (selectedTech) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [selectedTech]);

  const row1 = techStackData.filter((item) => item.row === 1);
  const row2 = techStackData.filter((item) => item.row === 2);

  const isOutsideDialog = (e: React.PointerEvent<HTMLDialogElement>) => {
    const dialog = techDialogRef.current;
    if (!dialog) return false;
    const rect = dialog.getBoundingClientRect();
    return e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom;
  };

  const handleDialogPointerDown = (e: React.PointerEvent<HTMLDialogElement>) => {
    if ('closedBy' in HTMLDialogElement.prototype) return;
    pressedBackdropRef.current = isOutsideDialog(e);
  };

  const handleDialogPointerUp = (e: React.PointerEvent<HTMLDialogElement>) => {
    if ('closedBy' in HTMLDialogElement.prototype) return;
    if (pressedBackdropRef.current && isOutsideDialog(e)) {
      techDialogRef.current?.close();
    }
    pressedBackdropRef.current = false;
  };

  return (
    <div className="relative flex flex-col pt-28 sm:pt-36 lg:pt-40 overflow-hidden">
      {/* Background Grid Pattern */}
      <div className="absolute inset-0 bg-grid-pattern -z-20 opacity-40"></div>

      {/* Animated Blobs */}
      <div className="absolute top-0 left-0 w-full h-full overflow-hidden -z-10 pointer-events-none">
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-brand-500/10 rounded-full mix-blend-screen filter blur-3xl animate-blob"></div>
        <div className="absolute top-1/3 right-1/4 w-96 h-96 bg-accent-500/10 rounded-full mix-blend-screen filter blur-3xl animate-blob" style={{ animationDelay: '2s' }}></div>
      </div>

      <div className="relative z-10 py-6 sm:py-10 lg:py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 lg:gap-14 items-center">

            {/* Left Content */}
            <div className="text-left animate-fade-in-up min-w-0">
              <div className="inline-flex items-center px-3.5 sm:px-4 py-1.5 rounded-full border border-brand-500/30 bg-brand-500/10 backdrop-blur-sm mb-5 sm:mb-6">
                <span className="flex h-2 w-2 rounded-full bg-brand-400 mr-2 animate-pulse shrink-0"></span>
                <span className="text-brand-300 text-xs sm:text-sm font-medium tracking-wide">FUTURE TECH SOLUTIONS</span>
              </div>

              <h1 className="text-4xl sm:text-5xl lg:text-6xl xl:text-7xl font-extrabold tracking-tight text-white mb-5 sm:mb-6 leading-[1.2]">
                Innovate with <br />
                <span key={textIndex} className="gradient-text animate-fade-in-up inline-block min-w-[200px] sm:min-w-[260px] leading-[1.2] pb-[0.14em] -mb-[0.14em]">
                  {rotatingTexts[textIndex]}
                </span>
              </h1>

              <p className="max-w-xl text-base sm:text-lg md:text-xl text-slate-400 mb-8 sm:mb-10 leading-relaxed">
                Zynocs architects enterprise-grade digital ecosystems. We merge cutting-edge AI with robust engineering to future-proof your business.
              </p>

              <div className="flex flex-col sm:flex-row gap-3.5 sm:gap-4">
                <button
                  onClick={() => onNavigate(Section.Contact)}
                  className="w-full sm:w-auto px-7 py-3.5 sm:px-8 sm:py-4 rounded-xl bg-brand-600 hover:bg-brand-500 text-white font-semibold text-base sm:text-lg shadow-lg shadow-brand-900/50 transition-all hover:-translate-y-1 flex items-center justify-center ring-2 ring-transparent hover:ring-brand-400/50 group"
                >
                  Start Project
                  <ArrowRight className="ml-2 h-5 w-5 group-hover:translate-x-1 transition-transform" />
                </button>
                <button
                  onClick={() => onNavigate(Section.Services)}
                  className="w-full sm:w-auto px-7 py-3.5 sm:px-8 sm:py-4 rounded-xl border border-slate-700 bg-slate-900/50 text-white font-semibold text-base sm:text-lg hover:bg-slate-800 transition-all hover:-translate-y-1 backdrop-blur-sm flex items-center justify-center"
                >
                  Explore Services
                </button>
              </div>
            </div>

            {/* Right Visual - Floating Code Card */}
            <div className="hidden md:block relative animate-float min-w-0">
              <div className="relative z-10 glass-card p-5 lg:p-7 rounded-2xl border-slate-700/50 transform md:rotate-1 lg:rotate-2 hover:rotate-0 transition-all duration-500 group shadow-2xl">
                <div className="flex items-center justify-between mb-4 border-b border-slate-700/80 pb-3">
                  <div className="flex space-x-2">
                    <div className="w-3 h-3 rounded-full bg-red-500/90"></div>
                    <div className="w-3 h-3 rounded-full bg-yellow-500/90"></div>
                    <div className="w-3 h-3 rounded-full bg-green-500/90"></div>
                  </div>
                  <span className="text-xs text-slate-500 font-mono">zynocs_core.ts</span>
                </div>
                <div className="space-y-3 font-mono text-[11px] lg:text-sm overflow-x-auto">
                  <div className="text-pink-400">import <span className="text-white">{'{ AI, Cloud }'}</span> from <span className="text-green-400">'@zynocs/core'</span>;</div>
                  <div className="text-slate-400">// Initializing Enterprise Module</div>
                  <div className="pl-4 border-l-2 border-slate-700 group-hover:border-brand-500 transition-colors">
                    <div className="text-blue-400">const <span className="text-yellow-300">solution</span> = <span className="text-purple-400">await</span> Zynocs.build({'{'}</div>
                    <div className="pl-4 text-white">performance: <span className="text-orange-400">'MAX'</span>,</div>
                    <div className="pl-4 text-white">security: <span className="text-orange-400">'LEVEL_5'</span>,</div>
                    <div className="pl-4 text-white">scalability: <span className="text-purple-400">true</span></div>
                    <div className="text-blue-400">{'}'});</div>
                  </div>
                  <div className="text-green-400 mt-4">{'>'} System Ready...</div>
                  <div className="text-brand-400 animate-pulse">{'>'} Deploying Success...</div>
                </div>
              </div>

              {/* Background Glow behind card */}
              <div className="absolute inset-0 bg-gradient-to-tr from-brand-600 to-accent-600 blur-3xl opacity-20 -z-10 rounded-full transform scale-110"></div>
            </div>

          </div>
        </div>
      </div>

      {/* Modern Sleek Marquee Section */}
      <div className="relative border-y border-slate-800/60 bg-slate-950/40 backdrop-blur-md py-4 sm:py-5 mt-10 sm:mt-14 lg:mt-16 mb-6 sm:mb-10 overflow-hidden">
        {/* Subtle accent border line glow */}
        <div className="absolute top-0 left-1/4 right-1/4 h-[1px] bg-gradient-to-r from-transparent via-brand-500/25 to-transparent"></div>
        <div className="absolute bottom-0 left-1/4 right-1/4 h-[1px] bg-gradient-to-r from-transparent via-accent-500/25 to-transparent"></div>

        {/* Marquee Rows */}
        <div className="space-y-3 sm:space-y-4">
          <InteractiveMarquee
            items={row1}
            baseSpeed={0.8}
            initialDirection={1}
            paused={Boolean(selectedTech)}
            onSelectTech={setSelectedTech}
          />
          <InteractiveMarquee
            items={row2}
            baseSpeed={0.8}
            initialDirection={-1}
            paused={Boolean(selectedTech)}
            onSelectTech={setSelectedTech}
          />
        </div>
      </div>

      {/* Native Light-Dismiss Technology Detail Dialog */}
      <dialog
        ref={techDialogRef}
        {...({ closedby: 'any' } as Record<string, string>)}
        aria-labelledby="hero-tech-dialog-title"
        onClose={() => setSelectedTech(null)}
        onPointerDown={handleDialogPointerDown}
        onPointerUp={handleDialogPointerUp}
        className="m-auto w-[calc(100vw-1.5rem)] max-w-xl rounded-2xl sm:rounded-3xl bg-slate-900 text-slate-200 border border-slate-700/80 shadow-2xl p-0 backdrop:bg-slate-950/80 open:animate-fade-in-up"
      >
        {selectedTech && (
          <div className="p-5 sm:p-7 max-h-[88dvh] overflow-y-auto space-y-5">
            {/* Dialog Header */}
            <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-800">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className={`p-3 rounded-2xl border shadow-lg shrink-0 ${selectedTech.iconBgClass}`}>
                  <selectedTech.icon className={`h-7 w-7 ${selectedTech.iconColorClass}`} aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <span className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold border mb-1 ${selectedTech.badgeClass}`}>
                    {selectedTech.category}
                  </span>
                  <h1 id="hero-tech-dialog-title" className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
                    {selectedTech.name}
                  </h1>
                </div>
              </div>

              <button
                type="button"
                autoFocus
                onClick={() => techDialogRef.current?.close()}
                aria-label={`Close ${selectedTech.name} details`}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Summary */}
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
              {selectedTech.summary}
            </p>

            {/* How Zynocs Uses It */}
            <div className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800">
              <div className="text-xs font-mono uppercase tracking-wider text-brand-400 font-semibold mb-1.5 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>How Zynocs Engineers With {selectedTech.name}</span>
              </div>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                {selectedTech.howZynocsUsesIt}
              </p>
            </div>

            {/* Production Highlights */}
            <div>
              <div className="text-xs font-mono uppercase tracking-wider text-slate-400 font-semibold mb-2.5 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                <span>Production Capabilities</span>
              </div>
              <ul className="space-y-2">
                {selectedTech.highlights.map((pt, i) => (
                  <li key={i} className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-300 bg-slate-800/40 px-3 py-2.5 rounded-xl border border-slate-800">
                    <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Practice Area Badge + Actions */}
            <div className="pt-2 border-t border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2 text-xs text-slate-400">
                <Layers className="w-4 h-4 text-brand-400 shrink-0" aria-hidden="true" />
                <span>Practice: <strong className="text-white">{selectedTech.zynocsService}</strong></span>
              </div>

              <div className="flex flex-col-reverse sm:flex-row gap-2.5 sm:ml-auto">
                <button
                  type="button"
                  onClick={() => techDialogRef.current?.close()}
                  className="px-4 py-2.5 min-h-[44px] rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    techDialogRef.current?.close();
                    onNavigate(Section.Contact);
                  }}
                  className="px-5 py-2.5 min-h-[44px] rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs sm:text-sm font-semibold shadow-lg shadow-brand-900/50 transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>Build with {selectedTech.name}</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
};
