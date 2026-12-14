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

export function runGuidedAssistant(
  userMessage: string,
  knownLead: ExtractedLeadData,
  channel: string
): { reply: string; extractedLead: ExtractedLeadData };
