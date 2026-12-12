export interface BotMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface ExtractedLeadData {
  name?: string;
  company?: string;
  contact?: string;
  service?: string;
  problem?: string;
  readyToForward?: boolean;
}

interface FaqRule {
  id: string;
  keywords: RegExp;
  reply: string;
}

const SERVICE_KEYWORDS: Array<{ service: string; pattern: RegExp }> = [
  {
    service: 'AI & Machine Learning',
    pattern: /\b(ai|llm|chatbot|bot|rag|gemini|openai|ml|machine learning|agent|automation)\b/i
  },
  {
    service: 'Mobile Ecosystems',
    pattern: /\b(mobile|ios|android|react native|flutter|app store|play store)\b/i
  },
  {
    service: 'Cloud Infrastructure',
    pattern: /\b(cloud|aws|gcp|azure|devops|kubernetes|k8s|docker|terraform|ci\/cd|hosting)\b/i
  },
  {
    service: 'Cybersecurity',
    pattern: /\b(security|cyber|pentest|penetration|audit|soc\s*2|hipaa|gdpr|zero[\s-]?trust|compliance)\b/i
  },
  {
    service: 'Data Engineering',
    pattern: /\b(data|etl|kafka|clickhouse|snowflake|bigquery|warehouse|analytics|postgres|postgresql|database)\b/i
  },
  {
    service: 'Web Architecture',
    pattern: /\b(web|website|saas|portal|dashboard|next\.?js|react|frontend|full[\s-]?stack|crm|ecommerce|landing)\b/i
  }
];

const FAQ_RULES: FaqRule[] = [
  {
    id: 'contact',
    keywords: /\b(contact|phone|call|number|email|mail|whatsapp|address|location|office|hyderabad|reach|human|talk to)\b/i,
    reply:
      'You can reach our engineering team directly via WhatsApp or phone at +91-6300438109, or email zynocsofficial@gmail.com (HQ: Chandrayangutta, Hyderabad). Share your project goal and email here if you want me to queue a Principal Architect callback within 12 hours.'
  },
  {
    id: 'nda_ip',
    keywords: /\b(nda|non[\s-]?disclosure|ip|intellectual property|ownership|who owns|source code|confidential)\b/i,
    reply:
      'You retain 100% IP and source-code ownership from Day 1—all repos and pipelines belong to your enterprise tenant. We also execute a Mutual NDA within 24 hours before any technical architecture discovery.'
  },
  {
    id: 'pricing',
    keywords: /\b(price|pricing|cost|how much|budget|quote|estimate|charges|fee|rates)\b/i,
    reply:
      'Zynocs offers Fixed-Price Milestone Deliveries, Dedicated Sprint Pods, and Security/Architecture Audits tailored to scope. Tell me what you are building and your work email, and an architect will send a scoping estimate within 12 hours.'
  },
  {
    id: 'timeline',
    keywords: /\b(timeline|how long|duration|sla|response time|weeks|delivery time|turnaround)\b/i,
    reply:
      'Typical engagements run 2–6 weeks for security audits, 3–8 weeks for cloud/DevOps setups, and 4–12 weeks for full web, mobile, or AI platforms—with an initial Principal Architect response in under 12 hours.'
  },
  {
    id: 'ads',
    keywords: /\b(ad placement|ads|sponsor|sponsorship|banner|impressions|adblock|traffic)\b/i,
    reply:
      'Our in-house AdTech placements render natively across Zynocs products (100% AdBlock-proof), starting at $99 for 100,000 verified views and auto-pausing upon delivery. Check the Ad Placements page or sponsors.zynocs.com to book.'
  },
  {
    id: 'careers',
    keywords: /\b(career|careers|job|jobs|hiring|internship|intern|apply|resume|cv|vacancy)\b/i,
    reply:
      'We hire exceptional engineers and architects year-round on a remote-first basis. Send your CV, GitHub, or portfolio directly to hr.zynocs@gmail.com.'
  },
  {
    id: 'portals',
    keywords: /\b(portal|portals|login|sign in|subdomain|directors\.|client\.|work\.|ads\.|sponsors\.)\b/i,
    reply:
      'Use "Portal Login" in the top navigation bar to access dedicated hubs for Clients (client.zynocs.com), Staff (work.zynocs.com), Sponsors (sponsors.zynocs.com), AdOps (ads.zynocs.com), and Directors.'
  },
  {
    id: 'services',
    keywords: /\b(services|what do you do|what you do|capabilities|offer|solutions|help with|tech stack|stack)\b/i,
    reply:
      'Zynocs specializes in 6 core domains: Web Architecture (React/Next.js), Mobile Ecosystems (React Native/Flutter), Cloud Infrastructure (AWS/GCP/Kubernetes), AI & Machine Learning (LLMs/RAG), Cybersecurity (Zero-Trust/Compliance), and Data Engineering (Kafka/PostgreSQL/ClickHouse). Which area fits your project?'
  }
];

function detectService(text: string): string | undefined {
  for (const item of SERVICE_KEYWORDS) {
    if (item.pattern.test(text)) return item.service;
  }
  return undefined;
}

function extractNameAndCompany(text: string): { name?: string; company?: string } {
  const result: { name?: string; company?: string } = {};

  const nameMatch = text.match(
    /(?:my name is|i am|i'm|this is)\s+([a-zA-Z]+(?:\s+(?!from\b|at\b|with\b|and\b)[a-zA-Z]+){0,2})/i
  );
  if (nameMatch?.[1]) {
    result.name = nameMatch[1].trim();
  }

  const companyMatch = text.match(
    /(?:\bfrom|\bat|\bcompany(?:\s+is|:)?)\s+([a-zA-Z0-9&.\- ]{2,32}?)(?=\s*[,.;]|\s+[a-zA-Z0-9._%+-]+@|$)/i
  );
  if (companyMatch?.[1]) {
    result.company = companyMatch[1].trim();
  }

  return result;
}

/**
 * Rule-based & FAQ Zynocs intake engine that runs with zero external LLM APIs.
 * Shared across server (`/api/bot/engine`) and browser offline fallback.
 */
export function runGuidedAssistant(
  userMessage: string,
  knownLead: ExtractedLeadData,
  channel: string
): { reply: string; extractedLead: ExtractedLeadData } {
  const updated: ExtractedLeadData = { ...knownLead };
  const msg = userMessage.trim();

  // 1. Extract email or phone if present
  const emailMatch = msg.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const phoneMatch = msg.match(/\+?\d[\d\s-]{7,15}\d/);
  if (emailMatch) updated.contact = emailMatch[0];
  else if (phoneMatch && !updated.contact) updated.contact = phoneMatch[0].trim();

  // 2. Extract name / company hints
  const { name, company } = extractNameAndCompany(msg);
  if (name && !updated.name) updated.name = name;
  if (company && !updated.company) updated.company = company;

  // 3. Detect Zynocs service domain
  const matchedService = detectService(msg);
  if (matchedService && !updated.service) {
    updated.service = matchedService;
  }

  const isGreeting = /^(hi|hello|hey|good morning|good afternoon|good evening|hlo|yo|thanks|thank you|ok|okay)\b[!.? ]*$/i.test(msg);

  // 4. Match FAQ rules before checking intake progression
  const matchedFaq = FAQ_RULES.find((rule) => rule.keywords.test(msg));

  // 5. Capture project scope/problem if message describes something concrete
  const isPureQuestion = Boolean(matchedFaq) && msg.endsWith('?') && msg.length < 70 && !emailMatch && !phoneMatch;
  if (!isGreeting && !isPureQuestion && !emailMatch && !phoneMatch && msg.length >= 12 && !updated.problem) {
    updated.problem = msg.slice(0, 140);
  }

  // Fallback short name capture when problem is already collected
  if (!updated.name && !isGreeting && !emailMatch && !phoneMatch && !matchedFaq && updated.problem && msg.split(/\s+/).length <= 4) {
    updated.name = msg;
  }

  // Check if enough information exists to forward lead
  const readyToLog = Boolean(updated.problem) && (Boolean(updated.contact) || channel === 'whatsapp');
  if (readyToLog) {
    updated.readyToForward = true;
    const prefix = matchedFaq ? `${matchedFaq.reply} ` : '';
    return {
      reply: `${prefix}Thank you${updated.name ? `, ${updated.name}` : ''}! I have logged your ${updated.service || 'Architecture'} inquiry for our engineering CRM. A Principal Architect will reach out within 12 hours.`,
      extractedLead: updated
    };
  }

  if (matchedFaq) {
    return {
      reply: matchedFaq.reply,
      extractedLead: updated
    };
  }

  if (isGreeting) {
    return {
      reply:
        "Hello! Welcome to Zynocs. Ask me about our services, pricing, NDA/IP ownership, or timelines—or tell me what software you'd like to build and I will route it to a Principal Architect.",
      extractedLead: updated
    };
  }

  if (!updated.problem) {
    return {
      reply:
        'I can connect you straight to our Principal Architecture team. Briefly describe the platform, app, or engineering challenge you want help with (Web, Mobile, Cloud, AI, Security, or Data).',
      extractedLead: updated
    };
  }

  if (!updated.contact && channel !== 'whatsapp') {
    return {
      reply: `Got it — we can definitely help with ${updated.service || 'your project'}. What is your name and best work email or WhatsApp number so our Principal Architect can reply within 12 hours?`,
      extractedLead: updated
    };
  }

  return {
    reply: 'Could you share a brief description of your project requirements so I can route your inquiry accurately?',
    extractedLead: updated
  };
}
