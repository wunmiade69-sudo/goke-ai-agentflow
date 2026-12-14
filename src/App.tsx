import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  Activity, AlertCircle, ArrowLeft, ArrowUpRight, Bot, Check, CheckCircle2, ChevronDown, Code2, Download,
  Command, CreditCard, Database, FileText, Globe, LayoutDashboard, LogOut, Menu,
  MessageCircle, MessageSquare, MessageSquarePlus, History, Mail, MoreHorizontal, Phone, Plus, RefreshCw, Search, Send,
  Settings, ShieldCheck, Sparkles, Trash2, X, Zap, Users, ListTodo, CalendarClock, FileUp,
} from 'lucide-react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './lib/supabase';
import { AgentflowGatewayClient, type AgentflowChannel } from '../reference-modules/ai-identity-and-channels/src/lib/agentflow-channel-client';
import DeveloperStudio from './DeveloperStudio';
import AgentCapabilities from './AgentCapabilities';
import CommunityOperations from './CommunityOperations';

type Page = 'overview' | 'agents' | 'customers' | 'tasks' | 'knowledge' | 'automations' | 'channels' | 'community' | 'inbox' | 'approvals' | 'capabilities' | 'developer' | 'usage' | 'settings';
type Agent = {
  id: string; organization_id: string; name: string; description: string; agent_type: string;
  status: string; autonomy_level: string; model_provider: string; model_name: string;
  system_prompt: string; welcome_message: string; settings?: Record<string, unknown>;
};
type Channel = { id: string; display_name: string; channel_type: string; status: string; created_at: string; agent_id: string; public_identifier?: string | null; connected_at?: string | null; settings?: Record<string, unknown> };
type GroundingSource = { title: string; url: string; domain?: string };
type Knowledge = { id: string; title: string; source_type: string; content: string; status: string; created_at: string; agent_id: string | null; storage_path?: string | null; file_size_bytes?: number | null; mime_type?: string | null; metadata?: Record<string, unknown> };
type AutomationRule = { id: string; organization_id: string; agent_id: string; name: string; schedule_type: 'once' | 'daily' | 'weekly'; timezone: string; next_run_at: string; task_title: string; task_description: string; enabled: boolean; max_runs: number | null; run_count: number; last_run_at: string | null; last_error: string | null; created_at: string };
type AutomationRun = { id: string; rule_id: string | null; scheduled_for: string; status: string; approval_id: string | null; error_message: string | null; created_at: string };
type AgentToolFlags = { search_customers: boolean; create_customer: boolean; create_follow_up: boolean };
type AgentSkillFlags = { document_reading: boolean; business_planning: boolean; web_research: boolean; website_review: boolean };
const defaultAgentSkillFlags: AgentSkillFlags = { document_reading: true, business_planning: true, web_research: true, website_review: true };
const planToolLimits: Record<string, number> = { starter: 1, growth: 2, business: 3 };

type Conversation = { id: string; subject: string | null; status: string; last_message_at: string | null; created_at: string; agent_id: string; channel_id?: string | null };
type Approval = { id: string; action_summary: string; tool_key: string; status: string; created_at: string; agent_id: string };
type Usage = { id: string; event_type: string; quantity: number; unit: string; created_at: string };
type PlatformProfitReport = {
  periodStart: string; periodEnd: string; grossReceiptsByCurrency: { currency: string; paymentCount: number; grossAmount: number }[];
  grossUsdReceipts: number; confirmedPaymentCount: number; failedCheckoutCount: number; aiCalls: number;
  inputTokens: number; outputTokens: number; totalTokens: number; estimatedAiProviderCostUsd: number;
  aiCallsWithoutKnownPrice: number; usdContributionBeforeProcessorFeesHostingAndTaxes: number; contributionNote: string;
  providerCosts: { provider: string; model: string; successfulCalls: number; inputTokens: number; outputTokens: number; totalTokens: number; unknownPriceCalls: number; estimatedCostUsd: number }[];
  activeSubscriptionsByPlan: { planCode: string; currency: string; activeSubscriptions: number }[];
  trialCreditsIssued: number; trialCreditValueUsd: number;
  unitEconomicsByPlan: { planCode: string; monthlyPriceUsd: number; aiCostCapUsd: number; regularContributionBeforePaymentFeesUsd: number; welcomeFirstPaymentUsd: number; firstPaymentContributionBeforeFeesUsd: number; regularContributionIfMerchantAbsorbsLocalCardFeeUsd: number; regularContributionIfMerchantAbsorbsInternationalCardFeeUsd: number; firstPaymentContributionIfMerchantAbsorbsLocalCardFeeUsd: number; firstPaymentContributionIfMerchantAbsorbsInternationalCardFeeUsd: number }[];
};
type UsageSummary = {
  monthStart: string; monthEnd?: string; billingPeriodStart?: string; billingPeriodEnd?: string; planCode?: string;
  subscriptionStatus?: string; trialCreditUsd?: number | null; trialCreditRemainingUsd?: number | null; trialStartedAt?: string | null; trialExpiresAt?: string | null;
  requestCount: number; failedRequests?: number; totalRequests?: number; totalTokens: number; inputTokens: number; outputTokens: number;
  estimatedCostUsd?: number; knownCostEvents?: number; costDisclaimer?: string;
  byProvider: Record<string, { requests: number; failedRequests?: number; tokens: number; estimatedCostUsd?: number; knownCostEvents?: number }>;
  truncated?: boolean; alerts?: UsageAlert[]; isPlatformAdmin?: boolean;
  planAllowance?: UsageAllowance; organizationPolicy?: OrganizationUsagePolicy; effectiveLimits?: EffectiveUsageLimits;
  planAllowances?: UsageAllowance[];
};
type UsageAllowance = {
  plan_code: string; max_monthly_ai_requests: number | null; max_monthly_ai_tokens: number | null;
  max_monthly_estimated_spend_usd: number | null; warning_thresholds: number[]; enforcement_mode: 'off' | 'warn' | 'block';
};
type OrganizationUsagePolicy = {
  max_monthly_ai_requests: number | null; max_monthly_ai_tokens: number | null; max_monthly_estimated_spend_usd: number | null;
  warning_thresholds: number[]; enforcement_mode: 'off' | 'warn' | 'block'; alerts_enabled: boolean;
};
type EffectiveUsageLimits = {
  maxMonthlyAiRequests: number | null; maxMonthlyAiTokens: number | null; maxMonthlyEstimatedSpendUsd: number | null;
  enforcementMode: 'off' | 'warn' | 'block'; warningThresholds: number[];
};
type UsageAlert = { id: string; metric: string; threshold_percent: number; current_value: number; limit_value: number; message: string; created_at: string; acknowledged_at: string | null };
type UsageAllowanceDraft = {
  maxMonthlyAiRequests: string; maxMonthlyAiTokens: string; maxMonthlyEstimatedSpendUsd: string;
  warningThresholds: string; enforcementMode: 'off' | 'warn' | 'block';
};
type Customer = { id: string; full_name: string | null; email: string | null; phone: string | null; created_at: string };
type AgentTask = { id: string; title: string; description: string; status: string; due_at: string | null; created_at: string; agent_id: string };
type PlanPrice = { plan_code: 'starter' | 'growth' | 'business'; display_name: string; amount: number; firstPaymentAmount: number; discountPercent: number; currency: string; interval: string };
type ChatMessage = { role: 'user' | 'assistant'; content: string };
type ChatHistoryItem = { id: string; subject: string | null; last_message_at: string | null; created_at: string; channel_id: string | null };
type WebBrowsingMode = 'off' | 'when_requested' | 'automatic';
const getAgentBrowsingMode = (agent: Agent): WebBrowsingMode => {
  const settings = agent.settings && typeof agent.settings === 'object' ? agent.settings : {};
  const browsing = settings.web_browsing && typeof settings.web_browsing === 'object'
    ? settings.web_browsing as Record<string, unknown> : {};
  const mode = String(browsing.mode ?? 'off');
  return mode === 'when_requested' || mode === 'automatic' ? mode : 'off';
};
const isExplicitWebSearchRequest = (message: string): boolean =>
  /\b(?:search\s+(?:(?:the\s+)?(?:web|internet|online|google)|on\s+google)|browse\s+(?:(?:the\s+)?(?:web|internet|online))|look\s+(?:it\s+up\s+)?online|find\s+online|research\s+online|check\s+online|on\s+the\s+internet|on\s+the\s+web|find\s+sources|with\s+sources|cite\s+sources|latest|newest|up[- ]to[- ]date|current|right\s+now|today|this\s+week|this\s+month|recent\s+news|news\s+today|breaking\s+news|economic\s+update|economic\s+news|market\s+update|financial\s+update|business\s+update|world\s+update|political\s+update)\b|\b(?:economic|economy|financial|finance|market|business|political|policy|technology|tech|crypto|stock|exchange\s+rate|inflation|interest\s+rate|oil|energy)\s+(?:updates?|news|developments?|reports?|outlook|prices?|rates?)\b|\b(?:updates?|news|developments?)\s+(?:on|about|in)\s+(?:the\s+)?(?:economy|markets?|business|finance|technology|politics|world|oil|energy|inflation|stocks?|crypto)\b/i.test(message);
type ProviderKey = 'openai' | 'anthropic' | 'google';
type ProviderStatusState = 'connected' | 'not_configured' | 'invalid_key' | 'access_denied' | 'rate_limited' | 'unavailable' | 'needs_attention';
type ProviderStatus = { state: ProviderStatusState; message: string; checkedAt: string; httpStatus?: number; models?: string[] };
type HealthStatus = {
  status?: string;
  checkedAt?: string;
  databaseAdminConfigured?: boolean;
  providers?: Record<ProviderKey, boolean>;
  providerStatus?: Record<ProviderKey, ProviderStatus>;
};

const navigation: { id: Page; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'agents', label: 'AI agents', icon: Bot },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'tasks', label: 'Tasks', icon: ListTodo },
  { id: 'inbox', label: 'Inbox', icon: MessageSquare },
  { id: 'knowledge', label: 'Business knowledge', icon: Database },
  { id: 'automations', label: 'Workflows', icon: CalendarClock },
  { id: 'channels', label: 'Channels', icon: Globe },
  { id: 'community', label: 'Community Operations', icon: Activity },
  { id: 'approvals', label: 'Action approvals', icon: ShieldCheck },
  { id: 'capabilities', label: 'Agent skills & tools', icon: Sparkles },
  { id: 'developer', label: 'Developer Studio', icon: Code2 },
  { id: 'usage', label: 'Plan & billing', icon: CreditCard },
  { id: 'settings', label: 'Settings', icon: Settings }
];
const allowedModelProvidersForPlan = (planCode?: string | null): ProviderKey[] =>
  planCode === 'business' ? ['google', 'openai', 'anthropic'] : planCode === 'growth' ? ['google', 'openai'] : ['google'];
const defaultModelForProvider = (provider: ProviderKey) => provider === 'google' ? 'gemini-3.5-flash-lite' : provider === 'openai' ? 'gpt-5.4-mini' : 'claude-haiku-4-5-20251001';
const blankAgent = {
  name: '', description: '', agent_type: 'customer_support', status: 'draft',
  autonomy_level: 'balanced', model_provider: 'google', model_name: 'gemini-3.5-flash-lite',
  system_prompt: 'You are a helpful business assistant. Use trusted business knowledge. Never claim an action was completed unless the system confirms it. Ask for approval before sensitive actions.',
  welcome_message: 'Hello! How can I help you today?'
};
const pageTitle: Record<Page, string> = {
  overview: 'Overview', agents: 'AI agents', customers: 'Customers', tasks: 'Tasks', knowledge: 'Business knowledge',
  channels: 'Channels', community: 'Community Operations', inbox: 'Inbox', approvals: 'Action approvals', capabilities: 'Agent skills & tools', developer: 'Developer Studio', automations: 'Workflows',
  usage: 'Plan & billing', settings: 'Business settings'
};

const initials = (text: string) => text.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('') || 'AF';
const pretty = (text: string) => text.replace(/_/g, ' ').replace(/\b\w/g, (character: string) => character.toUpperCase());
const statusLabel = (value: string) => ({ active: 'Running', draft: 'Not launched', connected: 'Connected', not_connected: 'Not connected', not_configured: 'Not connected', invalid_key: 'Invalid key', access_denied: 'Access denied', rate_limited: 'Rate limited', unavailable: 'Unavailable', checking: 'Checking', needs_attention: 'Check connection', paused: 'Paused', archived: 'Archived', pending: 'Needs review', approved: 'Approved', executed: 'Completed', rejected: 'Declined', expired: 'Expired', open: 'Open', in_progress: 'In progress', completed: 'Completed', cancelled: 'Cancelled', error: 'Needs your attention', awaiting_approval: 'Awaiting approval', processing: 'Processing', failed: 'Failed', trial: 'Trial', past_due: 'Payment needed', canceled: 'Canceled' } as Record<string, string>)[value] ?? pretty(value);
const dateLabel = (value?: string | null) => value ? new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(new Date(value)) : '—';
const taskDueState = (value: string) => {
  const datePart = value.slice(0, 10).split('-').map(Number);
  const dueDate = new Date(datePart[0], datePart[1] - 1, datePart[2]);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const daysUntilDue = Math.round((dueDate.getTime() - today.getTime()) / 86400000);
  if (daysUntilDue < 0) return { label: 'Overdue', tone: 'overdue' };
  if (daysUntilDue === 0) return { label: 'Due today', tone: 'today' };
  if (daysUntilDue <= 2) return { label: 'Due soon', tone: 'soon' };
  return { label: 'Upcoming', tone: 'upcoming' };
};
const exportCustomersCsv = (items: Customer[]) => {
  const csvCell = (value: unknown) => {
    const text = String(value ?? '');
    const safe = /^[\s]*[=+\-@]/.test(text) ? "'" + text : text;
    return '"' + safe.replace(/"/g, '""') + '"';
  };
  const rows = [
    ['Name', 'Email', 'Phone', 'Added'],
    ...items.map((item) => [item.full_name, item.email, item.phone, item.created_at])
  ];
  const csv = '\uFEFF' + rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'goke-ai-agentflow-customers-' + new Date().toISOString().slice(0, 10) + '.csv';
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};
const friendlyError = (error: unknown, fallback: string) => {
  const message = error instanceof Error ? error.message.toLowerCase() : String(error ?? '').toLowerCase();
  if (message.includes('invalid login') || message.includes('invalid credentials')) return 'Your email or password is incorrect.';
  if (message.includes('email not confirmed')) return 'Please confirm your email address, then sign in.';
  if (message.includes('password')) return 'Please check your password and try again.';
  if (message.includes('permission') || message.includes('row-level') || message.includes('policy')) return 'You do not have permission to make that change.';
  if (message.includes('network') || message.includes('fetch')) return 'Connection problem. Check your internet and try again.';
  if (message.includes('duplicate') || message.includes('already exists')) return 'This item already exists.';
  return fallback;
};

type ChatRequestFailure = { message: string; code: string; retryable: boolean };

async function responseErrorDetails(error: unknown, data?: Record<string, unknown> | null): Promise<ChatRequestFailure> {
  const context = (error as { context?: unknown } | null)?.context;
  let status: number | undefined;
  let code = typeof data?.code === 'string' ? data.code : '';
  let message = typeof data?.error === 'string' ? data.error : typeof data?.message === 'string' ? data.message : '';

  if (context && typeof context === 'object' && 'clone' in context && typeof (context as Response).clone === 'function') {
    const response = context as Response;
    status = response.status;
    try {
      const payload = await response.clone().json() as { error?: unknown; message?: unknown; code?: unknown };
      if (!message && typeof payload.error === 'string') message = payload.error;
      if (!message && typeof payload.message === 'string') message = payload.message;
      if (!code && typeof payload.code === 'string') code = payload.code;
    } catch { /* Some gateway errors return an empty or non-JSON body. */ }
  }

  const codeMessages: Record<string, string> = {
    web_browsing_disabled: 'Web search is turned off for this agent. An owner or admin can enable “Only when the user asks” in Agent Settings.',
    web_browsing_requires_google: 'This agent needs the Google AI (Gemini) provider to search the web. Change its AI provider or turn web search off.',
    web_browsing_cost_unknown: 'Web search is paused because this model’s cost cannot be safely checked against the business spending limit. Choose a supported Google model or contact an administrator.',
    provider_not_configured: 'The selected AI provider is not connected. Ask an owner or admin to finish provider setup.',
    provider_timeout: 'The AI provider took too long to finish. Your saved conversation was checked before showing this retry option.',
    provider_network_error: 'The connection to the AI provider was interrupted. Your saved conversation was checked before showing this retry option.',
    provider_request_failed: 'The AI provider could not complete this request. Your message is kept so you can retry.',
    plan_provider_locked: 'This AI provider is not included in your current subscription. Upgrade your plan to unlock it.',
    provider_rate_or_quota_limit: 'The AI provider is rate-limiting requests or has reached its usage quota. Check provider billing and try again.',
    provider_unavailable: 'The AI provider is temporarily unavailable. Your message has been kept so you can retry.',
    conversation_memory_unavailable: 'Recent conversation context could not be loaded. Your message has been kept so you can retry.',
    usage_preflight_unavailable: 'The business usage allowance could not be checked, so the request was not sent. Please retry shortly.',
    usage_finalize_failed: 'The reply could not be safely recorded against the business usage limit. Contact an administrator before retrying.',
    empty_provider_response: 'The provider returned an empty reply. Your message has been kept so you can retry.',
    request_input_token_limit: 'This message and the saved context are longer than the current plan allows. Shorten the message or reduce the agent’s saved knowledge.',
    plan_response_limits_invalid: 'The agent response limits are not configured correctly. Contact support.'
  };
  if (codeMessages[code]) message = codeMessages[code];
  if (!message) {
    const errorText = error instanceof Error ? error.name + ' ' + error.message : '';
    if (/timeout|timed out|abort/i.test(errorText)) {
      code = code || 'provider_timeout';
      message = 'The request took too long to finish. AgentFlow will check saved conversation history before asking you to retry.';
    } else if (/network|fetch|connection|failed to send/i.test(errorText)) {
      code = code || 'provider_network_error';
      message = 'The connection was interrupted. AgentFlow will check saved conversation history before asking you to retry.';
    } else if (status === 404) message = 'The chat service endpoint is unavailable. The backend function may be missing or outdated.';
    else if (status === 401 || status === 403) message = 'Your session or access permission could not be verified. Refresh the page and sign in again.';
    else if (status === 429) message = 'The service is temporarily rate-limiting requests. Please retry shortly.';
    else if (status !== undefined && status >= 500) message = 'The chat service is temporarily unavailable. Your message has been kept so you can retry.';
    else message = 'The agent could not complete this request. Your message has been kept so you can retry.';
  }

  const nonRetryable = new Set([
    'web_browsing_disabled', 'web_browsing_requires_google', 'web_browsing_cost_unknown',
    'provider_not_configured', 'invalid_api_key', 'provider_access_denied',
    'model_not_found', 'request_input_token_limit', 'plan_response_limits_invalid',
    'usage_finalize_failed'
  ]);
  const retryable = !nonRetryable.has(code) && (
    status === 429 || (status !== undefined && status >= 500) ||
    ['provider_rate_or_quota_limit', 'provider_unavailable', 'provider_timeout', 'provider_network_error', 'provider_request_failed', 'conversation_memory_unavailable', 'usage_preflight_unavailable', 'empty_provider_response'].includes(code) ||
    (status === undefined && Boolean(error)
  ));
  return { message, code, retryable };
}

async function responseErrorMessage(error: unknown): Promise<string> {
  const context = (error as { context?: unknown } | null)?.context;
  if (context && typeof context === 'object' && 'clone' in context && typeof (context as Response).clone === 'function') {
    try {
      const payload = await (context as Response).clone().json() as { error?: unknown; message?: unknown };
      if (typeof payload.error === 'string' && payload.error.trim()) return payload.error;
      if (typeof payload.message === 'string' && payload.message.trim()) return payload.message;
    } catch { /* The response may not contain JSON. */ }
  }
  return '';
}

const localDateTimeValue = (date: Date) => {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
};

async function extractKnowledgeText(file: File): Promise<string> {
  const extension = file.name.toLowerCase().split('.').pop() ?? '';
  if (extension === 'pdf') {
    const pdfjs = await import('pdfjs-dist');
    const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
    const document = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    const pages: string[] = [];
    const pageLimit = Math.min(document.numPages, 100);
    for (let pageNo = 1; pageNo <= pageLimit; pageNo += 1) {
      const page = await document.getPage(pageNo);
      const text = await page.getTextContent();
      pages.push(text.items.map((item: any) => typeof item.str === 'string' ? item.str : '').filter(Boolean).join(' '));
      if (pages.join('\n').length >= 180_000) break;
    }
    const pageLimitNote = document.numPages > pageLimit
      ? '\n\n[Additional pages omitted after the 100-page extraction limit.]'
      : '';
    const extracted = pages.join('\n\n').trim() + pageLimitNote;
    if (extracted.length < 20) throw new Error('This PDF did not contain enough selectable text. Scanned-image PDFs need OCR before they can be used.');
    return extracted.slice(0, 180_000);
  }
  if (extension === 'docx') {
    const mammoth = await import('mammoth');
    const extracted = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
    const value = String(extracted.value ?? '').trim();
    if (value.length < 20) throw new Error('This Word document did not contain enough readable text.');
    return value.slice(0, 180_000);
  }
  if (['txt', 'md', 'csv', 'json'].includes(extension)) {
    return (await file.text()).trim().slice(0, 180_000);
  }
  throw new Error('Use a PDF, DOCX, TXT, Markdown, CSV or JSON file.');
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState<Page>('overview');
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [authNotice, setAuthNotice] = useState('');
  const [error, setError] = useState('');
  const [org, setOrg] = useState<{ id: string; name: string; slug: string } | null>(null);
  const [orgName, setOrgName] = useState('');
  const [role, setRole] = useState('member');
  const [agents, setAgents] = useState<Agent[]>([]);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [knowledge, setKnowledge] = useState<Knowledge[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [approvals, setApprovals] = useState<Approval[]>([]);
  const [approvalSearch, setApprovalSearch] = useState('');
  const [approvalStatusFilter, setApprovalStatusFilter] = useState('pending');
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [tasks, setTasks] = useState<AgentTask[]>([]);
  const [automationRules, setAutomationRules] = useState<AutomationRule[]>([]);
  const [automationRuns, setAutomationRuns] = useState<AutomationRun[]>([]);
  const [automationSearch, setAutomationSearch] = useState('');
  const [automationStatusFilter, setAutomationStatusFilter] = useState('all');
  const [customerSearch, setCustomerSearch] = useState('');
  const [customerContactFilter, setCustomerContactFilter] = useState('all');
  const [agentSearch, setAgentSearch] = useState('');
  const [agentStatusFilter, setAgentStatusFilter] = useState('all');
  const [knowledgeSearch, setKnowledgeSearch] = useState('');
  const [knowledgeSourceFilter, setKnowledgeSourceFilter] = useState('all');
  const [knowledgePreview, setKnowledgePreview] = useState<Knowledge | null>(null);
  const [customerFormOpen, setCustomerFormOpen] = useState(false);
  const [customerDraft, setCustomerDraft] = useState({ full_name: '', email: '', phone: '' });
  const [customerSaving, setCustomerSaving] = useState(false);
  const [customerFormError, setCustomerFormError] = useState('');
  const customerFormDialogRef = useRef<HTMLDivElement>(null);
  const customerFormTriggerRef = useRef<HTMLButtonElement>(null);
  const customerNameInputRef = useRef<HTMLInputElement>(null);
  const [taskFilter, setTaskFilter] = useState('all');
  const [taskDueFilter, setTaskDueFilter] = useState('all');
  const [taskSort, setTaskSort] = useState<'due' | 'newest' | 'oldest'>('due');
  const [taskSearch, setTaskSearch] = useState('');
  const [usage, setUsage] = useState<Usage[]>([]);
  const [monthlyUsage, setMonthlyUsage] = useState<UsageSummary | null>(null);
  const [platformProfitReport, setPlatformProfitReport] = useState<PlatformProfitReport | null>(null);
  const [platformProfitLoading, setPlatformProfitLoading] = useState(false);
  const [platformProfitError, setPlatformProfitError] = useState('');
  const [monthlyUsageLoading, setMonthlyUsageLoading] = useState(false);
  const [usagePolicyDraft, setUsagePolicyDraft] = useState<UsageAllowanceDraft>({ maxMonthlyAiRequests: '', maxMonthlyAiTokens: '', maxMonthlyEstimatedSpendUsd: '', warningThresholds: '50,80,90,100', enforcementMode: 'off' });
  const [usagePolicyAlertsEnabled, setUsagePolicyAlertsEnabled] = useState(true);
  const [usagePolicySaving, setUsagePolicySaving] = useState(false);
  const [usagePolicyOpen, setUsagePolicyOpen] = useState(false);
  const usagePolicyDialogRef = useRef<HTMLElement>(null);
  const usagePolicyTriggerRef = useRef<HTMLButtonElement>(null);
  const usagePolicySavingRef = useRef(false);
  const [usagePolicyNotice, setUsagePolicyNotice] = useState('');
  const [planAllowanceDrafts, setPlanAllowanceDrafts] = useState<Record<string, UsageAllowanceDraft>>({});
  const [planAllowanceSaving, setPlanAllowanceSaving] = useState('');
  const [planAllowanceNotice, setPlanAllowanceNotice] = useState('');
  const [planAllowanceOpen, setPlanAllowanceOpen] = useState('');
  const planAllowanceDialogRef = useRef<HTMLElement>(null);
  const planAllowanceSavingRef = useRef(false);
  const [subscription, setSubscription] = useState<{ plan_code: string; status: string; currency: string; current_period_end?: string | null } | null>(null);
  const [billingSaving, setBillingSaving] = useState(false);
  const [billingNotice, setBillingNotice] = useState('');
  const [billingPlans, setBillingPlans] = useState<PlanPrice[]>([]);
  const [promoAvailable, setPromoAvailable] = useState(false);
  const [billingReady, setBillingReady] = useState(false);
  const [checkoutPlan, setCheckoutPlan] = useState('');
  const [paymentReturnChecked, setPaymentReturnChecked] = useState(false);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [healthLoading, setHealthLoading] = useState(false);
  const lastHealthCheckRef = useRef(0);
  const [agentModal, setAgentModal] = useState(false);
  const [editingAgent, setEditingAgent] = useState<Agent | null>(null);
  const [agentDraft, setAgentDraft] = useState(blankAgent);
  const [memoryEnabled, setMemoryEnabled] = useState(true);
  const [memoryTurns, setMemoryTurns] = useState('12');
  const [agentToolFlags, setAgentToolFlags] = useState<AgentToolFlags>({ search_customers: true, create_customer: false, create_follow_up: false });
  const [agentSkillFlags, setAgentSkillFlags] = useState<AgentSkillFlags>(defaultAgentSkillFlags);
  const [webBrowsingMode, setWebBrowsingMode] = useState<'off' | 'when_requested' | 'automatic'>('off');
  const [knowledgeTitle, setKnowledgeTitle] = useState('');
  const [knowledgeContent, setKnowledgeContent] = useState('');
  const [knowledgeAgent, setKnowledgeAgent] = useState('');
  const [knowledgeFile, setKnowledgeFile] = useState<File | null>(null);
  const [knowledgeUploading, setKnowledgeUploading] = useState(false);
  const [knowledgeFormOpen, setKnowledgeFormOpen] = useState(false);
  const [knowledgeFormError, setKnowledgeFormError] = useState('');
  const knowledgeFormDialogRef = useRef<HTMLDivElement>(null);
  const knowledgeFormTriggerRef = useRef<HTMLButtonElement>(null);
  const knowledgeTitleInputRef = useRef<HTMLInputElement>(null);
  const knowledgeFileInputRef = useRef<HTMLInputElement>(null);
  const knowledgeFormSavingRef = useRef(false);
  const [automationDraft, setAutomationDraft] = useState({ name: '', agent_id: '', schedule_type: 'once' as 'once' | 'daily' | 'weekly', next_run_local: localDateTimeValue(new Date(Date.now() + 60 * 60 * 1000)), timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Lagos', task_title: '', task_description: '', max_runs: '' });
  const [automationSaving, setAutomationSaving] = useState(false);
  const [automationFormOpen, setAutomationFormOpen] = useState(false);
  const [channelName, setChannelName] = useState('');
  const [channelType, setChannelType] = useState<AgentflowChannel>('website');
  const [channelDraft, setChannelDraft] = useState({ channelId: '', channelType: 'website' as AgentflowChannel, displayName: '', agentId: '', allowedOrigins: '', botToken: '', operatorTelegramUserIds: '', accessToken: '', appSecret: '', phoneNumberId: '', wabaId: '' });
  const [channelSetupOpen, setChannelSetupOpen] = useState(false);
  const [channelPickerOpen, setChannelPickerOpen] = useState(false);
  const [channelSaving, setChannelSaving] = useState(false);
  const [channelNotice, setChannelNotice] = useState('');
  const [channelSetupResult, setChannelSetupResult] = useState<{ channelType: AgentflowChannel; setup: Record<string, unknown> } | null>(null);
  const [channelHealth, setChannelHealth] = useState<Record<string, { status: string; message: string; checkedAt: string; details?: Record<string, unknown> }>>({});

  const [inboxSearch, setInboxSearch] = useState('');
  const [inboxChannelFilter, setInboxChannelFilter] = useState('all');
  const [inboxAgentFilter, setInboxAgentFilter] = useState('all');
  const [inboxStatusFilter, setInboxStatusFilter] = useState('all');
  const [testChannelId, setTestChannelId] = useState('');
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<{ id: string; role: string; content: string; created_at: string; provider?: string | null; direction?: string | null; delivery_status?: string | null; metadata?: Record<string, unknown> | null }[]>([]);
  const [inboxReplyDraft, setInboxReplyDraft] = useState('');
  const [inboxReplyConsent, setInboxReplyConsent] = useState(false);
  const [inboxReplySending, setInboxReplySending] = useState(false);
  const [inboxReplyNotice, setInboxReplyNotice] = useState<{ kind: 'success' | 'error'; message: string } | null>(null);
  const [conversationLoading, setConversationLoading] = useState(false);
  const [conversationLoadError, setConversationLoadError] = useState('');
  const conversationLoadSequenceRef = useRef(0);
  const [chatAgent, setChatAgent] = useState<Agent | null>(null);
  const [chatConversationId, setChatConversationId] = useState('');
  const [chatDraft, setChatDraft] = useState('');
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatHistory, setChatHistory] = useState<ChatHistoryItem[]>([]);
  const [chatHistoryLoading, setChatHistoryLoading] = useState(false);
  const [chatProviderNotice, setChatProviderNotice] = useState('');
  const [chatSources, setChatSources] = useState<GroundingSource[]>([]);
  const [chatSearchQueries, setChatSearchQueries] = useState<string[]>([]);
  const [chatSearchSuggestionHtml, setChatSearchSuggestionHtml] = useState('');
  const [chatError, setChatError] = useState('');
  const [chatFailureCode, setChatFailureCode] = useState('');
  const [chatRetryable, setChatRetryable] = useState(false);
  const [chatRetryMessage, setChatRetryMessage] = useState('');
  const [chatIsSearchRequest, setChatIsSearchRequest] = useState(false);
  const [chatBusy, setChatBusy] = useState(false);
  const chatMessagesRef = useRef<HTMLDivElement>(null);
  const chatComposerRef = useRef<HTMLTextAreaElement>(null);
  const [mobileMenu, setMobileMenu] = useState(false);
  const mobileSidebarRef = useRef<HTMLElement>(null);
  const mobileMenuTriggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const messagePane = chatMessagesRef.current;
    if (!messagePane) return;
    messagePane.scrollTop = messagePane.scrollHeight;
  }, [chatAgent, chatMessages, chatBusy, chatError, chatSources, chatSearchSuggestionHtml]);

  useEffect(() => {
    const composer = chatComposerRef.current;
    if (!composer) return;
    composer.style.height = 'auto';
    const nextHeight = Math.min(composer.scrollHeight, 132);
    composer.style.height = `${nextHeight}px`;
    composer.style.overflowY = composer.scrollHeight > 132 ? 'auto' : 'hidden';
  }, [chatDraft, chatAgent]);

  useEffect(() => {
    if (!mobileMenu) return;
    const previousBodyOverflow = document.body.style.overflow;
    const previouslyFocused = document.activeElement instanceof HTMLElement && document.activeElement !== document.body
      ? document.activeElement
      : mobileMenuTriggerRef.current;
    document.body.style.overflow = 'hidden';

    const firstFocusable = mobileSidebarRef.current?.querySelector<HTMLElement>(
      'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    );
    firstFocusable?.focus();

    const closeOnEscapeAndContainFocus = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setMobileMenu(false);
        return;
      }
      if (event.key !== 'Tab') return;

      const focusable = mobileSidebarRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      const first = focusable?.[0];
      const last = focusable?.[focusable.length - 1];
      if (!first || !last) {
        event.preventDefault();
        mobileSidebarRef.current?.focus();
        return;
      }
      if (!mobileSidebarRef.current?.contains(document.activeElement)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', closeOnEscapeAndContainFocus);
    return () => {
      document.body.style.overflow = previousBodyOverflow;
      window.removeEventListener('keydown', closeOnEscapeAndContainFocus);
      if (previouslyFocused?.isConnected) previouslyFocused.focus();
    };
  }, [mobileMenu]);

  useEffect(() => {
    if (!channelSetupOpen) return;
    const previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setChannelPickerOpen(false); setChannelSetupOpen(false); }
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      document.body.style.overflow = previousBodyOverflow;
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [channelSetupOpen]);

  useEffect(() => {
    if (!customerFormOpen || (role !== 'owner' && role !== 'admin')) return;
    const previousBodyOverflow = document.body.style.overflow;
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.body.style.overflow = 'hidden';
    customerNameInputRef.current?.focus();
    const focusableSelector = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const keepFocusInDialog = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setCustomerFormOpen(false);
        return;
      }
      if (event.key !== 'Tab') return;
      const dialog = customerFormDialogRef.current;
      if (!dialog) return;
      const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(focusableSelector));
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) {
        event.preventDefault();
        dialog.focus();
      } else if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', keepFocusInDialog);
    return () => {
      document.body.style.overflow = previousBodyOverflow;
      window.removeEventListener('keydown', keepFocusInDialog);
      if (previouslyFocused?.isConnected) previouslyFocused.focus();
    };
  }, [customerFormOpen, role]);

  useEffect(() => {
    if (!knowledgeFormOpen || (role !== 'owner' && role !== 'admin')) return;
    const previousBodyOverflow = document.body.style.overflow;
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.body.style.overflow = 'hidden';
    knowledgeTitleInputRef.current?.focus();
    const focusableSelector = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const keepFocusInDialog = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (!knowledgeFormSavingRef.current) setKnowledgeFormOpen(false);
        return;
      }
      if (event.key !== 'Tab') return;
      const dialog = knowledgeFormDialogRef.current;
      if (!dialog) return;
      const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(focusableSelector));
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) {
        event.preventDefault();
        dialog.focus();
      } else if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', keepFocusInDialog);
    return () => {
      document.body.style.overflow = previousBodyOverflow;
      window.removeEventListener('keydown', keepFocusInDialog);
      if (previouslyFocused?.isConnected) previouslyFocused.focus();
    };
  }, [knowledgeFormOpen, role]);

  useEffect(() => {
    if (!usagePolicyOpen || (role !== 'owner' && role !== 'admin')) return;
    const previousBodyOverflow = document.body.style.overflow;
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.body.style.overflow = 'hidden';
    const dialog = usagePolicyDialogRef.current;
    const firstFocusable = dialog?.querySelector<HTMLElement>('.usage-policy-form input, .usage-policy-form select');
    firstFocusable?.focus();
    const focusableSelector = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const keepFocusInDialog = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (!usagePolicySavingRef.current) setUsagePolicyOpen(false);
        return;
      }
      if (event.key !== 'Tab') return;
      const activeDialog = usagePolicyDialogRef.current;
      if (!activeDialog) return;
      const focusable = Array.from(activeDialog.querySelectorAll<HTMLElement>(focusableSelector));
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) {
        event.preventDefault();
        activeDialog.focus();
      } else if (event.shiftKey && (document.activeElement === first || !activeDialog.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !activeDialog.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', keepFocusInDialog);
    return () => {
      document.body.style.overflow = previousBodyOverflow;
      window.removeEventListener('keydown', keepFocusInDialog);
      if (previouslyFocused?.isConnected) previouslyFocused.focus();
    };
  }, [usagePolicyOpen, role]);

  useEffect(() => {
    if (!planAllowanceOpen || !monthlyUsage?.isPlatformAdmin) return;
    const previousBodyOverflow = document.body.style.overflow;
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.body.style.overflow = 'hidden';
    const dialog = planAllowanceDialogRef.current;
    const firstFocusable = dialog?.querySelector<HTMLElement>('.plan-allowance-form input, .plan-allowance-form select');
    firstFocusable?.focus();
    const focusableSelector = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const keepFocusInDialog = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (!planAllowanceSavingRef.current) setPlanAllowanceOpen('');
        return;
      }
      if (event.key !== 'Tab') return;
      const activeDialog = planAllowanceDialogRef.current;
      if (!activeDialog) return;
      const focusable = Array.from(activeDialog.querySelectorAll<HTMLElement>(focusableSelector));
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) {
        event.preventDefault();
        activeDialog.focus();
      } else if (event.shiftKey && (document.activeElement === first || !activeDialog.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !activeDialog.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', keepFocusInDialog);
    return () => {
      document.body.style.overflow = previousBodyOverflow;
      window.removeEventListener('keydown', keepFocusInDialog);
      if (previouslyFocused?.isConnected) previouslyFocused.focus();
    };
  }, [planAllowanceOpen, monthlyUsage?.isPlatformAdmin]);

  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(({ data }) => {
      if (alive) { setSession(data.session); setAuthLoading(false); }
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => setSession(nextSession));
    return () => { alive = false; listener.subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (!org?.id || paymentReturnChecked) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('payment') !== 'return') return;
    setPaymentReturnChecked(true);
    const status = (params.get('status') || '').toLowerCase();
    const txRef = params.get('tx_ref') || params.get('txRef') || '';
    const transactionId = params.get('transaction_id') || params.get('transactionId') || '';
    window.history.replaceState({}, document.title, window.location.pathname);
    if (status && status !== 'successful' && status !== 'completed') {
      setBillingNotice('Your payment was not completed. You have not been charged.');
      setPage('usage');
      return;
    }
    if (!txRef || !transactionId) {
      setBillingNotice('We received your return from checkout, but could not confirm the payment details. Contact support before trying again.');
      setPage('usage');
      return;
    }
    void (async () => {
      const { data, error: verifyError } = await supabase.functions.invoke('flutterwave-billing', {
        body: { action: 'verify', organizationId: org.id, txRef, transactionId }
      });
      if (verifyError || data?.error) setBillingNotice('Your payment is still being checked. Refresh your plan status shortly.');
      else setBillingNotice('Payment confirmed. Your plan has been updated.');
      setPage('usage');
      await loadBusinessAccount();
    })();
  }, [org?.id, paymentReturnChecked]);

  async function loadHealth() {
    setHealthLoading(true);
    try {
      const { data, error: invokeError } = await supabase.functions.invoke('agentflow-agent-chat', { body: { action: 'health' } });
      if (invokeError) throw invokeError;
      setHealth(data as HealthStatus);
      lastHealthCheckRef.current = Date.now();
    } catch {
      const checkedAt = new Date().toISOString();
      const unavailable: ProviderStatus = { state: 'unavailable', message: 'Could not reach the connection checker. Check your internet and try again.', checkedAt };
      setHealth({ status: 'unavailable', checkedAt, providers: { openai: false, anthropic: false, google: false }, providerStatus: { openai: unavailable, anthropic: unavailable, google: unavailable } });
      lastHealthCheckRef.current = Date.now();
    } finally {
      setHealthLoading(false);
    }
  }

  async function loadUsageSummary(organizationId: string) {
    if (role !== 'owner' && role !== 'admin') { setMonthlyUsage(null); return; }
    setMonthlyUsageLoading(true);
    const { data, error: invokeError } = await supabase.functions.invoke('agentflow-agent-chat', {
      body: { action: 'usage_summary', organizationId }
    });
    if (invokeError || data?.error) {
      setMonthlyUsage(null);
    } else {
      const summary = data as UsageSummary;
      setMonthlyUsage(summary);
      const policy = summary.organizationPolicy;
      const plan = summary.planAllowance;
      setUsagePolicyDraft({
        maxMonthlyAiRequests: policy?.max_monthly_ai_requests == null ? '' : String(policy.max_monthly_ai_requests),
        maxMonthlyAiTokens: policy?.max_monthly_ai_tokens == null ? '' : String(policy.max_monthly_ai_tokens),
        maxMonthlyEstimatedSpendUsd: policy?.max_monthly_estimated_spend_usd == null ? '' : String(policy.max_monthly_estimated_spend_usd),
        warningThresholds: (policy?.warning_thresholds ?? plan?.warning_thresholds ?? [50, 80, 90, 100]).join(','),
        enforcementMode: policy?.enforcement_mode ?? 'off'
      });
      setUsagePolicyAlertsEnabled(policy?.alerts_enabled !== false);
      if (summary.planAllowances?.length) {
        setPlanAllowanceDrafts(Object.fromEntries(summary.planAllowances.map((item) => [item.plan_code, {
          maxMonthlyAiRequests: item.max_monthly_ai_requests == null ? '' : String(item.max_monthly_ai_requests),
          maxMonthlyAiTokens: item.max_monthly_ai_tokens == null ? '' : String(item.max_monthly_ai_tokens),
          maxMonthlyEstimatedSpendUsd: item.max_monthly_estimated_spend_usd == null ? '' : String(item.max_monthly_estimated_spend_usd),
          warningThresholds: (item.warning_thresholds ?? [50, 80, 90, 100]).join(','),
          enforcementMode: item.enforcement_mode ?? 'off'
        }])));
      }
    }
    setMonthlyUsageLoading(false);
    if (data && !invokeError && !data.error && (data as UsageSummary).isPlatformAdmin) {
      void loadPlatformProfitReport();
    } else {
      setPlatformProfitReport(null);
      setPlatformProfitError('');
    }
  }

  async function loadPlatformProfitReport() {
    setPlatformProfitLoading(true);
    setPlatformProfitError('');
    const { data, error: invokeError } = await supabase.functions.invoke('agentflow-agent-chat', {
      body: { action: 'platform_profit_summary' }
    });
    if (invokeError || data?.error || !data?.report) {
      setPlatformProfitReport(null);
      setPlatformProfitError(data?.error || 'Platform financial reporting is not available right now.');
    } else {
      setPlatformProfitReport(data.report as PlatformProfitReport);
    }
    setPlatformProfitLoading(false);
  }

  async function saveUsagePolicy(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!org || (role !== 'owner' && role !== 'admin')) return;
    const thresholds = usagePolicyDraft.warningThresholds.split(',').map((value) => Number(value.trim())).filter(Number.isFinite);
    if (thresholds.length < 1 || thresholds.length > 5) { setUsagePolicyNotice('Enter between one and five warning percentages.'); return; }
    usagePolicySavingRef.current = true;
    setUsagePolicySaving(true); setUsagePolicyNotice('');
    const { data, error: invokeError } = await supabase.functions.invoke('agentflow-agent-chat', {
      body: {
        action: 'update_usage_policy', organizationId: org.id,
        maxMonthlyAiRequests: usagePolicyDraft.maxMonthlyAiRequests.trim() || null,
        maxMonthlyAiTokens: usagePolicyDraft.maxMonthlyAiTokens.trim() || null,
        maxMonthlyEstimatedSpendUsd: usagePolicyDraft.maxMonthlyEstimatedSpendUsd.trim() || null,
        warningThresholds: thresholds, enforcementMode: usagePolicyDraft.enforcementMode,
        alertsEnabled: usagePolicyAlertsEnabled
      }
    });
    if (invokeError || data?.error) {
      setUsagePolicyNotice(await responseErrorMessage(invokeError) || data?.error || 'We could not save your usage settings.');
    } else {
      setUsagePolicyNotice('Usage budget and alert settings saved.');
      setUsagePolicyOpen(false);
      if (org) void loadUsageSummary(org.id);
    }
    usagePolicySavingRef.current = false;
    setUsagePolicySaving(false);
  }

  async function savePlanAllowance(planCode: string) {
    if (!monthlyUsage?.isPlatformAdmin) return;
    const draft = planAllowanceDrafts[planCode];
    if (!draft) return;
    const thresholds = draft.warningThresholds.split(',').map((value) => Number(value.trim())).filter(Number.isFinite);
    if (thresholds.length < 1 || thresholds.length > 5) {
      setPlanAllowanceNotice('Enter between one and five warning percentages.');
      return;
    }
    planAllowanceSavingRef.current = true;
    setPlanAllowanceSaving(planCode);
    setPlanAllowanceNotice('');
    try {
      const { data, error: invokeError } = await supabase.functions.invoke('agentflow-agent-chat', {
        body: {
          action: 'update_plan_usage_allowance', organizationId: org?.id, planCode,
          maxMonthlyAiRequests: draft.maxMonthlyAiRequests.trim() || null,
          maxMonthlyAiTokens: draft.maxMonthlyAiTokens.trim() || null,
          maxMonthlyEstimatedSpendUsd: draft.maxMonthlyEstimatedSpendUsd.trim() || null,
          warningThresholds: thresholds, enforcementMode: draft.enforcementMode
        }
      });
      if (invokeError || data?.error) {
        setPlanAllowanceNotice(await responseErrorMessage(invokeError) || data?.error || 'We could not save this plan allowance.');
      } else {
        setPlanAllowanceNotice(pretty(planCode) + ' allowances saved.');
        setPlanAllowanceOpen('');
        if (org) void loadUsageSummary(org.id);
      }
    } catch (saveError) {
      setPlanAllowanceNotice(await responseErrorMessage(saveError) || 'We could not save this plan allowance. Please try again.');
    } finally {
      planAllowanceSavingRef.current = false;
      setPlanAllowanceSaving('');
    }
  }

  async function acknowledgeUsageAlert(alert: UsageAlert) {
    if (!org || (role !== 'owner' && role !== 'admin')) return;
    const { error: updateError } = await supabase.from('usage_alerts').update({ acknowledged_at: new Date().toISOString(), acknowledged_by: session?.user.id }).eq('id', alert.id).eq('organization_id', org.id);
    if (!updateError) void loadUsageSummary(org.id);
  }

  async function loadBillingCatalog(organizationId: string) {
    const [catalogResult, connectionResult] = await Promise.all([
      supabase.functions.invoke('flutterwave-billing', { body: { action: 'catalog', organizationId, currency: 'USD' } }),
      supabase.functions.invoke('flutterwave-billing', { body: { action: 'health', organizationId } })
    ]);
    const data = catalogResult.data;
    if (catalogResult.error || connectionResult.error || !data) {
      setBillingPlans([]);
      setBillingReady(false);
      setBillingNotice('We could not load the plans right now. Please refresh and try again.');
      return;
    }
    setBillingPlans((data.plans ?? []) as PlanPrice[]);
    setPromoAvailable(Boolean(data.firstPurchaseDiscount?.available));
    setBillingReady(Boolean(connectionResult.data?.configured && connectionResult.data?.webhookConfigured));
  }

  async function startCheckout(planCode: string) {
    if (!org || (role !== 'owner' && role !== 'admin')) {
      setBillingNotice('Ask your business owner to manage the plan.');
      return;
    }
    setCheckoutPlan(planCode);
    setBillingNotice('');
    setBillingSaving(true);
    const { error: preferenceError } = await supabase.from('organization_billing_preferences').upsert({
      organization_id: org.id, currency: 'USD', payment_provider: 'flutterwave', updated_at: new Date().toISOString()
    }, { onConflict: 'organization_id' });
    if (preferenceError) {
      setBillingNotice('We could not save your payment preference. Please try again.');
      setBillingSaving(false); setCheckoutPlan(''); return;
    }
    const { data, error: invokeError } = await supabase.functions.invoke('flutterwave-billing', {
      body: { action: 'checkout', organizationId: org.id, currency: 'USD', planCode, interval: 'monthly' }
    });
    if (invokeError || !data?.checkoutUrl || !String(data.checkoutUrl).startsWith('https://checkout.flutterwave.com/')) {
      setBillingNotice(data?.error?.toLowerCase().includes('flutterwave')
        ? 'Payments are not available right now. Please contact support.'
        : 'We could not start your payment. Please refresh the plans and try again.');
      setBillingSaving(false); setCheckoutPlan(''); return;
    }
    window.location.assign(data.checkoutUrl as string);
  }

  async function loadBusinessAccount() {
    if (!session?.user) return;
    setBusy(true);
    setError('');
    const { data: organizations, error: organizationError } = await supabase
      .from('organizations').select('id,name,slug').order('created_at', { ascending: true }).limit(1);
    if (organizationError) {
      setError(friendlyError(organizationError, 'We could not load your business account. Please refresh and try again.'));
      setBusy(false);
      return;
    }
    if (!organizations?.length) {
      setOrg(null);
      setBusy(false);
      return;
    }
    const current = organizations[0];
    setOrg(current);
    const [member, agentRows, channelRows, knowledgeRows, conversationRows, approvalRows, customerRows, taskRows, usageRows, automationRows, automationRunRows, sub, billing] = await Promise.all([
      supabase.from('organization_members').select('role').eq('organization_id', current.id).eq('user_id', session.user.id).maybeSingle(),
      supabase.from('agents').select('*').eq('organization_id', current.id).neq('status', 'archived').order('created_at', { ascending: false }),
      supabase.from('channels').select('id,display_name,channel_type,status,created_at,agent_id,public_identifier,connected_at,settings').eq('organization_id', current.id).order('created_at', { ascending: false }),
      supabase.from('knowledge_sources').select('id,title,source_type,content,status,created_at,agent_id,storage_path,file_size_bytes,mime_type,metadata').eq('organization_id', current.id).order('created_at', { ascending: false }),
      supabase.from('conversations').select('id,subject,status,last_message_at,created_at,agent_id,channel_id').eq('organization_id', current.id).order('updated_at', { ascending: false }).limit(50),
      supabase.from('tool_approvals').select('id,action_summary,tool_key,status,created_at,agent_id').eq('organization_id', current.id).order('created_at', { ascending: false }).limit(50),
      supabase.from('customers').select('id,full_name,email,phone,created_at').eq('organization_id', current.id).order('created_at', { ascending: false }).limit(300),
      supabase.from('agent_tasks').select('id,title,description,status,due_at,created_at,agent_id').eq('organization_id', current.id).order('created_at', { ascending: false }).limit(300),
      supabase.from('usage_events').select('id,event_type,quantity,unit,created_at').eq('organization_id', current.id).order('created_at', { ascending: false }).limit(100),
      supabase.from('automation_rules').select('*').eq('organization_id', current.id).order('created_at', { ascending: false }).limit(100),
      supabase.from('automation_runs').select('id,rule_id,scheduled_for,status,approval_id,error_message,created_at').eq('organization_id', current.id).order('created_at', { ascending: false }).limit(100),
      supabase.from('subscriptions').select('plan_code,status,currency,current_period_end').eq('organization_id', current.id).maybeSingle(),
      supabase.from('organization_billing_preferences').select('currency,payment_provider').eq('organization_id', current.id).maybeSingle()
    ]);
    setRole(member.data?.role ?? 'member');
    setAgents((agentRows.data ?? []) as Agent[]);
    setChannels((channelRows.data ?? []) as Channel[]);
    setKnowledge((knowledgeRows.data ?? []) as Knowledge[]);
    setConversations((conversationRows.data ?? []) as Conversation[]);
    setApprovals((approvalRows.data ?? []) as Approval[]);
    setCustomers((customerRows.data ?? []) as Customer[]);
    setTasks((taskRows.data ?? []) as AgentTask[]);
    setUsage((usageRows.data ?? []) as Usage[]);
    setAutomationRules((automationRows.data ?? []) as AutomationRule[]);
    setAutomationRuns((automationRunRows.data ?? []) as AutomationRun[]);
    setSubscription(sub.data);
    setBusy(false);
    if (member.data?.role === 'owner' || member.data?.role === 'admin') void loadBillingCatalog(current.id);
  }

  useEffect(() => {
    if (session?.user) void loadBusinessAccount();
    else {
      setOrg(null); setAgents([]); setChannels([]); setKnowledge([]);
      setConversations([]); setApprovals([]); setCustomers([]); setTasks([]); setUsage([]); setAutomationRules([]); setAutomationRuns([]); setHealth(null); setBillingPlans([]);
    }
  }, [session?.user.id]);

  useEffect(() => {
    if (!org?.id) return;
    void loadHealth();
    const refreshWhenActive = () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastHealthCheckRef.current < 30_000) return;
      void loadHealth();
    };
    window.addEventListener('focus', refreshWhenActive);
    document.addEventListener('visibilitychange', refreshWhenActive);
    return () => {
      window.removeEventListener('focus', refreshWhenActive);
      document.removeEventListener('visibilitychange', refreshWhenActive);
    };
  }, [org?.id]);

  useEffect(() => {
    if (page === 'usage' && org?.id && (role === 'owner' || role === 'admin')) {
      void loadUsageSummary(org.id);
    }
  }, [page, org?.id, role]);

  const activeAgents = useMemo(() => agents.filter((agent) => agent.status === 'active').length, [agents]);
  const openConversations = useMemo(() => conversations.filter((item) => ['open', 'waiting'].includes(item.status)).length, [conversations]);
  const pendingApprovals = useMemo(() => approvals.filter((item) => item.status === 'pending').length, [approvals]);
  const approvalStatusCounts = useMemo(() => ({
    all: approvals.length,
    pending: approvals.filter((item) => item.status === 'pending').length,
    approved: approvals.filter((item) => item.status === 'approved').length,
    rejected: approvals.filter((item) => item.status === 'rejected').length,
  }), [approvals]);
  const visibleApprovals = useMemo(() => {
    const query = approvalSearch.trim().toLowerCase();
    return approvals.filter((item) => {
      const matchesSearch = !query || [item.action_summary, item.tool_key, agents.find((agent) => agent.id === item.agent_id)?.name ?? 'Agent']
        .some((value) => String(value ?? '').toLowerCase().includes(query));
      return matchesSearch && (approvalStatusFilter === 'all' || item.status === approvalStatusFilter);
    });
  }, [approvals, approvalSearch, approvalStatusFilter, agents]);
  const agentName = (id: string) => agents.find((agent) => agent.id === id)?.name ?? 'Agent';

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(''); setAuthNotice('');
    if (authMode === 'signup') {
      const { data, error: signUpError } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${window.location.origin}/`, data: { full_name: fullName.trim() } } });
      if (signUpError) setError(friendlyError(signUpError, 'We could not create your account. Please try again.'));
      else if (!data.session) setAuthNotice('Account created. Check your email to confirm it, then sign in.');
      else setAuthNotice('Account created. Set up your business account.');
    } else {
      const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
      if (signInError) setError(friendlyError(signInError, 'We could not sign you in. Please try again.'));
    }
    setBusy(false);
  }

  async function createBusinessAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session?.user || orgName.trim().length < 2) return;
    setBusy(true); setError('');
    const baseSlug = orgName.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'business';
    const slug = baseSlug + '-' + crypto.randomUUID().slice(0, 5);
    const { error: insertError } = await supabase.from('organizations').insert({ name: orgName.trim(), slug, created_by: session.user.id });
    if (insertError) setError(friendlyError(insertError, 'We could not save that information. Please try again.'));
    else await loadBusinessAccount();
    setBusy(false);
  }

  async function openAgentForm(agent?: Agent) {
    setEditingAgent(agent ?? null);
    setAgentDraft(agent ? {
      name: agent.name, description: agent.description ?? '', agent_type: agent.agent_type,
      status: agent.status, autonomy_level: agent.autonomy_level,
      model_provider: agent.model_provider,
      model_name: agent.model_provider === 'google' && /^gemini-2\.5-/i.test(agent.model_name) ? 'gemini-3.5-flash-lite' : agent.model_name,
      system_prompt: agent.system_prompt, welcome_message: agent.welcome_message
    } : { ...blankAgent, model_provider: allowedModelProvidersForPlan(subscription?.plan_code)[0], model_name: defaultModelForProvider(allowedModelProvidersForPlan(subscription?.plan_code)[0]) });
    const settings = agent?.settings ?? {};
    setMemoryEnabled(settings.conversation_memory_enabled !== false);
    setMemoryTurns(['6', '12', '20'].includes(String(settings.conversation_memory_turns ?? 12)) ? String(settings.conversation_memory_turns ?? 12) : '12');
    const browsing = settings.web_browsing && typeof settings.web_browsing === 'object' ? settings.web_browsing as Record<string, unknown> : {};
    setWebBrowsingMode(['off', 'when_requested', 'automatic'].includes(String(browsing.mode)) ? String(browsing.mode) as 'off' | 'when_requested' | 'automatic' : 'off');
    const configuredSkills = Array.isArray(settings.enabled_skills) ? settings.enabled_skills.map((item) => String(item)) : null;
    setAgentSkillFlags(configuredSkills
      ? {
          document_reading: configuredSkills.includes('document-reading'),
          business_planning: configuredSkills.includes('business-planning'),
          web_research: configuredSkills.includes('web-research'),
          website_review: configuredSkills.includes('website-review')
        }
      : defaultAgentSkillFlags);
    setAgentToolFlags({ search_customers: true, create_customer: false, create_follow_up: false });
    setAgentModal(true);
    if (agent && org) {
      const { data, error: toolError } = await supabase.from('agent_tools')
        .select('tool_key,enabled').eq('organization_id', org.id).eq('agent_id', agent.id);
      if (!toolError && data?.length) {
        const flags: AgentToolFlags = { search_customers: false, create_customer: false, create_follow_up: false };
        for (const item of data) {
          if (item.tool_key in flags) flags[item.tool_key as keyof AgentToolFlags] = Boolean(item.enabled);
        }
        setAgentToolFlags(flags);
      }
    }
  }

  async function saveAgent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!org || !session?.user) return;
    if (agentDraft.name.trim().length < 2) { setError('Agent name must contain at least 2 characters.'); return; }
    if (!allowedModelProvidersForPlan(subscription?.plan_code).includes(agentDraft.model_provider as ProviderKey) && (!editingAgent || editingAgent.model_provider !== agentDraft.model_provider)) {
      setError('That AI provider is not included in your current plan. Upgrade your plan to unlock it.'); return;
    }
    const planCode = subscription?.plan_code ?? 'starter';
    const maxTools = planToolLimits[planCode] ?? 1;
    const enabledToolCount = Object.values(agentToolFlags).filter(Boolean).length;
    if (enabledToolCount > maxTools) {
      setError(`Your ${pretty(planCode)} plan allows up to ${maxTools} enabled tool${maxTools === 1 ? '' : 's'} per agent.`);
      return;
    }
    if (agentToolFlags.create_follow_up && !['growth', 'business'].includes(planCode)) {
      setError('Follow-up task creation is included with Growth and Business. You can still view this capability in Agent skills & tools.');
      return;
    }
    if (agentToolFlags.create_customer && planCode !== 'business') {
      setError('Customer record creation is included with Business. You can still view this capability in Agent skills & tools.');
      return;
    }
    setBusy(true); setError('');
    const payload = {
      organization_id: org.id, name: agentDraft.name.trim(), description: agentDraft.description.trim(),
      agent_type: agentDraft.agent_type, status: agentDraft.status, autonomy_level: agentDraft.autonomy_level,
      model_provider: agentDraft.model_provider, model_name: agentDraft.model_name.trim(),
      system_prompt: agentDraft.system_prompt.trim(), welcome_message: agentDraft.welcome_message.trim(),
      settings: {
        ...(editingAgent?.settings ?? {}),
        conversation_memory_enabled: memoryEnabled,
        conversation_memory_turns: Number(memoryTurns),
        web_browsing: { mode: webBrowsingMode },
        enabled_skills: [
          ...(agentSkillFlags.document_reading ? ['document-reading'] : []),
          ...(agentSkillFlags.business_planning ? ['business-planning'] : []),
          ...(agentSkillFlags.web_research ? ['web-research'] : []),
          ...(agentSkillFlags.website_review ? ['website-review'] : [])
        ]
      },
      created_by: session.user.id
    };
    let savedAgentId = editingAgent?.id ?? '';
    let saveError: unknown = null;
    if (editingAgent) {
      const result = await supabase.from('agents').update(payload).eq('id', editingAgent.id).eq('organization_id', org.id);
      saveError = result.error;
    } else {
      const result = await supabase.from('agents').insert(payload).select('id').single();
      saveError = result.error;
      savedAgentId = result.data?.id ?? '';
    }
    if (saveError || !savedAgentId) {
      setError(friendlyError(saveError, 'We could not save the agent. Please try again.'));
      setBusy(false);
      return;
    }
    const toolRows = (Object.entries(agentToolFlags) as [keyof AgentToolFlags, boolean][]).map(([toolKey, enabled]) => ({
      organization_id: org.id,
      agent_id: savedAgentId,
      tool_key: toolKey,
      enabled,
      approval_required: toolKey !== 'search_customers',
      settings: {}
    }));
    const { error: toolsError } = await supabase.from('agent_tools').upsert(toolRows, { onConflict: 'agent_id,tool_key' });
    if (toolsError) {
      setError('The agent was saved, but its tool permissions were not. Reopen its settings and save the permissions again.');
      setBusy(false);
      await loadBusinessAccount();
      return;
    }
    setAgentModal(false);
    await loadBusinessAccount();
    setBusy(false);
  }

  async function archiveAgent(agent: Agent) {
    if (!org || !window.confirm('Archive ' + agent.name + '?')) return;
    const { error: updateError } = await supabase.from('agents').update({ status: 'archived' }).eq('id', agent.id).eq('organization_id', org.id);
    if (updateError) setError(friendlyError(updateError, 'We could not update that item. Please try again.')); else await loadBusinessAccount();
  }

  async function saveKnowledge(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!org || !session?.user) return;
    if (knowledgeTitle.trim().length < 2) { setKnowledgeFormError('Add a title for this knowledge source.'); return; }
    setBusy(true); setKnowledgeUploading(Boolean(knowledgeFile)); setKnowledgeFormError('');
    knowledgeFormSavingRef.current = true;
    let uploadedPath: string | null = null;
    try {
      let content = knowledgeContent.trim();
      let sourceType = 'faq';
      let fileMetadata: Record<string, unknown> = {};
      if (knowledgeFile) {
        if (knowledgeFile.size > 10 * 1024 * 1024) throw new Error('Choose a file smaller than 10 MB.');
        content = await extractKnowledgeText(knowledgeFile);
        if (content.length < 20) throw new Error('Add a little more readable text to this source before saving.');
        sourceType = 'file';
        const sourceId = crypto.randomUUID();
        const safeFileName = knowledgeFile.name.normalize('NFKD').replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 100) || 'business-document';
        const extension = knowledgeFile.name.toLowerCase().split('.').pop() ?? '';
        const mimeByExtension: Record<string, string> = {
          pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          txt: 'text/plain', md: 'text/markdown', csv: 'text/csv', json: 'application/json'
        };
        const safeMimeType = mimeByExtension[extension] ?? knowledgeFile.type;
        uploadedPath = `${org.id}/${sourceId}-${safeFileName}`;
        const { error: uploadError } = await supabase.storage.from('agentflow-knowledge').upload(uploadedPath, knowledgeFile, {
          contentType: safeMimeType, upsert: false
        });
        if (uploadError) throw uploadError;
        fileMetadata = { storage_path: uploadedPath, file_size_bytes: knowledgeFile.size, mime_type: safeMimeType || null, metadata: { original_filename: knowledgeFile.name } };
      } else if (content.length < 8) {
        throw new Error('Add at least 8 characters of useful information or choose a document.');
      }
      const { error: insertError } = await supabase.from('knowledge_sources').insert({
        organization_id: org.id, agent_id: knowledgeAgent || null, source_type: sourceType,
        title: knowledgeTitle.trim(), content, status: 'ready', created_by: session.user.id,
        ...fileMetadata
      });
      if (insertError) {
        if (uploadedPath) {
          await supabase.storage.from('agentflow-knowledge').remove([uploadedPath]);
          uploadedPath = null;
        }
        throw insertError;
      }
      setKnowledgeTitle(''); setKnowledgeContent(''); setKnowledgeAgent(''); setKnowledgeFile(null);
      if (knowledgeFileInputRef.current) knowledgeFileInputRef.current.value = '';
      await loadBusinessAccount();
      setKnowledgeFormError('');
      setKnowledgeFormOpen(false);
    } catch (saveError) {
      if (uploadedPath) await supabase.storage.from('agentflow-knowledge').remove([uploadedPath]);
      setKnowledgeFormError(saveError instanceof Error && saveError.message ? saveError.message : friendlyError(saveError, 'We could not save that information. Please try again.'));
    } finally {
      setBusy(false); setKnowledgeUploading(false); knowledgeFormSavingRef.current = false;
    }
  }

  async function deleteKnowledge(item: Knowledge) {
    if (!org || (role !== 'owner' && role !== 'admin')) return;
    if (!window.confirm(`Delete “${item.title}” from business knowledge?`)) return;
    setBusy(true); setError('');
    if (item.storage_path) {
      const { error: fileError } = await supabase.storage.from('agentflow-knowledge').remove([item.storage_path]);
      if (fileError) {
        setError('We could not remove the private document. The knowledge record has been left in place.');
        setBusy(false);
        return;
      }
    }
    const { error: deleteError } = await supabase.from('knowledge_sources').delete().eq('id', item.id).eq('organization_id', org.id);
    if (deleteError) setError(friendlyError(deleteError, 'We could not delete that knowledge source.'));
    else await loadBusinessAccount();
    setBusy(false);
  }

  async function saveAutomationRule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!org || !session?.user || (role !== 'owner' && role !== 'admin')) return;
    const agent = agents.find((item) => item.id === automationDraft.agent_id);
    if (!agent || agent.status !== 'active') { setError('Choose an active agent for this workflow.'); return; }
    if (automationDraft.name.trim().length < 2 || automationDraft.task_title.trim().length < 2) { setError('Add a workflow name and a follow-up title.'); return; }
    const nextRun = new Date(automationDraft.next_run_local);
    if (!automationDraft.next_run_local || !Number.isFinite(nextRun.getTime()) || nextRun.getTime() <= Date.now()) {
      setError('Choose a future date and time for the workflow.'); return;
    }
    setAutomationSaving(true); setError('');
    const { data: tool, error: toolError } = await supabase.from('agent_tools').select('enabled,approval_required')
      .eq('organization_id', org.id).eq('agent_id', agent.id).eq('tool_key', 'create_follow_up').maybeSingle();
    if (toolError || !tool?.enabled || !tool.approval_required) {
      setError('First open this agent’s settings and enable “Create follow-up tasks” with approval required.');
      setAutomationSaving(false);
      return;
    }
    const maxRuns = automationDraft.schedule_type === 'once' ? 1 : (automationDraft.max_runs.trim() ? Number(automationDraft.max_runs) : null);
    if (maxRuns !== null && (!Number.isInteger(maxRuns) || maxRuns < 1 || maxRuns > 365)) {
      setError('Maximum runs must be a whole number between 1 and 365.');
      setAutomationSaving(false);
      return;
    }
    const { error: insertError } = await supabase.from('automation_rules').insert({
      organization_id: org.id, agent_id: agent.id, name: automationDraft.name.trim(),
      schedule_type: automationDraft.schedule_type, timezone: automationDraft.timezone,
      next_run_at: nextRun.toISOString(), action_type: 'create_follow_up_approval',
      task_title: automationDraft.task_title.trim(), task_description: automationDraft.task_description.trim(),
      enabled: true, max_runs: maxRuns, created_by: session.user.id
    });
    if (insertError) setError(friendlyError(insertError, 'We could not save this workflow. Please try again.'));
    else {
      setAutomationDraft({ name: '', agent_id: agent.id, schedule_type: 'once', next_run_local: localDateTimeValue(new Date(Date.now() + 60 * 60 * 1000)), timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Lagos', task_title: '', task_description: '', max_runs: '' });
      await loadBusinessAccount();
    }
    setAutomationSaving(false);
  }

  async function toggleAutomationRule(rule: AutomationRule) {
    if (!org || (role !== 'owner' && role !== 'admin')) return;
    const { error: updateError } = await supabase.from('automation_rules').update({ enabled: !rule.enabled, last_error: null })
      .eq('id', rule.id).eq('organization_id', org.id);
    if (updateError) setError(friendlyError(updateError, 'We could not update this workflow.'));
    else await loadBusinessAccount();
  }

  async function deleteAutomationRule(rule: AutomationRule) {
    if (!org || (role !== 'owner' && role !== 'admin')) return;
    if (!window.confirm(`Delete the workflow “${rule.name}”? Existing approval requests will remain available for review.`)) return;
    const { error: deleteError } = await supabase.from('automation_rules').delete().eq('id', rule.id).eq('organization_id', org.id);
    if (deleteError) setError(friendlyError(deleteError, 'We could not delete this workflow.'));
    else await loadBusinessAccount();
  }

  function gatewayClient() {
    return new AgentflowGatewayClient({
      supabaseUrl: import.meta.env.VITE_SUPABASE_URL,
      getAccessToken: async () => (await supabase.auth.getSession()).data.session?.access_token ?? null
    });
  }

  function openChannelPicker() {
    setChannelNotice('');
    setChannelPickerOpen(true);
    setChannelSetupOpen(true);
  }

  function openChannelSetup(channel?: Channel, type?: AgentflowChannel) {
    setChannelPickerOpen(false);
    const kind = (channel?.channel_type ?? type ?? 'website') as AgentflowChannel;
    const settings = channel?.settings ?? {};
    setChannelDraft({
      channelId: channel?.id ?? '',
      channelType: kind,
      displayName: channel?.display_name ?? (pretty(kind) + ' channel'),
      agentId: channel?.agent_id ?? agents.find((item) => item.status === 'active')?.id ?? '',
      allowedOrigins: Array.isArray(settings.allowed_origins) ? (settings.allowed_origins as string[]).join(', ') : '',
      botToken: '',
      operatorTelegramUserIds: Array.isArray(settings.operator_telegram_user_ids) ? (settings.operator_telegram_user_ids as string[]).join(', ') : '',
      accessToken: '',
      appSecret: '',
      phoneNumberId: '',
      wabaId: ''
    });
    setChannelNotice('');
    setChannelSetupResult(null);
    setChannelSetupOpen(true);
  }

  function closeChannelSetup() {
    setChannelPickerOpen(false);
    setChannelSetupOpen(false);
    setChannelDraft({ channelId: '', channelType: 'website', displayName: '', agentId: '', allowedOrigins: '', botToken: '', operatorTelegramUserIds: '', accessToken: '', appSecret: '', phoneNumberId: '', wabaId: '' });
    setChannelSetupResult(null);
    setChannelNotice('');
  }

  async function saveChannel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!org || (role !== 'owner' && role !== 'admin')) return;
    if (channelDraft.channelType === 'x') {
      setChannelNotice('Use Continue with X OAuth to connect this provider.');
      return;
    }
    if (channelDraft.displayName.trim().length < 2 || !channelDraft.agentId) {
      setChannelNotice('Enter a channel name and select an active agent.');
      return;
    }

    setChannelSaving(true);
    setChannelNotice('');
    try {
      const result = await gatewayClient().configureChannel({
        organizationId: org.id,
        agentId: channelDraft.agentId,
        ...(channelDraft.channelId ? { channelId: channelDraft.channelId } : {}),
        channelType: channelDraft.channelType,
        displayName: channelDraft.displayName.trim(),
        ...(channelDraft.channelType === 'website'
          ? { allowedOrigins: channelDraft.allowedOrigins.split(',').map((value) => value.trim()).filter(Boolean) }
          : {}),
        ...(channelDraft.channelType === 'telegram' ? { botToken: channelDraft.botToken.trim(), operatorTelegramUserIds: channelDraft.operatorTelegramUserIds.split(',').map((value) => value.trim()).filter(Boolean) } : {}),
        ...(channelDraft.channelType === 'whatsapp'
          ? {
              accessToken: channelDraft.accessToken.trim(),
              appSecret: channelDraft.appSecret.trim(),
              phoneNumberId: channelDraft.phoneNumberId.trim(),
              wabaId: channelDraft.wabaId.trim()
            }
          : {})
      });
      setChannelSetupResult({ channelType: channelDraft.channelType, setup: result.setup ?? {} });
      setChannelNotice(channelDraft.channelType === 'telegram'
        ? 'Telegram bot token verified and webhook registered. Use Check connection to confirm provider health.'
        : channelDraft.channelType === 'website'
          ? 'Website chat widget is ready. Copy the embed code and add it to your website.'
          : 'WhatsApp credentials accepted. Complete Meta webhook verification using the callback URL and verify token below.');

      await loadBusinessAccount();
    } catch (err) {
      setChannelNotice(err instanceof Error ? err.message : 'The channel could not be configured.');
    } finally {
      setChannelSaving(false);
    }
  }

  async function connectXChannel(channel?: Channel) {
    if (!org || (role !== 'owner' && role !== 'admin')) return;
    const agent = agents.find((item) => item.id === (channel?.agent_id ?? channelDraft.agentId) && item.status === 'active')
      ?? agents.find((item) => item.status === 'active');
    if (!agent) {
      setChannelNotice('Select an active agent before connecting X.');
      return;
    }
    setChannelSaving(true);
    setChannelNotice('');
    try {
      const existingChannel = channel ?? channels.find((item) => item.id === channelDraft.channelId);
      const result = await gatewayClient().startXAuthorization({
        organizationId: org.id,
        agentId: agent.id,
        ...(existingChannel ? { channelId: existingChannel.id } : {}),
        displayName: existingChannel?.display_name ?? (channelDraft.displayName.trim() || 'X account')
      });
      window.location.assign(result.authorizationUrl);
    } catch (err) {
      setChannelNotice(err instanceof Error ? err.message : 'X authorization could not be started.');
      setChannelSaving(false);
    }
  }

  async function disconnectChannel(channel: Channel) {
    if (!org || (role !== 'owner' && role !== 'admin')) return;
    if (!window.confirm('Disconnect ' + channel.display_name + '? Incoming messages will stop being processed.')) return;
    setChannelSaving(true);
    setChannelNotice('');
    try {
      const result = await gatewayClient().disconnectChannel(channel.id);
      setChannelNotice(result.warning ?? 'Channel disconnected. Existing conversations remain in your inbox.');
      await loadBusinessAccount();
    } catch (err) {
      setChannelNotice(err instanceof Error ? err.message : 'The channel could not be disconnected.');
    } finally {
      setChannelSaving(false);
    }
  }

  async function checkChannelStatus(channel: Channel, repairWebhook = false) {
    if (!org || (role !== 'owner' && role !== 'admin')) return;
    setChannelSaving(true);
    setChannelNotice('');
    try {
      const result = await gatewayClient().checkChannel(channel.id, repairWebhook);
      setChannelHealth((current) => ({ ...current, [channel.id]: {
        status: result.status, message: result.message, checkedAt: new Date().toISOString(),
        details: result.details ?? {}
      }}));
      setChannelNotice(result.message);
      await loadBusinessAccount();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'The provider connection could not be checked.';
      setChannelHealth((current) => ({ ...current, [channel.id]: {
        status: 'needs_attention', message, checkedAt: new Date().toISOString()
      }}));
      setChannelNotice(message);
    } finally {
      setChannelSaving(false);
    }
  }

  async function syncXChannel(channel: Channel) {
    if (!org || (role !== 'owner' && role !== 'admin')) return;
    setChannelSaving(true);
    try {
      const result = await gatewayClient().syncXMentions(channel.id);
      setChannelNotice('X sync: ' + result.processed + ' processed, ' + result.skipped + ' skipped, ' + result.failed + ' failed.');
      await loadBusinessAccount();
    } catch (err) {
      setChannelNotice(err instanceof Error ? err.message : 'X mentions could not be synced.');
    } finally {
      setChannelSaving(false);
    }
  }

  async function decideApproval(item: Approval, decision: 'approve' | 'reject') {
    if (!org || (role !== 'owner' && role !== 'admin')) return;
    setBusy(true);
    const { data, error: invokeError } = await supabase.functions.invoke('agentflow-agent-chat', {
      body: { action: 'review_approval', organizationId: org.id, approvalId: item.id, decision }
    });
    if (invokeError || data?.error) {
      setError(data?.error || 'We could not review that request. Refresh the page and try again.');
    } else {
      await loadBusinessAccount();
    }
    setBusy(false);
  }

  async function saveCustomer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!org || (role !== 'owner' && role !== 'admin')) return;
    const name = customerDraft.full_name.trim();
    const customerEmail = customerDraft.email.trim().toLowerCase();
    const phone = customerDraft.phone.trim();
    if (name.length < 2) { setCustomerFormError('Enter the customer’s name.'); return; }
    if (!customerEmail && !phone) { setCustomerFormError('Add an email address or phone number so you can contact this customer.'); return; }
    setCustomerSaving(true); setCustomerFormError('');
    const { error: insertError } = await supabase.from('customers').insert({
      organization_id: org.id,
      full_name: name,
      email: customerEmail || null,
      phone: phone || null,
      metadata: {}
    });
    if (insertError) {
      setCustomerFormError(friendlyError(insertError, 'We could not add this customer. Please try again.'));
    } else {
      setCustomerDraft({ full_name: '', email: '', phone: '' });
      setCustomerFormOpen(false);
      await loadBusinessAccount();
    }
    setCustomerSaving(false);
  }

  async function updateTaskStatus(task: AgentTask, status: string) {
    if (!org || (role !== 'owner' && role !== 'admin')) return;
    const { error: updateError } = await supabase.from('agent_tasks').update({ status, updated_at: new Date().toISOString() })
      .eq('id', task.id).eq('organization_id', org.id);
    if (updateError) setError('We could not update this task. Please try again.');
    else await loadBusinessAccount();
  }

  function itemChannelId(item: Conversation): string | null {
    return item.channel_id ?? null;
  }

  async function openConversation(item: Conversation) {
    const requestId = ++conversationLoadSequenceRef.current;
    setConversation(item);
    setMessages([]);
    setInboxReplyDraft('');
    setInboxReplyConsent(false);
    setInboxReplyNotice(null);
    setConversationLoading(true);
    setConversationLoadError('');
    try {
      const { data, error: messageError } = await supabase.from('messages')
        .select('id,role,content,created_at,provider,direction,delivery_status,metadata').eq('conversation_id', item.id).eq('organization_id', org?.id)
        .order('created_at', { ascending: true });
      if (requestId !== conversationLoadSequenceRef.current) return;
      if (messageError) setConversationLoadError(friendlyError(messageError, 'We could not load this conversation. Please try again.'));
      else setMessages(data ?? []);
    } catch (loadError) {
      if (requestId === conversationLoadSequenceRef.current) {
        setConversationLoadError(friendlyError(loadError, 'We could not load this conversation. Please try again.'));
      }
    } finally {
      if (requestId === conversationLoadSequenceRef.current) setConversationLoading(false);
    }
  }

  async function sendInboxXReply() {
    if (!conversation || !org || (role !== 'owner' && role !== 'admin') || inboxReplySending) return;
    const channel = channels.find((item) => item.id === conversation.channel_id);
    const latestInbound = [...messages].reverse().find((item) => item.direction === 'inbound' && item.provider === 'x');
    const tweetId = String(latestInbound?.metadata?.external_event_id ?? '');
    const replyText = inboxReplyDraft.trim();
    if (!channel || channel.channel_type !== 'x' || !/^[0-9]{5,30}$/.test(tweetId)) {
      setInboxReplyNotice({ kind: 'error', message: 'This X conversation does not contain a verified mention ID. No reply was sent.' });
      return;
    }
    if (!replyText || Array.from(replyText).length > 260) {
      setInboxReplyNotice({ kind: 'error', message: 'Write a reply between 1 and 260 characters.' });
      return;
    }
    if (!inboxReplyConsent) {
      setInboxReplyNotice({ kind: 'error', message: 'Confirm that the person requested or clearly indicated they want a response before replying.' });
      return;
    }
    setInboxReplySending(true);
    setInboxReplyNotice(null);
    try {
      const result = await gatewayClient().replyToXMention({ channelId: channel.id, tweetId, text: replyText, confirmedOptIn: true });
      if (result?.ok !== true) throw new Error('X did not confirm that the reply was sent.');
      setInboxReplyDraft('');
      setInboxReplyConsent(false);
      await openConversation(conversation);
      setInboxReplyNotice({
        kind: 'success',
        message: result.duplicate ? 'This mention already has a recorded reply.' : result.messageSaved === false
          ? 'X confirmed the reply, but AgentFlow could not save it to this conversation history.'
          : 'Reply confirmed by X and saved to the conversation.'
      });
    } catch (replyError) {
      setInboxReplyNotice({ kind: 'error', message: replyError instanceof Error ? replyError.message : 'The X reply could not be sent. Check the conversation before retrying.' });
    } finally {
      setInboxReplySending(false);
    }
  }

  async function requestChatMessage(message: string, appendUserMessage = true) {
    if (!chatAgent || !org || !message.trim() || chatBusy) return;
    const cleanMessage = message.trim();
    const requestStartedAt = Date.now();
    const searchRequested = isExplicitWebSearchRequest(cleanMessage);
    const browsingMode = getAgentBrowsingMode(chatAgent);
    if (appendUserMessage) setChatMessages((items) => [...items, { role: 'user', content: cleanMessage }]);
    setChatDraft('');
    setChatBusy(true);
    setChatError('');
    setChatFailureCode('');
    setChatRetryable(false);
    setChatRetryMessage('');
    setChatSources([]);
    setChatSearchQueries([]);
    setChatSearchSuggestionHtml('');
    setChatIsSearchRequest(searchRequested);

    try {
      if (searchRequested && browsingMode === 'off') {
        setChatFailureCode('web_browsing_disabled');
        setChatError('Web search is turned off for this agent. An owner or admin can enable “Only when the user asks” in Agent Settings.');
        setChatDraft(cleanMessage);
        return;
      }
      const { data, error: invokeError } = await supabase.functions.invoke('agentflow-agent-chat', {
        body: {
          organizationId: org.id,
          agentId: chatAgent.id,
          conversationId: chatConversationId || undefined,
          channelId: testChannelId || undefined,
          message: cleanMessage
        },
        timeout: 140_000
      });

      if (typeof data?.conversationId === 'string') setChatConversationId(data.conversationId);
      if ((invokeError || !data?.reply || data?.ok === false)
        && await recoverSavedChatReply(cleanMessage, requestStartedAt)) return;
      if (invokeError || !data?.reply || data?.ok === false) {
        const failure = await responseErrorDetails(invokeError, data as Record<string, unknown> | null);
        setChatError(failure.message);
        setChatFailureCode(failure.code);
        setChatRetryable(failure.retryable);
        setChatRetryMessage(cleanMessage);
        setChatDraft(cleanMessage);
        return;
      }

      setChatMessages((items) => [...items, { role: 'assistant', content: data.reply as string }]);
      setChatProviderNotice(data.provider === 'openrouter'
        ? 'Your primary provider was temporarily unavailable. AgentFlow replied using its free backup model.'
        : '');
      setChatSources((data.sources ?? []) as GroundingSource[]);
      setChatSearchQueries((data.searchQueries ?? []) as string[]);
      setChatSearchSuggestionHtml(typeof data.searchSuggestionHtml === 'string' ? data.searchSuggestionHtml : '');
      setChatConversationId(typeof data.conversationId === 'string' ? data.conversationId : chatConversationId);
      if (typeof data.conversationId === 'string') void loadChatHistory(chatAgent, testChannelId);
      setChatRetryMessage('');
      setChatFailureCode('');
      setChatRetryable(false);
      void loadBusinessAccount();
      if (role === 'owner' || role === 'admin') void loadUsageSummary(org.id);
    } catch (requestError) {
      if (await recoverSavedChatReply(cleanMessage, requestStartedAt)) return;
      const failure = await responseErrorDetails(requestError);
      setChatError(failure.message);
      setChatFailureCode(failure.code || 'request_failed');
      setChatRetryable(true);
      setChatRetryMessage(cleanMessage);
      setChatDraft(cleanMessage);
    } finally {
      setChatBusy(false);
    }
  }

  async function sendTestMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!chatDraft.trim()) return;
    await requestChatMessage(chatDraft.trim(), true);
  }

  async function retryTestMessage() {
    if (!chatRetryMessage || chatBusy) return;
    await requestChatMessage(chatRetryMessage, false);
  }

  function openChatAgentSettings() {
    if (!chatAgent || (role !== 'owner' && role !== 'admin')) return;
    const selectedAgent = chatAgent;
    setChatAgent(null);
    void openAgentForm(selectedAgent);
  }

  async function signOut() { await supabase.auth.signOut(); }

  if (authLoading) return <div className="boot"><div className="brand-mark"><Command size={22} /></div><span>Loading Goke AI AgentFlow</span></div>;

  if (!session) return <div className="auth-shell">
    <aside className="auth-aside"><Brand /><div className="auth-pitch"><div className="eyebrow light"><i className="pulse-dot" /> AI HELP FOR YOUR BUSINESS</div><h1>Let your business move at the speed of <em>thought.</em></h1><p>Build AI agents that understand your business, support customers and handle repeatable work with the right permissions.</p><div className="proof"><span><b>01</b> Design your agents</span><span><b>02</b> Connect your channels</span><span><b>03</b> Keep every action accountable</span></div></div><small className="auth-footer">Built for ambitious teams · Nigeria + worldwide</small></aside>
    <main className="auth-main"><div className="auth-card"><div className="mobile-brand"><Brand /></div><div className="eyebrow">YOUR OPERATIONS, REIMAGINED</div><h2>{authMode === 'signin' ? 'Welcome back.' : 'Start building.'}</h2><p className="muted">{authMode === 'signin' ? 'Sign in to your Goke AI AgentFlow business account.' : 'Create your account and set up your business.'}</p><form className="form-stack" onSubmit={signIn}>{authMode === 'signup' && <label>Full name<input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Your name" required /></label>}<label>Email address<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" autoComplete="email" required /></label><label>Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} placeholder="At least 8 characters" required /></label>{error && <Notice kind="error">{error}</Notice>}{authNotice && <Notice kind="success">{authNotice}</Notice>}<button className="button primary wide" disabled={busy}>{busy ? 'Please wait…' : authMode === 'signin' ? 'Sign in' : 'Create account'}<ArrowUpRight size={16} /></button></form><div className="auth-switch">{authMode === 'signin' ? 'New to Goke AI AgentFlow?' : 'Already have an account?'} <button className="text-button" onClick={() => { setAuthMode(authMode === 'signin' ? 'signup' : 'signin'); setError(''); setAuthNotice(''); }}>{authMode === 'signin' ? 'Create an account' : 'Sign in instead'}</button></div><small className="auth-terms">Use Goke AI responsibly and keep customer data protected.</small></div></main>
  </div>;

  if (busy && !org) return <div className="boot"><div className="brand-mark"><RefreshCw size={20} /></div><span>Preparing your business account</span></div>;

  if (!org) return <div className="onboarding"><div className="onboarding-brand"><Brand /></div><div className="onboarding-card"><div className="eyebrow"><Sparkles size={14} /> FIRST, YOUR BUSINESS</div><h1>Which business are you setting up?</h1><p className="muted">Set up your business account. You will be its owner and can invite your team later.</p><form className="form-stack" onSubmit={createBusinessAccount}><label>Business name<input value={orgName} onChange={(e) => setOrgName(e.target.value)} placeholder="e.g. Tobi Tech" minLength={2} required /></label>{error && <Notice kind="error">{error}</Notice>}<button className="button primary wide" disabled={busy}>{busy ? 'Creating…' : 'Create business account'}<ArrowUpRight size={16} /></button></form><div className="onboarding-note"><ShieldCheck size={16} /> Your business information is kept separate and protected.</div><button className="text-button signout" onClick={() => void signOut()}>Sign out</button></div></div>;

  const metric = (label: string, value: string, note: string, Icon: typeof Activity) => <div className="metric" key={label}><div className="metric-top"><span>{label}</span><i><Icon size={17} /></i></div><strong>{value}</strong><small>{note}</small></div>;
  const chatBrowsingMode: WebBrowsingMode = chatAgent ? getAgentBrowsingMode(chatAgent) : 'off';
  const draftRequestsWebSearch = isExplicitWebSearchRequest(chatDraft);
  async function loadChatHistory(agent: Agent, channelId = '') {
    if (!org?.id) return;
    setChatHistoryLoading(true);
    let query = supabase.from('conversations')
      .select('id,subject,last_message_at,created_at,channel_id')
      .eq('organization_id', org.id).eq('agent_id', agent.id)
      .contains('metadata', { is_test: true })
      .order('last_message_at', { ascending: false, nullsFirst: false }).limit(20);
    query = channelId ? query.eq('channel_id', channelId) : query.is('channel_id', null);
    const { data, error: historyError } = await query;
    if (historyError) setChatError(friendlyError(historyError, 'We could not load previous chats. You can still start a new chat.'));
    else setChatHistory((data ?? []) as ChatHistoryItem[]);
    setChatHistoryLoading(false);
  }

  async function recoverSavedChatReply(message: string, requestStartedAt: number): Promise<boolean> {
    if (!org?.id || !chatAgent) return false;
    // A browser timeout can arrive just before the server finishes persisting the reply.
    // Poll briefly so a completed answer is restored instead of showing a false interruption.
    for (let attempt = 0; attempt < 8; attempt += 1) {
      if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, 600));
      const since = new Date(requestStartedAt - 15_000).toISOString();
      let candidatesQuery = supabase.from('conversations')
        .select('id,subject,last_message_at,created_at,channel_id')
        .eq('organization_id', org.id).eq('agent_id', chatAgent.id)
        .contains('metadata', { is_test: true })
        .order('last_message_at', { ascending: false, nullsFirst: false }).limit(8);
      candidatesQuery = chatConversationId
        ? candidatesQuery.eq('id', chatConversationId)
        : candidatesQuery.gte('created_at', since);
      candidatesQuery = testChannelId
        ? candidatesQuery.eq('channel_id', testChannelId)
        : candidatesQuery.is('channel_id', null);
      const { data: candidates, error: candidateError } = await candidatesQuery;
      if (candidateError || !candidates?.length) continue;

      for (const candidate of candidates) {
        const { data: rows, error: rowError } = await supabase.from('messages')
          .select('role,content,created_at,metadata')
          .eq('organization_id', org.id).eq('conversation_id', candidate.id)
          .in('role', ['user', 'assistant'])
          .order('created_at', { ascending: true }).limit(150);
        if (rowError || !rows?.length) continue;
        let matchingUserIndex = -1;
        for (let index = rows.length - 1; index >= 0; index -= 1) {
          const row = rows[index];
          if (row.role === 'user' && String(row.content ?? '').trim() === message
            && new Date(row.created_at).getTime() >= requestStartedAt - 15_000) {
            matchingUserIndex = index;
            break;
          }
        }
        const savedReply = matchingUserIndex >= 0
          ? rows.slice(matchingUserIndex + 1).find((row: any) => row.role === 'assistant')
          : null;
        if (!savedReply) continue;

        setChatConversationId(candidate.id);
        setChatMessages(rows.map((row: any) => ({
          role: row.role as 'user' | 'assistant',
          content: String(row.content ?? '')
        })));
        const metadata = savedReply.metadata && typeof savedReply.metadata === 'object' ? savedReply.metadata as Record<string, unknown> : {};
        setChatSources(Array.isArray(metadata.sources) ? metadata.sources as GroundingSource[] : []);
        setChatSearchQueries(Array.isArray(metadata.grounded_search_queries) ? metadata.grounded_search_queries.map(String) : []);
        setChatProviderNotice('Your completed reply was recovered from saved conversation history.');
        setChatSearchSuggestionHtml('');
        setChatError('');
        setChatFailureCode('');
        setChatRetryable(false);
        setChatRetryMessage('');
        setChatDraft('');
        void loadChatHistory(chatAgent, testChannelId);
        void loadUsageSummary(org.id);
        return true;
      }
    }
    return false;
  }

  async function resumeChatConversation(item: ChatHistoryItem) {
    if (!org?.id || !chatAgent) return;
    setChatBusy(true); setChatError(''); setChatFailureCode('');
    const { data, error: messageError } = await supabase.from('messages')
      .select('role,content').eq('organization_id', org.id).eq('conversation_id', item.id)
      .in('role', ['user', 'assistant']).order('created_at', { ascending: true }).limit(100);
    if (messageError) {
      setChatError(friendlyError(messageError, 'We could not reopen this chat. Please try again.'));
      setChatBusy(false); return;
    }
    setChatConversationId(item.id); setChatProviderNotice('');
    setChatMessages((data ?? []).filter((row: any) => row.role === 'user' || row.role === 'assistant').map((row: any) => ({ role: row.role, content: String(row.content ?? '') })));
    setChatSources([]); setChatSearchQueries([]); setChatSearchSuggestionHtml('');
    setChatRetryMessage(''); setChatRetryable(false); setChatDraft('');
    setChatBusy(false);
  }

  const agentTest = (agent: Agent, channelId = '') => {
    setChatAgent(agent); setTestChannelId(channelId); setChatConversationId(''); setChatProviderNotice('');
    setChatDraft(''); setChatMessages([]); setChatSources([]); setChatSearchQueries([]); setChatHistory([]);
    setChatSearchSuggestionHtml(''); setChatError(''); setChatFailureCode('');
    setChatRetryable(false); setChatRetryMessage(''); setChatIsSearchRequest(false);
    void loadChatHistory(agent, channelId);
  };

  function renderPage(): ReactNode {
    // This renderer is declared before the authentication/business-account guards below.
    // Narrow the nullable state again inside the closure for strict TypeScript.
    if (!org || !session) return null;

    const automationStatusCounts = {
      all: automationRules.length,
      active: automationRules.filter((rule) => rule.enabled).length,
      paused: automationRules.filter((rule) => !rule.enabled).length
    };
    const visibleAutomationRules = automationRules.filter((rule) => {
      const query = automationSearch.trim().toLowerCase();
      const matchesSearch = !query || [rule.name, rule.task_title, agentName(rule.agent_id)].some((value) => value.toLowerCase().includes(query));
      const matchesStatus = automationStatusFilter === 'all' || (automationStatusFilter === 'active' ? rule.enabled : !rule.enabled);
      return matchesSearch && matchesStatus;
    });

    if (page === 'capabilities') return <AgentCapabilities planCode={subscription?.plan_code ?? 'starter'} />;

    if (page === 'developer') return <DeveloperStudio organizationId={org.id} userId={session.user.id} role={role} />;

    if (page === 'community') return <CommunityOperations organizationId={org.id} role={role} currentUserId={session.user.id} />;

    const onboardingSteps = [
      { number: '01', title: 'Create an agent', note: 'Choose what it helps with and what it can do', complete: agents.length > 0, onClick: () => openAgentForm() },
      { number: '02', title: 'Add business knowledge', note: 'FAQs, policies and product details', complete: knowledge.length > 0, onClick: () => setPage('knowledge') },
      { number: '03', title: 'Connect a channel', note: 'Make your agent available to customers', complete: channels.some((channel) => channel.status === 'connected'), onClick: () => setPage('channels') }
    ];
    const onboardingComplete = onboardingSteps.filter((step) => step.complete).length;

    if (page === 'overview') return <div className="overview-dashboard">
      <PageHeading eyebrow="BUSINESS OVERVIEW" title="Good to have you here." text="A clear view of what your agents are doing and what needs attention." action={(role === 'owner' || role === 'admin') ? <button className="button primary" onClick={() => openAgentForm()}><Plus size={16} /> Create an agent</button> : null} />
      <div className="metrics overview-metrics" aria-label="Business performance summary">{metric('Active agents', String(activeAgents), agents.length + ' in this business', Bot)}{metric('Open conversations', String(openConversations), conversations.length + ' recorded', MessageCircle)}{metric('Pending approvals', String(pendingApprovals), 'Waiting for your review', ShieldCheck)}{metric('Recent activity', String(usage.length), 'Actions recorded', Activity)}</div>
      <div className="overview-grid"><section className="panel"><PanelTitle eyebrow="YOUR AUTOMATION TEAM" title="Agents" action={<button className="button ghost small" onClick={() => setPage('agents')}>View all <ArrowUpRight size={14} /></button>} />{agents.length ? agents.slice(0, 5).map((agent) => <AgentRow key={agent.id} agent={agent} canEdit={role === 'owner' || role === 'admin'} onEdit={() => openAgentForm(agent)} onTest={() => agentTest(agent)} />) : <Empty icon={Bot} title="No agents yet" text="Your business owner or admin can create the first customer support, sales or operations agent." action={(role === 'owner' || role === 'admin') ? "Create an agent" : undefined} onClick={() => openAgentForm()} />}</section>
        <section className="panel"><PanelTitle eyebrow="YOUR BUSINESS" title="Needs your attention" action={<span className="count-pill">{pendingApprovals}</span>} />{pendingApprovals ? approvals.filter((item) => item.status === 'pending').slice(0, 4).map((item) => <div className="attention-row" key={item.id}><div className="attention-icon"><ShieldCheck size={17} /></div><div className="grow"><strong>{item.action_summary}</strong><small>{agentName(item.agent_id)} · {dateLabel(item.created_at)}</small></div><button className="icon-button" onClick={() => setPage('approvals')}><ArrowUpRight size={15} /></button></div>) : <div className="quiet-state"><CheckCircle2 size={22} /><strong>Nothing waiting for approval</strong><span>Sensitive action requests will appear here.</span></div>}<div className="panel-divider" /><SystemRow label="AI agent service" status={health?.status === 'ok' ? 'Ready' : 'Needs attention'} online={health?.status === 'ok'} />{(role === 'owner' || role === 'admin') && <SystemRow label="Protected data access" status={health?.databaseAdminConfigured ? 'Ready' : 'Needs your attention'} online={!!health?.databaseAdminConfigured} />}</section></div>
      <section className="panel overview-activity"><PanelTitle eyebrow="LATEST EVENTS" title="Recent activity" action={<button className="button ghost small" onClick={() => setPage('usage')}>View usage <ArrowUpRight size={14} /></button>} />{usage.length ? <div className="overview-activity-list">{usage.slice(0, 6).map((event) => <div className="overview-activity-item" key={event.id}><span className="overview-activity-icon"><Activity size={15} /></span><span className="overview-activity-copy"><strong>{pretty(event.event_type)}</strong><small>{dateLabel(event.created_at)}</small></span><span className="overview-activity-value">{Number(event.quantity).toLocaleString()} {event.unit}</span></div>)}</div> : <div className="quiet-state overview-activity-empty"><Activity size={22} /><strong>No activity recorded yet</strong><span>Agent and usage events will appear here as your business gets started.</span></div>}</section>
      <section className="panel starter"><div><div className="eyebrow">GETTING STARTED</div><h3>Build an agent that knows your business.</h3><p className="muted">Complete these steps to get your first agent ready for customers.</p><div className="onboarding-progress" role="status" aria-live="polite"><div className="onboarding-progress-track"><span style={{ width: ((onboardingComplete / onboardingSteps.length) * 100) + '%' }} /></div><strong>{onboardingComplete} of {onboardingSteps.length} complete</strong></div></div><div className="starter-list">{onboardingSteps.map((step) => <button key={step.number} type="button" className={step.complete ? 'starter-step-done' : ''} onClick={step.onClick} aria-label={step.title + ': ' + (step.complete ? 'completed. Open' : 'not completed. Start')}><b>{step.complete ? <CheckCircle2 size={16} /> : step.number}</b><span><strong>{step.title}</strong><small>{step.complete ? 'Completed · Open to review' : step.note}</small></span>{step.complete ? <span className="starter-step-status">Done</span> : <ArrowUpRight size={14} />}</button>)}</div></section>
    </div>;

    if (page === 'agents') {
      const normalizedAgentSearch = agentSearch.trim().toLowerCase();
      const visibleAgents = agents.filter((agent) => {
        const searchFields = [agent.name, agent.description, agent.agent_type, agent.model_provider, agent.model_name, agent.autonomy_level, agent.status];
        const matchesSearch = !normalizedAgentSearch || searchFields.some((value) => String(value ?? '').toLowerCase().includes(normalizedAgentSearch));
        const matchesStatus = agentStatusFilter === 'all' || agent.status === agentStatusFilter;
        return matchesSearch && matchesStatus;
      });
      const agentStatusCounts = {
        all: agents.length,
        active: agents.filter((agent) => agent.status === 'active').length,
        draft: agents.filter((agent) => agent.status === 'draft').length,
        paused: agents.filter((agent) => agent.status === 'paused').length
      };
      const agentFilters = [
        { value: 'all', label: 'All', count: agentStatusCounts.all },
        { value: 'active', label: 'Active', count: agentStatusCounts.active },
        { value: 'draft', label: 'Draft', count: agentStatusCounts.draft },
        { value: 'paused', label: 'Paused', count: agentStatusCounts.paused }
      ];
      const hasAgentFilters = Boolean(agentSearch.trim()) || agentStatusFilter !== 'all';

      return <>
        <PageHeading eyebrow="AGENT STUDIO" title="Build your digital team." text="Create helpful AI teammates and choose what each one is allowed to do." action={(role === 'owner' || role === 'admin') ? <button className="button primary" onClick={() => openAgentForm()}><Plus size={16} /> New agent</button> : null} />
        {agents.length ? <div className="agent-directory">
          <div className="agent-directory-toolbar">
            <div className="search-field agent-directory-search">
              <Search size={16} />
              <input aria-label="Search agents" value={agentSearch} onChange={(event) => setAgentSearch(event.target.value)} placeholder="Search by name, role or AI model" />
              {agentSearch && <button type="button" className="icon-button agent-search-clear" aria-label="Clear agent search" onClick={() => setAgentSearch('')}><X size={14} /></button>}
            </div>
            <div className="agent-filter-controls" role="group" aria-label="Filter agents by launch status">
              {agentFilters.map((filter) => <button type="button" key={filter.value} className={'agent-filter-chip' + (agentStatusFilter === filter.value ? ' active' : '')} aria-pressed={agentStatusFilter === filter.value} onClick={() => setAgentStatusFilter(filter.value)}>{filter.label}<span>{filter.count}</span></button>)}
            </div>
            <span className="agent-directory-meta" role="status" aria-live="polite">{visibleAgents.length} of {agents.length} agents</span>
            {hasAgentFilters && <button type="button" className="button ghost small agent-filter-reset" onClick={() => { setAgentSearch(''); setAgentStatusFilter('all'); }}>Clear filters <X size={13} /></button>}
          </div>
          {visibleAgents.length ? <div className="agent-grid">{visibleAgents.map((agent) => <article className="agent-card" key={agent.id}><div className="agent-card-top"><div className="agent-avatar"><Bot size={20} /></div><StatusTag value={agent.status} /></div><h3>{agent.name}</h3><p>{agent.description || 'No description added yet.'}</p><div className="agent-meta"><span>{pretty(agent.agent_type)}</span><span>{pretty(agent.model_provider)} · {agent.model_name}</span><span>{pretty(agent.autonomy_level)} autonomy</span></div><div className="card-actions">{(role === 'owner' || role === 'admin') && <button className="button ghost small" onClick={() => openAgentForm(agent)}>Edit agent</button>}<button className="button dark small" onClick={() => agentTest(agent)}>Test agent <MessageCircle size={14} /></button>{(role === 'owner' || role === 'admin') && <button className="icon-button" aria-label="Archive agent" onClick={() => void archiveAgent(agent)}><Trash2 size={15} /></button>}</div></article>)}</div> : <Empty icon={Search} title="No matching agents" text="Try another name, role or model, or clear the filters to see every agent." action="Clear filters" onClick={() => { setAgentSearch(''); setAgentStatusFilter('all'); }} />}
        </div> : <Empty icon={Bot} title="No AI agents yet" text="Your business owner or admin can create an AI teammate for customer support, sales or daily operations." action={(role === 'owner' || role === 'admin') ? "Create your first agent" : undefined} onClick={() => openAgentForm()} />}
      </>;
    }

    if (page === 'customers') {
      const term = customerSearch.trim().toLowerCase();
      const customerMatchesSearch = (item: Customer) => [item.full_name, item.email, item.phone].some((value) => String(value ?? '').toLowerCase().includes(term));
      const hasEmail = (item: Customer) => Boolean(item.email?.trim());
      const hasPhone = (item: Customer) => Boolean(item.phone?.trim());
      const contactCounts = {
        all: customers.length,
        email: customers.filter(hasEmail).length,
        phone: customers.filter(hasPhone).length,
        both: customers.filter((item) => hasEmail(item) && hasPhone(item)).length
      };
      const contactFilters = [
        { value: 'all', label: 'All customers', count: contactCounts.all },
        { value: 'email', label: 'Email available', count: contactCounts.email },
        { value: 'phone', label: 'Phone available', count: contactCounts.phone },
        { value: 'both', label: 'Email + phone', count: contactCounts.both }
      ];
      const filtered = customers.filter((item) => {
        const matchesContact = customerContactFilter === 'all'
          || (customerContactFilter === 'email' && hasEmail(item))
          || (customerContactFilter === 'phone' && hasPhone(item))
          || (customerContactFilter === 'both' && hasEmail(item) && hasPhone(item));
        return customerMatchesSearch(item) && matchesContact;
      });
      const hasCustomerFilters = Boolean(customerSearch.trim()) || customerContactFilter !== 'all';
      return <><PageHeading eyebrow="CUSTOMER RECORDS" title="Know the people you serve." text="Keep customer contact details together for your team and agents." action={<div className="heading-actions">{(role === 'owner' || role === 'admin') && <><button type="button" className="button ghost" disabled={!filtered.length} onClick={() => exportCustomersCsv(filtered)} title="Export the currently filtered customer list as CSV"><Download size={15} /> Export CSV</button><button ref={customerFormTriggerRef} className="button primary" onClick={() => { setCustomerFormError(''); setCustomerFormOpen(true); }} aria-haspopup="dialog" aria-expanded={customerFormOpen}><Plus size={15} /> Add customer</button></>}<span className="count-pill">{customers.length} customers</span></div>} />
        {customerFormOpen && (role === 'owner' || role === 'admin') && <div className="modal-backdrop customer-form-backdrop" onClick={(event) => { if (event.target === event.currentTarget && !customerSaving) setCustomerFormOpen(false); }}>
          <section ref={customerFormDialogRef} className="modal-card customer-form-dialog" role="dialog" aria-modal="true" aria-labelledby="customer-form-title" aria-describedby="customer-form-description" tabIndex={-1}>
            <div className="modal-heading">
              <div>
                <div className="eyebrow">NEW CUSTOMER</div>
                <h2 id="customer-form-title">Add customer details</h2>
                <p id="customer-form-description" className="muted">Create a customer profile for your business. Add at least one way to contact them.</p>
              </div>
              <button type="button" className="icon-button" aria-label="Close add customer dialog" disabled={customerSaving} onClick={() => setCustomerFormOpen(false)}><X size={17} /></button>
            </div>
            {customerFormError && <Notice kind="error">{customerFormError}</Notice>}
            <form className="customer-form" onSubmit={saveCustomer}>
              <label>Customer name<input ref={customerNameInputRef} value={customerDraft.full_name} onChange={(event) => setCustomerDraft({ ...customerDraft, full_name: event.target.value })} placeholder="Full name" minLength={2} required /></label>
              <label>Email address <span className="optional-label">Optional</span><input type="email" value={customerDraft.email} onChange={(event) => setCustomerDraft({ ...customerDraft, email: event.target.value })} placeholder="name@example.com" /></label>
              <label>Phone number <span className="optional-label">Optional</span><input type="tel" value={customerDraft.phone} onChange={(event) => setCustomerDraft({ ...customerDraft, phone: event.target.value })} placeholder="Phone number" /></label>
              <div className="form-actions">
                <button type="button" className="button ghost" disabled={customerSaving} onClick={() => setCustomerFormOpen(false)}>Cancel</button>
                <button className="button primary" disabled={customerSaving}>{customerSaving ? 'Saving…' : 'Save customer'}</button>
              </div>
              <small className="field-help">At least an email address or phone number is required.</small>
            </form>
          </section>
        </div>}
        <section className="panel"><div className="customer-directory-tools">
          <div className="directory-toolbar customer-directory-toolbar">
            <div className="search-field"><Search size={16} /><input aria-label="Search customers" value={customerSearch} onChange={(event) => setCustomerSearch(event.target.value)} placeholder="Search customers by name, email or phone" />{customerSearch && <button type="button" className="icon-button customer-search-clear" aria-label="Clear customer search" onClick={() => setCustomerSearch("")}><X size={15} /></button>}</div>
            <span className="directory-results-meta" role="status" aria-live="polite">Showing {filtered.length} of {customers.length} customers</span>
          </div>
          <div className="customer-contact-filters" role="group" aria-label="Filter customers by available contact details">
            {contactFilters.map((filter) => <button type="button" key={filter.value} className={'customer-contact-filter' + (customerContactFilter === filter.value ? ' active' : '')} aria-pressed={customerContactFilter === filter.value} onClick={() => setCustomerContactFilter(filter.value)}>{filter.label}<span>{filter.count}</span></button>)}
          </div>
          {hasCustomerFilters && <div className="customer-filter-footer"><span className="muted">Filtered customer list</span><button type="button" className="button ghost small" onClick={() => { setCustomerSearch(''); setCustomerContactFilter('all'); }}>Clear filters <X size={13} /></button></div>}
        </div>
          {filtered.length ? filtered.map((item) => <div className="directory-row customer-directory-row" key={item.id}><div className="directory-avatar">{initials(item.full_name || item.email || 'Customer')}</div><div className="grow customer-identity"><strong>{item.full_name || 'Unnamed customer'}</strong><div className="customer-contact-actions">{item.email ? <a className="customer-contact-link" href={'mailto:' + item.email} aria-label={'Email ' + (item.full_name || item.email)}><Mail size={13} aria-hidden="true" /><span>{item.email}</span></a> : <small className="muted">No email added</small>}{item.phone && <a className="customer-contact-link" href={'tel:' + item.phone.replace(/[^\d+]/g, '')} aria-label={'Call ' + (item.full_name || item.phone)}><Phone size={13} aria-hidden="true" /><span>{item.phone}</span></a>}</div></div><small className="muted customer-added-date">Added {dateLabel(item.created_at)}</small></div>) : <Empty icon={Users} title={hasCustomerFilters ? 'No matching customers' : 'No customers yet'} text={hasCustomerFilters ? 'Try another name, email address or phone number, or clear your filters.' : 'Add a customer here, or approve a customer record suggested by an agent.'} action={hasCustomerFilters ? 'Clear filters' : undefined} onClick={() => { setCustomerSearch(''); setCustomerContactFilter('all'); }} />}
        </section></>;
    }

    if (page === 'tasks') {
      const normalizedTaskSearch = taskSearch.trim().toLowerCase();
      const isActionableTask = (item: Task) => !['completed', 'cancelled'].includes(item.status);
      const dueFilterMatches = (item: Task) => {
        if (taskDueFilter === 'all') return true;
        if (!isActionableTask(item)) return false;
        if (taskDueFilter === 'no_date') return !item.due_at;
        if (!item.due_at) return false;
        const due = taskDueState(item.due_at);
        if (taskDueFilter === 'overdue') return due.tone === 'overdue';
        if (taskDueFilter === 'today') return due.tone === 'today';
        if (taskDueFilter === 'soon') return due.tone === 'soon';
        return true;
      };
      const filtered = tasks.filter((item) => {
        const matchesStatus = taskFilter === 'all' || item.status === taskFilter;
        const matchesSearch = !normalizedTaskSearch || [item.title, item.description, agentName(item.agent_id)]
          .some((value) => String(value ?? '').toLowerCase().includes(normalizedTaskSearch));
        return matchesStatus && matchesSearch && dueFilterMatches(item);
      }).sort((a, b) => {
        if (taskSort === 'newest') return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        if (taskSort === 'oldest') return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
        if (!a.due_at && !b.due_at) return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        if (!a.due_at) return 1;
        if (!b.due_at) return -1;
        return new Date(a.due_at).getTime() - new Date(b.due_at).getTime();
      });
      const hasTaskFilters = Boolean(normalizedTaskSearch) || taskFilter !== 'all' || taskDueFilter !== 'all';
      const clearTaskFilters = () => { setTaskSearch(''); setTaskFilter('all'); setTaskDueFilter('all'); };
      const taskCounts = {
        all: tasks.length,
        open: tasks.filter((item) => item.status === 'open').length,
        in_progress: tasks.filter((item) => item.status === 'in_progress').length,
        completed: tasks.filter((item) => item.status === 'completed').length,
        cancelled: tasks.filter((item) => item.status === 'cancelled').length
      };
      const taskFilterOptions = [
        { value: 'all', label: 'All', count: taskCounts.all },
        { value: 'open', label: 'Open', count: taskCounts.open },
        { value: 'in_progress', label: 'In progress', count: taskCounts.in_progress },
        { value: 'completed', label: 'Completed', count: taskCounts.completed },
        { value: 'cancelled', label: 'Cancelled', count: taskCounts.cancelled }
      ];
      const activeTasks = tasks.filter(isActionableTask);
      const taskDueFilterOptions = [
        { value: 'all', label: 'All dates', count: activeTasks.length },
        { value: 'overdue', label: 'Overdue', count: activeTasks.filter((item) => item.due_at && taskDueState(item.due_at).tone === 'overdue').length },
        { value: 'today', label: 'Due today', count: activeTasks.filter((item) => item.due_at && taskDueState(item.due_at).tone === 'today').length },
        { value: 'soon', label: 'Due soon', count: activeTasks.filter((item) => item.due_at && taskDueState(item.due_at).tone === 'soon').length },
        { value: 'no_date', label: 'No due date', count: activeTasks.filter((item) => !item.due_at).length }
      ];
      return <><PageHeading eyebrow="FOLLOW-UPS" title="Keep every task moving." text="See the follow-ups your agents have prepared and track their progress." action={<span className="count-pill">{tasks.filter((item) => !['completed','cancelled'].includes(item.status)).length} open</span>} />
        <section className="panel"><div className="task-directory-toolbar">
          <label className="task-search-field"><Search size={16} aria-hidden="true" /><input type="search" aria-label="Search follow-up tasks" value={taskSearch} onChange={(event) => setTaskSearch(event.target.value)} placeholder="Search task, details or agent" />{taskSearch && <button type="button" className="icon-button" aria-label="Clear task search" onClick={() => setTaskSearch('')}><X size={14} /></button>}</label>
          <label className="task-sort-control"><span>Sort by</span><select aria-label="Sort follow-up tasks" value={taskSort} onChange={(event) => setTaskSort(event.target.value as 'due' | 'newest' | 'oldest')}><option value="due">Due date · soonest first</option><option value="newest">Recently created</option><option value="oldest">Oldest created</option></select></label><small className="task-directory-results">Showing {filtered.length} of {tasks.length} tasks</small>
        </div><div className="task-filter-toolbar">
          <div className="task-filter-heading"><strong>Task status</strong></div>
          <div className="task-filter-chips" role="group" aria-label="Filter tasks by status">
            {taskFilterOptions.map((filter) => <button type="button" key={filter.value} className={'task-filter-chip' + (taskFilter === filter.value ? ' active' : '')} aria-pressed={taskFilter === filter.value} onClick={() => setTaskFilter(filter.value)}>{filter.label}<span>{filter.count}</span></button>)}
          </div>
          {hasTaskFilters && <button type="button" className="button ghost small task-filter-reset" onClick={clearTaskFilters}>Clear filters <X size={13} /></button>}
        </div>
        <div className="task-filter-toolbar task-due-filter-toolbar">
          <div className="task-filter-heading"><strong>Due date</strong></div>
          <div className="task-filter-chips" role="group" aria-label="Filter tasks by due date">
            {taskDueFilterOptions.map((filter) => <button type="button" key={filter.value} className={'task-filter-chip' + (taskDueFilter === filter.value ? ' active' : '')} aria-pressed={taskDueFilter === filter.value} onClick={() => setTaskDueFilter(filter.value)}>{filter.label}<span>{filter.count}</span></button>)}
          </div>
        </div>
          {filtered.length ? filtered.map((item) => { const due = item.due_at ? taskDueState(item.due_at) : null; return <div className="task-row" key={item.id}><div className="task-symbol"><ListTodo size={17} /></div><div className="grow"><strong>{item.title}</strong><small>{item.description || 'No extra details'} · {agentName(item.agent_id)} · {dateLabel(item.created_at)}</small>{due && <small className={'task-due-label ' + due.tone} aria-label={due.label + ': ' + dateLabel(item.due_at)}><span aria-hidden="true">•</span> {due.label} · {dateLabel(item.due_at)}</small>}</div><StatusTag value={item.status} />{(role === 'owner' || role === 'admin') && !['completed','cancelled'].includes(item.status) && <select className="task-status-select" aria-label={'Update ' + item.title} value={item.status} onChange={(event) => void updateTaskStatus(item, event.target.value)}><option value="open">Open</option><option value="in_progress">In progress</option><option value="completed">Completed</option><option value="cancelled">Cancelled</option></select>}</div>; }) : <Empty icon={ListTodo} title={tasks.length === 0 ? 'No tasks yet' : 'No matching tasks'} text={tasks.length === 0 ? 'When an agent suggests a follow-up and an owner approves it, it will appear here.' : 'Try another search or status, or clear your filters to see all tasks.'} action={hasTaskFilters ? 'Clear filters' : undefined} onClick={clearTaskFilters} />}
        </section></>;
    }

    if (page === 'knowledge') {
      const normalizedKnowledgeSearch = knowledgeSearch.trim().toLowerCase();
      const visibleKnowledge = knowledge.filter((item) => {
        const sourceLabel = item.source_type === 'file' ? 'private document document' : 'faq frequently asked questions';
        const ownerLabel = item.agent_id ? agentName(item.agent_id) : 'shared with all agents';
        const matchesSearch = !normalizedKnowledgeSearch || [item.title, item.content, sourceLabel, ownerLabel]
          .some((value) => String(value ?? '').toLowerCase().includes(normalizedKnowledgeSearch));
        const matchesSource = knowledgeSourceFilter === 'all' || item.source_type === knowledgeSourceFilter;
        return matchesSearch && matchesSource;
      });
      const knowledgeCounts = {
        all: knowledge.length,
        faq: knowledge.filter((item) => item.source_type === 'faq').length,
        file: knowledge.filter((item) => item.source_type === 'file').length
      };
      const knowledgeFilters = [
        { value: 'all', label: 'All sources', count: knowledgeCounts.all },
        { value: 'faq', label: 'FAQs', count: knowledgeCounts.faq },
        { value: 'file', label: 'Documents', count: knowledgeCounts.file }
      ];
      const clearKnowledgeFilters = () => { setKnowledgeSearch(''); setKnowledgeSourceFilter('all'); };
      return <><PageHeading eyebrow="BUSINESS KNOWLEDGE" title="Give your agents the facts." text="Add FAQs or upload private business documents. Agents retrieve relevant information when they answer." action={(role === 'owner' || role === 'admin') ? <button ref={knowledgeFormTriggerRef} type="button" className="button primary" onClick={() => { setKnowledgeFormError(''); setKnowledgeFormOpen(true); }} aria-haspopup="dialog" aria-expanded={knowledgeFormOpen}><Plus size={15} /> Add knowledge source</button> : undefined} />{(role !== 'owner' && role !== 'admin') && <Notice kind="info">You can view trusted business information here. Ask your business owner or admin to add or update it.</Notice>}<section className="panel knowledge-list-panel"><PanelTitle eyebrow="SAVED INFORMATION" title="Business knowledge" action={<span className="count-pill">{visibleKnowledge.length} of {knowledge.length}</span>} />
        {knowledge.length > 0 && <div className="knowledge-browser">
          <label className="knowledge-search"><Search size={16} aria-hidden="true" /><input type="search" aria-label="Search business knowledge" value={knowledgeSearch} onChange={(event) => setKnowledgeSearch(event.target.value)} placeholder="Search titles, FAQs or document content" />{knowledgeSearch && <button type="button" className="icon-button knowledge-search-clear" aria-label="Clear knowledge search" onClick={() => setKnowledgeSearch('')}><X size={15} /></button>}</label>
          <div className="knowledge-source-filters" role="group" aria-label="Filter knowledge by source type">
            {knowledgeFilters.map((filter) => <button type="button" key={filter.value} className={'knowledge-source-filter' + (knowledgeSourceFilter === filter.value ? ' active' : '')} aria-pressed={knowledgeSourceFilter === filter.value} onClick={() => setKnowledgeSourceFilter(filter.value)}>{filter.label}<span>{filter.count}</span></button>)}
          </div>
          {(knowledgeSearch || knowledgeSourceFilter !== 'all') && <button type="button" className="button ghost small knowledge-filter-reset" onClick={clearKnowledgeFilters}>Clear filters <X size={13} /></button>}
        </div>}
        {visibleKnowledge.length ? visibleKnowledge.map((item) => <div className="knowledge-row" key={item.id}><div className="file-icon"><FileText size={17} /></div><div className="grow"><strong>{item.title}</strong><small>{item.source_type === 'file' ? 'Private document' : pretty(item.source_type)} · {item.agent_id ? agentName(item.agent_id) : 'Shared with all agents'} · {dateLabel(item.created_at)}</small><p>{item.content.slice(0, 155)}{item.content.length > 155 ? '…' : ''}</p><button type="button" className="button ghost small knowledge-view-details" onClick={() => setKnowledgePreview(item)}>View full content <ArrowUpRight size={13} /></button></div><StatusTag value={item.status} />{(role === 'owner' || role === 'admin') && <button className="icon-button" title="Delete knowledge source" onClick={() => void deleteKnowledge(item)}><Trash2 size={15} /></button>}</div>) : knowledge.length > 0 ? <Empty icon={Search} title="No matching knowledge sources" text="Try another search or choose a different source type." action="Clear filters" onClick={clearKnowledgeFilters} /> : <Empty icon={Database} title="No sources saved" text="Add business FAQs or upload company documents so agents can answer consistently." />}</section>{knowledgePreview && <div className="modal-backdrop knowledge-preview-backdrop" onClick={(event) => { if (event.target === event.currentTarget) setKnowledgePreview(null); }}><section className="modal-card knowledge-preview-dialog" role="dialog" aria-modal="true" aria-labelledby="knowledge-preview-title" tabIndex={-1}><div className="modal-heading"><div><div className="eyebrow">KNOWLEDGE SOURCE</div><h2 id="knowledge-preview-title">{knowledgePreview.title}</h2><p className="muted">{knowledgePreview.source_type === 'file' ? 'Private document' : pretty(knowledgePreview.source_type)} · {knowledgePreview.agent_id ? agentName(knowledgePreview.agent_id) : 'Shared with all agents'} · Added {dateLabel(knowledgePreview.created_at)}</p></div><button type="button" className="icon-button" aria-label="Close knowledge source details" onClick={() => setKnowledgePreview(null)}><X size={17} /></button></div><div className="knowledge-preview-content">{knowledgePreview.content || 'No text content is available for this source.'}</div><div className="form-actions"><button type="button" className="button ghost" onClick={() => setKnowledgePreview(null)}>Close</button></div></section></div>}{knowledgeFormOpen && (role === 'owner' || role === 'admin') && <div className="modal-backdrop knowledge-form-backdrop" onClick={(event) => { if (event.target === event.currentTarget && !busy) setKnowledgeFormOpen(false); }}><section ref={knowledgeFormDialogRef} className="modal-card knowledge-form-dialog" role="dialog" aria-modal="true" aria-labelledby="knowledge-form-title" aria-describedby="knowledge-form-description" tabIndex={-1}><div className="modal-heading"><div><div className="eyebrow">BUSINESS KNOWLEDGE</div><h2 id="knowledge-form-title">Add a knowledge source</h2><p id="knowledge-form-description" className="muted">Save business facts or upload a private document for your agents to reference.</p></div><button type="button" className="icon-button" aria-label="Close add knowledge source dialog" disabled={busy} onClick={() => setKnowledgeFormOpen(false)}><X size={17} /></button></div>{knowledgeFormError && <Notice kind="error">{knowledgeFormError}</Notice>}<form className="form-stack knowledge-form" onSubmit={saveKnowledge}><label>Title<input ref={knowledgeTitleInputRef} value={knowledgeTitle} onChange={(e) => setKnowledgeTitle(e.target.value)} placeholder="e.g. Refund policy or product guide" required minLength={2} /></label><label>Assign to agent<select value={knowledgeAgent} onChange={(e) => setKnowledgeAgent(e.target.value)}><option value="">Available to all agents</option>{agents.map((agent) => <option key={agent.id} value={agent.id}>{agent.name}</option>)}</select></label><label>Upload a document <span className="optional-label">Optional · PDF, DOCX, TXT, MD, CSV or JSON · up to 10 MB</span><input ref={knowledgeFileInputRef} id="knowledge-file-input" type="file" accept=".pdf,.docx,.txt,.md,.csv,.json,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown,text/csv,application/json" onChange={(e) => { const file = e.target.files?.[0] ?? null; setKnowledgeFile(file); if (file && !knowledgeTitle.trim()) setKnowledgeTitle(file.name.replace(/\\.[^.]+$/, '')); }} /></label>{knowledgeFile && <div className="file-selection"><FileUp size={16} /><span>{knowledgeFile.name}</span><small>{(knowledgeFile.size / 1024 / 1024).toFixed(2)} MB</small><button type="button" className="icon-button" aria-label="Remove selected document" disabled={busy} onClick={() => { setKnowledgeFile(null); if (knowledgeFileInputRef.current) knowledgeFileInputRef.current.value = ''; }}><X size={14} /></button></div>}<label>Or paste knowledge <span className="optional-label">Optional when a document is uploaded</span><textarea rows={6} value={knowledgeContent} onChange={(e) => setKnowledgeContent(e.target.value)} placeholder="Add business facts, prices, process steps, opening hours, FAQs or policies." /></label><small className="field-help">Documents are stored in a private business folder. The extracted text is indexed for relevant agent answers. Scanned-image PDFs need OCR before upload.</small><div className="knowledge-form-actions"><button type="button" className="button ghost" disabled={busy} onClick={() => setKnowledgeFormOpen(false)}>Cancel</button><button className="button primary" disabled={busy || !agents.length}>{knowledgeUploading ? 'Reading and securing document…' : 'Save knowledge source'}<Plus size={15} /></button></div>{!agents.length && <small className="field-help">Create an agent first.</small>}</form></section></div>}</>;
    }

  if (page === 'automations') return <><PageHeading eyebrow="BUSINESS AUTOMATION" title="Schedule repeatable follow-ups." text="Create one-time or recurring workflows. Every scheduled run creates an approval request before a task is added." action={(role === 'owner' || role === 'admin') ? <button className="button primary" onClick={() => { setError(''); setAutomationFormOpen(true); }} aria-haspopup="dialog" aria-expanded={automationFormOpen}><Plus size={15} /> Schedule workflow</button> : <span className="count-pill">{automationRules.filter((rule) => rule.enabled).length} active workflows</span>} />{(role === 'owner' || role === 'admin') && automationFormOpen && <div className="modal-backdrop automation-form-backdrop" onClick={(event) => { if (event.target === event.currentTarget && !automationSaving) setAutomationFormOpen(false); }}><section className="modal-card automation-form-dialog" role="dialog" aria-modal="true" aria-labelledby="automation-form-title"><div className="modal-heading"><div><div className="eyebrow">NEW WORKFLOW</div><h2 id="automation-form-title">Schedule a follow-up</h2><p className="muted">Choose when your agent should prepare a task for approval.</p></div><button type="button" className="icon-button" aria-label="Close schedule workflow dialog" disabled={automationSaving} onClick={() => setAutomationFormOpen(false)}><X size={17} /></button></div><PanelTitle eyebrow="NEW WORKFLOW" title="Schedule a follow-up" /><form className="form-stack" onSubmit={saveAutomationRule}><div className="form-grid"><label>Workflow name<input value={automationDraft.name} onChange={(e) => setAutomationDraft({ ...automationDraft, name: e.target.value })} placeholder="e.g. Daily open-lead review" minLength={2} required /></label><label>Agent<select value={automationDraft.agent_id} onChange={(e) => setAutomationDraft({ ...automationDraft, agent_id: e.target.value })} required><option value="">Choose an active agent</option>{agents.filter((agent) => agent.status === 'active').map((agent) => <option key={agent.id} value={agent.id}>{agent.name}</option>)}</select></label></div><div className="form-grid"><label>Frequency<select value={automationDraft.schedule_type} onChange={(e) => setAutomationDraft({ ...automationDraft, schedule_type: e.target.value as 'once' | 'daily' | 'weekly' })}><option value="once">One time</option><option value="daily">Every day</option><option value="weekly">Every week</option></select></label><label>First run<input type="datetime-local" value={automationDraft.next_run_local} onChange={(e) => setAutomationDraft({ ...automationDraft, next_run_local: e.target.value })} required /></label></div><div className="form-grid"><label>Timezone<input value={automationDraft.timezone} readOnly /><small className="field-help">Schedule time is entered in your device’s local timezone.</small></label>{automationDraft.schedule_type !== 'once' && <label>Stop after <span className="optional-label">Optional · maximum 365 runs</span><input type="number" min="1" max="365" value={automationDraft.max_runs} onChange={(e) => setAutomationDraft({ ...automationDraft, max_runs: e.target.value })} placeholder="No end limit" /></label>}</div><label>Follow-up task title<input value={automationDraft.task_title} onChange={(e) => setAutomationDraft({ ...automationDraft, task_title: e.target.value })} placeholder="e.g. Review new enquiries" minLength={2} required /></label><label>Task instructions<textarea rows={3} value={automationDraft.task_description} onChange={(e) => setAutomationDraft({ ...automationDraft, task_description: e.target.value })} placeholder="What should the team check or do?" /></label><div className="automation-approval-note"><ShieldCheck size={16} /><span>Each run will create a pending approval request. It will not create the task until an owner or admin approves it.</span></div><div className="form-actions"><button className="button primary" disabled={automationSaving || !agents.some((agent) => agent.id === automationDraft.agent_id && agent.status === 'active')}>{automationSaving ? 'Saving workflow…' : 'Save workflow'}<CalendarClock size={15} /></button></div></form></section></div>}{automationRules.length ? <section className="panel"><PanelTitle eyebrow="SCHEDULED WORK" title="Your workflows" /><div className="automation-directory-toolbar"><label className="automation-search"><Search size={15} /><input aria-label="Search workflows" value={automationSearch} onChange={(event) => setAutomationSearch(event.target.value)} placeholder="Search workflow, task or agent" />{automationSearch && <button type="button" className="icon-button" aria-label="Clear workflow search" onClick={() => setAutomationSearch('')}><X size={14} /></button>}</label><div className="automation-filter-chips" role="group" aria-label="Filter workflows by status">{([{ value: 'all', label: 'All' }, { value: 'active', label: 'Active' }, { value: 'paused', label: 'Paused' }] as const).map((filter) => <button type="button" key={filter.value} className={'automation-filter-chip' + (automationStatusFilter === filter.value ? ' active' : '')} aria-pressed={automationStatusFilter === filter.value} onClick={() => setAutomationStatusFilter(filter.value)}>{filter.label}<span>{automationStatusCounts[filter.value]}</span></button>)}</div><small className="automation-results-meta">Showing {visibleAutomationRules.length} of {automationRules.length} workflows</small></div><div className="automation-list">{visibleAutomationRules.length ? visibleAutomationRules.map((rule) => <div className="automation-row" key={rule.id}><div className="task-symbol"><CalendarClock size={17} /></div><div className="grow"><strong>{rule.name}</strong><small>{rule.task_title} · {agentName(rule.agent_id)}</small><small>{pretty(rule.schedule_type)} · {rule.timezone} · next run {new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(rule.next_run_at))}</small>{rule.last_error && <small className="automation-error">{rule.last_error}</small>}</div><StatusTag value={rule.enabled ? 'active' : 'paused'} />{(role === 'owner' || role === 'admin') && <><button className="button ghost small" onClick={() => void toggleAutomationRule(rule)}>{rule.enabled ? 'Pause' : 'Resume'}</button><button className="icon-button" title="Delete workflow" onClick={() => void deleteAutomationRule(rule)}><Trash2 size={15} /></button></>}</div>) : <div className="automation-filter-empty"><strong>No matching workflows</strong><span>Try another search or clear the status filter.</span><button type="button" className="button ghost small" onClick={() => { setAutomationSearch(''); setAutomationStatusFilter('all'); }}>Clear filters</button></div>}</div></section> : <section className="panel"><Empty icon={CalendarClock} title="No scheduled workflows yet" text="Schedule a one-time or recurring task. Goke AI AgentFlow will create an approval request when it is due." /></section>}<section className="panel"><PanelTitle eyebrow="WORKFLOW HISTORY" title="Recent runs" action={<span className="count-pill">{automationRuns.length}</span>} />{automationRuns.length ? automationRuns.slice(0, 30).map((run) => <div className="automation-run-row" key={run.id}><div className="grow"><strong>{automationRules.find((rule) => rule.id === run.rule_id)?.name ?? 'Scheduled workflow'}</strong><small>{new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(run.scheduled_for))}</small>{run.error_message && <small className="automation-error">{run.error_message}</small>}</div><StatusTag value={run.status === 'awaiting_approval' ? 'pending' : run.status} />{run.approval_id && <button className="button ghost small" onClick={() => setPage('approvals')}>Review approval</button>}</div>) : <p className="muted">Runs will appear here when a workflow reaches its scheduled time.</p>}</section></>;

    if (page === 'channels') return <><PageHeading eyebrow="CUSTOMER CONTACT" title="Connect real customer channels." text="Configure the provider connection, view its actual state, and test the agent before sending customers to it." action={(role === 'owner' || role === 'admin') ? <button className="button primary" onClick={() => openChannelPicker()}><Plus size={15} /> Configure channel</button> : undefined} />{channelNotice && !channelSetupOpen && <Notice kind="info">{channelNotice}</Notice>}{channels.length ? <section className="panel"><PanelTitle eyebrow="LIVE PROVIDER STATE" title="Your connected channels" action={<span className="count-pill">{channels.length}</span>} />{channels.map((item) => <div className="channel-row channel-row-responsive" key={item.id}><div className="channel-icon small-icon">{item.channel_type === 'website' ? <Globe size={17} /> : item.channel_type === 'telegram' ? <Send size={17} /> : item.channel_type === 'x' ? <MessageSquare size={17} /> : <MessageCircle size={17} />}</div><div className="grow"><strong>{item.display_name}</strong><small>{pretty(item.channel_type)} · {agentName(item.agent_id)} · {item.connected_at ? 'connected '+dateLabel(item.connected_at) : 'created '+dateLabel(item.created_at)}</small></div><StatusTag value={channelHealth[item.id]?.status ?? (item.settings?.connection_state === 'disconnected' ? 'disconnected' : item.status)} /><small className="channel-health-note">{channelHealth[item.id]?.message ?? (item.settings?.connection_state === 'disconnected' ? 'Credentials cleared. Reconnect this provider to start receiving messages again.' : item.status === 'connected' ? 'Configured. Check connection to verify that the provider webhook is healthy.' : 'Setup is incomplete or awaiting provider verification.')}</small>{(role === 'owner' || role === 'admin') && <div className="approval-actions channel-row-actions"><button className="button ghost small" disabled={channelSaving} onClick={() => void checkChannelStatus(item,false)}>Check connection</button>{item.channel_type==='telegram' && <button className="button ghost small" disabled={channelSaving} onClick={() => void checkChannelStatus(item,true)}>Repair webhook</button>}{item.channel_type==='x' && item.status==='connected' && <button className="button ghost small" onClick={() => void syncXChannel(item)}>Sync mentions</button>}<button className="button ghost small" onClick={() => { openChannelSetup(item); }}>Configure / reconnect</button>{item.status==='connected' && <button className="button danger-outline small" disabled={channelSaving} onClick={() => void disconnectChannel(item)}>Disconnect</button>}<button className="button ghost small" onClick={() => { const agent=agents.find(a=>a.id===item.agent_id); if(agent) agentTest(agent,item.id); }}>Preview agent</button></div>}</div>)}</section> : <section className="panel"><Empty icon={Globe} title="No channels connected yet" text="Connect Website, Telegram, WhatsApp or X to receive customer conversations here. Verified connection state and management actions will appear in this list." /></section>}{channelSetupOpen && (channelPickerOpen ? <div className="channel-setup-backdrop"><section className="channel-picker-dialog" role="dialog" aria-modal="true" aria-labelledby="channel-picker-title" aria-describedby="channel-picker-description"><div className="channel-picker-head"><div><span className="eyebrow">NEW CONNECTION</span><h2 id="channel-picker-title">Choose a channel</h2><p id="channel-picker-description">Select where customers can reach your AI agent. You will enter the provider details in the next step.</p></div><button type="button" className="button ghost small" aria-label="Close channel picker" onClick={closeChannelSetup}>Close</button></div><div className="channel-picker-grid">{[{ id: 'website' as AgentflowChannel, name: 'Website chat', description: 'Embed chat on an HTTPS website.', Icon: Globe },{ id: 'telegram' as AgentflowChannel, name: 'Telegram', description: 'Connect a Telegram bot using BotFather.', Icon: Send },{ id: 'whatsapp' as AgentflowChannel, name: 'WhatsApp', description: 'Use WhatsApp Business Cloud API credentials.', Icon: MessageCircle },{ id: 'x' as AgentflowChannel, name: 'X', description: 'Authorize an X account using OAuth.', Icon: MessageSquare }].map((item) => <button className="channel-picker-card" type="button" key={item.id} onClick={() => { openChannelSetup(undefined,item.id); if(item.id==='x') void connectXChannel(); }}><span className="channel-icon"><item.Icon size={21} /></span><strong>{item.name}</strong><span>{item.description}</span><span className="channel-picker-action">{item.id==='x' ? 'Continue with X' : 'Connect'}</span></button>)}</div><section className="channel-coming-soon" aria-label="Optional integrations coming later"><div className="channel-coming-soon-copy"><span className="eyebrow">OPTIONAL · ADD LATER</span><strong>More ways to reach customers</strong><p>These integrations are not required to launch. Your core channels remain Website, WhatsApp, Telegram and X.</p></div><div className="channel-coming-soon-list"><span>Facebook Messenger <small>Coming soon</small></span><span>Instagram <small>Coming soon</small></span><span>LinkedIn <small>Coming soon</small></span></div></section></section></div> : <div className="channel-setup-backdrop"><section className="channel-setup-dialog" role="dialog" aria-modal="true" aria-labelledby="channel-setup-title"><div className="channel-setup-dialog-head"><div><span className="eyebrow">{channelDraft.channelId ? 'CHANNEL SETTINGS' : 'PROVIDER SETUP'}</span><h2 id="channel-setup-title">{(channelDraft.channelId ? 'Update ' : 'Connect ') + pretty(channelDraft.channelType)}</h2><p>Enter the provider details below. Your credentials are sent to the protected gateway and are not displayed again.</p></div><button type="button" className="button ghost small" onClick={closeChannelSetup}>Close</button></div>{channelNotice && <Notice kind="info">{channelNotice}</Notice>}<form className="form-stack" onSubmit={saveChannel}><label>Display name<input value={channelDraft.displayName} onChange={e=>setChannelDraft({...channelDraft,displayName:e.target.value})} required /></label><label>Assigned active agent<select value={channelDraft.agentId} onChange={e=>setChannelDraft({...channelDraft,agentId:e.target.value})} required>{agents.filter(a=>a.status==='active').map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>{channelDraft.channelType==='website' && <><label>Allowed website origins<input value={channelDraft.allowedOrigins} onChange={e=>setChannelDraft({...channelDraft,allowedOrigins:e.target.value})} placeholder="https://example.com, https://www.example.com" required /></label><p className="muted">Use HTTPS origins only. After connection, copy the embed snippet from the channel setup response or configure it again to retrieve it.</p></>}{channelDraft.channelType==='telegram' && <><label>Telegram bot token<input type="password" autoComplete="new-password" value={channelDraft.botToken} onChange={e=>setChannelDraft({...channelDraft,botToken:e.target.value})} placeholder={channelDraft.channelId ? "Leave blank to keep the existing token" : "Paste the token from BotFather"} required={!channelDraft.channelId} /></label><p className="muted">Create a bot with @BotFather, copy its token, and paste it here. Add the bot as an administrator to each group or channel it should manage. To observe ordinary group messages, the bot must be a group administrator or have privacy mode disabled in BotFather and be re-added to the group. Telegram membership-change events require administrator access; grant only the moderation and posting rights you intend Goke to use. The token is sent to the protected gateway and stored encrypted server-side.</p><label>Authorized Telegram operator IDs <span className="optional-label">Optional · comma-separated numeric user IDs</span><input value={channelDraft.operatorTelegramUserIds} onChange={e=>setChannelDraft({...channelDraft,operatorTelegramUserIds:e.target.value})} placeholder="123456789, 987654321" /></label><p className="muted">Only these Telegram accounts can invoke internal business tools. Everyone else remains a customer and sees only customer-safe replies. Use numeric Telegram user IDs, not @usernames.</p><div className="notice info"><strong>Use the real Telegram bot to test staff actions</strong><p>After connecting, open the bot in Telegram and send <code>/whoami</code> to see your numeric user ID. Add that number here and save the channel. Add the bot as an administrator in the target Telegram group/channel, then send <code>/community</code> privately to view the chats it has discovered. Use <code>/create_task</code> and <code>/publish_post</code> to prepare drafts, then <code>/approve_action</code> to publish. Members can use <code>/tasks</code>, <code>/leaderboard</code> and <code>/complete</code> in the group. Staff task reviews use <code>/review_submissions</code>, <code>/verify_submission</code> and <code>/reject_submission</code>.</p><p>Community posts and tasks are never published from the first instruction alone: Goke creates a draft, then an authorised operator must approve it with a second command. Spam is detected and sent to moderation review; message deletion requires the spam-deletion permission and an explicit approval. Activity metrics include members observed by the bot, not a complete export of every silent Telegram member.</p></div></>}{channelDraft.channelType==='whatsapp' && <><label>WhatsApp access token<input type="password" autoComplete="new-password" value={channelDraft.accessToken} onChange={e=>setChannelDraft({...channelDraft,accessToken:e.target.value})} required /></label><label>Meta app secret<input type="password" autoComplete="new-password" value={channelDraft.appSecret} onChange={e=>setChannelDraft({...channelDraft,appSecret:e.target.value})} required /></label><label>Phone Number ID<input value={channelDraft.phoneNumberId} onChange={e=>setChannelDraft({...channelDraft,phoneNumberId:e.target.value})} required /></label><label>WhatsApp Business Account ID<input value={channelDraft.wabaId} onChange={e=>setChannelDraft({...channelDraft,wabaId:e.target.value})} required /></label><p className="muted">After credentials are accepted, complete Meta webhook verification before messages can flow.</p></>}{channelDraft.channelType==='x' && <p className="muted">X uses OAuth. The app administrator must configure X_CLIENT_ID and X_REDIRECT_URI in Supabase secrets before authorization can begin.</p>}<div className="form-actions">{channelDraft.channelType !== 'x' ? <button className="button primary" disabled={channelSaving}>{channelSaving ? 'Connecting…' : channelDraft.channelId ? 'Save and reconnect' : 'Connect channel'}</button> : <button type="button" className="button primary" disabled={channelSaving} onClick={()=>void connectXChannel()}>Continue with X OAuth</button>}</div></form>{channelSetupResult && <section className="channel-setup-output">
        <div className="panel-heading"><div><div className="eyebrow">NEXT STEP</div><h3>{channelSetupResult.channelType === 'website' ? 'Install your website chat widget' : channelSetupResult.channelType === 'whatsapp' ? 'Finish WhatsApp webhook verification' : channelSetupResult.channelType === 'telegram' ? 'Telegram webhook setup' : 'Channel setup details'}</h3></div><button className="button ghost small" onClick={() => setChannelSetupResult(null)}>Dismiss</button></div>
        {channelSetupResult.channelType === 'website' && typeof channelSetupResult.setup.embedCode === 'string' && <>
          <p className="muted">Add this script before the closing body tag on each allowed website origin.</p>
          <textarea readOnly rows={3} value={channelSetupResult.setup.embedCode} />
          <button className="button primary small" onClick={() => { void navigator.clipboard.writeText(String(channelSetupResult.setup.embedCode)).then(() => setChannelNotice('Website embed code copied.')); }}>Copy embed code</button>
        </>}
        {channelSetupResult.channelType === 'telegram' && <>
          <Notice kind="success">Telegram accepted the webhook registration. Send a message to your bot, then use Check connection to confirm its webhook status.</Notice>
          {typeof channelSetupResult.setup.botUsername === 'string' && <Detail label="Telegram bot" value={'@' + channelSetupResult.setup.botUsername} />}
          {typeof channelSetupResult.setup.webhookUrl === 'string' && <Detail label="Webhook URL" value={channelSetupResult.setup.webhookUrl} />}
        </>}
        {channelSetupResult.channelType === 'whatsapp' && <>
          <Notice kind="info">In Meta for Developers, open your WhatsApp webhook configuration, paste the callback URL, enter the verify token, and subscribe to the messages field. The channel stays pending until Meta verifies it.</Notice>
          {typeof channelSetupResult.setup.webhookUrl === 'string' && <label>Callback URL<textarea readOnly rows={2} value={channelSetupResult.setup.webhookUrl} /></label>}
          {typeof channelSetupResult.setup.verifyToken === 'string' && <label>Verify token<textarea readOnly rows={2} value={channelSetupResult.setup.verifyToken} /></label>}
          {typeof channelSetupResult.setup.webhookUrl === 'string' && typeof channelSetupResult.setup.verifyToken === 'string' && <button className="button primary small" onClick={() => { void navigator.clipboard.writeText('Callback URL: ' + String(channelSetupResult.setup.webhookUrl) + '\nVerify token: ' + String(channelSetupResult.setup.verifyToken)).then(() => setChannelNotice('Meta webhook callback details copied.')); }}>Copy Meta webhook details</button>}
        </>}
      </section>}</section></div>)}</>

    if (page === 'inbox') {
      const normalizedInboxSearch = inboxSearch.trim().toLowerCase();
      const visibleConversations = conversations.filter((item) => {
        const channelLabel = channels.find((channel) => channel.id === itemChannelId(item))?.display_name ?? 'Agent preview';
        const matchesSearch = !normalizedInboxSearch || [item.subject, agentName(item.agent_id), channelLabel]
          .some((value) => String(value ?? '').toLowerCase().includes(normalizedInboxSearch));
        return matchesSearch
          && (inboxChannelFilter === 'all' || itemChannelId(item) === inboxChannelFilter)
          && (inboxAgentFilter === 'all' || item.agent_id === inboxAgentFilter)
          && (inboxStatusFilter === 'all' || item.status === inboxStatusFilter);
      });
      const activeInboxFilters = [inboxChannelFilter, inboxAgentFilter, inboxStatusFilter].filter((value) => value !== 'all').length
        + (normalizedInboxSearch ? 1 : 0);
      const hasInboxFilters = activeInboxFilters > 0;
      const clearInboxFilters = () => {
        setInboxSearch('');
        setInboxChannelFilter('all');
        setInboxAgentFilter('all');
        setInboxStatusFilter('all');
      };
      return <>
        <PageHeading eyebrow="UNIFIED CUSTOMER MESSAGES" title="One inbox for every channel." text="Review website, Telegram, WhatsApp and X conversations together." action={<span className="count-pill">{visibleConversations.length} of {conversations.length} conversations</span>} />
        <section className="panel inbox-filter-panel" aria-label="Inbox filters">
          <div className="inbox-filter-heading">
            <div><strong>Find conversations</strong><small>{hasInboxFilters ? activeInboxFilters + ' active filter' + (activeInboxFilters === 1 ? '' : 's') : 'Showing every conversation'}</small></div>
            {hasInboxFilters && <button type="button" className="button ghost small" onClick={clearInboxFilters}>Clear filters</button>}
          </div>
          <label className="inbox-search-field">
            <Search size={16} aria-hidden="true" />
            <input type="search" aria-label="Search conversations" value={inboxSearch} onChange={(event) => setInboxSearch(event.target.value)} placeholder="Search conversation, agent or channel" />
            {inboxSearch && <button type="button" className="icon-button inbox-search-clear" aria-label="Clear conversation search" onClick={() => setInboxSearch('')}><X size={14} /></button>}
          </label>
          <div className="inbox-filter-grid">
            <label>Channel<select value={inboxChannelFilter} onChange={e=>setInboxChannelFilter(e.target.value)}><option value="all">All channels</option>{channels.map(c=><option key={c.id} value={c.id}>{c.display_name}</option>)}</select></label>
            <label>Agent<select value={inboxAgentFilter} onChange={e=>setInboxAgentFilter(e.target.value)}><option value="all">All agents</option>{agents.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
            <label>Status<select value={inboxStatusFilter} onChange={e=>setInboxStatusFilter(e.target.value)}><option value="all">All statuses</option><option value="open">Open</option><option value="waiting">Waiting</option><option value="closed">Closed</option></select></label>
          </div>
        </section>
        <div className={"inbox panel " + (conversation ? "conversation-open" : "conversation-list-open")}>
          <div className="conversation-list">
            {visibleConversations.length ? visibleConversations.map((item) => <button className={'conversation-item ' + (conversation?.id === item.id ? 'selected' : '')} key={item.id} onClick={() => void openConversation(item)}>
              <div className="conversation-avatar"><MessageCircle size={16} /></div>
              <div className="grow"><strong>{item.subject || 'New conversation'}</strong><small>{agentName(item.agent_id)} · {channels.find(c=>c.id===itemChannelId(item))?.display_name ?? 'Agent preview'} · {dateLabel(item.last_message_at ?? item.created_at)}</small></div>
              <span className={'conversation-status ' + item.status} aria-label={'Status: ' + statusLabel(item.status)}>{statusLabel(item.status)}</span>
            </button>) : <div className="empty-inbox">
              <MessageSquare size={22} />
              <strong>{conversations.length === 0 ? 'No conversations yet' : 'No matching conversations'}</strong>
              <span>{conversations.length === 0 ? 'Messages from your connected channels will appear here.' : 'Try another search or filter, or clear filters to see every conversation.'}</span>
              {hasInboxFilters && <button type="button" className="button ghost small" onClick={clearInboxFilters}>Clear filters</button>}
            </div>}
          </div>
          <div className="conversation-view">{conversation ? <><div className="conversation-top"><div><strong>{conversation.subject || 'Conversation'}</strong><small>{agentName(conversation.agent_id)} · {channels.find(c=>c.id===itemChannelId(conversation))?.display_name ?? 'Agent preview'} · {pretty(conversation.status)}</small></div><button className="icon-button inbox-back-button" onClick={() => { conversationLoadSequenceRef.current += 1; setConversation(null); setMessages([]); setConversationLoading(false); setConversationLoadError(''); }} aria-label="Back to conversation list"><ArrowLeft size={16} /><span>Back to conversations</span></button></div>{conversationLoading ? <div className="empty-inbox large inbox-message-state" role="status"><RefreshCw size={20} className="spin" /><strong>Loading conversation</strong><span>Retrieving saved messages…</span></div> : conversationLoadError ? <div className="empty-inbox large inbox-message-state" role="alert"><AlertCircle size={20} /><strong>Couldn’t load messages</strong><span>{conversationLoadError}</span><button type="button" className="button ghost small" onClick={() => void openConversation(conversation)}>Try again</button></div> : messages.length ? <div className="message-stack">{messages.map((item) => <div className={'message-bubble ' + item.role + (item.direction === 'inbound' ? ' inbound' : item.direction === 'outbound' ? ' outbound' : '')} key={item.id}>
                <div className="message-meta">
                  <strong className="message-role">{pretty(item.role)}</strong>
                  {item.direction && <span className={'message-direction ' + (item.direction === 'inbound' ? 'inbound' : item.direction === 'outbound' ? 'outbound' : '')}>{pretty(item.direction)}</span>}
                </div>
                <p>{item.content}</p>
                <div className="message-footer">
                  <time dateTime={item.created_at}>{dateLabel(item.created_at)}</time>
                  {item.delivery_status && <span className="message-delivery-status" aria-label={'Delivery status: ' + pretty(item.delivery_status)}>{pretty(item.delivery_status)}</span>}
                </div>
              </div>)}</div> : <div className="empty-inbox"><MessageSquare size={20} /><span>No messages are stored in this conversation.</span></div>}{(() => {
            const activeChannel = channels.find((item) => item.id === conversation.channel_id);
            const latestInbound = [...messages].reverse().find((item) => item.direction === 'inbound' && item.provider === 'x');
            const tweetId = String(latestInbound?.metadata?.external_event_id ?? '');
            const canReplyToX = activeChannel?.channel_type === 'x' && /^[0-9]{5,30}$/.test(tweetId);
            if (activeChannel?.channel_type === 'x' && canReplyToX && (role === 'owner' || role === 'admin')) {
              return <form className="inbox-reply-composer" onSubmit={(event) => { event.preventDefault(); void sendInboxXReply(); }}>
                <div className="inbox-reply-heading"><strong>Reply on X</strong><small>Manual owner/admin reply · maximum 260 characters</small></div>
                <textarea value={inboxReplyDraft} onChange={(event) => setInboxReplyDraft(event.target.value.slice(0, 260))} maxLength={260} rows={3} placeholder="Write a public reply…" aria-label="Write an X reply" disabled={inboxReplySending} />
                <div className="inbox-reply-controls"><label><input type="checkbox" checked={inboxReplyConsent} onChange={(event) => setInboxReplyConsent(event.target.checked)} disabled={inboxReplySending} /> The person requested or clearly indicated they want a response.</label><span>{Array.from(inboxReplyDraft).length}/260</span></div>
                {inboxReplyNotice && <div className={'inbox-reply-notice ' + inboxReplyNotice.kind} role={inboxReplyNotice.kind === 'error' ? 'alert' : 'status'}>{inboxReplyNotice.message}</div>}
                <div className="inbox-reply-actions"><small>Sending is subject to X channel permissions and server-side duplicate/rate checks.</small><button type="submit" className="button primary small" disabled={inboxReplySending || !inboxReplyDraft.trim() || !inboxReplyConsent}>{inboxReplySending ? 'Sending…' : 'Send reply'}<Send size={14} /></button></div>
              </form>;
            }
            if (activeChannel?.channel_type === 'x' && (role === 'owner' || role === 'admin')) return <div className="inbox-reply-unavailable" role="status">Manual X reply is unavailable because this conversation has no verified mention ID.</div>;
            if (activeChannel && ['website', 'telegram', 'whatsapp'].includes(activeChannel.channel_type) && (role === 'owner' || role === 'admin')) return <div className="inbox-reply-unavailable" role="status">Manual replies for this channel are not enabled in the Inbox yet. Existing automated channel replies are unchanged.</div>;
            return null;
          })()}</> : <div className="empty-inbox large"><MessageCircle size={26} /><strong>Select a conversation</strong><span>Choose a conversation on the left to review its history.</span></div>}</div>
        </div>
      </>;
    }

    if (page === 'approvals') return <>
      <PageHeading eyebrow="ACTION APPROVALS" title="Review important actions." text="Your agents ask before making changes that need your permission." action={<span className="count-pill">{pendingApprovals} waiting</span>} />
      <section className="panel approval-directory">
        <div className="approval-directory-toolbar">
          <label className="approval-search"><Search size={15} /><input type="search" aria-label="Search approvals" value={approvalSearch} onChange={(event) => setApprovalSearch(event.target.value)} placeholder="Search action, tool or agent" />{approvalSearch && <button type="button" className="icon-button" aria-label="Clear approval search" onClick={() => setApprovalSearch('')}><X size={14} /></button>}</label>
          <div className="approval-filter-chips" role="group" aria-label="Filter approvals by status">
            {([{ value: 'pending', label: 'Pending' }, { value: 'approved', label: 'Approved' }, { value: 'rejected', label: 'Rejected' }, { value: 'all', label: 'All' }] as const).map((filter) => <button type="button" key={filter.value} className={'approval-filter-chip' + (approvalStatusFilter === filter.value ? ' active' : '')} aria-pressed={approvalStatusFilter === filter.value} onClick={() => setApprovalStatusFilter(filter.value)}>{filter.label}<span>{approvalStatusCounts[filter.value]}</span></button>)}
          </div>
          <small className="approval-results-meta">Showing {visibleApprovals.length} of {approvals.length} requests</small>
          {(approvalSearch || approvalStatusFilter !== 'pending') && <button type="button" className="button ghost small approval-clear" onClick={() => { setApprovalSearch(''); setApprovalStatusFilter('pending'); }}>Reset filters</button>}
        </div>
        {approvals.length ? visibleApprovals.length ? visibleApprovals.map((item) => <div className="approval-row approval-row-enhanced" key={item.id}>
          <div className="approval-symbol"><ShieldCheck size={18} /></div>
          <div className="grow"><strong>{item.action_summary}</strong><small>{agentName(item.agent_id)} · {dateLabel(item.created_at)}</small><small className="approval-tool-key">{pretty(item.tool_key)}</small></div>
          <StatusTag value={item.status} />
          {item.status === 'pending' && (role === 'owner' || role === 'admin') && <div className="approval-actions"><button className="button approve small" onClick={() => void decideApproval(item, 'approve')}><Check size={13} /> Approve</button><button className="button reject small" onClick={() => void decideApproval(item, 'reject')}>Reject</button></div>}
        </div>) : <div className="approval-filter-empty"><ShieldCheck size={22} /><strong>No matching approval requests</strong><span>Try another search or view a different status.</span><button type="button" className="button ghost small" onClick={() => { setApprovalSearch(''); setApprovalStatusFilter('all'); }}>View all requests</button></div> : <Empty icon={ShieldCheck} title="Approval queue is clear" text="Sensitive action requests will appear here for an owner or admin to review." />}
      </section>
    </>;

    if (page === 'usage') return <>
      <PageHeading eyebrow="YOUR PLAN" title="Plans, payments and usage." text="Choose the plan that fits your business and keep track of your AI activity." />
      <div className="metrics">
        {metric('AI agents', String(activeAgents), agents.length + ' in your business', Bot)}
        {metric('Customers', String(customers.length), 'Customer records', Users)}
        {metric('Current plan', statusLabel(subscription?.plan_code ?? 'starter'), statusLabel(subscription?.status ?? 'trial'), CreditCard)}
        {metric('Open tasks', String(tasks.filter((item) => !['completed','cancelled'].includes(item.status)).length), 'Follow-ups to complete', ListTodo)}
      </div>
      <section className="panel pricing-panel">
        <PanelTitle eyebrow="MONTHLY PLANS · USD" title="Choose your plan" action={<span className="provider-pill"><span className="provider-dot" /> Secure payment by Flutterwave</span>} />
        <div className="trial-offer-banner"><Sparkles size={17} /><div><strong>Start with a 7-day free trial and $1.50 in AI credits.</strong><small>Try your agent before choosing a paid subscription. The trial is limited to seven days and $1.50 in AI usage.</small></div></div>
        {promoAvailable && <div className="promo-banner"><Sparkles size={16} /><span><strong>Welcome offer: 20% off your first payment.</strong> Your normal monthly price starts from the next renewal.</span></div>}
        {billingPlans.length ? <div className="pricing-grid">{billingPlans.map((plan) => <article className={'pricing-card ' + (subscription?.status === 'active' && subscription?.plan_code === plan.plan_code ? 'current' : '')} key={plan.plan_code}>
          <div className="pricing-card-top"><h3>{plan.display_name}</h3>{subscription?.status === 'active' && subscription?.plan_code === plan.plan_code && <span className="current-plan-tag">Your plan</span>}</div>
          <div className="price-line"><strong>${Number(plan.amount).toFixed(2)}</strong><span>/ month</span></div>
          {plan.discountPercent > 0 && <div className="first-charge"><span className="old-price">${Number(plan.amount).toFixed(2)}</span><strong>${Number(plan.firstPaymentAmount).toFixed(2)} first payment</strong><small>20% welcome discount</small></div>}
          <p>Monthly billing. Cancel or change your plan from your account.</p>
          <button className="button primary wide" onClick={() => void startCheckout(plan.plan_code)} disabled={billingSaving || (role !== 'owner' && role !== 'admin') || !billingReady || (subscription?.status === 'active' && subscription?.plan_code === plan.plan_code)}>
            {checkoutPlan === plan.plan_code ? 'Opening secure checkout…' : subscription?.status === 'active' && subscription?.plan_code === plan.plan_code ? 'Current plan' : 'Choose ' + plan.display_name}
            <ArrowUpRight size={15} />
          </button>
        </article>)}</div> : (role === 'owner' || role === 'admin') ? <Empty icon={CreditCard} title="Plans are not available right now" text="Refresh this page in a moment. Your business data remains safe." action="Refresh plans" onClick={() => org && void loadBillingCatalog(org.id)} /> : <Notice kind="info">Your business owner or admin can view plan prices and manage payments here.</Notice>}
        {billingNotice && <Notice kind={billingNotice.toLowerCase().includes('confirmed') ? 'success' : 'info'}>{billingNotice}</Notice>}
        {!billingReady && (role === 'owner' || role === 'admin') && <Notice kind="info">Secure payments are being prepared. Please contact support if checkout remains unavailable.</Notice>}
        {(role !== 'owner' && role !== 'admin') && <small className="field-help">Your business owner or admin can change the plan.</small>}
        <p className="billing-security-note"><ShieldCheck size={14} /> Payments are handled securely by Flutterwave. Your card details are not stored in AgentFlow.</p>
      </section>
      {(role === 'owner' || role === 'admin') && <>
        <section className="panel">
          <PanelTitle eyebrow="USAGE THIS BILLING PERIOD" title="AI usage overview" action={<button className="button ghost small" onClick={() => org && void loadUsageSummary(org.id)} disabled={monthlyUsageLoading}><RefreshCw size={13} className={monthlyUsageLoading ? 'spin' : ''} /> Refresh</button>} />
          {monthlyUsageLoading ? <div className="quiet-state">Calculating this billing period’s usage…</div> : monthlyUsage ? <>
            <p className="connection-note">{monthlyUsage.billingPeriodStart ? `Billing period ${dateLabel(monthlyUsage.billingPeriodStart)} – ${dateLabel(monthlyUsage.billingPeriodEnd)}` : 'Current billing period'} · {pretty(monthlyUsage.planCode ?? subscription?.plan_code ?? 'starter')} plan</p>
            {monthlyUsage.subscriptionStatus === 'trial' && <div className="trial-credit-panel">
              <div className="trial-credit-head"><div><div className="eyebrow">7-DAY FREE TRIAL</div><strong>${Number(monthlyUsage.trialCreditRemainingUsd ?? Math.max(0, Number(monthlyUsage.trialCreditUsd ?? 1.5) - Number(monthlyUsage.estimatedCostUsd ?? 0))).toFixed(4)} remaining AI credit</strong><small>From your ${Number(monthlyUsage.trialCreditUsd ?? 1.5).toFixed(2)} trial allowance. AI requests stop when the credit limit or trial period ends.</small></div><div className="trial-credit-used"><strong>${Number(monthlyUsage.estimatedCostUsd ?? 0).toFixed(4)}</strong><small>estimated used</small></div></div>
              <div className="usage-progress"><span style={{ width: `${Math.min(100, Number(monthlyUsage.estimatedCostUsd ?? 0) / Math.max(0.01, Number(monthlyUsage.trialCreditUsd ?? 1.5)) * 100)}%` }} /></div>
              <small className="field-help">{monthlyUsage.trialExpiresAt ? `Trial ends ${dateLabel(monthlyUsage.trialExpiresAt)}.` : 'Your trial is limited to seven days.'} Unused trial credit does not convert to cash.</small>
            </div>}
            <div className="metrics usage-summary-metrics">
              {metric('AI requests', String(monthlyUsage.totalRequests ?? (monthlyUsage.requestCount + Number(monthlyUsage.failedRequests ?? 0))), 'Successful + failed attempts', MessageCircle)}
              {metric('Total tokens', Number(monthlyUsage.totalTokens).toLocaleString(), 'Input + output', Activity)}
              {metric('Input tokens', Number(monthlyUsage.inputTokens).toLocaleString(), 'Sent to AI providers', ArrowUpRight)}
              {metric('Output tokens', Number(monthlyUsage.outputTokens).toLocaleString(), 'Returned by AI providers', Sparkles)}
              {metric('Estimated AI cost', Number(monthlyUsage.knownCostEvents ?? 0) > 0 ? `$${Number(monthlyUsage.estimatedCostUsd ?? 0).toFixed(4)}` : '—', Number(monthlyUsage.knownCostEvents ?? 0) > 0 ? 'USD · supported models only' : 'No supported price data yet', CreditCard)}
            </div>
            <div className="usage-limit-grid">
              {[
                { key: 'requests', label: 'AI requests', used: Number(monthlyUsage.totalRequests ?? (monthlyUsage.requestCount + Number(monthlyUsage.failedRequests ?? 0))), limit: monthlyUsage.effectiveLimits?.maxMonthlyAiRequests, unit: 'requests' },
                { key: 'tokens', label: 'AI tokens', used: Number(monthlyUsage.totalTokens), limit: monthlyUsage.effectiveLimits?.maxMonthlyAiTokens, unit: 'tokens' },
                { key: 'spend', label: monthlyUsage.subscriptionStatus === 'trial' ? 'Trial AI credit' : 'Estimated spending', used: Number(monthlyUsage.estimatedCostUsd ?? 0), limit: monthlyUsage.subscriptionStatus === 'trial' ? Number(monthlyUsage.trialCreditUsd ?? 1.5) : monthlyUsage.effectiveLimits?.maxMonthlyEstimatedSpendUsd, unit: 'USD' }
              ].map((cap) => {
                const limit = cap.limit == null ? null : Number(cap.limit);
                const percent = limit && limit > 0 ? Math.min(100, cap.used / limit * 100) : 0;
                const shownUsed = cap.key === 'spend' ? `$${cap.used.toFixed(4)}` : cap.used.toLocaleString();
                const shownLimit = limit == null ? 'Unlimited' : cap.key === 'spend' ? `$${limit.toFixed(2)}` : limit.toLocaleString();
                return <div className="usage-limit-card" key={cap.key}>
                  <div className="usage-limit-head"><span>{cap.label}</span><strong>{limit == null ? 'No limit set' : `${percent.toFixed(0)}% used`}</strong></div>
                  <div className="usage-limit-value"><strong>{shownUsed}</strong><small>of {shownLimit}</small></div>
                  {limit != null && <div className="usage-progress"><span style={{ width: `${percent}%` }} /></div>}
                </div>;
              })}
            </div>
            <div className="usage-provider-breakdown">
              <div className="usage-provider-heading">
                <div><strong>Usage by provider</strong><small>Provider-level activity and available cost estimates</small></div>
                <span>{Object.keys(monthlyUsage.byProvider ?? {}).length} providers</span>
              </div>
              {Object.entries(monthlyUsage.byProvider ?? {}).length ? (
                <div className="usage-provider-list">
                  {(Object.entries(monthlyUsage.byProvider ?? {}) as [string, UsageSummary['byProvider'][string]][]).map(([provider, item]) => (
                    <article className="usage-provider-card" key={provider}>
                      <div className="usage-provider-card-head"><strong>{pretty(provider)}</strong><span>{Number(item.knownCostEvents ?? 0).toLocaleString()} priced events</span></div>
                      <div className="usage-provider-stats">
                        <div><small>Successful</small><strong>{Number(item.requests ?? 0).toLocaleString()}</strong></div>
                        <div><small>Failed</small><strong>{Number(item.failedRequests ?? 0).toLocaleString()}</strong></div>
                        <div><small>Tokens</small><strong>{Number(item.tokens ?? 0).toLocaleString()}</strong></div>
                        <div><small>Estimated cost</small><strong>{Number(item.knownCostEvents ?? 0) > 0 && typeof item.estimatedCostUsd === 'number' ? `$${item.estimatedCostUsd.toFixed(4)} estimated` : 'Cost estimate unavailable'}</strong></div>
                      </div>
                    </article>
                  ))}
                </div>
              ) : <div className="usage-provider-empty">No provider usage has been recorded for this billing period.</div>}
            </div>
            {monthlyUsage.truncated && <Notice kind="info">This is a partial billing-period total. Contact support for a complete export.</Notice>}
            <p className="connection-note">{Number(monthlyUsage.failedRequests ?? 0)} failed attempts in this period. {monthlyUsage.costDisclaimer ?? 'Cost figures are estimates, not provider invoices.'}</p>
          </> : <Notice kind="info">Monthly usage is not available at the moment. Refresh to try again.</Notice>}
        </section>

        {monthlyUsage && <>
          <section className="panel usage-policy-summary">
            <PanelTitle
              eyebrow="BUSINESS CONTROLS"
              title="Monthly budget and spending alerts"
              action={<button ref={usagePolicyTriggerRef} type="button" className="button primary small" onClick={() => { setUsagePolicyNotice(''); setUsagePolicyOpen(true); }} aria-haspopup="dialog" aria-expanded={usagePolicyOpen}><Settings size={14} /> Manage budget</button>}
            />
            <p className="muted usage-policy-intro">Set optional limits for this business, choose when to receive warnings, and decide whether new AI requests should stop when a limit is reached. Blank values inherit the plan allowance.</p>
            <Notice kind="info">Current mode: {monthlyUsage.effectiveLimits?.enforcementMode === 'block' ? 'Hard limits are enabled.' : monthlyUsage.effectiveLimits?.enforcementMode === 'warn' ? 'Warnings only; AI requests continue.' : 'No hard limits are active.'} Cost controls use an estimate where supported, not the provider’s live invoice.</Notice>
            {usagePolicyNotice && !usagePolicyOpen && <Notice kind={usagePolicyNotice.toLowerCase().includes('saved') ? 'success' : 'error'}>{usagePolicyNotice}</Notice>}
          </section>
          {usagePolicyOpen && (role === 'owner' || role === 'admin') && <div className="modal-backdrop usage-policy-backdrop" onClick={(event) => { if (event.target === event.currentTarget && !usagePolicySavingRef.current) setUsagePolicyOpen(false); }}>
            <section ref={usagePolicyDialogRef} className="modal-card usage-policy-dialog" role="dialog" aria-modal="true" aria-labelledby="usage-policy-title" aria-describedby="usage-policy-description" tabIndex={-1}>
              <div className="modal-heading">
                <div>
                  <div className="eyebrow">BUSINESS CONTROLS</div>
                  <h2 id="usage-policy-title">Manage monthly AI budget</h2>
                  <p id="usage-policy-description" className="muted">Choose the limits and alerts for this business. Plan-level limits remain the maximum allowed.</p>
                </div>
                <button type="button" className="icon-button" aria-label="Close monthly AI budget dialog" disabled={usagePolicySaving} onClick={() => setUsagePolicyOpen(false)}><X size={17} /></button>
              </div>
              <p className="muted usage-policy-intro">Set lower limits for this business, choose when you want warnings, or opt into blocking new AI requests when a limit is reached. Blank values inherit the plan allowance. You cannot raise limits above your plan.</p>
              <form className="usage-policy-form" onSubmit={saveUsagePolicy}>
                <label>Monthly AI request allowance <span className="optional-label">Optional</span><input type="number" min="1" step="1" value={usagePolicyDraft.maxMonthlyAiRequests} onChange={(event) => setUsagePolicyDraft({ ...usagePolicyDraft, maxMonthlyAiRequests: event.target.value })} placeholder={monthlyUsage.planAllowance?.max_monthly_ai_requests == null ? 'Unlimited by plan' : String(monthlyUsage.planAllowance.max_monthly_ai_requests)} /><small className="field-help">Counts successful and failed AI requests.</small></label>
                <label>Monthly AI token allowance <span className="optional-label">Optional</span><input type="number" min="1" step="1" value={usagePolicyDraft.maxMonthlyAiTokens} onChange={(event) => setUsagePolicyDraft({ ...usagePolicyDraft, maxMonthlyAiTokens: event.target.value })} placeholder={monthlyUsage.planAllowance?.max_monthly_ai_tokens == null ? 'Unlimited by plan' : String(monthlyUsage.planAllowance.max_monthly_ai_tokens)} /><small className="field-help">Input and output tokens combined.</small></label>
                <label>Monthly estimated spending budget (USD) <span className="optional-label">Optional</span><input type="number" min="0.01" step="0.01" value={usagePolicyDraft.maxMonthlyEstimatedSpendUsd} onChange={(event) => setUsagePolicyDraft({ ...usagePolicyDraft, maxMonthlyEstimatedSpendUsd: event.target.value })} placeholder={monthlyUsage.planAllowance?.max_monthly_estimated_spend_usd == null ? 'No spending cap' : String(monthlyUsage.planAllowance.max_monthly_estimated_spend_usd)} /><small className="field-help">Only verified model prices count toward this estimate. Unknown model prices cannot be safely hard-blocked.</small></label>
                <label>Send alerts at (%)<input value={usagePolicyDraft.warningThresholds} onChange={(event) => setUsagePolicyDraft({ ...usagePolicyDraft, warningThresholds: event.target.value })} placeholder="50,80,90,100" /><small className="field-help">Comma-separated percentages, such as 50,80,90,100.</small></label>
                <label>When a limit is reached<select value={usagePolicyDraft.enforcementMode} onChange={(event) => setUsagePolicyDraft({ ...usagePolicyDraft, enforcementMode: event.target.value as UsageAllowanceDraft['enforcementMode'] })}><option value="off">No blocking — alert toggle controls warnings</option><option value="warn">Warn when a limit is reached; keep agents running</option><option value="block">Block new requests before provider calls</option></select></label>
                <label className="usage-alert-toggle"><input type="checkbox" checked={usagePolicyAlertsEnabled} onChange={(event) => setUsagePolicyAlertsEnabled(event.target.checked)} /> Enable in-app usage alerts</label>
                <div className="form-actions">
                  <button type="button" className="button ghost" disabled={usagePolicySaving} onClick={() => setUsagePolicyOpen(false)}>Cancel</button>
                  <button className="button primary" disabled={usagePolicySaving}>{usagePolicySaving ? 'Saving budget…' : 'Save budget and alerts'}</button>
                </div>
              </form>
              {usagePolicyNotice && <Notice kind={usagePolicyNotice.toLowerCase().includes('saved') ? 'success' : 'error'}>{usagePolicyNotice}</Notice>}
              <Notice kind="info">Cost controls use estimated supported-model prices, not a live provider invoice. Blank values inherit your plan’s allowance.</Notice>
            </section>
          </div>}
        </>}

        {monthlyUsage?.alerts?.length ? <section className="panel">
          <PanelTitle eyebrow="USAGE NOTICES" title="Spending and allowance alerts" action={<span className="count-pill">{monthlyUsage.alerts.filter((alert) => !alert.acknowledged_at).length} unread</span>} />
          {monthlyUsage.alerts.map((alert) => <div className="usage-alert-row" key={alert.id}>
            <div className="usage-alert-icon"><AlertCircle size={16} /></div>
            <div className="grow"><strong>{alert.message}</strong><small>{pretty(alert.metric)} · {alert.threshold_percent}% · {dateLabel(alert.created_at)}</small></div>
            {alert.acknowledged_at ? <StatusTag value="completed" /> : <button className="button ghost small" onClick={() => void acknowledgeUsageAlert(alert)}>Dismiss</button>}
          </div>)}
        </section> : null}

        {monthlyUsage?.isPlatformAdmin && <section className="panel platform-finance-panel">
          <PanelTitle eyebrow="PLATFORM FINANCES" title="Subscription revenue and cost overview" action={<button className="button ghost small" onClick={() => void loadPlatformProfitReport()} disabled={platformProfitLoading}><RefreshCw size={13} className={platformProfitLoading ? 'spin' : ''} /> Refresh finances</button>} />
          {platformProfitLoading ? <div className="quiet-state">Loading verified payment and usage totals…</div>
            : platformProfitError ? <Notice kind="info">{platformProfitError}</Notice>
            : platformProfitReport ? <>
              <p className="connection-note">Reporting period {dateLabel(platformProfitReport.periodStart)} – {dateLabel(platformProfitReport.periodEnd)}. Values below are sourced from confirmed payments and recorded AI usage.</p>
              <div className="platform-finance-stats">
                <div className="platform-finance-stat"><span>Confirmed USD receipts</span><strong>${Number(platformProfitReport.grossUsdReceipts ?? 0).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})}</strong><small>{Number(platformProfitReport.confirmedPaymentCount ?? 0).toLocaleString()} successful payments</small></div>
                <div className="platform-finance-stat"><span>Estimated AI provider cost</span><strong>${Number(platformProfitReport.estimatedAiProviderCostUsd ?? 0).toFixed(4)}</strong><small>{Number(platformProfitReport.aiCalls ?? 0).toLocaleString()} recorded AI calls</small></div>
                <div className="platform-finance-stat"><span>Contribution before other costs</span><strong>${Number(platformProfitReport.usdContributionBeforeProcessorFeesHostingAndTaxes ?? 0).toFixed(2)}</strong><small>USD receipts less estimated AI cost only</small></div>
                <div className="platform-finance-stat"><span>Trial credits issued</span><strong>${Number(platformProfitReport.trialCreditValueUsd ?? 0).toFixed(2)}</strong><small>{Number(platformProfitReport.trialCreditsIssued ?? 0).toLocaleString()} trial grants · tracked separately</small></div>
              </div>
              {platformProfitReport.grossReceiptsByCurrency?.length ? <div className="platform-finance-block">
                <h4>Confirmed receipts by currency</h4>
                <div className="platform-finance-table-wrap"><table className="platform-finance-table"><thead><tr><th>Currency</th><th>Payments</th><th>Gross receipts</th></tr></thead><tbody>
                  {platformProfitReport.grossReceiptsByCurrency.map((item) => <tr key={item.currency}><td>{item.currency}</td><td>{Number(item.paymentCount).toLocaleString()}</td><td>{Number(item.grossAmount).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})}</td></tr>)}
                </tbody></table></div>
              </div> : null}
              {platformProfitReport.unitEconomicsByPlan?.length ? <div className="platform-finance-block">
                <h4>Plan-level unit economics (USD)</h4>
                <div className="platform-finance-table-wrap"><table className="platform-finance-table"><thead><tr><th>Plan</th><th>Monthly price</th><th>AI cap</th><th>Contribution before fees</th><th>Local-card scenario</th><th>International-card scenario</th></tr></thead><tbody>
                  {platformProfitReport.unitEconomicsByPlan.map((item) => <tr key={item.planCode}><td>{pretty(item.planCode)}</td><td>${Number(item.monthlyPriceUsd).toFixed(2)}</td><td>${Number(item.aiCostCapUsd).toFixed(2)}</td><td>${Number(item.regularContributionBeforePaymentFeesUsd).toFixed(2)}</td><td>${Number(item.regularContributionIfMerchantAbsorbsLocalCardFeeUsd).toFixed(2)}</td><td>${Number(item.regularContributionIfMerchantAbsorbsInternationalCardFeeUsd).toFixed(2)}</td></tr>)}
                </tbody></table></div>
              </div> : null}
              {platformProfitReport.providerCosts?.length ? <div className="platform-finance-block">
                <h4>AI cost by provider and model</h4>
                <div className="platform-finance-table-wrap"><table className="platform-finance-table"><thead><tr><th>Provider / model</th><th>Calls</th><th>Tokens</th><th>Estimated cost</th><th>Unpriced calls</th></tr></thead><tbody>
                  {platformProfitReport.providerCosts.map((item) => <tr key={item.provider + ':' + item.model}><td>{pretty(item.provider)} · {item.model}</td><td>{Number(item.successfulCalls).toLocaleString()}</td><td>{Number(item.totalTokens).toLocaleString()}</td><td>${Number(item.estimatedCostUsd).toFixed(4)}</td><td>{Number(item.unknownPriceCalls).toLocaleString()}</td></tr>)}
                </tbody></table></div>
              </div> : null}
              {platformProfitReport.activeSubscriptionsByPlan?.length ? <div className="platform-finance-block">
                <h4>Active subscriptions</h4>
                <div className="platform-finance-table-wrap"><table className="platform-finance-table"><thead><tr><th>Plan</th><th>Currency</th><th>Active</th></tr></thead><tbody>
                  {platformProfitReport.activeSubscriptionsByPlan.map((item, index) => <tr key={item.planCode + ':' + item.currency + ':' + index}><td>{pretty(item.planCode)}</td><td>{item.currency}</td><td>{Number(item.activeSubscriptions).toLocaleString()}</td></tr>)}
                </tbody></table></div>
              </div> : null}
              {Number(platformProfitReport.aiCallsWithoutKnownPrice ?? 0) > 0 && <Notice kind="info">{Number(platformProfitReport.aiCallsWithoutKnownPrice).toLocaleString()} AI calls have no known provider price and are not included in the estimated AI cost total.</Notice>}
              <Notice kind="info">This is not net profit. {platformProfitReport.contributionNote} Trial-credit value is reported separately and is not deducted from this contribution figure. Processor fees in the plan table are illustrative scenarios, not settled fee records. The combined 30% cost ceiling is not yet enforced.</Notice>
            </> : <Notice kind="info">No platform finance data is available for this period.</Notice>}
        </section>}

        {monthlyUsage?.isPlatformAdmin && <section className="panel plan-allowance-panel">
          <PanelTitle eyebrow="PLATFORM ADMINISTRATION" title="Default allowances by plan" />
          <Notice kind="info">These are the active plan-wide defaults loaded from the backend. Each organisation inherits the published request, token and estimated AI-spending limits; its own policy may lower, but cannot raise, those limits. Actual provider invoices may differ from the model-price estimates.</Notice>
          <div className="plan-allowance-grid">{(monthlyUsage.planAllowances ?? []).map((plan) => (
            <article className="plan-allowance-card plan-allowance-summary-card" key={plan.plan_code}>
              <div className="plan-allowance-title"><strong>{pretty(plan.plan_code)}</strong><StatusTag value={plan.enforcement_mode} /></div>
              <div className="plan-allowance-facts">
                <div><span>Monthly requests</span><strong>{plan.max_monthly_ai_requests == null ? 'No cap' : Number(plan.max_monthly_ai_requests).toLocaleString()}</strong></div>
                <div><span>Monthly tokens</span><strong>{plan.max_monthly_ai_tokens == null ? 'No cap' : Number(plan.max_monthly_ai_tokens).toLocaleString()}</strong></div>
                <div><span>Estimated AI spend</span><strong>{plan.max_monthly_estimated_spend_usd == null ? 'No cap' : '$' + Number(plan.max_monthly_estimated_spend_usd).toFixed(2)}</strong></div>
                <div><span>Warning thresholds</span><strong>{(plan.warning_thresholds ?? []).join(', ') || 'Not set'}%</strong></div>
              </div>
              <button type="button" className="button ghost wide" onClick={() => { setPlanAllowanceNotice(''); setPlanAllowanceOpen(plan.plan_code); }} aria-haspopup="dialog" aria-expanded={planAllowanceOpen === plan.plan_code}>
                <Settings size={14} /> Edit {pretty(plan.plan_code)} defaults
              </button>
            </article>
          ))}</div>
          {planAllowanceNotice && !planAllowanceOpen && <Notice kind={planAllowanceNotice.toLowerCase().includes('saved') ? 'success' : 'error'}>{planAllowanceNotice}</Notice>}
          {monthlyUsage.planAllowances?.filter((plan) => plan.plan_code === planAllowanceOpen).map((plan) => {
            const draft = planAllowanceDrafts[plan.plan_code] ?? { maxMonthlyAiRequests: '', maxMonthlyAiTokens: '', maxMonthlyEstimatedSpendUsd: '', warningThresholds: '50,80,90,100', enforcementMode: 'off' as const };
            return <div key={plan.plan_code} className="modal-backdrop plan-allowance-backdrop" onClick={(event) => { if (event.target === event.currentTarget && !planAllowanceSavingRef.current) setPlanAllowanceOpen(''); }}>
              <section ref={planAllowanceDialogRef} className="modal-card plan-allowance-dialog" role="dialog" aria-modal="true" aria-labelledby="plan-allowance-title" aria-describedby="plan-allowance-description" tabIndex={-1}>
                <div className="modal-heading">
                  <div><div className="eyebrow">PLAN DEFAULTS</div><h2 id="plan-allowance-title">Edit {pretty(plan.plan_code)} allowances</h2><p id="plan-allowance-description" className="muted">Set the maximum AI activity and estimated spending for every organisation on this plan.</p></div>
                  <button type="button" className="icon-button" aria-label="Close plan allowance editor" disabled={planAllowanceSaving === plan.plan_code} onClick={() => setPlanAllowanceOpen('')}><X size={17} /></button>
                </div>
                <form className="plan-allowance-form" onSubmit={(event) => { event.preventDefault(); void savePlanAllowance(plan.plan_code); }}>
                  <label>Monthly AI requests<input type="number" min="1" step="1" value={draft.maxMonthlyAiRequests} onChange={(event) => setPlanAllowanceDrafts({ ...planAllowanceDrafts, [plan.plan_code]: { ...draft, maxMonthlyAiRequests: event.target.value } })} placeholder="No request cap" /><small className="field-help">Successful and failed requests count toward this allowance.</small></label>
                  <label>Monthly AI tokens<input type="number" min="1" step="1" value={draft.maxMonthlyAiTokens} onChange={(event) => setPlanAllowanceDrafts({ ...planAllowanceDrafts, [plan.plan_code]: { ...draft, maxMonthlyAiTokens: event.target.value } })} placeholder="No token cap" /><small className="field-help">Input and output tokens combined.</small></label>
                  <label>Monthly estimated AI spending (USD)<input type="number" min="0.01" step="0.01" value={draft.maxMonthlyEstimatedSpendUsd} onChange={(event) => setPlanAllowanceDrafts({ ...planAllowanceDrafts, [plan.plan_code]: { ...draft, maxMonthlyEstimatedSpendUsd: event.target.value } })} placeholder="No spend cap" /><small className="field-help">Uses supported model-price estimates, not provider invoices.</small></label>
                  <label>Warning thresholds (%)<input value={draft.warningThresholds} onChange={(event) => setPlanAllowanceDrafts({ ...planAllowanceDrafts, [plan.plan_code]: { ...draft, warningThresholds: event.target.value } })} placeholder="50,80,90,100" /><small className="field-help">Enter one to five comma-separated warning percentages.</small></label>
                  <label>Enforcement<select value={draft.enforcementMode} onChange={(event) => setPlanAllowanceDrafts({ ...planAllowanceDrafts, [plan.plan_code]: { ...draft, enforcementMode: event.target.value as UsageAllowanceDraft['enforcementMode'] } })}><option value="off">Off</option><option value="warn">Warn only</option><option value="block">Block at limit</option></select></label>
                  {planAllowanceNotice && planAllowanceOpen === plan.plan_code && <Notice kind="error">{planAllowanceNotice}</Notice>}
                  <div className="form-actions">
                    <button type="button" className="button ghost" disabled={planAllowanceSaving === plan.plan_code} onClick={() => setPlanAllowanceOpen('')}>Cancel</button>
                    <button className="button primary" disabled={planAllowanceSaving === plan.plan_code}>{planAllowanceSaving === plan.plan_code ? 'Saving allowances…' : 'Save plan defaults'}</button>
                  </div>
                </form>
              </section>
            </div>;
          })}
        </section>}
      </>}
      <section className="panel"><PanelTitle eyebrow="RECENT ACTIVITY" title="AI usage" action={<span className="count-pill">{usage.length}</span>} />{usage.length ? usage.map((item) => <div className="usage-row" key={item.id}><div className="usage-symbol"><Activity size={16} /></div><div className="grow"><strong>{pretty(item.event_type)}</strong><small>{Number(item.quantity).toLocaleString()} {item.unit} · {dateLabel(item.created_at)}</small></div><small className="muted">Saved</small></div>) : <Empty icon={Activity} title="No activity yet" text="Your agent activity will appear here as your team starts using it." />}</section>
    </>;

    return <><PageHeading eyebrow="BUSINESS SETTINGS" title="Manage your business account." text="Update your business details and see which services are ready to use." /><div className="two-column"><section className="panel"><PanelTitle eyebrow="BUSINESS PROFILE" title={org.name} /><Detail label="Business name" value={org.name} /><Detail label="Business ID" value={org.slug} /><Detail label="Your role" value={pretty(role)} /><Detail label="Signed in as" value={session.user.email ?? ''} /><Detail label="Plan" value={pretty(subscription?.plan_code ?? 'starter') + ' · ' + statusLabel(subscription?.status ?? 'trial')} /></section><section className="panel"><PanelTitle eyebrow="YOUR CONNECTIONS" title="Services" /><Integration title="Goke AI AgentFlow" detail="Agent service" ready={health?.status === 'ok'} /><Integration title="OpenAI" detail="AI service" ready={!!health?.providers?.openai} providerStatus={health?.providerStatus?.openai} checking={healthLoading} /><Integration title="Anthropic" detail="AI service" ready={!!health?.providers?.anthropic} providerStatus={health?.providerStatus?.anthropic} checking={healthLoading} /><Integration title="Google AI" detail="AI service" ready={!!health?.providers?.google} providerStatus={health?.providerStatus?.google} checking={healthLoading} /><Integration title="Flutterwave" detail="Secure payments" ready={billingReady} /><button className="button ghost small full-width" disabled={healthLoading} onClick={() => { void loadHealth(); if (org && (role === 'owner' || role === 'admin')) void loadBillingCatalog(org.id); }}><RefreshCw size={14} className={healthLoading ? 'spin' : ''} /> {healthLoading ? 'Checking services…' : 'Refresh connection status'}</button><p className="connection-note">{health?.checkedAt ? `Last checked ${new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(health.checkedAt))}` : 'Connection checks run automatically when you open the app.'} Status checks do not use AI chat credits.</p></section></div>{(role === 'owner' || role === 'admin') && <section className="panel developer-panel"><PanelTitle eyebrow="DEVELOPER AREA" title="Technical checks" /><p className="muted">These details are for the business owner or administrator.</p><Detail label="Agent service" value={health?.status === 'ok' ? 'Operational' : 'Needs your attention'} /><Detail label="Protected data access" value={health?.databaseAdminConfigured ? 'Configured' : 'Check setup'} /><Detail label="Flutterwave payment key" value={billingReady ? 'Configured' : 'Not configured'} /><Detail label="Current build" value="Production web app" /></section>}<section className="panel account-panel"><div><div className="eyebrow">ACCOUNT SAFETY</div><h3>Your account is protected</h3><p className="muted">Your business information is kept separate and access is limited by each team member’s role.</p></div><button className="button danger-outline" onClick={() => void signOut()}><LogOut size={15} /> Sign out</button></section></>;
  }

  return <div className="app-shell">
    <a className="skip-link" href="#page-content">Skip to content</a>
    <aside ref={mobileSidebarRef} id="agentflow-navigation" role={mobileMenu ? 'dialog' : undefined} aria-modal={mobileMenu ? true : undefined} aria-label="Main navigation" className={'sidebar ' + (mobileMenu ? 'mobile-open' : '')}><Brand /><button type="button" className="mobile-drawer-close" aria-label="Close navigation menu" onClick={() => setMobileMenu(false)}><X size={18} /></button><div className="business-switch"><div className="business-avatar">{initials(org.name)}</div><div className="business-copy"><strong>{org.name}</strong><small>{pretty(role)} · Business</small></div><ChevronDown size={14} /></div><div className="nav-caption">YOUR BUSINESS</div><nav className="side-nav">{navigation.filter((item) => item.id !== 'community' || role === 'owner' || role === 'admin').map((item) => <button className={'nav-item ' + (page === item.id ? 'active' : '')} key={item.id} onClick={() => { setPage(item.id); setMobileMenu(false); }}><item.icon size={17} /><span>{item.label}</span>{item.id === 'approvals' && pendingApprovals > 0 && <b>{pendingApprovals}</b>}</button>)}</nav><div className="sidebar-bottom"><div className="plan-card"><Sparkles size={16} /><div><strong>{pretty(subscription?.plan_code ?? 'starter')} plan</strong><small>{statusLabel(subscription?.status ?? 'trial')}</small></div><ArrowUpRight size={14} /></div><div className="profile-row"><div className="profile-avatar">{initials(session.user.email ?? 'User')}</div><div className="profile-copy"><strong>{session.user.email}</strong><small>Business account</small></div><button className="icon-button inverse" onClick={() => void signOut()}><LogOut size={15} /></button></div></div></aside>
    {mobileMenu && <button className="mobile-scrim" type="button" tabIndex={-1} aria-label="Close navigation menu" onClick={() => setMobileMenu(false)} />}
    <main className="main-area"><header className="topbar"><div className="topbar-left"><button ref={mobileMenuTriggerRef} className="mobile-menu" aria-label="Open navigation menu" aria-haspopup="dialog" aria-controls="agentflow-navigation" aria-expanded={mobileMenu} onClick={() => setMobileMenu(true)}><Menu size={19} /></button><div className="breadcrumb">Business <span>/</span> {pageTitle[page]}</div></div><div className="topbar-right"><span className="live-indicator"><i className={'status-dot ' + (health?.status === 'ok' ? 'online' : '')} />{health?.status === 'ok' ? 'AgentFlow ready' : 'AgentFlow checking'}</span><button className="icon-button" onClick={() => void loadBusinessAccount()} title="Refresh business account"><RefreshCw size={16} /></button><div className="topbar-avatar">{initials(session.user.email ?? 'User')}</div></div></header><div id="page-content" className="page-content">{error && <div className="notice error global-error"><AlertCircle size={16} /><span>{error}</span><button className="notice-close" onClick={() => setError('')}><X size={14} /></button></div>}{renderPage()}</div></main>

    {agentModal && <div className="modal-backdrop agent-form-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setAgentModal(false); }}><section className="modal-card agent-form-dialog" role="dialog" aria-modal="true" aria-labelledby="agent-form-title"><div className="modal-heading agent-form-heading"><div><div className="eyebrow">{editingAgent ? 'AGENT SETTINGS' : 'NEW AGENT'}</div><h2 id="agent-form-title">{editingAgent ? 'Edit your agent' : 'Create an agent'}</h2><p className="agent-form-intro">Configure its role, AI model, permissions and skills. You can change these settings later.</p></div><button type="button" className="icon-button" aria-label="Close agent form" onClick={() => !busy && setAgentModal(false)} disabled={busy}><X size={17} /></button></div><form className="form-stack" onSubmit={saveAgent}><label>Agent name<input value={agentDraft.name} onChange={(e) => setAgentDraft({ ...agentDraft, name: e.target.value })} placeholder="e.g. Customer Support" minLength={2} required /></label><label>Description<input value={agentDraft.description} onChange={(e) => setAgentDraft({ ...agentDraft, description: e.target.value })} placeholder="What should this agent own?" /></label><div className="form-grid"><label>What should this agent help with?<select value={agentDraft.agent_type} onChange={(e) => setAgentDraft({ ...agentDraft, agent_type: e.target.value })}><option value="customer_support">Customer support</option><option value="sales">Sales</option><option value="operations">Operations</option><option value="custom">Custom</option></select></label><label>Launch status<select value={agentDraft.status} onChange={(e) => setAgentDraft({ ...agentDraft, status: e.target.value })}><option value="draft">Draft</option><option value="active">Active</option><option value="paused">Paused</option></select></label></div><div className="form-grid"><label>AI service<select value={agentDraft.model_provider} onChange={(e) => { const provider = e.target.value as ProviderKey; const available = (health?.providerStatus?.[provider]?.models ?? []).filter((model) => provider !== 'google' || !/^gemini-2\.5-/i.test(model)); const preferred = provider === 'openai' ? available.find((model) => /gpt-5\.4-mini|mini/i.test(model)) : provider === 'anthropic' ? available.find((model) => /haiku/i.test(model)) : available.find((model) => model === 'gemini-3.5-flash-lite') ?? available.find((model) => /flash/i.test(model)); const suggested = preferred ?? available[0] ?? defaultModelForProvider(provider); setAgentDraft({ ...agentDraft, model_provider: provider, model_name: available.includes(agentDraft.model_name) ? agentDraft.model_name : suggested }); }}><option value="google">Google Gemini · Starter</option>{allowedModelProvidersForPlan(subscription?.plan_code).includes('openai') ? <option value="openai">OpenAI ChatGPT · Growth</option> : <option value="openai" disabled>OpenAI ChatGPT · Upgrade to Growth</option>}{allowedModelProvidersForPlan(subscription?.plan_code).includes('anthropic') ? <option value="anthropic">Anthropic Claude · Business</option> : <option value="anthropic" disabled>Anthropic Claude · Upgrade to Business</option>}</select><small className="field-help">Your plan controls which primary AI services you can assign. Existing agents keep their current provider until you upgrade or change them.</small></label><label>AI model{(() => { const available = (health?.providerStatus?.[agentDraft.model_provider as ProviderKey]?.models ?? []).filter((model) => agentDraft.model_provider !== 'google' || !/^gemini-2\.5-/i.test(model)); const options = agentDraft.model_name && !available.includes(agentDraft.model_name) ? [agentDraft.model_name, ...available] : available; return options.length ? <select value={agentDraft.model_name} onChange={(e) => setAgentDraft({ ...agentDraft, model_name: e.target.value })} required>{options.map((model) => <option key={model} value={model}>{model}{model === agentDraft.model_name && !available.includes(model) ? ' · Current model' : ''}</option>)}</select> : <input value={agentDraft.model_name} onChange={(e) => setAgentDraft({ ...agentDraft, model_name: e.target.value })} required />; })()}<small className="field-help">{health?.providerStatus?.[agentDraft.model_provider as ProviderKey]?.state === 'connected' ? 'Choose from models returned by this provider. If none are listed, enter a model ID manually.' : 'Connect this provider to load its available models. You can still enter a model ID manually.'}</small></label></div><label>How much can this agent do?<select value={agentDraft.autonomy_level} onChange={(e) => setAgentDraft({ ...agentDraft, autonomy_level: e.target.value })}><option value="guarded">Guarded — ask before most actions</option><option value="balanced">Balanced — approval for sensitive actions</option><option value="high">High — broader autonomy within tool permissions</option></select></label><label>Instructions for this agent<textarea rows={5} value={agentDraft.system_prompt} onChange={(e) => setAgentDraft({ ...agentDraft, system_prompt: e.target.value })} required /></label><label>Welcome message<input value={agentDraft.welcome_message} onChange={(e) => setAgentDraft({ ...agentDraft, welcome_message: e.target.value })} /></label><div className="agent-controls-panel"><div><div className="eyebrow">CONVERSATION MEMORY</div><strong>Remember recent conversation context</strong><p className="muted">When enabled, the agent can refer to recent messages in this same conversation. It cannot use memory to bypass permissions.</p></div><label className="switch-row"><span>Use conversation memory</span><input type="checkbox" checked={memoryEnabled} onChange={(e) => setMemoryEnabled(e.target.checked)} /></label>{memoryEnabled && <label>Recent messages to remember<select value={memoryTurns} onChange={(e) => setMemoryTurns(e.target.value)}><option value="6">6 messages</option><option value="12">12 messages</option><option value="20">20 messages</option></select></label>}</div><div className="agent-controls-panel"><div><div className="eyebrow">INTERNET ACCESS</div><strong>Control web search for this agent</strong><p className="muted">Choose when this agent may search public websites. Grounded searches count toward the organisation’s AI usage allowance and hard spending cap. This permission does not grant business-action access.</p></div><label>Web browsing permission<select value={webBrowsingMode} onChange={(e) => setWebBrowsingMode(e.target.value as 'off' | 'when_requested' | 'automatic')}><option value="off">Off — never search</option><option value="when_requested">When asked — search only on explicit request</option><option value="automatic">Automatic — search for current information</option></select><small className="field-help">Works with any AI provider included in your plan. Uses free public search sources, with source links when available. Public sources may occasionally throttle requests. Existing customer, task and approval permissions stay separate.</small></label></div><div className="agent-controls-panel"><div><div className="eyebrow">AGENT SKILLS</div><strong>Choose the skills this agent should use</strong><p className="muted">Skills guide how the agent reads knowledge, plans work and researches the web. They do not grant permission to change business records. Website reviews use public information here; authenticated browser checks need a connected browser MCP tool.</p></div>
          <label className="tool-toggle-row"><span><strong>Read documents and business knowledge</strong><small>Summarise relevant FAQs, saved documents and policies; identify source titles.</small></span><input type="checkbox" checked={agentSkillFlags.document_reading} onChange={(e) => setAgentSkillFlags({ ...agentSkillFlags, document_reading: e.target.checked })} /></label>
          <label className="tool-toggle-row"><span><strong>Planning and task breakdown</strong><small>Turn goals into steps, dependencies, risks and checkpoints. Planning alone does not execute actions.</small></span><input type="checkbox" checked={agentSkillFlags.business_planning} onChange={(e) => setAgentSkillFlags({ ...agentSkillFlags, business_planning: e.target.checked })} /></label>
          <label className="tool-toggle-row"><span><strong>Web research</strong><small>Use public search sources when internet access is enabled above.</small></span><input type="checkbox" checked={agentSkillFlags.web_research} onChange={(e) => setAgentSkillFlags({ ...agentSkillFlags, web_research: e.target.checked })} /></label>
          <label className="tool-toggle-row"><span><strong>Website review</strong><small>Review public pages for content, SEO, accessibility and navigation. Private browser testing requires a browser MCP connection.</small></span><input type="checkbox" checked={agentSkillFlags.website_review} onChange={(e) => setAgentSkillFlags({ ...agentSkillFlags, website_review: e.target.checked })} /></label>
        </div>
        <div className="agent-controls-panel"><div><div className="eyebrow">AGENT TOOLS</div><strong>Choose what this agent is allowed to do</strong><p className="muted">Customer records and follow-up tasks always require a business owner or admin to approve each action.</p></div><label className="tool-toggle-row"><span><strong>Search customers</strong><small>Read-only lookup by name or email</small></span><input type="checkbox" checked={agentToolFlags.search_customers} onChange={(e) => setAgentToolFlags({ ...agentToolFlags, search_customers: e.target.checked })} /></label><label className="tool-toggle-row"><span><strong>Create customer records</strong><small>Approval required before a record is added · Business only</small></span><input type="checkbox" checked={agentToolFlags.create_customer} disabled={subscription?.plan_code !== 'business'} onChange={(e) => setAgentToolFlags({ ...agentToolFlags, create_customer: e.target.checked })} /></label><label className="tool-toggle-row"><span><strong>Create follow-up tasks</strong><small>Approval required before a task is created · Growth and Business</small></span><input type="checkbox" checked={agentToolFlags.create_follow_up} disabled={!(['growth', 'business'].includes(subscription?.plan_code ?? 'starter'))} onChange={(e) => setAgentToolFlags({ ...agentToolFlags, create_follow_up: e.target.checked })} /></label></div><Notice kind="info">Your agent can only use the tools you turn on. Sensitive actions remain protected by human approval.</Notice><div className="modal-actions"><button type="button" className="button ghost" onClick={() => setAgentModal(false)}>Cancel</button><button className="button primary" disabled={busy}>{busy ? 'Saving…' : editingAgent ? 'Save changes' : 'Create agent'}<ArrowUpRight size={15} /></button></div></form></section></div>}

    {chatAgent && <div className="modal-backdrop chat-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setChatAgent(null); }}><section className="chat-modal"><div className="modal-heading"><div className="chat-heading-group"><div className="chat-title"><div className="agent-avatar"><Bot size={19} /></div><div className="chat-heading-copy"><h2>{chatAgent.name}</h2><small>{pretty(chatAgent.model_provider)} · {chatAgent.model_name}</small></div></div><div className={'chat-access-pill ' + (chatBrowsingMode === 'off' ? 'off' : 'on')}><Globe size={13} /><span>{chatBrowsingMode === 'off' ? 'Web search off' : chatBrowsingMode === 'when_requested' ? 'Search when asked' : 'Automatic search'}</span></div></div><div className="chat-header-actions">{(role === 'owner' || role === 'admin') && <button className="chat-settings-link" onClick={openChatAgentSettings}><Settings size={13} /> Access</button>}<button className="icon-button" onClick={() => setChatAgent(null)} aria-label="Close test conversation"><X size={17} /></button></div></div><div className="chat-history-bar"><div className="chat-history-heading"><div><strong><History size={14} /> Recent chats</strong><small>{chatHistory.length ? 'Continue a previous conversation' : 'Your new conversations will be saved here'}</small></div><button type="button" className="button ghost small" onClick={() => { setChatConversationId(''); setChatProviderNotice(''); setChatMessages([]); setChatDraft(''); setChatSources([]); setChatSearchQueries([]); setChatSearchSuggestionHtml(''); setChatError(''); setChatFailureCode(''); setChatRetryable(false); setChatRetryMessage(''); }}><MessageSquarePlus size={14} /> New chat</button></div>{chatHistoryLoading ? <div className="chat-history-empty">Loading your recent chats…</div> : chatHistory.length ? <div className="chat-history-list">{chatHistory.map((item) => <button type="button" key={item.id} className={'chat-history-item ' + (chatConversationId === item.id ? 'active' : '')} onClick={() => void resumeChatConversation(item)}><span className="chat-history-item-copy"><strong>{item.subject || 'Conversation'}</strong><small>{dateLabel(item.last_message_at ?? item.created_at)}</small></span><span className="chat-history-continue">{chatConversationId === item.id ? 'Open' : 'Continue'}</span></button>)}</div> : <div className="chat-history-empty">No previous test chats for this agent yet.</div>}</div>{channels.some((item) => item.agent_id === chatAgent.id && item.status === 'connected') && <label className="chat-channel-select">Test as channel<select value={testChannelId} onChange={(e) => { setTestChannelId(e.target.value); setChatConversationId(''); setChatMessages([]); void loadChatHistory(chatAgent, e.target.value); }}><option value="">Agent preview (no channel)</option>{channels.filter((item) => item.agent_id === chatAgent.id && item.status === 'connected').map((item) => <option key={item.id} value={item.id}>{item.display_name} · {pretty(item.channel_type)}</option>)}</select></label>}{chatProviderNotice && <div className="chat-fallback-note"><Sparkles size={14} /><span>{chatProviderNotice}</span></div>}<div ref={chatMessagesRef} className="chat-messages" role="log" aria-label="Conversation messages" aria-live="polite" aria-relevant="additions text">{chatMessages.length ? chatMessages.map((item, index) => <div className={'chat-line ' + item.role} key={item.role + index}><small>{item.role === 'assistant' ? chatAgent.name : 'You'}</small><p>{item.content}</p></div>) : <div className="chat-welcome"><div className="agent-avatar"><Sparkles size={19} /></div><strong>{chatAgent.welcome_message}</strong><span>Send a message to see how your agent responds.</span></div>}{chatBusy && <div className="typing" role="status"><i /><i /><i /> {chatIsSearchRequest ? 'Searching the web and preparing a reply…' : 'Preparing a reply…'}</div>}{chatError && <div role="alert" className={'chat-error-card ' + (chatFailureCode === 'web_browsing_disabled' || chatFailureCode === 'web_browsing_requires_google' ? 'access-error' : '')}><div className="chat-error-heading"><AlertCircle size={17} /><div><strong>{chatFailureCode === 'web_browsing_disabled' ? 'Web search is disabled' : chatFailureCode === 'provider_timeout' ? 'The AI provider took too long' : chatFailureCode === 'provider_network_error' ? 'Connection interrupted' : chatRetryable ? 'The reply was interrupted' : 'Could not complete this request'}</strong><p>{chatError}</p></div></div><div className="chat-error-actions">{chatRetryable && chatRetryMessage && <button type="button" className="button ghost small" disabled={chatBusy} onClick={() => void retryTestMessage()}><RefreshCw size={13} /> Try again</button>}{(chatFailureCode === 'web_browsing_disabled' || chatFailureCode === 'web_browsing_requires_google') && (role === 'owner' || role === 'admin') && <button type="button" className="button ghost small" onClick={openChatAgentSettings}><Settings size={13} /> Open agent settings</button>}</div></div>}{chatSources.length > 0 && <div className="grounding-sources"><strong>Sources</strong>{chatSources.map((source) => <a key={source.url} href={source.url} target="_blank" rel="noreferrer">{source.title}</a>)}</div>}{chatSearchSuggestionHtml && <iframe title="Search suggestions" sandbox="" srcDoc={chatSearchSuggestionHtml} style={{width:'100%',height:88,border:0,background:'transparent'}} />}</div>{draftRequestsWebSearch && !chatError && <div className={'chat-search-hint ' + (chatBrowsingMode === 'off' ? 'disabled' : 'ready')}><Globe size={15} /><span>{chatBrowsingMode === 'off' ? 'This request needs web search, but browsing is off for this agent.' : 'This message will include current public web information where relevant. AI model usage still counts toward your subscription allowance.'}</span>{chatBrowsingMode === 'off' && (role === 'owner' || role === 'admin') && <button type="button" onClick={openChatAgentSettings}>Enable</button>}</div>}<form className="chat-compose" onSubmit={sendTestMessage}><textarea ref={chatComposerRef} className="chat-input" rows={1} value={chatDraft} onChange={(e) => { setChatDraft(e.target.value); if (chatError) { setChatError(''); setChatFailureCode(''); setChatRetryable(false); setChatRetryMessage(''); } }} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} placeholder="Message your agent… (Enter to send, Shift+Enter for a new line)" aria-label="Message your agent" disabled={chatBusy} /><button className="button primary" type="submit" aria-label="Send message" title="Send message" disabled={chatBusy || !chatDraft.trim()}>{chatBusy ? <RefreshCw size={16} className="spin" /> : <Send size={16} />}</button></form><small className="chat-footnote"><ShieldCheck size={13} /> {channels.find((item) => item.id === testChannelId)?.channel_type === 'telegram' ? 'Telegram simulation only — this preview does not send real bot messages or verify your staff identity. Test commands in the real Telegram bot.' : 'Preview only — this chat does not send external messages or execute business actions.'}</small></section></div>}
  </div>;
}

function Brand() {
  return <div className="brand" aria-label="Goke AI AgentFlow">
    <div className="brand-mark" aria-hidden="true">
      <svg className="brand-symbol" viewBox="0 0 96 96" xmlns="http://www.w3.org/2000/svg" focusable="false">
        <defs>
          <linearGradient id="agentflow-mark-blue" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#38d9ff" />
            <stop offset="1" stopColor="#087ce8" />
          </linearGradient>
          <radialGradient id="agentflow-mark-core" cx="35%" cy="25%" r="85%">
            <stop offset="0" stopColor="#123e85" />
            <stop offset="1" stopColor="#061735" />
          </radialGradient>
          <linearGradient id="agentflow-mark-spark" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ffe46b" />
            <stop offset="1" stopColor="#ff9f00" />
          </linearGradient>
        </defs>
        <path d="M48 3.5 88 26.5v43L48 92.5 8 69.5v-43Z" fill="none" stroke="#15345d" strokeWidth="1.8" opacity=".72" />
        <g fill="none" stroke="url(#agentflow-mark-blue)" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M48 33V26.5M60.2 41l7.1-4.1M60.2 55l7.1 4.1M48 63v7.5M35.8 55l-7.1 4.1M35.8 41l-7.1-4.1" />
        </g>
        <g fill="#071a42" stroke="url(#agentflow-mark-blue)" strokeWidth="2.1" strokeLinejoin="round">
          <path d="M48 7.5 56 12.1v9.2L48 25.9 40 21.3v-9.2Z" />
          <path d="m75.7 23.5 8 4.6v9.2l-8 4.6-8-4.6v-9.2Z" />
          <path d="m75.7 55.5 8 4.6v9.2l-8 4.6-8-4.6v-9.2Z" />
          <path d="M48 71.5 56 76.1v9.2L48 89.9 40 85.3v-9.2Z" />
          <path d="m20.3 55.5 8 4.6v9.2l-8 4.6-8-4.6v-9.2Z" />
          <path d="m20.3 23.5 8 4.6v9.2l-8 4.6-8-4.6v-9.2Z" />
        </g>
        <g fill="#28d5ff" stroke="none">
          <circle cx="48" cy="14.7" r="2.1" />
          <circle cx="75.7" cy="30.7" r="2.1" />
          <circle cx="75.7" cy="62.7" r="2.1" />
          <circle cx="48" cy="78.7" r="2.1" />
          <circle cx="20.3" cy="62.7" r="2.1" />
          <circle cx="20.3" cy="30.7" r="2.1" />
        </g>
        <g fill="none" stroke="#28d5ff" strokeWidth="2" strokeLinecap="round">
          <path d="M43.8 21.5c.6-3.1 2-4.5 4.2-4.5s3.6 1.4 4.2 4.5" />
          <path d="M71.5 37.5c.6-3.1 2-4.5 4.2-4.5s3.6 1.4 4.2 4.5" />
          <path d="M71.5 69.5c.6-3.1 2-4.5 4.2-4.5s3.6 1.4 4.2 4.5" />
          <path d="M43.8 85.5c.6-3.1 2-4.5 4.2-4.5s3.6 1.4 4.2 4.5" />
          <path d="M16.1 69.5c.6-3.1 2-4.5 4.2-4.5s3.6 1.4 4.2 4.5" />
          <path d="M16.1 37.5c.6-3.1 2-4.5 4.2-4.5s3.6 1.4 4.2 4.5" />
        </g>
        <circle cx="48" cy="48" r="14.5" fill="url(#agentflow-mark-core)" stroke="url(#agentflow-mark-blue)" strokeWidth="3" />
        <path d="M48 37.7c1.8 6.1 3.1 8.5 9.3 10.3-6.2 1.8-7.5 4.2-9.3 10.3-1.8-6.1-3.1-8.5-9.3-10.3 6.2-1.8 7.5-4.2 9.3-10.3Z" fill="url(#agentflow-mark-spark)" />
      </svg>
    </div>
    <span className="brand-lockup"><span className="brand-name">Goke AI</span><small className="brand-product">AGENTFLOW</small></span>
  </div>;
}
function PageHeading({ eyebrow, title, text, action }: { eyebrow: string; title: string; text: string; action?: ReactNode }) { return <div className="page-heading"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p className="muted">{text}</p></div>{action}</div>; }
function PanelTitle({ eyebrow, title, action }: { eyebrow: string; title: string; action?: ReactNode }) { return <div className="panel-heading"><div><div className="eyebrow">{eyebrow}</div><h3>{title}</h3></div>{action}</div>; }
function Notice({ kind, children }: { kind: 'error' | 'success' | 'info'; children: ReactNode }) { return <div className={'notice ' + kind}>{kind === 'error' ? <AlertCircle size={16} /> : kind === 'success' ? <CheckCircle2 size={16} /> : <ShieldCheck size={16} />}<span>{children}</span></div>; }
function StatusTag({ value }: { value: string }) { return <span className={'status-tag ' + value}>{statusLabel(value)}</span>; }
function Empty({ icon: Icon, title, text, action, onClick }: { icon: typeof Activity; title: string; text: string; action?: string; onClick?: () => void }) { return <div className="empty-state"><div className="empty-icon"><Icon size={21} /></div><strong>{title}</strong><p>{text}</p>{action && onClick && <button className="button ghost small" onClick={onClick}>{action}<ArrowUpRight size={13} /></button>}</div>; }
function AgentRow({ agent, onEdit, onTest, canEdit }: { agent: Agent; onEdit: () => void; onTest: () => void; canEdit: boolean }) { return <div className="agent-row"><div className="agent-avatar"><Bot size={18} /></div><div className="grow"><strong>{agent.name}</strong><small>{pretty(agent.agent_type)} · {pretty(agent.model_provider)}</small></div><StatusTag value={agent.status} /><button className="icon-button" onClick={onTest} title="Test agent"><MessageCircle size={15} /></button>{canEdit && <button className="icon-button" onClick={onEdit} title="Edit agent"><MoreHorizontal size={17} /></button>}</div>; }
function Detail({ label, value }: { label: string; value: string }) { return <div className="detail-row"><span>{label}</span><strong>{value}</strong></div>; }
function Integration({ title, detail, ready, providerStatus, checking }: { title: string; detail: string; ready: boolean; providerStatus?: ProviderStatus; checking?: boolean }) {
  const state = providerStatus?.state ?? (checking ? 'checking' : ready ? 'connected' : 'not_configured');
  const modelNote = providerStatus?.state === 'connected' && providerStatus.models?.length ? ` ${providerStatus.models.length} available models found.` : '';
  const message = providerStatus ? providerStatus.message + modelNote : checking ? 'Checking connection…' : detail;
  return <div className="integration-row"><div><strong>{title}</strong><small>{message}</small></div><StatusTag value={state} /></div>;
}
function SystemRow({ label, status, online }: { label: string; status: string; online: boolean }) { return <div className="system-row"><span><i className={'status-dot ' + (online ? 'online' : '')} />{label}</span><small>{status}</small></div>; }
function Starter({ number, title, note, onClick }: { number: string; title: string; note: string; onClick: () => void }) { return <button onClick={onClick}><b>{number}</b><span><strong>{title}</strong><small>{note}</small></span><ArrowUpRight size={14} /></button>; }
 + item.estimatedCostUsd.toFixed(4) : 'Unavailable'}</strong></div></div></article>)}</div> : <div className="usage-provider-empty">No provider usage has been recorded for this billing period.</div>}</div>
            {monthlyUsage.truncated && <Notice kind="info">This is a partial billing-period total. Contact support for a complete export.</Notice>}
            <p className="connection-note">{Number(monthlyUsage.failedRequests ?? 0)} failed attempts in this period. {monthlyUsage.costDisclaimer ?? 'Cost figures are estimates, not provider invoices.'}</p>
          </> : <Notice kind="info">Monthly usage is not available at the moment. Refresh to try again.</Notice>}
        </section>

        {monthlyUsage && <>
          <section className="panel usage-policy-summary">
            <PanelTitle
              eyebrow="BUSINESS CONTROLS"
              title="Monthly budget and spending alerts"
              action={<button ref={usagePolicyTriggerRef} type="button" className="button primary small" onClick={() => { setUsagePolicyNotice(''); setUsagePolicyOpen(true); }} aria-haspopup="dialog" aria-expanded={usagePolicyOpen}><Settings size={14} /> Manage budget</button>}
            />
            <p className="muted usage-policy-intro">Set optional limits for this business, choose when to receive warnings, and decide whether new AI requests should stop when a limit is reached. Blank values inherit the plan allowance.</p>
            <Notice kind="info">Current mode: {monthlyUsage.effectiveLimits?.enforcementMode === 'block' ? 'Hard limits are enabled.' : monthlyUsage.effectiveLimits?.enforcementMode === 'warn' ? 'Warnings only; AI requests continue.' : 'No hard limits are active.'} Cost controls use an estimate where supported, not the provider’s live invoice.</Notice>
            {usagePolicyNotice && !usagePolicyOpen && <Notice kind={usagePolicyNotice.toLowerCase().includes('saved') ? 'success' : 'error'}>{usagePolicyNotice}</Notice>}
          </section>
          {usagePolicyOpen && (role === 'owner' || role === 'admin') && <div className="modal-backdrop usage-policy-backdrop" onClick={(event) => { if (event.target === event.currentTarget && !usagePolicySavingRef.current) setUsagePolicyOpen(false); }}>
            <section ref={usagePolicyDialogRef} className="modal-card usage-policy-dialog" role="dialog" aria-modal="true" aria-labelledby="usage-policy-title" aria-describedby="usage-policy-description" tabIndex={-1}>
              <div className="modal-heading">
                <div>
                  <div className="eyebrow">BUSINESS CONTROLS</div>
                  <h2 id="usage-policy-title">Manage monthly AI budget</h2>
                  <p id="usage-policy-description" className="muted">Choose the limits and alerts for this business. Plan-level limits remain the maximum allowed.</p>
                </div>
                <button type="button" className="icon-button" aria-label="Close monthly AI budget dialog" disabled={usagePolicySaving} onClick={() => setUsagePolicyOpen(false)}><X size={17} /></button>
              </div>
              <p className="muted usage-policy-intro">Set lower limits for this business, choose when you want warnings, or opt into blocking new AI requests when a limit is reached. Blank values inherit the plan allowance. You cannot raise limits above your plan.</p>
              <form className="usage-policy-form" onSubmit={saveUsagePolicy}>
                <label>Monthly AI request allowance <span className="optional-label">Optional</span><input type="number" min="1" step="1" value={usagePolicyDraft.maxMonthlyAiRequests} onChange={(event) => setUsagePolicyDraft({ ...usagePolicyDraft, maxMonthlyAiRequests: event.target.value })} placeholder={monthlyUsage.planAllowance?.max_monthly_ai_requests == null ? 'Unlimited by plan' : String(monthlyUsage.planAllowance.max_monthly_ai_requests)} /><small className="field-help">Counts successful and failed AI requests.</small></label>
                <label>Monthly AI token allowance <span className="optional-label">Optional</span><input type="number" min="1" step="1" value={usagePolicyDraft.maxMonthlyAiTokens} onChange={(event) => setUsagePolicyDraft({ ...usagePolicyDraft, maxMonthlyAiTokens: event.target.value })} placeholder={monthlyUsage.planAllowance?.max_monthly_ai_tokens == null ? 'Unlimited by plan' : String(monthlyUsage.planAllowance.max_monthly_ai_tokens)} /><small className="field-help">Input and output tokens combined.</small></label>
                <label>Monthly estimated spending budget (USD) <span className="optional-label">Optional</span><input type="number" min="0.01" step="0.01" value={usagePolicyDraft.maxMonthlyEstimatedSpendUsd} onChange={(event) => setUsagePolicyDraft({ ...usagePolicyDraft, maxMonthlyEstimatedSpendUsd: event.target.value })} placeholder={monthlyUsage.planAllowance?.max_monthly_estimated_spend_usd == null ? 'No spending cap' : String(monthlyUsage.planAllowance.max_monthly_estimated_spend_usd)} /><small className="field-help">Only verified model prices count toward this estimate. Unknown model prices cannot be safely hard-blocked.</small></label>
                <label>Send alerts at (%)<input value={usagePolicyDraft.warningThresholds} onChange={(event) => setUsagePolicyDraft({ ...usagePolicyDraft, warningThresholds: event.target.value })} placeholder="50,80,90,100" /><small className="field-help">Comma-separated percentages, such as 50,80,90,100.</small></label>
                <label>When a limit is reached<select value={usagePolicyDraft.enforcementMode} onChange={(event) => setUsagePolicyDraft({ ...usagePolicyDraft, enforcementMode: event.target.value as UsageAllowanceDraft['enforcementMode'] })}><option value="off">No blocking — alert toggle controls warnings</option><option value="warn">Warn when a limit is reached; keep agents running</option><option value="block">Block new requests before provider calls</option></select></label>
                <label className="usage-alert-toggle"><input type="checkbox" checked={usagePolicyAlertsEnabled} onChange={(event) => setUsagePolicyAlertsEnabled(event.target.checked)} /> Enable in-app usage alerts</label>
                <div className="form-actions">
                  <button type="button" className="button ghost" disabled={usagePolicySaving} onClick={() => setUsagePolicyOpen(false)}>Cancel</button>
                  <button className="button primary" disabled={usagePolicySaving}>{usagePolicySaving ? 'Saving budget…' : 'Save budget and alerts'}</button>
                </div>
              </form>
              {usagePolicyNotice && <Notice kind={usagePolicyNotice.toLowerCase().includes('saved') ? 'success' : 'error'}>{usagePolicyNotice}</Notice>}
              <Notice kind="info">Cost controls use estimated supported-model prices, not a live provider invoice. Blank values inherit your plan’s allowance.</Notice>
            </section>
          </div>}
        </>}

        {monthlyUsage?.alerts?.length ? <section className="panel">
          <PanelTitle eyebrow="USAGE NOTICES" title="Spending and allowance alerts" action={<span className="count-pill">{monthlyUsage.alerts.filter((alert) => !alert.acknowledged_at).length} unread</span>} />
          {monthlyUsage.alerts.map((alert) => <div className="usage-alert-row" key={alert.id}>
            <div className="usage-alert-icon"><AlertCircle size={16} /></div>
            <div className="grow"><strong>{alert.message}</strong><small>{pretty(alert.metric)} · {alert.threshold_percent}% · {dateLabel(alert.created_at)}</small></div>
            {alert.acknowledged_at ? <StatusTag value="completed" /> : <button className="button ghost small" onClick={() => void acknowledgeUsageAlert(alert)}>Dismiss</button>}
          </div>)}
        </section> : null}

        {monthlyUsage?.isPlatformAdmin && <section className="panel platform-finance-panel">
          <PanelTitle eyebrow="PLATFORM FINANCES" title="Subscription revenue and cost overview" action={<button className="button ghost small" onClick={() => void loadPlatformProfitReport()} disabled={platformProfitLoading}><RefreshCw size={13} className={platformProfitLoading ? 'spin' : ''} /> Refresh finances</button>} />
          {platformProfitLoading ? <div className="quiet-state">Loading verified payment and usage totals…</div>
            : platformProfitError ? <Notice kind="info">{platformProfitError}</Notice>
            : platformProfitReport ? <>
              <p className="connection-note">Reporting period {dateLabel(platformProfitReport.periodStart)} – {dateLabel(platformProfitReport.periodEnd)}. Values below are sourced from confirmed payments and recorded AI usage.</p>
              <div className="platform-finance-stats">
                <div className="platform-finance-stat"><span>Confirmed USD receipts</span><strong>${Number(platformProfitReport.grossUsdReceipts ?? 0).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})}</strong><small>{Number(platformProfitReport.confirmedPaymentCount ?? 0).toLocaleString()} successful payments</small></div>
                <div className="platform-finance-stat"><span>Estimated AI provider cost</span><strong>${Number(platformProfitReport.estimatedAiProviderCostUsd ?? 0).toFixed(4)}</strong><small>{Number(platformProfitReport.aiCalls ?? 0).toLocaleString()} recorded AI calls</small></div>
                <div className="platform-finance-stat"><span>Contribution before other costs</span><strong>${Number(platformProfitReport.usdContributionBeforeProcessorFeesHostingAndTaxes ?? 0).toFixed(2)}</strong><small>USD receipts less estimated AI cost only</small></div>
                <div className="platform-finance-stat"><span>Trial credits issued</span><strong>${Number(platformProfitReport.trialCreditValueUsd ?? 0).toFixed(2)}</strong><small>{Number(platformProfitReport.trialCreditsIssued ?? 0).toLocaleString()} trial grants · tracked separately</small></div>
              </div>
              {platformProfitReport.grossReceiptsByCurrency?.length ? <div className="platform-finance-block">
                <h4>Confirmed receipts by currency</h4>
                <div className="platform-finance-table-wrap"><table className="platform-finance-table"><thead><tr><th>Currency</th><th>Payments</th><th>Gross receipts</th></tr></thead><tbody>
                  {platformProfitReport.grossReceiptsByCurrency.map((item) => <tr key={item.currency}><td>{item.currency}</td><td>{Number(item.paymentCount).toLocaleString()}</td><td>{Number(item.grossAmount).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})}</td></tr>)}
                </tbody></table></div>
              </div> : null}
              {platformProfitReport.unitEconomicsByPlan?.length ? <div className="platform-finance-block">
                <h4>Plan-level unit economics (USD)</h4>
                <div className="platform-finance-table-wrap"><table className="platform-finance-table"><thead><tr><th>Plan</th><th>Monthly price</th><th>AI cap</th><th>Contribution before fees</th><th>Local-card scenario</th><th>International-card scenario</th></tr></thead><tbody>
                  {platformProfitReport.unitEconomicsByPlan.map((item) => <tr key={item.planCode}><td>{pretty(item.planCode)}</td><td>${Number(item.monthlyPriceUsd).toFixed(2)}</td><td>${Number(item.aiCostCapUsd).toFixed(2)}</td><td>${Number(item.regularContributionBeforePaymentFeesUsd).toFixed(2)}</td><td>${Number(item.regularContributionIfMerchantAbsorbsLocalCardFeeUsd).toFixed(2)}</td><td>${Number(item.regularContributionIfMerchantAbsorbsInternationalCardFeeUsd).toFixed(2)}</td></tr>)}
                </tbody></table></div>
              </div> : null}
              {platformProfitReport.providerCosts?.length ? <div className="platform-finance-block">
                <h4>AI cost by provider and model</h4>
                <div className="platform-finance-table-wrap"><table className="platform-finance-table"><thead><tr><th>Provider / model</th><th>Calls</th><th>Tokens</th><th>Estimated cost</th><th>Unpriced calls</th></tr></thead><tbody>
                  {platformProfitReport.providerCosts.map((item) => <tr key={item.provider + ':' + item.model}><td>{pretty(item.provider)} · {item.model}</td><td>{Number(item.successfulCalls).toLocaleString()}</td><td>{Number(item.totalTokens).toLocaleString()}</td><td>${Number(item.estimatedCostUsd).toFixed(4)}</td><td>{Number(item.unknownPriceCalls).toLocaleString()}</td></tr>)}
                </tbody></table></div>
              </div> : null}
              {platformProfitReport.activeSubscriptionsByPlan?.length ? <div className="platform-finance-block">
                <h4>Active subscriptions</h4>
                <div className="platform-finance-table-wrap"><table className="platform-finance-table"><thead><tr><th>Plan</th><th>Currency</th><th>Active</th></tr></thead><tbody>
                  {platformProfitReport.activeSubscriptionsByPlan.map((item, index) => <tr key={item.planCode + ':' + item.currency + ':' + index}><td>{pretty(item.planCode)}</td><td>{item.currency}</td><td>{Number(item.activeSubscriptions).toLocaleString()}</td></tr>)}
                </tbody></table></div>
              </div> : null}
              {Number(platformProfitReport.aiCallsWithoutKnownPrice ?? 0) > 0 && <Notice kind="info">{Number(platformProfitReport.aiCallsWithoutKnownPrice).toLocaleString()} AI calls have no known provider price and are not included in the estimated AI cost total.</Notice>}
              <Notice kind="info">This is not net profit. {platformProfitReport.contributionNote} Trial-credit value is reported separately and is not deducted from this contribution figure. Processor fees in the plan table are illustrative scenarios, not settled fee records. The combined 30% cost ceiling is not yet enforced.</Notice>
            </> : <Notice kind="info">No platform finance data is available for this period.</Notice>}
        </section>}

        {monthlyUsage?.isPlatformAdmin && <section className="panel plan-allowance-panel">
          <PanelTitle eyebrow="PLATFORM ADMINISTRATION" title="Default allowances by plan" />
          <Notice kind="info">These are the active plan-wide defaults loaded from the backend. Each organisation inherits the published request, token and estimated AI-spending limits; its own policy may lower, but cannot raise, those limits. Actual provider invoices may differ from the model-price estimates.</Notice>
          <div className="plan-allowance-grid">{(monthlyUsage.planAllowances ?? []).map((plan) => (
            <article className="plan-allowance-card plan-allowance-summary-card" key={plan.plan_code}>
              <div className="plan-allowance-title"><strong>{pretty(plan.plan_code)}</strong><StatusTag value={plan.enforcement_mode} /></div>
              <div className="plan-allowance-facts">
                <div><span>Monthly requests</span><strong>{plan.max_monthly_ai_requests == null ? 'No cap' : Number(plan.max_monthly_ai_requests).toLocaleString()}</strong></div>
                <div><span>Monthly tokens</span><strong>{plan.max_monthly_ai_tokens == null ? 'No cap' : Number(plan.max_monthly_ai_tokens).toLocaleString()}</strong></div>
                <div><span>Estimated AI spend</span><strong>{plan.max_monthly_estimated_spend_usd == null ? 'No cap' : '$' + Number(plan.max_monthly_estimated_spend_usd).toFixed(2)}</strong></div>
                <div><span>Warning thresholds</span><strong>{(plan.warning_thresholds ?? []).join(', ') || 'Not set'}%</strong></div>
              </div>
              <button type="button" className="button ghost wide" onClick={() => { setPlanAllowanceNotice(''); setPlanAllowanceOpen(plan.plan_code); }} aria-haspopup="dialog" aria-expanded={planAllowanceOpen === plan.plan_code}>
                <Settings size={14} /> Edit {pretty(plan.plan_code)} defaults
              </button>
            </article>
          ))}</div>
          {planAllowanceNotice && !planAllowanceOpen && <Notice kind={planAllowanceNotice.toLowerCase().includes('saved') ? 'success' : 'error'}>{planAllowanceNotice}</Notice>}
          {monthlyUsage.planAllowances?.filter((plan) => plan.plan_code === planAllowanceOpen).map((plan) => {
            const draft = planAllowanceDrafts[plan.plan_code] ?? { maxMonthlyAiRequests: '', maxMonthlyAiTokens: '', maxMonthlyEstimatedSpendUsd: '', warningThresholds: '50,80,90,100', enforcementMode: 'off' as const };
            return <div key={plan.plan_code} className="modal-backdrop plan-allowance-backdrop" onClick={(event) => { if (event.target === event.currentTarget && !planAllowanceSavingRef.current) setPlanAllowanceOpen(''); }}>
              <section ref={planAllowanceDialogRef} className="modal-card plan-allowance-dialog" role="dialog" aria-modal="true" aria-labelledby="plan-allowance-title" aria-describedby="plan-allowance-description" tabIndex={-1}>
                <div className="modal-heading">
                  <div><div className="eyebrow">PLAN DEFAULTS</div><h2 id="plan-allowance-title">Edit {pretty(plan.plan_code)} allowances</h2><p id="plan-allowance-description" className="muted">Set the maximum AI activity and estimated spending for every organisation on this plan.</p></div>
                  <button type="button" className="icon-button" aria-label="Close plan allowance editor" disabled={planAllowanceSaving === plan.plan_code} onClick={() => setPlanAllowanceOpen('')}><X size={17} /></button>
                </div>
                <form className="plan-allowance-form" onSubmit={(event) => { event.preventDefault(); void savePlanAllowance(plan.plan_code); }}>
                  <label>Monthly AI requests<input type="number" min="1" step="1" value={draft.maxMonthlyAiRequests} onChange={(event) => setPlanAllowanceDrafts({ ...planAllowanceDrafts, [plan.plan_code]: { ...draft, maxMonthlyAiRequests: event.target.value } })} placeholder="No request cap" /><small className="field-help">Successful and failed requests count toward this allowance.</small></label>
                  <label>Monthly AI tokens<input type="number" min="1" step="1" value={draft.maxMonthlyAiTokens} onChange={(event) => setPlanAllowanceDrafts({ ...planAllowanceDrafts, [plan.plan_code]: { ...draft, maxMonthlyAiTokens: event.target.value } })} placeholder="No token cap" /><small className="field-help">Input and output tokens combined.</small></label>
                  <label>Monthly estimated AI spending (USD)<input type="number" min="0.01" step="0.01" value={draft.maxMonthlyEstimatedSpendUsd} onChange={(event) => setPlanAllowanceDrafts({ ...planAllowanceDrafts, [plan.plan_code]: { ...draft, maxMonthlyEstimatedSpendUsd: event.target.value } })} placeholder="No spend cap" /><small className="field-help">Uses supported model-price estimates, not provider invoices.</small></label>
                  <label>Warning thresholds (%)<input value={draft.warningThresholds} onChange={(event) => setPlanAllowanceDrafts({ ...planAllowanceDrafts, [plan.plan_code]: { ...draft, warningThresholds: event.target.value } })} placeholder="50,80,90,100" /><small className="field-help">Enter one to five comma-separated warning percentages.</small></label>
                  <label>Enforcement<select value={draft.enforcementMode} onChange={(event) => setPlanAllowanceDrafts({ ...planAllowanceDrafts, [plan.plan_code]: { ...draft, enforcementMode: event.target.value as UsageAllowanceDraft['enforcementMode'] } })}><option value="off">Off</option><option value="warn">Warn only</option><option value="block">Block at limit</option></select></label>
                  {planAllowanceNotice && planAllowanceOpen === plan.plan_code && <Notice kind="error">{planAllowanceNotice}</Notice>}
                  <div className="form-actions">
                    <button type="button" className="button ghost" disabled={planAllowanceSaving === plan.plan_code} onClick={() => setPlanAllowanceOpen('')}>Cancel</button>
                    <button className="button primary" disabled={planAllowanceSaving === plan.plan_code}>{planAllowanceSaving === plan.plan_code ? 'Saving allowances…' : 'Save plan defaults'}</button>
                  </div>
                </form>
              </section>
            </div>;
          })}
        </section>}
      </>}
      <section className="panel"><PanelTitle eyebrow="RECENT ACTIVITY" title="AI usage" action={<span className="count-pill">{usage.length}</span>} />{usage.length ? usage.map((item) => <div className="usage-row" key={item.id}><div className="usage-symbol"><Activity size={16} /></div><div className="grow"><strong>{pretty(item.event_type)}</strong><small>{Number(item.quantity).toLocaleString()} {item.unit} · {dateLabel(item.created_at)}</small></div><small className="muted">Saved</small></div>) : <Empty icon={Activity} title="No activity yet" text="Your agent activity will appear here as your team starts using it." />}</section>
    </>;

    return <><PageHeading eyebrow="BUSINESS SETTINGS" title="Manage your business account." text="Update your business details and see which services are ready to use." /><div className="two-column"><section className="panel"><PanelTitle eyebrow="BUSINESS PROFILE" title={org.name} /><Detail label="Business name" value={org.name} /><Detail label="Business ID" value={org.slug} /><Detail label="Your role" value={pretty(role)} /><Detail label="Signed in as" value={session.user.email ?? ''} /><Detail label="Plan" value={pretty(subscription?.plan_code ?? 'starter') + ' · ' + statusLabel(subscription?.status ?? 'trial')} /></section><section className="panel"><PanelTitle eyebrow="YOUR CONNECTIONS" title="Services" /><Integration title="Goke AI AgentFlow" detail="Agent service" ready={health?.status === 'ok'} /><Integration title="OpenAI" detail="AI service" ready={!!health?.providers?.openai} providerStatus={health?.providerStatus?.openai} checking={healthLoading} /><Integration title="Anthropic" detail="AI service" ready={!!health?.providers?.anthropic} providerStatus={health?.providerStatus?.anthropic} checking={healthLoading} /><Integration title="Google AI" detail="AI service" ready={!!health?.providers?.google} providerStatus={health?.providerStatus?.google} checking={healthLoading} /><Integration title="Flutterwave" detail="Secure payments" ready={billingReady} /><button className="button ghost small full-width" disabled={healthLoading} onClick={() => { void loadHealth(); if (org && (role === 'owner' || role === 'admin')) void loadBillingCatalog(org.id); }}><RefreshCw size={14} className={healthLoading ? 'spin' : ''} /> {healthLoading ? 'Checking services…' : 'Refresh connection status'}</button><p className="connection-note">{health?.checkedAt ? `Last checked ${new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(health.checkedAt))}` : 'Connection checks run automatically when you open the app.'} Status checks do not use AI chat credits.</p></section></div>{(role === 'owner' || role === 'admin') && <section className="panel developer-panel"><PanelTitle eyebrow="DEVELOPER AREA" title="Technical checks" /><p className="muted">These details are for the business owner or administrator.</p><Detail label="Agent service" value={health?.status === 'ok' ? 'Operational' : 'Needs your attention'} /><Detail label="Protected data access" value={health?.databaseAdminConfigured ? 'Configured' : 'Check setup'} /><Detail label="Flutterwave payment key" value={billingReady ? 'Configured' : 'Not configured'} /><Detail label="Current build" value="Production web app" /></section>}<section className="panel account-panel"><div><div className="eyebrow">ACCOUNT SAFETY</div><h3>Your account is protected</h3><p className="muted">Your business information is kept separate and access is limited by each team member’s role.</p></div><button className="button danger-outline" onClick={() => void signOut()}><LogOut size={15} /> Sign out</button></section></>;
  }

  return <div className="app-shell">
    <a className="skip-link" href="#page-content">Skip to content</a>
    <aside ref={mobileSidebarRef} id="agentflow-navigation" role={mobileMenu ? 'dialog' : undefined} aria-modal={mobileMenu ? true : undefined} aria-label="Main navigation" className={'sidebar ' + (mobileMenu ? 'mobile-open' : '')}><Brand /><button type="button" className="mobile-drawer-close" aria-label="Close navigation menu" onClick={() => setMobileMenu(false)}><X size={18} /></button><div className="business-switch"><div className="business-avatar">{initials(org.name)}</div><div className="business-copy"><strong>{org.name}</strong><small>{pretty(role)} · Business</small></div><ChevronDown size={14} /></div><div className="nav-caption">YOUR BUSINESS</div><nav className="side-nav">{navigation.filter((item) => item.id !== 'community' || role === 'owner' || role === 'admin').map((item) => <button className={'nav-item ' + (page === item.id ? 'active' : '')} key={item.id} onClick={() => { setPage(item.id); setMobileMenu(false); }}><item.icon size={17} /><span>{item.label}</span>{item.id === 'approvals' && pendingApprovals > 0 && <b>{pendingApprovals}</b>}</button>)}</nav><div className="sidebar-bottom"><div className="plan-card"><Sparkles size={16} /><div><strong>{pretty(subscription?.plan_code ?? 'starter')} plan</strong><small>{statusLabel(subscription?.status ?? 'trial')}</small></div><ArrowUpRight size={14} /></div><div className="profile-row"><div className="profile-avatar">{initials(session.user.email ?? 'User')}</div><div className="profile-copy"><strong>{session.user.email}</strong><small>Business account</small></div><button className="icon-button inverse" onClick={() => void signOut()}><LogOut size={15} /></button></div></div></aside>
    {mobileMenu && <button className="mobile-scrim" type="button" tabIndex={-1} aria-label="Close navigation menu" onClick={() => setMobileMenu(false)} />}
    <main className="main-area"><header className="topbar"><div className="topbar-left"><button ref={mobileMenuTriggerRef} className="mobile-menu" aria-label="Open navigation menu" aria-haspopup="dialog" aria-controls="agentflow-navigation" aria-expanded={mobileMenu} onClick={() => setMobileMenu(true)}><Menu size={19} /></button><div className="breadcrumb">Business <span>/</span> {pageTitle[page]}</div></div><div className="topbar-right"><span className="live-indicator"><i className={'status-dot ' + (health?.status === 'ok' ? 'online' : '')} />{health?.status === 'ok' ? 'AgentFlow ready' : 'AgentFlow checking'}</span><button className="icon-button" onClick={() => void loadBusinessAccount()} title="Refresh business account"><RefreshCw size={16} /></button><div className="topbar-avatar">{initials(session.user.email ?? 'User')}</div></div></header><div id="page-content" className="page-content">{error && <div className="notice error global-error"><AlertCircle size={16} /><span>{error}</span><button className="notice-close" onClick={() => setError('')}><X size={14} /></button></div>}{renderPage()}</div></main>

    {agentModal && <div className="modal-backdrop agent-form-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setAgentModal(false); }}><section className="modal-card agent-form-dialog" role="dialog" aria-modal="true" aria-labelledby="agent-form-title"><div className="modal-heading agent-form-heading"><div><div className="eyebrow">{editingAgent ? 'AGENT SETTINGS' : 'NEW AGENT'}</div><h2 id="agent-form-title">{editingAgent ? 'Edit your agent' : 'Create an agent'}</h2><p className="agent-form-intro">Configure its role, AI model, permissions and skills. You can change these settings later.</p></div><button type="button" className="icon-button" aria-label="Close agent form" onClick={() => !busy && setAgentModal(false)} disabled={busy}><X size={17} /></button></div><form className="form-stack" onSubmit={saveAgent}><label>Agent name<input value={agentDraft.name} onChange={(e) => setAgentDraft({ ...agentDraft, name: e.target.value })} placeholder="e.g. Customer Support" minLength={2} required /></label><label>Description<input value={agentDraft.description} onChange={(e) => setAgentDraft({ ...agentDraft, description: e.target.value })} placeholder="What should this agent own?" /></label><div className="form-grid"><label>What should this agent help with?<select value={agentDraft.agent_type} onChange={(e) => setAgentDraft({ ...agentDraft, agent_type: e.target.value })}><option value="customer_support">Customer support</option><option value="sales">Sales</option><option value="operations">Operations</option><option value="custom">Custom</option></select></label><label>Launch status<select value={agentDraft.status} onChange={(e) => setAgentDraft({ ...agentDraft, status: e.target.value })}><option value="draft">Draft</option><option value="active">Active</option><option value="paused">Paused</option></select></label></div><div className="form-grid"><label>AI service<select value={agentDraft.model_provider} onChange={(e) => { const provider = e.target.value as ProviderKey; const available = (health?.providerStatus?.[provider]?.models ?? []).filter((model) => provider !== 'google' || !/^gemini-2\.5-/i.test(model)); const preferred = provider === 'openai' ? available.find((model) => /gpt-5\.4-mini|mini/i.test(model)) : provider === 'anthropic' ? available.find((model) => /haiku/i.test(model)) : available.find((model) => model === 'gemini-3.5-flash-lite') ?? available.find((model) => /flash/i.test(model)); const suggested = preferred ?? available[0] ?? defaultModelForProvider(provider); setAgentDraft({ ...agentDraft, model_provider: provider, model_name: available.includes(agentDraft.model_name) ? agentDraft.model_name : suggested }); }}><option value="google">Google Gemini · Starter</option>{allowedModelProvidersForPlan(subscription?.plan_code).includes('openai') ? <option value="openai">OpenAI ChatGPT · Growth</option> : <option value="openai" disabled>OpenAI ChatGPT · Upgrade to Growth</option>}{allowedModelProvidersForPlan(subscription?.plan_code).includes('anthropic') ? <option value="anthropic">Anthropic Claude · Business</option> : <option value="anthropic" disabled>Anthropic Claude · Upgrade to Business</option>}</select><small className="field-help">Your plan controls which primary AI services you can assign. Existing agents keep their current provider until you upgrade or change them.</small></label><label>AI model{(() => { const available = (health?.providerStatus?.[agentDraft.model_provider as ProviderKey]?.models ?? []).filter((model) => agentDraft.model_provider !== 'google' || !/^gemini-2\.5-/i.test(model)); const options = agentDraft.model_name && !available.includes(agentDraft.model_name) ? [agentDraft.model_name, ...available] : available; return options.length ? <select value={agentDraft.model_name} onChange={(e) => setAgentDraft({ ...agentDraft, model_name: e.target.value })} required>{options.map((model) => <option key={model} value={model}>{model}{model === agentDraft.model_name && !available.includes(model) ? ' · Current model' : ''}</option>)}</select> : <input value={agentDraft.model_name} onChange={(e) => setAgentDraft({ ...agentDraft, model_name: e.target.value })} required />; })()}<small className="field-help">{health?.providerStatus?.[agentDraft.model_provider as ProviderKey]?.state === 'connected' ? 'Choose from models returned by this provider. If none are listed, enter a model ID manually.' : 'Connect this provider to load its available models. You can still enter a model ID manually.'}</small></label></div><label>How much can this agent do?<select value={agentDraft.autonomy_level} onChange={(e) => setAgentDraft({ ...agentDraft, autonomy_level: e.target.value })}><option value="guarded">Guarded — ask before most actions</option><option value="balanced">Balanced — approval for sensitive actions</option><option value="high">High — broader autonomy within tool permissions</option></select></label><label>Instructions for this agent<textarea rows={5} value={agentDraft.system_prompt} onChange={(e) => setAgentDraft({ ...agentDraft, system_prompt: e.target.value })} required /></label><label>Welcome message<input value={agentDraft.welcome_message} onChange={(e) => setAgentDraft({ ...agentDraft, welcome_message: e.target.value })} /></label><div className="agent-controls-panel"><div><div className="eyebrow">CONVERSATION MEMORY</div><strong>Remember recent conversation context</strong><p className="muted">When enabled, the agent can refer to recent messages in this same conversation. It cannot use memory to bypass permissions.</p></div><label className="switch-row"><span>Use conversation memory</span><input type="checkbox" checked={memoryEnabled} onChange={(e) => setMemoryEnabled(e.target.checked)} /></label>{memoryEnabled && <label>Recent messages to remember<select value={memoryTurns} onChange={(e) => setMemoryTurns(e.target.value)}><option value="6">6 messages</option><option value="12">12 messages</option><option value="20">20 messages</option></select></label>}</div><div className="agent-controls-panel"><div><div className="eyebrow">INTERNET ACCESS</div><strong>Control web search for this agent</strong><p className="muted">Choose when this agent may search public websites. Grounded searches count toward the organisation’s AI usage allowance and hard spending cap. This permission does not grant business-action access.</p></div><label>Web browsing permission<select value={webBrowsingMode} onChange={(e) => setWebBrowsingMode(e.target.value as 'off' | 'when_requested' | 'automatic')}><option value="off">Off — never search</option><option value="when_requested">When asked — search only on explicit request</option><option value="automatic">Automatic — search for current information</option></select><small className="field-help">Works with any AI provider included in your plan. Uses free public search sources, with source links when available. Public sources may occasionally throttle requests. Existing customer, task and approval permissions stay separate.</small></label></div><div className="agent-controls-panel"><div><div className="eyebrow">AGENT SKILLS</div><strong>Choose the skills this agent should use</strong><p className="muted">Skills guide how the agent reads knowledge, plans work and researches the web. They do not grant permission to change business records. Website reviews use public information here; authenticated browser checks need a connected browser MCP tool.</p></div>
          <label className="tool-toggle-row"><span><strong>Read documents and business knowledge</strong><small>Summarise relevant FAQs, saved documents and policies; identify source titles.</small></span><input type="checkbox" checked={agentSkillFlags.document_reading} onChange={(e) => setAgentSkillFlags({ ...agentSkillFlags, document_reading: e.target.checked })} /></label>
          <label className="tool-toggle-row"><span><strong>Planning and task breakdown</strong><small>Turn goals into steps, dependencies, risks and checkpoints. Planning alone does not execute actions.</small></span><input type="checkbox" checked={agentSkillFlags.business_planning} onChange={(e) => setAgentSkillFlags({ ...agentSkillFlags, business_planning: e.target.checked })} /></label>
          <label className="tool-toggle-row"><span><strong>Web research</strong><small>Use public search sources when internet access is enabled above.</small></span><input type="checkbox" checked={agentSkillFlags.web_research} onChange={(e) => setAgentSkillFlags({ ...agentSkillFlags, web_research: e.target.checked })} /></label>
          <label className="tool-toggle-row"><span><strong>Website review</strong><small>Review public pages for content, SEO, accessibility and navigation. Private browser testing requires a browser MCP connection.</small></span><input type="checkbox" checked={agentSkillFlags.website_review} onChange={(e) => setAgentSkillFlags({ ...agentSkillFlags, website_review: e.target.checked })} /></label>
        </div>
        <div className="agent-controls-panel"><div><div className="eyebrow">AGENT TOOLS</div><strong>Choose what this agent is allowed to do</strong><p className="muted">Customer records and follow-up tasks always require a business owner or admin to approve each action.</p></div><label className="tool-toggle-row"><span><strong>Search customers</strong><small>Read-only lookup by name or email</small></span><input type="checkbox" checked={agentToolFlags.search_customers} onChange={(e) => setAgentToolFlags({ ...agentToolFlags, search_customers: e.target.checked })} /></label><label className="tool-toggle-row"><span><strong>Create customer records</strong><small>Approval required before a record is added · Business only</small></span><input type="checkbox" checked={agentToolFlags.create_customer} disabled={subscription?.plan_code !== 'business'} onChange={(e) => setAgentToolFlags({ ...agentToolFlags, create_customer: e.target.checked })} /></label><label className="tool-toggle-row"><span><strong>Create follow-up tasks</strong><small>Approval required before a task is created · Growth and Business</small></span><input type="checkbox" checked={agentToolFlags.create_follow_up} disabled={!(['growth', 'business'].includes(subscription?.plan_code ?? 'starter'))} onChange={(e) => setAgentToolFlags({ ...agentToolFlags, create_follow_up: e.target.checked })} /></label></div><Notice kind="info">Your agent can only use the tools you turn on. Sensitive actions remain protected by human approval.</Notice><div className="modal-actions"><button type="button" className="button ghost" onClick={() => setAgentModal(false)}>Cancel</button><button className="button primary" disabled={busy}>{busy ? 'Saving…' : editingAgent ? 'Save changes' : 'Create agent'}<ArrowUpRight size={15} /></button></div></form></section></div>}

    {chatAgent && <div className="modal-backdrop chat-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setChatAgent(null); }}><section className="chat-modal"><div className="modal-heading"><div className="chat-heading-group"><div className="chat-title"><div className="agent-avatar"><Bot size={19} /></div><div className="chat-heading-copy"><h2>{chatAgent.name}</h2><small>{pretty(chatAgent.model_provider)} · {chatAgent.model_name}</small></div></div><div className={'chat-access-pill ' + (chatBrowsingMode === 'off' ? 'off' : 'on')}><Globe size={13} /><span>{chatBrowsingMode === 'off' ? 'Web search off' : chatBrowsingMode === 'when_requested' ? 'Search when asked' : 'Automatic search'}</span></div></div><div className="chat-header-actions">{(role === 'owner' || role === 'admin') && <button className="chat-settings-link" onClick={openChatAgentSettings}><Settings size={13} /> Access</button>}<button className="icon-button" onClick={() => setChatAgent(null)} aria-label="Close test conversation"><X size={17} /></button></div></div><div className="chat-history-bar"><div className="chat-history-heading"><div><strong><History size={14} /> Recent chats</strong><small>{chatHistory.length ? 'Continue a previous conversation' : 'Your new conversations will be saved here'}</small></div><button type="button" className="button ghost small" onClick={() => { setChatConversationId(''); setChatProviderNotice(''); setChatMessages([]); setChatDraft(''); setChatSources([]); setChatSearchQueries([]); setChatSearchSuggestionHtml(''); setChatError(''); setChatFailureCode(''); setChatRetryable(false); setChatRetryMessage(''); }}><MessageSquarePlus size={14} /> New chat</button></div>{chatHistoryLoading ? <div className="chat-history-empty">Loading your recent chats…</div> : chatHistory.length ? <div className="chat-history-list">{chatHistory.map((item) => <button type="button" key={item.id} className={'chat-history-item ' + (chatConversationId === item.id ? 'active' : '')} onClick={() => void resumeChatConversation(item)}><span className="chat-history-item-copy"><strong>{item.subject || 'Conversation'}</strong><small>{dateLabel(item.last_message_at ?? item.created_at)}</small></span><span className="chat-history-continue">{chatConversationId === item.id ? 'Open' : 'Continue'}</span></button>)}</div> : <div className="chat-history-empty">No previous test chats for this agent yet.</div>}</div>{channels.some((item) => item.agent_id === chatAgent.id && item.status === 'connected') && <label className="chat-channel-select">Test as channel<select value={testChannelId} onChange={(e) => { setTestChannelId(e.target.value); setChatConversationId(''); setChatMessages([]); void loadChatHistory(chatAgent, e.target.value); }}><option value="">Agent preview (no channel)</option>{channels.filter((item) => item.agent_id === chatAgent.id && item.status === 'connected').map((item) => <option key={item.id} value={item.id}>{item.display_name} · {pretty(item.channel_type)}</option>)}</select></label>}{chatProviderNotice && <div className="chat-fallback-note"><Sparkles size={14} /><span>{chatProviderNotice}</span></div>}<div ref={chatMessagesRef} className="chat-messages" role="log" aria-label="Conversation messages" aria-live="polite" aria-relevant="additions text">{chatMessages.length ? chatMessages.map((item, index) => <div className={'chat-line ' + item.role} key={item.role + index}><small>{item.role === 'assistant' ? chatAgent.name : 'You'}</small><p>{item.content}</p></div>) : <div className="chat-welcome"><div className="agent-avatar"><Sparkles size={19} /></div><strong>{chatAgent.welcome_message}</strong><span>Send a message to see how your agent responds.</span></div>}{chatBusy && <div className="typing" role="status"><i /><i /><i /> {chatIsSearchRequest ? 'Searching the web and preparing a reply…' : 'Preparing a reply…'}</div>}{chatError && <div role="alert" className={'chat-error-card ' + (chatFailureCode === 'web_browsing_disabled' || chatFailureCode === 'web_browsing_requires_google' ? 'access-error' : '')}><div className="chat-error-heading"><AlertCircle size={17} /><div><strong>{chatFailureCode === 'web_browsing_disabled' ? 'Web search is disabled' : chatFailureCode === 'provider_timeout' ? 'The AI provider took too long' : chatFailureCode === 'provider_network_error' ? 'Connection interrupted' : chatRetryable ? 'The reply was interrupted' : 'Could not complete this request'}</strong><p>{chatError}</p></div></div><div className="chat-error-actions">{chatRetryable && chatRetryMessage && <button type="button" className="button ghost small" disabled={chatBusy} onClick={() => void retryTestMessage()}><RefreshCw size={13} /> Try again</button>}{(chatFailureCode === 'web_browsing_disabled' || chatFailureCode === 'web_browsing_requires_google') && (role === 'owner' || role === 'admin') && <button type="button" className="button ghost small" onClick={openChatAgentSettings}><Settings size={13} /> Open agent settings</button>}</div></div>}{chatSources.length > 0 && <div className="grounding-sources"><strong>Sources</strong>{chatSources.map((source) => <a key={source.url} href={source.url} target="_blank" rel="noreferrer">{source.title}</a>)}</div>}{chatSearchSuggestionHtml && <iframe title="Search suggestions" sandbox="" srcDoc={chatSearchSuggestionHtml} style={{width:'100%',height:88,border:0,background:'transparent'}} />}</div>{draftRequestsWebSearch && !chatError && <div className={'chat-search-hint ' + (chatBrowsingMode === 'off' ? 'disabled' : 'ready')}><Globe size={15} /><span>{chatBrowsingMode === 'off' ? 'This request needs web search, but browsing is off for this agent.' : 'This message will include current public web information where relevant. AI model usage still counts toward your subscription allowance.'}</span>{chatBrowsingMode === 'off' && (role === 'owner' || role === 'admin') && <button type="button" onClick={openChatAgentSettings}>Enable</button>}</div>}<form className="chat-compose" onSubmit={sendTestMessage}><textarea ref={chatComposerRef} className="chat-input" rows={1} value={chatDraft} onChange={(e) => { setChatDraft(e.target.value); if (chatError) { setChatError(''); setChatFailureCode(''); setChatRetryable(false); setChatRetryMessage(''); } }} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} placeholder="Message your agent… (Enter to send, Shift+Enter for a new line)" aria-label="Message your agent" disabled={chatBusy} /><button className="button primary" type="submit" aria-label="Send message" title="Send message" disabled={chatBusy || !chatDraft.trim()}>{chatBusy ? <RefreshCw size={16} className="spin" /> : <Send size={16} />}</button></form><small className="chat-footnote"><ShieldCheck size={13} /> {channels.find((item) => item.id === testChannelId)?.channel_type === 'telegram' ? 'Telegram simulation only — this preview does not send real bot messages or verify your staff identity. Test commands in the real Telegram bot.' : 'Preview only — this chat does not send external messages or execute business actions.'}</small></section></div>}
  </div>;
}

function Brand() {
  return <div className="brand" aria-label="Goke AI AgentFlow">
    <div className="brand-mark" aria-hidden="true">
      <svg className="brand-symbol" viewBox="0 0 96 96" xmlns="http://www.w3.org/2000/svg" focusable="false">
        <defs>
          <linearGradient id="agentflow-mark-blue" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#38d9ff" />
            <stop offset="1" stopColor="#087ce8" />
          </linearGradient>
          <radialGradient id="agentflow-mark-core" cx="35%" cy="25%" r="85%">
            <stop offset="0" stopColor="#123e85" />
            <stop offset="1" stopColor="#061735" />
          </radialGradient>
          <linearGradient id="agentflow-mark-spark" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ffe46b" />
            <stop offset="1" stopColor="#ff9f00" />
          </linearGradient>
        </defs>
        <path d="M48 3.5 88 26.5v43L48 92.5 8 69.5v-43Z" fill="none" stroke="#15345d" strokeWidth="1.8" opacity=".72" />
        <g fill="none" stroke="url(#agentflow-mark-blue)" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M48 33V26.5M60.2 41l7.1-4.1M60.2 55l7.1 4.1M48 63v7.5M35.8 55l-7.1 4.1M35.8 41l-7.1-4.1" />
        </g>
        <g fill="#071a42" stroke="url(#agentflow-mark-blue)" strokeWidth="2.1" strokeLinejoin="round">
          <path d="M48 7.5 56 12.1v9.2L48 25.9 40 21.3v-9.2Z" />
          <path d="m75.7 23.5 8 4.6v9.2l-8 4.6-8-4.6v-9.2Z" />
          <path d="m75.7 55.5 8 4.6v9.2l-8 4.6-8-4.6v-9.2Z" />
          <path d="M48 71.5 56 76.1v9.2L48 89.9 40 85.3v-9.2Z" />
          <path d="m20.3 55.5 8 4.6v9.2l-8 4.6-8-4.6v-9.2Z" />
          <path d="m20.3 23.5 8 4.6v9.2l-8 4.6-8-4.6v-9.2Z" />
        </g>
        <g fill="#28d5ff" stroke="none">
          <circle cx="48" cy="14.7" r="2.1" />
          <circle cx="75.7" cy="30.7" r="2.1" />
          <circle cx="75.7" cy="62.7" r="2.1" />
          <circle cx="48" cy="78.7" r="2.1" />
          <circle cx="20.3" cy="62.7" r="2.1" />
          <circle cx="20.3" cy="30.7" r="2.1" />
        </g>
        <g fill="none" stroke="#28d5ff" strokeWidth="2" strokeLinecap="round">
          <path d="M43.8 21.5c.6-3.1 2-4.5 4.2-4.5s3.6 1.4 4.2 4.5" />
          <path d="M71.5 37.5c.6-3.1 2-4.5 4.2-4.5s3.6 1.4 4.2 4.5" />
          <path d="M71.5 69.5c.6-3.1 2-4.5 4.2-4.5s3.6 1.4 4.2 4.5" />
          <path d="M43.8 85.5c.6-3.1 2-4.5 4.2-4.5s3.6 1.4 4.2 4.5" />
          <path d="M16.1 69.5c.6-3.1 2-4.5 4.2-4.5s3.6 1.4 4.2 4.5" />
          <path d="M16.1 37.5c.6-3.1 2-4.5 4.2-4.5s3.6 1.4 4.2 4.5" />
        </g>
        <circle cx="48" cy="48" r="14.5" fill="url(#agentflow-mark-core)" stroke="url(#agentflow-mark-blue)" strokeWidth="3" />
        <path d="M48 37.7c1.8 6.1 3.1 8.5 9.3 10.3-6.2 1.8-7.5 4.2-9.3 10.3-1.8-6.1-3.1-8.5-9.3-10.3 6.2-1.8 7.5-4.2 9.3-10.3Z" fill="url(#agentflow-mark-spark)" />
      </svg>
    </div>
    <span className="brand-lockup"><span className="brand-name">Goke AI</span><small className="brand-product">AGENTFLOW</small></span>
  </div>;
}
function PageHeading({ eyebrow, title, text, action }: { eyebrow: string; title: string; text: string; action?: ReactNode }) { return <div className="page-heading"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p className="muted">{text}</p></div>{action}</div>; }
function PanelTitle({ eyebrow, title, action }: { eyebrow: string; title: string; action?: ReactNode }) { return <div className="panel-heading"><div><div className="eyebrow">{eyebrow}</div><h3>{title}</h3></div>{action}</div>; }
function Notice({ kind, children }: { kind: 'error' | 'success' | 'info'; children: ReactNode }) { return <div className={'notice ' + kind}>{kind === 'error' ? <AlertCircle size={16} /> : kind === 'success' ? <CheckCircle2 size={16} /> : <ShieldCheck size={16} />}<span>{children}</span></div>; }
function StatusTag({ value }: { value: string }) { return <span className={'status-tag ' + value}>{statusLabel(value)}</span>; }
function Empty({ icon: Icon, title, text, action, onClick }: { icon: typeof Activity; title: string; text: string; action?: string; onClick?: () => void }) { return <div className="empty-state"><div className="empty-icon"><Icon size={21} /></div><strong>{title}</strong><p>{text}</p>{action && onClick && <button className="button ghost small" onClick={onClick}>{action}<ArrowUpRight size={13} /></button>}</div>; }
function AgentRow({ agent, onEdit, onTest, canEdit }: { agent: Agent; onEdit: () => void; onTest: () => void; canEdit: boolean }) { return <div className="agent-row"><div className="agent-avatar"><Bot size={18} /></div><div className="grow"><strong>{agent.name}</strong><small>{pretty(agent.agent_type)} · {pretty(agent.model_provider)}</small></div><StatusTag value={agent.status} /><button className="icon-button" onClick={onTest} title="Test agent"><MessageCircle size={15} /></button>{canEdit && <button className="icon-button" onClick={onEdit} title="Edit agent"><MoreHorizontal size={17} /></button>}</div>; }
function Detail({ label, value }: { label: string; value: string }) { return <div className="detail-row"><span>{label}</span><strong>{value}</strong></div>; }
function Integration({ title, detail, ready, providerStatus, checking }: { title: string; detail: string; ready: boolean; providerStatus?: ProviderStatus; checking?: boolean }) {
  const state = providerStatus?.state ?? (checking ? 'checking' : ready ? 'connected' : 'not_configured');
  const modelNote = providerStatus?.state === 'connected' && providerStatus.models?.length ? ` ${providerStatus.models.length} available models found.` : '';
  const message = providerStatus ? providerStatus.message + modelNote : checking ? 'Checking connection…' : detail;
  return <div className="integration-row"><div><strong>{title}</strong><small>{message}</small></div><StatusTag value={state} /></div>;
}
function SystemRow({ label, status, online }: { label: string; status: string; online: boolean }) { return <div className="system-row"><span><i className={'status-dot ' + (online ? 'online' : '')} />{label}</span><small>{status}</small></div>; }
function Starter({ number, title, note, onClick }: { number: string; title: string; note: string; onClick: () => void }) { return <button onClick={onClick}><b>{number}</b><span><strong>{title}</strong><small>{note}</small></span><ArrowUpRight size={14} /></button>; }
