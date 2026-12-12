
import { ProjectItem } from '@/types';

export const projectsData: ProjectItem[] = [
  {
    id: "easypdfwork",
    title: "EasyPDFWork",
    subtitle: "Expert PDF Tools for Modern Teams — 100% Free, Zero Upload, No Daily Limits",
    category: "Document Productivity Suite",
    badge: "Live Product • Built by Zynocs",
    link: "https://easypdfwork.com",
    image: "/images/projects/easypdfwork.jpg",
    gradient: "from-emerald-500 via-teal-600 to-cyan-700",
    description: "Process documents at lightning speed. Merge, compress, and organize securely — entirely within your browser with zero file uploads.",
    longDescription: "EasyPDFWork is an innovative browser-based document productivity platform engineered by Zynocs. Unlike traditional online PDF tools that upload sensitive personal or corporate documents to remote servers, EasyPDFWork executes all heavy PDF manipulation entirely within the client's web browser using modern WebAssembly and Web Workers.",
    tags: ["Client-Side Processing", "Zero File Uploads", "WebAssembly", "PDF Tooling"],
    metrics: [
      { label: "Server Uploads", value: "0 B (Pure Local)" },
      { label: "Processing Speed", value: "< 1.2s per 100 pgs" },
      { label: "Privacy Rating", value: "100% Client-Only" },
      { label: "Active Tools", value: "12+ Utilities" }
    ],
    challenge: "Most online PDF converters and editors require users to upload confidential contracts, financial statements, and personal records to third-party servers. This creates major compliance vulnerabilities (GDPR, HIPAA) and data breach risks, along with slow upload/download bottlenecks on large files.",
    solution: "Zynocs engineered a zero-server upload pipeline utilizing WebAssembly compiled modules and HTML5 File APIs. Document rendering, page reordering, file merging, cryptographic password locking, and compression execute inside dedicated multi-threaded Web Workers on the user's device, ensuring absolute privacy and instant performance.",
    keyFeatures: [
      { title: "Merge & Split PDFs", desc: "Instantly combine multi-source PDF documents or extract custom page intervals with real-time drag-and-drop preview." },
      { title: "Military-Grade Encryption", desc: "Password protect sensitive documents or unlock permissions client-side without transmitting credentials over the network." },
      { title: "Page Organizer & Rotator", desc: "Visual thumbnail grid allowing users to rotate, reorder, or delete individual pages seamlessly." },
      { title: "Lossless Compression", desc: "Smart vector and raster compression reducing document sizes for email dispatch while preserving document sharpness." }
    ],
    techStack: ["React", "TypeScript", "WebAssembly", "PDF-Lib", "Web Workers", "Tailwind CSS", "Vite"]
  },
  {
    id: "qasr-al-ali",
    title: "Qasr Al-Ali (A Real Estate Project)",
    subtitle: "Private Residences, Sky Penthouses & Bespoke Architectural Showcase",
    category: "Luxury Real Estate & PropTech",
    badge: "Live Platform • Built by Zynocs",
    link: "https://qasr-al-ali.vercel.app/",
    image: "/images/projects/qasr-al-ali.jpg",
    gradient: "from-amber-500 via-yellow-600 to-stone-700",
    description: "A bespoke luxury real estate showcase engineered by Zynocs for Private Residences, Sky Penthouses, and Garden Villas—connecting prospective buyers directly with private concierge viewings.",
    longDescription: "Qasr Al-Ali is a live luxury residential showcase engineered and deployed by Zynocs. Featuring the Crown Penthouse Collection, Sky Collection Residences, and Fairway & Garden Villas, the platform presents bespoke architectural spaces—from satin walnut galleries and Calacatta marble spa baths to crescent salons—inside a refined editorial interface paired with direct private inquiry scheduling.",
    tags: ["Luxury Real Estate", "Private Residences", "Sky Penthouses", "Architectural Showcase", "Direct Concierge"],
    metrics: [
      { label: "Flagship Collections", value: "Sky & Crown Suites" },
      { label: "Residence Portfolio", value: "Penthouses & Villas" },
      { label: "Buyer Journey", value: "Direct Concierge" },
      { label: "Experience", value: "Responsive Edge Web" }
    ],
    challenge: "Ultra-prime residential developments lose buyer conviction on generic listing aggregators that compress photography, strip architectural storytelling, and route high-intent inquiries through competing third-party brokers instead of the developer's private concierge.",
    solution: "Zynocs architected a bespoke editorial digital residence platform for Qasr Al-Ali: (1) Curated collections spanning Sky Suites, the Crown Penthouse, and Fairway/Garden Villas with dedicated interior room highlights; (2) Refined typography and distraction-free spatial imagery tuned for desktop, tablet, and mobile; and (3) Direct private viewing & brochure inquiry flows connecting buyers straight to the Qasr Al-Ali sales team.",
    keyFeatures: [
      { title: "Curated Residence & Penthouse Collections", desc: "Dedicated showcase views across the Crown Penthouse, Sky Collection Residences, and Garden/Fairway Villas with clear architectural highlights." },
      { title: "Interior Gallery & Material Storytelling", desc: "Room-by-room visual presentation highlighting signature finishes such as walnut dressing galleries, bronze-rimmed fairway balconies, and Calacatta marble suites." },
      { title: "Direct Private Viewing Concierge", desc: "Streamlined inquiry pathways allowing qualified buyers and investors to schedule private appointments directly with zero intermediary lead brokers." },
      { title: "High-Speed Edge Deployment on Vercel", desc: "Sub-second asset delivery, editorial typography, and responsive layouts optimized cleanly across mobile phones, iPads, and widescreen displays." }
    ],
    techStack: ["React", "TypeScript", "Tailwind CSS", "Vite", "Responsive Architecture", "Vercel Edge"]
  },
  {
    id: "frigzone",
    title: "FrigZone",
    subtitle: "Commercial & Residential Cooling Equipment Ecosystem — Refurbished, Tested & Warranty-Backed",
    category: "Industrial ReCommerce & Logistics",
    badge: "Built by Zynocs",
    image: "/images/projects/frigzone.jpg",
    gradient: "from-blue-600 via-indigo-600 to-cyan-600",
    description: "Premium refurbished refrigerators and commercial cooling equipment, professionally restored for reliable performance and backed by warranty.",
    longDescription: "FrigZone (frigzone.com) is a high-performance commercial and residential refrigeration re-commerce marketplace architected and engineered by Zynocs. Built to power reliable industrial cooling trade, FrigZone unites enterprise equipment tracking, multi-point diagnostic verification, certified warranty enforcement, and real-time inventory management into an ultra-responsive modern digital storefront.",
    tags: ["Refrigeration ReCommerce", "Inventory Telemetry", "Warranty Management", "Industrial Trade"],
    metrics: [
      { label: "Refurbished Units", value: "1,400+ Units" },
      { label: "Diagnostic Checkpoints", value: "48-Point Tested" },
      { label: "Warranty Backing", value: "100% Certified" },
      { label: "Commercial Reliability", value: "99.8% Uptime" }
    ],
    challenge: "Commercial cooling equipment procurement traditionally relies on fragmented secondary dealers with zero standardized quality benchmarks, unverifiable repair histories, and lack of warranty coverage for heavy-duty restaurant, grocery, and medical cooling units.",
    solution: "Zynocs engineered a comprehensive digital re-commerce and diagnostics tracking ecosystem. Every refrigerator unit is serialized, cataloged with high-resolution visual condition grades, thermodynamic testing logs, and issued a verified digital warranty certificate with automated service claim workflows.",
    keyFeatures: [
      { title: "Dynamic Unit Inventory & Availability", desc: "Real-time stock reservation and regional logistics tracking for commercial reach-in coolers, display freezers, and industrial chillers." },
      { title: "48-Point Diagnostic Certification", desc: "Digital verification pipeline logging compressor health, refrigerant pressure testing, and energy efficiency benchmarks before release." },
      { title: "Automated Warranty Vault", desc: "Self-serve customer portal for instant warranty activation, claim dispatch, and scheduled preventive maintenance." },
      { title: "Instant Unit Reservation", desc: "Streamlined checkout and B2B quotation generator with instant shipping calculation and delivery scheduling." }
    ],
    techStack: ["React", "TypeScript", "Node.js", "PostgreSQL", "Tailwind CSS", "Redis", "AWS CloudFront"]
  },
  {
    id: "jobbuddy",
    title: "JobBuddy",
    subtitle: "Intelligent Talent Discovery & Modern Hiring Ecosystem",
    category: "Talent & Career Marketplace",
    badge: "Platform • Built by Zynocs",
    image: "https://images.unsplash.com/photo-1522071820081-009f0129c71c?auto=format&fit=crop&q=80&w=1200&h=800",
    gradient: "from-amber-500 via-orange-600 to-rose-700",
    description: "An intelligent employment marketplace connecting candidates with hiring companies, featuring 1-click applications, automated resume parsing, and employer pipeline tracking.",
    longDescription: "JobBuddy is a dual-sided hiring ecosystem designed and engineered by Zynocs. The platform re-engineers modern recruitment: candidates enjoy seamless profile matching, 1-click verified applications, and instant career discovery, while enterprise employers gain an AI-assisted Applicant Tracking System (ATS) with pipeline stage management.",
    tags: ["Job Seeker Portal", "Multi-Company Jobs", "Resume Parsing", "ATS Engine", "Career Matching"],
    metrics: [
      { label: "Applications Processed", value: "250,000+" },
      { label: "Time-to-Hire", value: "14 Days Avg" },
      { label: "Resume Parsing Accuracy", value: "98.4%" },
      { label: "Partner Companies", value: "1,200+ Orgs" }
    ],
    challenge: "Traditional job portals are plagued by outdated listings, spam applications, and slow recruiter response times. Candidates spend hours re-typing their resumes across countless external career sites, leading to an 80% application drop-off rate.",
    solution: "Zynocs developed a streamlined marketplace with structured JSON-LD job ingestion, automated resume extraction, and semantic skill matching. Employers receive pre-ranked, scored applicants and can conduct structured candidate evaluation and interview scheduling directly in-app.",
    keyFeatures: [
      { title: "1-Click Unified Application", desc: "Candidates apply to top corporate openings with a single verified master profile, eliminating repetitive form entries." },
      { title: "AI Resume Parsing & Scoring", desc: "Deep natural language parsing extracts skills, certifications, and career trajectories, auto-matching candidates to ideal roles." },
      { title: "Employer Pipeline Kanban", desc: "Full-featured recruitment Kanban board supporting stage management, team candidate evaluation, and automated email sequences." },
      { title: "Real-Time Application Telemetry", desc: "Candidates receive instant notifications when their resume is reviewed, shortlisted, or scheduled for an interview." }
    ],
    techStack: ["React", "TypeScript", "Python / FastAPI", "PostgreSQL", "Redis", "Tailwind CSS", "AWS"]
  },
  {
    id: "pixolstudio",
    title: "PixolStudio",
    subtitle: "Next-Gen Creative Visual Production, 3D CGI & Digital Media Engine",
    category: "Creative Media & Visual Engineering",
    badge: "Creative Studio • Built by Zynocs",
    image: "https://images.unsplash.com/photo-1542751371-adc38448a05e?auto=format&fit=crop&q=80&w=1200&h=800",
    gradient: "from-violet-600 via-purple-600 to-pink-600",
    description: "High-fidelity digital production studio powering 3D visual assets, motion design, interactive virtual experiences, and brand media engineering.",
    longDescription: "PixolStudio is a high-performance creative production and visual engineering ecosystem architected by Zynocs. Built to empower global brands, agencies, and digital creators, PixolStudio unites real-time 3D asset generation, WebGL rendering, motion graphics pipelines, and digital media asset workflows into a unified cloud-accelerated creative workstation.",
    tags: ["3D CGI Production", "Creative Media", "WebGL / Three.js", "Virtual Production", "Asset Pipeline"],
    metrics: [
      { label: "Render Acceleration", value: "8.4x Cloud GPU" },
      { label: "Asset Fidelity", value: "4K Photorealistic" },
      { label: "Interactive Framerate", value: "60 FPS WebGL" },
      { label: "Production Assets", value: "12,000+ Rendered" }
    ],
    challenge: "Traditional creative studios struggle with slow render farm turnarounds, complex asset handoffs between 3D artists and web developers, and massive uncompressed file payloads that slow down digital client delivery.",
    solution: "Zynocs developed PixolStudio as an integrated visual engineering pipeline combining cloud GPU rendering nodes, automated WebGL asset optimization, and instant collaborative client review portals.",
    keyFeatures: [
      { title: "Cloud GPU Render Pipeline", desc: "Automated distributed rendering farm accelerating 3D asset production and motion graphics exports in real time." },
      { title: "WebGL Real-Time 3D Engine", desc: "Optimized browser-based spatial viewports delivering interactive 60 FPS 3D models with zero software downloads." },
      { title: "Digital Asset Management (DAM)", desc: "Centralized version-controlled repository for high-resolution visual textures, 3D meshes, and brand identity assets." },
      { title: "Interactive Client Review Portals", desc: "Shareable, password-protected 3D staging environments enabling clients to review lighting, materials, and animations with frame-accurate feedback." }
    ],
    techStack: ["React", "TypeScript", "Three.js / WebGL", "Node.js", "WebAssembly", "AWS S3 / CloudFront", "Tailwind CSS"]
  },
  {
    id: "cyber-shield",
    title: "Cyber Shield",
    subtitle: "Autonomous Cloud Defense & Zero-Trust Governance Control Plane",
    category: "Enterprise Cybersecurity",
    badge: "Enterprise Defense • Built by Zynocs",
    image: "https://images.unsplash.com/photo-1563986768609-322da13575f3?auto=format&fit=crop&q=80&w=1200&h=800",
    gradient: "from-purple-600 via-indigo-600 to-cyan-600",
    description: "Zero-trust identity mesh architecture and automated vulnerability detection pipeline safeguarding distributed infrastructure for enterprise networks.",
    longDescription: "Cyber Shield is a comprehensive enterprise cybersecurity control plane engineered by Zynocs. Built for organizations operating multi-cloud and distributed infrastructure environments, it implements continuous zero-trust identity verification, automated threat containment, and sovereign compliance auditing.",
    tags: ["Zero Trust", "Automated Defense", "Compliance", "Identity Mesh", "eBPF Telemetry"],
    metrics: [
      { label: "Mean Time to Detect (MTTD)", value: "< 45 Seconds" },
      { label: "Automated Incident Containment", value: "94% Autonomous" },
      { label: "Protected Endpoints", value: "85,000+ Assets" },
      { label: "Compliance Adherence", value: "100% FedRAMP / SOC2" }
    ],
    challenge: "Modern enterprises operate across hybrid clouds, distributed remote workforces, and thousands of API microservices. Perimeter-based VPN security fails to prevent lateral movement once a single credential or endpoint is compromised.",
    solution: "Zynocs deployed an identity-aware micro-segmentation mesh. Every service-to-service communication requires mutual TLS, ephemeral cryptographic certificates, and contextual risk analysis with automated anomaly containment.",
    keyFeatures: [
      { title: "Micro-Segmentation Mesh", desc: "Software-defined network policies isolating workloads to prevent lateral movement and unauthorized cross-service queries." },
      { title: "Autonomous SIEM & SOAR", desc: "Automated threat response playbooks isolating infected containers and revoking compromised tokens in seconds." },
      { title: "Ephemeral Credential Vault", desc: "Just-In-Time (JIT) access broker issuing single-use, short-lived certificates for infrastructure maintenance." },
      { title: "Continuous Compliance Telemetry", desc: "Automated audit log generation proving compliance with SOC 2, ISO 27001, and HIPAA benchmarks." }
    ],
    techStack: ["eBPF", "Kubernetes", "Go", "HashiCorp Vault", "PostgreSQL", "Prometheus", "Terraform"]
  }
];
