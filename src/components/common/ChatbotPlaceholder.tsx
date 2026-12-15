import React, { useState, useEffect, useRef } from 'react';
import {
  Bot,
  X,
  Send,
  Loader2,
  CheckCircle2,
  RotateCcw,
  ExternalLink
} from 'lucide-react';
import { WhatsAppIcon } from './WhatsAppIcon';
import { readLocalDeals, writeLocalDeals } from '@/services/crmSyncService';
import { runGuidedAssistant, type ExtractedLeadData } from '../../../api/bot/guidedEngine.mjs';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  provider?: string;
}

const SESSION_ID_KEY = 'zynocs_web_bot_sid_v1';
const MESSAGES_KEY = 'zynocs_web_bot_msgs_v1';
const LEAD_DATA_KEY = 'zynocs_web_bot_lead_v1';

const WELCOME_MSG: ChatMessage = {
  id: 'welcome-1',
  role: 'assistant',
  content:
    "Hi! I'm the Zynocs AI Architecture Assistant. Tell me what you're building or the problem you'd like to solve—I can help scope it and route you straight to our Principal Architect."
};

export const ChatbotPlaceholder: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [leadCaptured, setLeadCaptured] = useState(false);
  const [activeProvider, setActiveProvider] = useState<string | null>(null);
  const [localLeadData, setLocalLeadData] = useState<ExtractedLeadData>(() => {
    try {
      const saved = sessionStorage.getItem(LEAD_DATA_KEY);
      if (saved) return JSON.parse(saved);
    } catch {
      // Ignore
    }
    return {};
  });

  const [sessionId, setSessionId] = useState<string>(() => {
    try {
      const existing = sessionStorage.getItem(SESSION_ID_KEY);
      if (existing) return existing;
      const created = `web-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      sessionStorage.setItem(SESSION_ID_KEY, created);
      return created;
    } catch {
      return `web-${Date.now()}`;
    }
  });

  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const saved = sessionStorage.getItem(MESSAGES_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // Ignore
    }
    return [WELCOME_MSG];
  });

  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      sessionStorage.setItem(MESSAGES_KEY, JSON.stringify(messages));
    } catch {
      // Ignore
    }
    if (isOpen) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen]);

  const handleResetChat = () => {
    const nextSid = `web-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setSessionId(nextSid);
    setMessages([WELCOME_MSG]);
    setLeadCaptured(false);
    setActiveProvider(null);
    setLocalLeadData({});
    try {
      sessionStorage.setItem(SESSION_ID_KEY, nextSid);
      sessionStorage.setItem(MESSAGES_KEY, JSON.stringify([WELCOME_MSG]));
      sessionStorage.removeItem(LEAD_DATA_KEY);
    } catch {
      // Ignore
    }
  };

  const applyOfflineGuidedReply = (trimmed: string) => {
    const guided = runGuidedAssistant(trimmed, localLeadData, 'web_chat');
    setLocalLeadData(guided.extractedLead);
    try {
      sessionStorage.setItem(LEAD_DATA_KEY, JSON.stringify(guided.extractedLead));
    } catch {
      // Ignore
    }
    setActiveProvider('guided');

    if (guided.extractedLead.readyToForward && !leadCaptured && guided.extractedLead.problem) {
      setLeadCaptured(true);
      const companyName =
        guided.extractedLead.company ||
        guided.extractedLead.name ||
        guided.extractedLead.contact ||
        'Inbound Web Bot Lead';
      const createdDeal = {
        id: `bot-${Date.now()}`,
        company: companyName,
        title: `[Web Bot] ${guided.extractedLead.service || 'Enterprise Scoping'}: ${guided.extractedLead.problem.slice(0, 70)}`,
        mobileNumber: guided.extractedLead.contact && !guided.extractedLead.contact.includes('@') ? guided.extractedLead.contact : undefined,
        amount: 0,
        stage: 'lead' as const,
        probability: 10,
        date: 'Today',
        assignee: 'MK',
        avatarColor: 'bg-[#155e75] text-[#cffafe]',
        assigneeColor: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/30',
        isHot: true
      };
      const existing = readLocalDeals();
      if (!existing.some((d) => d.id === createdDeal.id)) {
        writeLocalDeals([createdDeal, ...existing], true);
      }
    }

    setMessages((prev) => [
      ...prev,
      {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: guided.reply,
        provider: 'guided'
      }
    ]);
  };

  const sendMessageText = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || sending) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setSending(true);

    try {
      const res = await fetch('/api/bot/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          channel: 'web_chat',
          message: trimmed
        })
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.reply) {
        if (data.providerUsed) {
          setActiveProvider(data.providerUsed);
        }
        if (data.leadData) {
          setLocalLeadData(data.leadData);
          try {
            sessionStorage.setItem(LEAD_DATA_KEY, JSON.stringify(data.leadData));
          } catch {
            // Ignore
          }
        }
        if (data.leadForwarded) {
          setLeadCaptured(true);
          if (data.createdDeal) {
            const existing = readLocalDeals();
            if (!existing.some((d) => d.id === data.createdDeal.id)) {
              writeLocalDeals([data.createdDeal, ...existing], true);
            }
          }
        }
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            content: data.reply,
            provider: data.providerUsed
          }
        ]);
      } else {
        applyOfflineGuidedReply(trimmed);
      }
    } catch {
      applyOfflineGuidedReply(trimmed);
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessageText(input);
  };

  return (
    <div className="fixed bottom-[max(1rem,env(safe-area-inset-bottom,0px))] right-[max(1rem,env(safe-area-inset-right,0px))] sm:bottom-6 sm:right-6 z-50 flex flex-col items-end">
      {/* Live AI Chat Window */}
      {isOpen && (
        <div className="mb-3 sm:mb-4 w-[calc(100vw-2rem)] sm:w-96 max-h-[min(80dvh,560px)] flex flex-col glass-card rounded-2xl overflow-hidden border border-slate-700/70 shadow-2xl bg-[#070d1b]/98 backdrop-blur-xl animate-fade-in-up">
          {/* Header */}
          <div className="bg-gradient-to-r from-brand-700 to-brand-600 px-4 py-3.5 flex justify-between items-center text-white shrink-0">
            <div className="flex items-center space-x-2.5 min-w-0">
              <div className="p-1.5 bg-white/10 rounded-lg backdrop-blur-sm shrink-0">
                <Bot className="h-5 w-5 text-white" />
              </div>
              <div className="min-w-0">
                <h4 className="font-bold text-sm leading-tight truncate">Zynocs AI Assistant</h4>
                <p className="text-[11px] text-brand-100 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                  <span className="truncate">
                    {activeProvider === 'gemini'
                      ? 'Powered by Gemini AI'
                      : activeProvider === 'openai'
                      ? 'Powered by OpenAI'
                      : 'Smart Guided Assistant'}
                  </span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleResetChat}
                title="Start New Chat"
                className="p-1.5 text-white/80 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1.5 text-white/80 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
                aria-label="Close chat"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* CRM Lead Captured Confirmation Banner */}
          {leadCaptured && (
            <div className="px-3.5 py-2 bg-emerald-950/60 border-b border-emerald-500/30 text-emerald-300 text-[11px] font-mono flex items-center gap-2 shrink-0">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>Lead routed to Zynocs Architecture Team</span>
            </div>
          )}

          {/* Conversation Messages */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 min-h-[140px] max-h-[48dvh] bg-slate-950/60">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-brand-600 text-white rounded-br-sm'
                      : 'bg-slate-900 border border-slate-800 text-slate-200 rounded-bl-sm'
                  }`}
                >
                  {msg.content}
                </div>
              </div>
            ))}

            {sending && (
              <div className="flex justify-start">
                <div className="bg-slate-900 border border-slate-800 rounded-2xl rounded-bl-sm px-3.5 py-2.5 text-xs text-slate-400 flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-brand-400" />
                  <span>Thinking...</span>
                </div>
              </div>
            )}

            {/* Quick Start Prompt Chips on initial message */}
            {messages.length === 1 && !sending && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {[
                  'Build a Web SaaS Platform',
                  'What services do you offer?',
                  'Pricing & Mutual NDA',
                  'AI Chatbot & Cloud Setup'
                ].map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => sendMessageText(prompt)}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-[11px] text-cyan-300 transition-colors cursor-pointer text-left"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}

            <div ref={bottomRef} />
          </div>

          {/* WhatsApp Handoff Bar + Input */}
          <div className="border-t border-slate-800 bg-slate-900/95 p-3 space-y-2.5 shrink-0">
            <form onSubmit={handleSubmit} className="flex items-center gap-2">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about services or describe your project..."
                disabled={sending}
                className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-brand-500"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                className="p-2 rounded-xl bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white transition-colors cursor-pointer shrink-0"
                aria-label="Send message"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] pt-0.5">
              <span className="text-slate-500 font-mono">Or chat directly:</span>
              <a
                href="https://wa.me/916300438109?text=Hello%20Zynocs%2C%20I%20would%20like%20to%20discuss%20a%20project."
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-emerald-400 hover:text-emerald-300 font-semibold"
              >
                <WhatsAppIcon className="w-3.5 h-3.5" />
                <span>WhatsApp Business</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Floating Trigger Button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="group relative h-14 w-14 rounded-full bg-brand-600 hover:bg-brand-500 text-white shadow-lg shadow-brand-900/50 flex items-center justify-center transition-all duration-300 hover:scale-110 active:scale-95 focus:outline-none ring-2 ring-transparent hover:ring-brand-400/50 cursor-pointer"
        aria-label="Toggle AI Chat"
      >
        <span className="relative flex items-center justify-center">
          {isOpen ? (
            <X className="h-6 w-6" />
          ) : (
            <Bot className="h-6 w-6 group-hover:rotate-12 transition-transform duration-300" />
          )}
        </span>

        {!isOpen && (
          <span className="absolute top-0 right-0 flex h-3 w-3 -mt-0.5 -mr-0.5">
            <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500 border-2 border-slate-950" />
          </span>
        )}
      </button>
    </div>
  );
};
