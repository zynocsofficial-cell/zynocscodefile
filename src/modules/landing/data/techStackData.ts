import {
  Atom,
  Globe,
  Code,
  Server,
  Layers,
  Smartphone,
  Zap,
  Box,
  Cloud,
  Database,
  Lock,
  Terminal,
  Wifi
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export interface TechDetail {
  id: string;
  name: string;
  row: 1 | 2;
  icon: LucideIcon;
  category: string;
  iconColorClass: string;
  iconBgClass: string;
  hoverBorderClass: string;
  hoverGlowClass: string;
  badgeClass: string;
  summary: string;
  howZynocsUsesIt: string;
  highlights: string[];
  zynocsService: string;
}

export const techStackData: TechDetail[] = [
  {
    id: 'react',
    name: 'React',
    row: 1,
    icon: Atom,
    category: 'UI Architecture',
    iconColorClass: 'text-[#61DAFB]',
    iconBgClass: 'bg-[#61DAFB]/15 border-[#61DAFB]/30',
    hoverBorderClass: 'hover:border-[#61DAFB]/50',
    hoverGlowClass: 'hover:shadow-[0_0_18px_rgba(97,218,251,0.22)]',
    badgeClass: 'bg-[#61DAFB]/10 text-[#61DAFB] border-[#61DAFB]/30',
    summary: 'Component-driven frontend architecture engineered for interactive enterprise web applications and real-time dashboards.',
    howZynocsUsesIt: 'Powers high-throughput portals, multi-tenant SaaS workspaces, and live executive cockpits with sub-frame UI responsiveness.',
    highlights: [
      'Modular design systems with strict TypeScript contracts',
      'Concurrent rendering and optimistic UI state synchronization',
      'Core Web Vitals optimization and dynamic code-splitting'
    ],
    zynocsService: 'Web Architecture'
  },
  {
    id: 'nextjs',
    name: 'Next.js',
    row: 1,
    icon: Globe,
    category: 'Full-Stack Web Framework',
    iconColorClass: 'text-white',
    iconBgClass: 'bg-white/10 border-white/25',
    hoverBorderClass: 'hover:border-white/50',
    hoverGlowClass: 'hover:shadow-[0_0_18px_rgba(255,255,255,0.18)]',
    badgeClass: 'bg-slate-800 text-white border-slate-600',
    summary: 'Production React framework with server rendering, edge middleware, and incremental static regeneration.',
    howZynocsUsesIt: 'Drives SEO-critical marketing ecosystems, multi-tenant custom domain routing, and global edge-cached SaaS storefronts.',
    highlights: [
      'Edge middleware tenant resolution with sub-50ms TTFB',
      'Hybrid SSR, ISR, and React Server Components',
      'Automated asset optimization and Lighthouse 95+ builds'
    ],
    zynocsService: 'Web Architecture'
  },
  {
    id: 'typescript',
    name: 'TypeScript',
    row: 1,
    icon: Code,
    category: 'Type-Safe Engineering',
    iconColorClass: 'text-[#3178C6]',
    iconBgClass: 'bg-[#3178C6]/15 border-[#3178C6]/35',
    hoverBorderClass: 'hover:border-[#3178C6]/60',
    hoverGlowClass: 'hover:shadow-[0_0_18px_rgba(49,120,198,0.28)]',
    badgeClass: 'bg-[#3178C6]/15 text-[#60A5FA] border-[#3178C6]/35',
    summary: 'End-to-end static typing across frontend interfaces, API contracts, and distributed backend services.',
    howZynocsUsesIt: 'Enforces zero-ambiguity data schemas between PostgreSQL, API handlers, and React client views to eliminate runtime regressions.',
    highlights: [
      'Shared domain types across client, server, and database layers',
      'Strict compile-time safety in CI/CD deployment gates',
      'Faster onboarding and predictable refactoring at enterprise scale'
    ],
    zynocsService: 'Web Architecture'
  },
  {
    id: 'nodejs',
    name: 'Node.js',
    row: 1,
    icon: Server,
    category: 'Backend Runtime',
    iconColorClass: 'text-[#5FA04E]',
    iconBgClass: 'bg-[#5FA04E]/15 border-[#5FA04E]/35',
    hoverBorderClass: 'hover:border-[#5FA04E]/60',
    hoverGlowClass: 'hover:shadow-[0_0_18px_rgba(95,160,78,0.25)]',
    badgeClass: 'bg-[#5FA04E]/15 text-[#86EFAC] border-[#5FA04E]/35',
    summary: 'Event-driven JavaScript runtime designed for high-concurrency APIs, real-time sockets, and serverless endpoints.',
    howZynocsUsesIt: 'Runs Zynocs serverless API gateways, webhook ingestion pipelines, AI orchestration endpoints, and real-time CRM sync engines.',
    highlights: [
      'Low-latency REST, GraphQL, and WebSocket event streams',
      'Serverless edge functions and containerized microservices',
      'Automated rate limiting, JWT auth, and audit trail middleware'
    ],
    zynocsService: 'Cloud Infrastructure'
  },
  {
    id: 'tailwind-css',
    name: 'Tailwind CSS',
    row: 1,
    icon: Layers,
    category: 'Design Systems',
    iconColorClass: 'text-[#38BDF8]',
    iconBgClass: 'bg-[#38BDF8]/15 border-[#38BDF8]/35',
    hoverBorderClass: 'hover:border-[#38BDF8]/60',
    hoverGlowClass: 'hover:shadow-[0_0_18px_rgba(56,189,248,0.25)]',
    badgeClass: 'bg-[#38BDF8]/15 text-[#7DD3FC] border-[#38BDF8]/35',
    summary: 'Utility-first styling engine for rapid, responsive, and token-consistent cross-device user interfaces.',
    howZynocsUsesIt: 'Powers responsive layouts spanning mobile phones, iPads, and widescreen executive dashboards with minimal CSS bundle weight.',
    highlights: [
      'Tokenized spacing, typography, and accessible contrast scales',
      'Consistent responsive breakpoints across mobile, tablet, and desktop',
      'Tree-shaken stylesheets for instant first-contentful paint'
    ],
    zynocsService: 'Web Architecture'
  },
  {
    id: 'react-native',
    name: 'React Native',
    row: 1,
    icon: Smartphone,
    category: 'Cross-Platform Mobile',
    iconColorClass: 'text-[#38BDF8]',
    iconBgClass: 'bg-cyan-500/15 border-cyan-400/35',
    hoverBorderClass: 'hover:border-cyan-400/60',
    hoverGlowClass: 'hover:shadow-[0_0_18px_rgba(34,211,238,0.25)]',
    badgeClass: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35',
    summary: 'Native iOS and Android application architecture powered by JSI bindings and shared business logic.',
    howZynocsUsesIt: 'Delivers 60FPS consumer and institutional mobile apps with biometric security, offline sync, and unified codebases.',
    highlights: [
      'Direct C++ JSI native performance with zero JSON bridge lag',
      'Offline-first local persistence and background synchronization',
      'Automated Fastlane & CI/CD App Store and Play Store releases'
    ],
    zynocsService: 'Mobile Ecosystems'
  },
  {
    id: 'graphql',
    name: 'GraphQL',
    row: 1,
    icon: Zap,
    category: 'API Federation',
    iconColorClass: 'text-[#E10098]',
    iconBgClass: 'bg-[#E10098]/15 border-[#E10098]/35',
    hoverBorderClass: 'hover:border-[#E10098]/60',
    hoverGlowClass: 'hover:shadow-[0_0_18px_rgba(225,0,152,0.25)]',
    badgeClass: 'bg-[#E10098]/15 text-[#F472B6] border-[#E10098]/35',
    summary: 'Strongly typed query language and federated schema layer unifying multiple microservices behind one endpoint.',
    howZynocsUsesIt: 'Eliminates over-fetching on mobile networks and connects disparate internal services into a single documented data graph.',
    highlights: [
      'Exact payload fetching tailored per web and mobile view',
      'Real-time data subscriptions for live telemetry and alerts',
      'Field-level authorization and schema evolution governance'
    ],
    zynocsService: 'Web Architecture'
  },
  {
    id: 'vuejs',
    name: 'Vue.js',
    row: 1,
    icon: Box,
    category: 'Progressive Frontend',
    iconColorClass: 'text-[#42B883]',
    iconBgClass: 'bg-[#42B883]/15 border-[#42B883]/35',
    hoverBorderClass: 'hover:border-[#42B883]/60',
    hoverGlowClass: 'hover:shadow-[0_0_18px_rgba(66,184,131,0.25)]',
    badgeClass: 'bg-[#42B883]/15 text-[#6EE7B7] border-[#42B883]/35',
    summary: 'Approachable reactive component framework built for fast incremental migration and maintainable enterprise portals.',
    howZynocsUsesIt: 'Supports client legacy-to-modern web upgrades with Nuxt SSR, Pinia state management, and crisp reactive workflows.',
    highlights: [
      'Fine-grained reactivity with Composition API and TypeScript',
      'Smooth incremental adoption inside existing legacy systems',
      'Lightweight runtime footprint for fast page transitions'
    ],
    zynocsService: 'Web Architecture'
  },
  {
    id: 'aws-cloud',
    name: 'AWS Cloud',
    row: 2,
    icon: Cloud,
    category: 'Cloud Infrastructure',
    iconColorClass: 'text-[#FF9900]',
    iconBgClass: 'bg-[#FF9900]/15 border-[#FF9900]/35',
    hoverBorderClass: 'hover:border-[#FF9900]/60',
    hoverGlowClass: 'hover:shadow-[0_0_18px_rgba(255,153,0,0.25)]',
    badgeClass: 'bg-[#FF9900]/15 text-[#FBBF24] border-[#FF9900]/35',
    summary: 'Multi-region enterprise cloud infrastructure engineered for 99.99% availability, autoscaling, and FinOps efficiency.',
    howZynocsUsesIt: 'Deploys fault-tolerant VPCs, EKS clusters, RDS PostgreSQL topologies, and CloudFront edge networks via Terraform.',
    highlights: [
      'Multi-AZ failover and automated disaster recovery drills',
      'IAM least-privilege isolation and KMS envelope encryption',
      'FinOps workload tuning cutting monthly cloud bills 30–50%'
    ],
    zynocsService: 'Cloud Infrastructure'
  },
  {
    id: 'docker',
    name: 'Docker',
    row: 2,
    icon: Box,
    category: 'Containerization',
    iconColorClass: 'text-[#2496ED]',
    iconBgClass: 'bg-[#2496ED]/15 border-[#2496ED]/35',
    hoverBorderClass: 'hover:border-[#2496ED]/60',
    hoverGlowClass: 'hover:shadow-[0_0_18px_rgba(36,150,237,0.25)]',
    badgeClass: 'bg-[#2496ED]/15 text-[#60A5FA] border-[#2496ED]/35',
    summary: 'Deterministic container packaging ensuring identical runtime behavior across developer laptops, CI, and production.',
    howZynocsUsesIt: 'Packages microservices into hardened multi-stage Distroless/Alpine images scanned automatically before every release.',
    highlights: [
      'Minimal attack-surface multi-stage production containers',
      'Zero "works on my machine" environment drift across teams',
      'Automated SBOM generation and Trivy vulnerability scanning'
    ],
    zynocsService: 'Cloud Infrastructure'
  },
  {
    id: 'postgresql',
    name: 'PostgreSQL',
    row: 2,
    icon: Database,
    category: 'Relational & Vector Data',
    iconColorClass: 'text-[#60A5FA]',
    iconBgClass: 'bg-blue-500/15 border-blue-400/35',
    hoverBorderClass: 'hover:border-blue-400/60',
    hoverGlowClass: 'hover:shadow-[0_0_18px_rgba(96,165,250,0.25)]',
    badgeClass: 'bg-blue-500/15 text-blue-300 border-blue-500/35',
    summary: 'ACID-compliant enterprise relational database extended with JSONB, Row-Level Security, and pgvector AI search.',
    howZynocsUsesIt: 'Serves as the transactional core for Zynocs CRM, IAM access matrices, audit ledgers, and vector-backed RAG knowledge bases.',
    highlights: [
      'Row-Level Security (RLS) for airtight multi-tenant data isolation',
      'pgvector semantic embeddings alongside relational joins',
      'Point-in-time recovery, connection pooling, and read replicas'
    ],
    zynocsService: 'Data Engineering'
  },
  {
    id: 'kubernetes',
    name: 'Kubernetes',
    row: 2,
    icon: Server,
    category: 'Container Orchestration',
    iconColorClass: 'text-[#326CE5]',
    iconBgClass: 'bg-[#326CE5]/15 border-[#326CE5]/35',
    hoverBorderClass: 'hover:border-[#326CE5]/60',
    hoverGlowClass: 'hover:shadow-[0_0_18px_rgba(50,108,229,0.28)]',
    badgeClass: 'bg-[#326CE5]/15 text-[#93C5FD] border-[#326CE5]/35',
    summary: 'Self-healing container orchestration automating scaling, rolling updates, and zero-downtime workload placement.',
    howZynocsUsesIt: 'Manages production microservices meshes with canary rollouts, Horizontal Pod Autoscaling, and service-level mTLS.',
    highlights: [
      'Zero-downtime blue/green and progressive canary deployments',
      'Automatic node healing and traffic-driven pod autoscaling',
      'GitOps cluster state synchronization with ArgoCD and Helm'
    ],
    zynocsService: 'Cloud Infrastructure'
  },
  {
    id: 'cybersecurity',
    name: 'Cybersecurity',
    row: 2,
    icon: Lock,
    category: 'Zero-Trust Defense',
    iconColorClass: 'text-[#F43F5E]',
    iconBgClass: 'bg-rose-500/15 border-rose-500/35',
    hoverBorderClass: 'hover:border-rose-500/60',
    hoverGlowClass: 'hover:shadow-[0_0_18px_rgba(244,63,94,0.25)]',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
    summary: 'Defense-in-depth application security covering zero-trust IAM, penetration testing, and compliance readiness.',
    howZynocsUsesIt: 'Embeds RBAC governance, cryptographic audit trails, WAF shielding, and automated DevSecOps gates into every build.',
    highlights: [
      'Granular role-based access control and hardware/SSO authentication',
      'Gray-box web/API penetration testing and OWASP hardening',
      'SOC 2 Type II, ISO 27001, HIPAA, and GDPR architecture controls'
    ],
    zynocsService: 'Cybersecurity'
  },
  {
    id: 'gemini-ai',
    name: 'Gemini AI',
    row: 2,
    icon: Terminal,
    category: 'Enterprise Generative AI',
    iconColorClass: 'text-[#A855F7]',
    iconBgClass: 'bg-purple-500/15 border-purple-400/35',
    hoverBorderClass: 'hover:border-purple-400/60',
    hoverGlowClass: 'hover:shadow-[0_0_18px_rgba(168,85,247,0.28)]',
    badgeClass: 'bg-purple-500/15 text-purple-300 border-purple-500/35',
    summary: 'Multimodal foundation models powering grounded enterprise assistants, document parsing, and agentic workflows.',
    howZynocsUsesIt: 'Powers Zynocs omnichannel lead-routing chatbots, enterprise RAG pipelines, and automated technical scoping workflows.',
    highlights: [
      'Grounded RAG responses tethered to audited company knowledge',
      'Structured JSON function calling integrated directly with CRM APIs',
      'Provider-agnostic failover between Gemini, OpenAI, and local rules'
    ],
    zynocsService: 'AI & Machine Learning'
  },
  {
    id: 'python',
    name: 'Python',
    row: 2,
    icon: Terminal,
    category: 'AI & Data Pipelines',
    iconColorClass: 'text-[#FACC15]',
    iconBgClass: 'bg-yellow-400/15 border-yellow-400/35',
    hoverBorderClass: 'hover:border-yellow-400/60',
    hoverGlowClass: 'hover:shadow-[0_0_18px_rgba(250,204,21,0.22)]',
    badgeClass: 'bg-yellow-400/15 text-yellow-300 border-yellow-400/35',
    summary: 'Core language for machine learning engineering, FastAPI inference services, and high-throughput ETL workflows.',
    howZynocsUsesIt: 'Runs custom ML inference microservices, predictive forecasting pipelines, and automated data warehousing jobs.',
    highlights: [
      'Async FastAPI model serving with strict Pydantic validation',
      'PyTorch, LangChain, and scikit-learn production workflows',
      'Automated Airflow & dbt data transformation pipelines'
    ],
    zynocsService: 'AI & Machine Learning'
  },
  {
    id: 'devops',
    name: 'DevOps',
    row: 2,
    icon: Wifi,
    category: 'CI/CD & Observability',
    iconColorClass: 'text-[#10B981]',
    iconBgClass: 'bg-emerald-500/15 border-emerald-400/35',
    hoverBorderClass: 'hover:border-emerald-400/60',
    hoverGlowClass: 'hover:shadow-[0_0_18px_rgba(16,185,129,0.25)]',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
    summary: 'Automated build-test-deploy pipelines paired with 24/7 telemetry, distributed tracing, and SRE runbooks.',
    howZynocsUsesIt: 'Turns code commits into verified production releases in minutes with automated rollbacks and live SLA monitoring.',
    highlights: [
      'Infrastructure as Code with Terraform, OpenTofu, and GitHub Actions',
      'Real-time Prometheus, Grafana, and Datadog APM alerting',
      'Sub-minute automated rollback safety nets on health anomalies'
    ],
    zynocsService: 'Cloud Infrastructure'
  }
];
