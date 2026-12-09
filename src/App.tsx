import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  Activity, AlertCircle, ArrowUpRight, Bot, Check, CheckCircle2, ChevronDown,
  Command, CreditCard, Database, FileText, Globe, LayoutDashboard, LogOut,
  MessageCircle, MessageSquare, MoreHorizontal, Plus, RefreshCw, Search, Send,
  Settings, ShieldCheck, Sparkles, Trash2, X, Zap, Users, ListTodo,
} from 'lucide-react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './lib/supabase';

type Page = 'overview' | 'agents' | 'customers' | 'tasks' | 'knowledge' | 'channels' | 'inbox' | 'approvals' | 'usage' | 'settings';
type Agent = {
  id: string; organization_id: string; name: string; description: string; agent_type: string;
  status: string; autonomy_level: string; model_provider: string; model_name: string;
  system_prompt: string; welcome_message: string;
};
type Channel = { id: string; display_name: string; channel_type: string; status: string; created_at: string; agent_id: string };
type Knowledge = { id: string; title: string; source_type: string; content: string; status: string; created_at: string; agent_id: string | null };
type Conversation = { id: string; subject: string | null; status: string; last_message_at: string | null; created_at: string; agent_id: string };
type Approval = { id: string; action_summary: string; tool_key: string; status: string; created_at: string; agent_id: string };
type Usage = { id: string; event_type: string; quantity: number; unit: string; created_at: string };
type UsageSummary = { monthStart: string; monthEnd?: string; requestCount: number; failedRequests?: number; totalRequests?: number; totalTokens: number; inputTokens: number; outputTokens: number; estimatedCostUsd?: number; knownCostEvents?: number; costDisclaimer?: string; byProvider: Record<string, { requests: number; failedRequests?: number; tokens: number; estimatedCostUsd?: number; knownCostEvents?: number }>; truncated?: boolean };
type Customer = { id: string; full_name: string | null; email: string | null; phone: string | null; created_at: string };
type AgentTask = { id: string; title: string; description: string; status: string; due_at: string | null; created_at: string; agent_id: string };
type PlanPrice = { plan_code: 'starter' | 'growth' | 'business'; display_name: string; amount: number; firstPaymentAmount: number; discountPercent: number; currency: string; interval: string };
type ChatMessage = { role: 'user' | 'assistant'; content: string };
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
  { id: 'channels', label: 'Channels', icon: Globe },
  { id: 'approvals', label: 'Action approvals', icon: ShieldCheck },
  { id: 'usage', label: 'Plan & billing', icon: CreditCard },
  { id: 'settings', label: 'Settings', icon: Settings }
];
const blankAgent = {
  name: '', description: '', agent_type: 'customer_support', status: 'draft',
  autonomy_level: 'balanced', model_provider: 'openai', model_name: 'gpt-4.1-mini',
  system_prompt: 'You are a helpful business assistant. Use trusted business knowledge. Never claim an action was completed unless the system confirms it. Ask for approval before sensitive actions.',
  welcome_message: 'Hello! How can I help you today?'
};
const pageTitle: Record<Page, string> = {
  overview: 'Overview', agents: 'AI agents', customers: 'Customers', tasks: 'Tasks', knowledge: 'Business knowledge',
  channels: 'Channels', inbox: 'Inbox', approvals: 'Action approvals',
  usage: 'Plan & billing', settings: 'Business settings'
};

const initials = (text: string) => text.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('') || 'AF';
const pretty = (text: string) => text.replace(/_/g, ' ').replace(/\b\w/g, (character: string) => character.toUpperCase());
const statusLabel = (value: string) => ({ active: 'Running', draft: 'Not launched', connected: 'Connected', not_connected: 'Not connected', not_configured: 'Not connected', invalid_key: 'Invalid key', access_denied: 'Access denied', rate_limited: 'Rate limited', unavailable: 'Unavailable', checking: 'Checking', needs_attention: 'Check connection', paused: 'Paused', archived: 'Archived', pending: 'Needs review', approved: 'Approved', executed: 'Completed', rejected: 'Declined', expired: 'Expired', open: 'Open', in_progress: 'In progress', completed: 'Completed', cancelled: 'Cancelled', error: 'Needs your attention', trial: 'Trial', past_due: 'Payment needed', canceled: 'Canceled' } as Record<string, string>)[value] ?? pretty(value);
const dateLabel = (value?: string | null) => value ? new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(new Date(value)) : '—';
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
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [tasks, setTasks] = useState<AgentTask[]>([]);
  const [customerSearch, setCustomerSearch] = useState('');
  const [customerFormOpen, setCustomerFormOpen] = useState(false);
  const [customerDraft, setCustomerDraft] = useState({ full_name: '', email: '', phone: '' });
  const [customerSaving, setCustomerSaving] = useState(false);
  const [taskFilter, setTaskFilter] = useState('all');
  const [usage, setUsage] = useState<Usage[]>([]);
  const [monthlyUsage, setMonthlyUsage] = useState<UsageSummary | null>(null);
  const [monthlyUsageLoading, setMonthlyUsageLoading] = useState(false);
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
  const [knowledgeTitle, setKnowledgeTitle] = useState('');
  const [knowledgeContent, setKnowledgeContent] = useState('');
  const [knowledgeAgent, setKnowledgeAgent] = useState('');
  const [channelName, setChannelName] = useState('');
  const [channelType, setChannelType] = useState('website');
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<{ id: string; role: string; content: string; created_at: string }[]>([]);
  const [chatAgent, setChatAgent] = useState<Agent | null>(null);
  const [chatConversationId, setChatConversationId] = useState('');
  const [chatDraft, setChatDraft] = useState('');
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatError, setChatError] = useState('');
  const [chatBusy, setChatBusy] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);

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
      setMonthlyUsage(data as UsageSummary);
    }
    setMonthlyUsageLoading(false);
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
    const [member, agentRows, channelRows, knowledgeRows, conversationRows, approvalRows, customerRows, taskRows, usageRows, sub, billing] = await Promise.all([
      supabase.from('organization_members').select('role').eq('organization_id', current.id).eq('user_id', session.user.id).maybeSingle(),
      supabase.from('agents').select('*').eq('organization_id', current.id).neq('status', 'archived').order('created_at', { ascending: false }),
      supabase.from('channels').select('id,display_name,channel_type,status,created_at,agent_id').eq('organization_id', current.id).order('created_at', { ascending: false }),
      supabase.from('knowledge_sources').select('id,title,source_type,content,status,created_at,agent_id').eq('organization_id', current.id).order('created_at', { ascending: false }),
      supabase.from('conversations').select('id,subject,status,last_message_at,created_at,agent_id').eq('organization_id', current.id).order('updated_at', { ascending: false }).limit(50),
      supabase.from('tool_approvals').select('id,action_summary,tool_key,status,created_at,agent_id').eq('organization_id', current.id).order('created_at', { ascending: false }).limit(50),
      supabase.from('customers').select('id,full_name,email,phone,created_at').eq('organization_id', current.id).order('created_at', { ascending: false }).limit(300),
      supabase.from('agent_tasks').select('id,title,description,status,due_at,created_at,agent_id').eq('organization_id', current.id).order('created_at', { ascending: false }).limit(300),
      supabase.from('usage_events').select('id,event_type,quantity,unit,created_at').eq('organization_id', current.id).order('created_at', { ascending: false }).limit(100),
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
    setSubscription(sub.data);
    setBusy(false);
    if (member.data?.role === 'owner' || member.data?.role === 'admin') void loadBillingCatalog(current.id);
  }

  useEffect(() => {
    if (session?.user) void loadBusinessAccount();
    else {
      setOrg(null); setAgents([]); setChannels([]); setKnowledge([]);
      setConversations([]); setApprovals([]); setCustomers([]); setTasks([]); setUsage([]); setHealth(null); setBillingPlans([]);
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

  function openAgentForm(agent?: Agent) {
    setEditingAgent(agent ?? null);
    setAgentDraft(agent ? {
      name: agent.name, description: agent.description ?? '', agent_type: agent.agent_type,
      status: agent.status, autonomy_level: agent.autonomy_level,
      model_provider: agent.model_provider,
      model_name: agent.model_provider === 'google' && /^gemini-2\.5-/i.test(agent.model_name) ? 'gemini-3.5-flash-lite' : agent.model_name,
      system_prompt: agent.system_prompt, welcome_message: agent.welcome_message
    } : { ...blankAgent });
    setAgentModal(true);
  }

  async function saveAgent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!org || !session?.user) return;
    if (agentDraft.name.trim().length < 2) { setError('Agent name must contain at least 2 characters.'); return; }
    setBusy(true); setError('');
    const payload = {
      organization_id: org.id, name: agentDraft.name.trim(), description: agentDraft.description.trim(),
      agent_type: agentDraft.agent_type, status: agentDraft.status, autonomy_level: agentDraft.autonomy_level,
      model_provider: agentDraft.model_provider, model_name: agentDraft.model_name.trim(),
      system_prompt: agentDraft.system_prompt.trim(), welcome_message: agentDraft.welcome_message.trim(), created_by: session.user.id
    };
    const result = editingAgent
      ? await supabase.from('agents').update(payload).eq('id', editingAgent.id).eq('organization_id', org.id)
      : await supabase.from('agents').insert(payload);
    if (result.error) setError(friendlyError(result.error, 'We could not save the agent. Please try again.'));
    else { setAgentModal(false); await loadBusinessAccount(); }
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
    if (knowledgeTitle.trim().length < 2 || knowledgeContent.trim().length < 8) { setError('Add a title and at least 8 characters of useful information.'); return; }
    setBusy(true);
    const { error: insertError } = await supabase.from('knowledge_sources').insert({
      organization_id: org.id, agent_id: knowledgeAgent || null, source_type: 'faq',
      title: knowledgeTitle.trim(), content: knowledgeContent.trim(), status: 'ready', created_by: session.user.id
    });
    if (insertError) setError(friendlyError(insertError, 'We could not save that information. Please try again.'));
    else { setKnowledgeTitle(''); setKnowledgeContent(''); setKnowledgeAgent(''); await loadBusinessAccount(); }
    setBusy(false);
  }

  async function saveChannel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!org || !agents.length) return;
    if (channelName.trim().length < 2) { setError('Enter a channel name.'); return; }
    setBusy(true);
    const { error: insertError } = await supabase.from('channels').insert({
      organization_id: org.id, agent_id: agents[0].id, channel_type: channelType,
      display_name: channelName.trim(), status: 'draft'
    });
    if (insertError) setError(friendlyError(insertError, 'We could not save that information. Please try again.'));
    else { setChannelName(''); await loadBusinessAccount(); }
    setBusy(false);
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
    if (name.length < 2) { setError('Enter the customer’s name.'); return; }
    if (!customerEmail && !phone) { setError('Add an email address or phone number so you can contact this customer.'); return; }
    setCustomerSaving(true); setError('');
    const { error: insertError } = await supabase.from('customers').insert({
      organization_id: org.id,
      full_name: name,
      email: customerEmail || null,
      phone: phone || null,
      metadata: {}
    });
    if (insertError) {
      setError(friendlyError(insertError, 'We could not add this customer. Please try again.'));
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

  async function openConversation(item: Conversation) {
    setConversation(item);
    const { data, error: messageError } = await supabase.from('messages')
      .select('id,role,content,created_at').eq('conversation_id', item.id).eq('organization_id', org?.id)
      .order('created_at', { ascending: true });
    if (messageError) setError(friendlyError(messageError, 'We could not load this conversation. Please try again.'));
    else setMessages(data ?? []);
  }

  async function sendTestMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!chatAgent || !org || !chatDraft.trim()) return;
    const message = chatDraft.trim(); setChatDraft('');
    setChatMessages((items) => [...items, { role: 'user', content: message }]);
    setChatBusy(true); setChatError('');
    const { data, error: invokeError } = await supabase.functions.invoke('agentflow-agent-chat', {
      body: { organizationId: org.id, agentId: chatAgent.id, conversationId: chatConversationId || undefined, message }
    });
    if (invokeError || !data?.reply) {
      const providerMessage = data?.error ?? (invokeError ? await responseErrorMessage(invokeError) : '');
      setChatError(providerMessage || friendlyError(invokeError, 'Your agent could not reply. Please try again.'));
    } else {
      setChatMessages((items) => [...items, { role: 'assistant', content: data.reply as string }]);
      setChatConversationId(data.conversationId as string);
      await loadBusinessAccount();
      if (role === 'owner' || role === 'admin') void loadUsageSummary(org.id);
    }
    setChatBusy(false);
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
  const agentTest = (agent: Agent) => { setChatAgent(agent); setChatConversationId(''); setChatMessages([]); setChatError(''); };

  function renderPage(): ReactNode {
    // This renderer is declared before the authentication/business-account guards below.
    // Narrow the nullable state again inside the closure for strict TypeScript.
    if (!org || !session) return null;

    if (page === 'overview') return <>
      <PageHeading eyebrow="BUSINESS OVERVIEW" title="Good to have you here." text="A clear view of what your agents are doing and what needs attention." action={(role === 'owner' || role === 'admin') ? <button className="button primary" onClick={() => openAgentForm()}><Plus size={16} /> Create an agent</button> : null} />
      <div className="metrics">{metric('Active agents', String(activeAgents), agents.length + ' in this business', Bot)}{metric('Open conversations', String(openConversations), conversations.length + ' recorded', MessageCircle)}{metric('Pending approvals', String(pendingApprovals), 'Waiting for your review', ShieldCheck)}{metric('Recent activity', String(usage.length), 'Actions recorded', Activity)}</div>
      <div className="overview-grid"><section className="panel"><PanelTitle eyebrow="YOUR AUTOMATION TEAM" title="Agents" action={<button className="button ghost small" onClick={() => setPage('agents')}>View all <ArrowUpRight size={14} /></button>} />{agents.length ? agents.slice(0, 5).map((agent) => <AgentRow key={agent.id} agent={agent} canEdit={role === 'owner' || role === 'admin'} onEdit={() => openAgentForm(agent)} onTest={() => agentTest(agent)} />) : <Empty icon={Bot} title="No agents yet" text="Your business owner or admin can create the first customer support, sales or operations agent." action={(role === 'owner' || role === 'admin') ? "Create an agent" : undefined} onClick={() => openAgentForm()} />}</section>
        <section className="panel"><PanelTitle eyebrow="YOUR BUSINESS" title="Needs your attention" action={<span className="count-pill">{pendingApprovals}</span>} />{pendingApprovals ? approvals.filter((item) => item.status === 'pending').slice(0, 4).map((item) => <div className="attention-row" key={item.id}><div className="attention-icon"><ShieldCheck size={17} /></div><div className="grow"><strong>{item.action_summary}</strong><small>{agentName(item.agent_id)} · {dateLabel(item.created_at)}</small></div><button className="icon-button" onClick={() => setPage('approvals')}><ArrowUpRight size={15} /></button></div>) : <div className="quiet-state"><CheckCircle2 size={22} /><strong>Nothing waiting for approval</strong><span>Sensitive action requests will appear here.</span></div>}<div className="panel-divider" /><SystemRow label="AI agent service" status={health?.status === 'ok' ? 'Ready' : 'Needs attention'} online={health?.status === 'ok'} />{(role === 'owner' || role === 'admin') && <SystemRow label="Protected data access" status={health?.databaseAdminConfigured ? 'Ready' : 'Needs your attention'} online={!!health?.databaseAdminConfigured} />}</section></div>
      <section className="panel starter"><div><div className="eyebrow">GETTING STARTED</div><h3>Build an agent that knows your business.</h3><p className="muted">Define its job, add trusted facts, then prepare the channel it will serve.</p></div><div className="starter-list"><Starter number="01" title="Create an agent" note="Choose what it helps with and what it can do" onClick={() => openAgentForm()} /><Starter number="02" title="Add business knowledge" note="FAQs, policies and product details" onClick={() => setPage('knowledge')} /><Starter number="03" title="Prepare a channel" note="Website, Telegram or WhatsApp" onClick={() => setPage('channels')} /></div></section>
    </>;

    if (page === 'agents') return <><PageHeading eyebrow="AGENT STUDIO" title="Build your digital team." text="Create helpful AI teammates and choose what each one is allowed to do." action={(role === 'owner' || role === 'admin') ? <button className="button primary" onClick={() => openAgentForm()}><Plus size={16} /> New agent</button> : null} />{agents.length ? <div className="agent-grid">{agents.map((agent) => <article className="agent-card" key={agent.id}><div className="agent-card-top"><div className="agent-avatar"><Bot size={20} /></div><StatusTag value={agent.status} /></div><h3>{agent.name}</h3><p>{agent.description || 'No description added yet.'}</p><div className="agent-meta"><span>{pretty(agent.agent_type)}</span><span>{pretty(agent.model_provider)} · {agent.model_name}</span><span>{pretty(agent.autonomy_level)} autonomy</span></div><div className="card-actions">{(role === 'owner' || role === 'admin') && <button className="button ghost small" onClick={() => openAgentForm(agent)}>Edit agent</button>}<button className="button dark small" onClick={() => agentTest(agent)}>Test agent <MessageCircle size={14} /></button>{(role === 'owner' || role === 'admin') && <button className="icon-button" aria-label="Archive agent" onClick={() => void archiveAgent(agent)}><Trash2 size={15} /></button>}</div></article>)}</div> : <Empty icon={Bot} title="No AI agents yet" text="Your business owner or admin can create an AI teammate for customer support, sales or daily operations." action={(role === 'owner' || role === 'admin') ? "Create your first agent" : undefined} onClick={() => openAgentForm()} />}</>;

    if (page === 'customers') {
      const term = customerSearch.trim().toLowerCase();
      const filtered = customers.filter((item) => [item.full_name, item.email, item.phone].some((value) => String(value ?? '').toLowerCase().includes(term)));
      return <><PageHeading eyebrow="CUSTOMER RECORDS" title="Know the people you serve." text="Keep customer contact details together for your team and agents." action={<div className="heading-actions">{(role === 'owner' || role === 'admin') && <button className="button primary" onClick={() => setCustomerFormOpen((open) => !open)}><Plus size={15} /> Add customer</button>}<span className="count-pill">{customers.length} customers</span></div>} />
        {customerFormOpen && (role === 'owner' || role === 'admin') && <section className="panel customer-form-panel"><PanelTitle eyebrow="NEW CUSTOMER" title="Add customer details" /><form className="customer-form" onSubmit={saveCustomer}><label>Customer name<input value={customerDraft.full_name} onChange={(event) => setCustomerDraft({ ...customerDraft, full_name: event.target.value })} placeholder="Full name" minLength={2} required /></label><label>Email address <span className="optional-label">Optional</span><input type="email" value={customerDraft.email} onChange={(event) => setCustomerDraft({ ...customerDraft, email: event.target.value })} placeholder="name@example.com" /></label><label>Phone number <span className="optional-label">Optional</span><input type="tel" value={customerDraft.phone} onChange={(event) => setCustomerDraft({ ...customerDraft, phone: event.target.value })} placeholder="Phone number" /></label><div className="form-actions"><button type="button" className="button ghost" onClick={() => setCustomerFormOpen(false)}>Cancel</button><button className="button primary" disabled={customerSaving}>{customerSaving ? 'Saving…' : 'Save customer'}</button></div><small className="field-help">Add at least an email address or phone number.</small></form></section>}
        <section className="panel"><div className="directory-toolbar"><div className="search-field"><Search size={16} /><input value={customerSearch} onChange={(event) => setCustomerSearch(event.target.value)} placeholder="Search customers by name, email or phone" /></div></div>
          {filtered.length ? filtered.map((item) => <div className="directory-row" key={item.id}><div className="directory-avatar">{initials(item.full_name || item.email || 'Customer')}</div><div className="grow"><strong>{item.full_name || 'Unnamed customer'}</strong><small>{item.email || 'No email added'}{item.phone ? ' · ' + item.phone : ''}</small></div><small className="muted">Added {dateLabel(item.created_at)}</small></div>) : <Empty icon={Users} title={term ? 'No matching customers' : 'No customers yet'} text={term ? 'Try another name, email address or phone number.' : 'Add a customer here, or approve a customer record suggested by an agent.'} />}
        </section></>;
    }

    if (page === 'tasks') {
      const filtered = tasks.filter((item) => taskFilter === 'all' || item.status === taskFilter);
      return <><PageHeading eyebrow="FOLLOW-UPS" title="Keep every task moving." text="See the follow-ups your agents have prepared and track their progress." action={<span className="count-pill">{tasks.filter((item) => !['completed','cancelled'].includes(item.status)).length} open</span>} />
        <section className="panel"><div className="directory-toolbar"><label className="filter-label">Show<select value={taskFilter} onChange={(event) => setTaskFilter(event.target.value)}><option value="all">All tasks</option><option value="open">Open</option><option value="in_progress">In progress</option><option value="completed">Completed</option><option value="cancelled">Cancelled</option></select></label></div>
          {filtered.length ? filtered.map((item) => <div className="task-row" key={item.id}><div className="task-symbol"><ListTodo size={17} /></div><div className="grow"><strong>{item.title}</strong><small>{item.description || 'No extra details'} · {agentName(item.agent_id)} · {dateLabel(item.created_at)}</small>{item.due_at && <small>Due {dateLabel(item.due_at)}</small>}</div><StatusTag value={item.status} />{(role === 'owner' || role === 'admin') && !['completed','cancelled'].includes(item.status) && <select className="task-status-select" aria-label={'Update ' + item.title} value={item.status} onChange={(event) => void updateTaskStatus(item, event.target.value)}><option value="open">Open</option><option value="in_progress">In progress</option><option value="completed">Completed</option><option value="cancelled">Cancelled</option></select>}</div>) : <Empty icon={ListTodo} title="No tasks to show" text="When an agent suggests a follow-up and an owner approves it, it will appear here." />}
        </section></>;
    }

    if (page === 'knowledge') return <><PageHeading eyebrow="BUSINESS KNOWLEDGE" title="Give your agents the facts." text="Store trusted answers, policies and product information in one place." /><div className="two-column">{(role === 'owner' || role === 'admin') ? <section className="panel"><PanelTitle eyebrow="ADD INFORMATION" title="Add business knowledge" /><form className="form-stack" onSubmit={saveKnowledge}><label>Title<input value={knowledgeTitle} onChange={(e) => setKnowledgeTitle(e.target.value)} placeholder="e.g. Screen replacement policy" required /></label><label>Assign to agent<select value={knowledgeAgent} onChange={(e) => setKnowledgeAgent(e.target.value)}><option value="">Available to all agents</option>{agents.map((agent) => <option key={agent.id} value={agent.id}>{agent.name}</option>)}</select></label><label>Knowledge<textarea rows={7} value={knowledgeContent} onChange={(e) => setKnowledgeContent(e.target.value)} placeholder="Add business facts, prices, process steps, opening hours, FAQs or policies." required /></label><button className="button primary wide" disabled={busy || !agents.length}><Plus size={15} /> Save knowledge source</button>{!agents.length && <small className="field-help">Create an agent first.</small>}</form></section> : <section className="panel"><PanelTitle eyebrow="BUSINESS KNOWLEDGE" title="Additions managed by your admin" /><Notice kind="info">You can view trusted business information here. Ask your business owner or admin to add or update it.</Notice></section>}<section className="panel"><PanelTitle eyebrow="SAVED INFORMATION" title="Business knowledge" action={<span className="count-pill">{knowledge.length}</span>} />{knowledge.length ? knowledge.map((item) => <div className="knowledge-row" key={item.id}><div className="file-icon"><FileText size={17} /></div><div className="grow"><strong>{item.title}</strong><small>{item.agent_id ? agentName(item.agent_id) : 'Shared with all agents'} · {dateLabel(item.created_at)}</small><p>{item.content.slice(0, 155)}{item.content.length > 155 ? '…' : ''}</p></div><StatusTag value={item.status} /></div>) : <Empty icon={Database} title="No sources saved" text="Add business FAQs and policies so agents can answer consistently." />}</section></div></>;

    if (page === 'channels') return <><PageHeading eyebrow="CUSTOMER CONTACT" title="Meet customers where they are." text="Choose where people can message your business and talk to your agents." />{(role === 'owner' || role === 'admin') ? <section className="panel channel-setup"><PanelTitle eyebrow="ADD A CHANNEL" title="Choose where customers can reach you" /><form className="channel-form" onSubmit={saveChannel}><label>Channel type<select value={channelType} onChange={(e) => setChannelType(e.target.value)}><option value="website">Website chat</option><option value="telegram">Telegram</option><option value="whatsapp">WhatsApp</option></select></label><label>Display name<input value={channelName} onChange={(e) => setChannelName(e.target.value)} placeholder="e.g. Main website" required /></label><div className="channel-agent-note"><Bot size={16} /> Assigned to: <strong>{agents[0]?.name ?? 'Create an agent first'}</strong></div><button className="button primary" disabled={busy || !agents.length}><Plus size={15} /> Add channel</button></form><Notice kind="info">This saves your channel choice. To receive real messages, its connection details must be added and checked in the next setup step.</Notice></section> : <Notice kind="info">Your business owner or admin manages channel setup. You can still view the channels available to your team.</Notice>}<div className="channel-grid">{[{ id: 'website', name: 'Website chat', description: 'Embed an assistant on your business website.', Icon: Globe }, { id: 'telegram', name: 'Telegram', description: 'Respond to customers and community questions.', Icon: Send }, { id: 'whatsapp', name: 'WhatsApp', description: 'Connect through the official WhatsApp Business Platform.', Icon: MessageCircle }].map((item) => <article className="channel-card" key={item.id}><div className="channel-icon"><item.Icon size={21} /></div><h3>{item.name}</h3><p>{item.description}</p><StatusTag value="not_connected" /></article>)}</div><section className="panel"><PanelTitle eyebrow="YOUR CHANNELS" title="Channels" action={<span className="count-pill">{channels.length}</span>} />{channels.length ? channels.map((item) => <div className="channel-row" key={item.id}><div className="channel-icon small-icon">{item.channel_type === 'website' ? <Globe size={17} /> : item.channel_type === 'telegram' ? <Send size={17} /> : <MessageCircle size={17} />}</div><div className="grow"><strong>{item.display_name}</strong><small>{pretty(item.channel_type)} · created {dateLabel(item.created_at)}</small></div><StatusTag value={item.status} /></div>) : <Empty icon={Globe} title="No channels added yet" text="Add a website, Telegram or WhatsApp channel to get started." />}</section></>;

    if (page === 'inbox') return <><PageHeading eyebrow="CUSTOMER MESSAGES" title="Keep every conversation in view." text="Read and manage messages from your connected channels." action={<span className="count-pill">{conversations.length} total</span>} /><div className="inbox panel"><div className="conversation-list">{conversations.length ? conversations.map((item) => <button className={'conversation-item ' + (conversation?.id === item.id ? 'selected' : '')} key={item.id} onClick={() => void openConversation(item)}><div className="conversation-avatar"><MessageCircle size={16} /></div><div className="grow"><strong>{item.subject || 'New conversation'}</strong><small>{agentName(item.agent_id)} · {dateLabel(item.last_message_at ?? item.created_at)}</small></div><i className={'tiny-status ' + item.status} /></button>) : <div className="empty-inbox"><MessageSquare size={22} /><strong>No conversations yet</strong><span>Messages appear after an agent has processed a test chat or a channel receives a message.</span></div>}</div><div className="conversation-view">{conversation ? <><div className="conversation-top"><div><strong>{conversation.subject || 'Conversation'}</strong><small>{agentName(conversation.agent_id)} · {pretty(conversation.status)}</small></div><button className="icon-button" onClick={() => setConversation(null)}><X size={16} /></button></div>{messages.length ? <div className="message-stack">{messages.map((item) => <div className={'message-bubble ' + item.role} key={item.id}><small>{pretty(item.role)}</small><p>{item.content}</p><small>{dateLabel(item.created_at)}</small></div>)}</div> : <div className="empty-inbox"><MessageSquare size={20} /><span>No messages are stored in this conversation.</span></div>}</> : <div className="empty-inbox large"><MessageCircle size={26} /><strong>Select a conversation</strong><span>Choose a conversation on the left to review its history.</span></div>}</div></div></>;

    if (page === 'approvals') return <><PageHeading eyebrow="ACTION APPROVALS" title="Review important actions." text="Your agents ask before making changes that need your permission." action={<span className="count-pill">{pendingApprovals} waiting</span>} /><section className="panel">{approvals.length ? approvals.map((item) => <div className="approval-row" key={item.id}><div className="approval-symbol"><ShieldCheck size={18} /></div><div className="grow"><strong>{item.action_summary}</strong><small>{agentName(item.agent_id)} · {dateLabel(item.created_at)}</small></div><StatusTag value={item.status} />{item.status === 'pending' && (role === 'owner' || role === 'admin') && <div className="approval-actions"><button className="button approve small" onClick={() => void decideApproval(item, 'approve')}><Check size={13} /> Approve</button><button className="button reject small" onClick={() => void decideApproval(item, 'reject')}>Reject</button></div>}</div>) : <Empty icon={ShieldCheck} title="Approval queue is clear" text="Sensitive action requests will appear here for an owner or admin to review." />}</section></>;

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
      {(role === 'owner' || role === 'admin') && <section className="panel"><PanelTitle eyebrow="THIS MONTH" title="AI usage overview" action={<button className="button ghost small" onClick={() => org && void loadUsageSummary(org.id)} disabled={monthlyUsageLoading}><RefreshCw size={13} className={monthlyUsageLoading ? 'spin' : ''} /> Refresh</button>} />{monthlyUsageLoading ? <div className="quiet-state">Calculating this month’s usage…</div> : monthlyUsage ? <><div className="metrics usage-summary-metrics">{metric('AI replies', String(monthlyUsage.requestCount), 'Successful agent messages', MessageCircle)}{metric('Total tokens', Number(monthlyUsage.totalTokens).toLocaleString(), 'Input + output', Activity)}{metric('Input tokens', Number(monthlyUsage.inputTokens).toLocaleString(), 'Sent to AI providers', ArrowUpRight)}{metric('Output tokens', Number(monthlyUsage.outputTokens).toLocaleString(), 'Returned by AI providers', Sparkles)}{metric('Estimated AI cost', Number(monthlyUsage.knownCostEvents ?? 0) > 0 ? `$${Number(monthlyUsage.estimatedCostUsd ?? 0).toFixed(4)}` : '—', Number(monthlyUsage.knownCostEvents ?? 0) > 0 ? 'USD · standard paid-tier estimate' : 'No supported price data yet', CreditCard)}</div><div className="usage-provider-list">{Object.entries(monthlyUsage.byProvider ?? {}).map(([provider, item]) => <div className="usage-row" key={provider}><div className="grow"><strong>{pretty(provider)}</strong><small>{item.requests} requests</small></div><strong>{Number(item.tokens).toLocaleString()} tokens</strong><small>{Number(item.knownCostEvents ?? 0) > 0 && typeof item.estimatedCostUsd === 'number' ? `$${item.estimatedCostUsd.toFixed(4)} estimated` : 'Cost estimate unavailable'}</small></div>)}</div>{monthlyUsage.truncated && <Notice kind="info">This is a partial monthly total. Contact support for a complete export.</Notice>}<p className="connection-note">{Number(monthlyUsage.failedRequests ?? 0)} failed attempts this month. {monthlyUsage.costDisclaimer ?? 'Usage totals cover the current calendar month. Cost figures are estimates, not provider invoices.'} Monthly plan limits are not yet enforced.</p></> : <Notice kind="info">Monthly usage is not available at the moment. Refresh to try again.</Notice>}</section>}
      <section className="panel"><PanelTitle eyebrow="RECENT ACTIVITY" title="AI usage" action={<span className="count-pill">{usage.length}</span>} />{usage.length ? usage.map((item) => <div className="usage-row" key={item.id}><div className="usage-symbol"><Activity size={16} /></div><div className="grow"><strong>{pretty(item.event_type)}</strong><small>{Number(item.quantity).toLocaleString()} {item.unit} · {dateLabel(item.created_at)}</small></div><small className="muted">Saved</small></div>) : <Empty icon={Activity} title="No activity yet" text="Your agent activity will appear here as your team starts using it." />}</section>
    </>;

    return <><PageHeading eyebrow="BUSINESS SETTINGS" title="Manage your business account." text="Update your business details and see which services are ready to use." /><div className="two-column"><section className="panel"><PanelTitle eyebrow="BUSINESS PROFILE" title={org.name} /><Detail label="Business name" value={org.name} /><Detail label="Business ID" value={org.slug} /><Detail label="Your role" value={pretty(role)} /><Detail label="Signed in as" value={session.user.email ?? ''} /><Detail label="Plan" value={pretty(subscription?.plan_code ?? 'starter') + ' · ' + statusLabel(subscription?.status ?? 'trial')} /></section><section className="panel"><PanelTitle eyebrow="YOUR CONNECTIONS" title="Services" /><Integration title="Goke AI AgentFlow" detail="Agent service" ready={health?.status === 'ok'} /><Integration title="OpenAI" detail="AI service" ready={!!health?.providers?.openai} providerStatus={health?.providerStatus?.openai} checking={healthLoading} /><Integration title="Anthropic" detail="AI service" ready={!!health?.providers?.anthropic} providerStatus={health?.providerStatus?.anthropic} checking={healthLoading} /><Integration title="Google AI" detail="AI service" ready={!!health?.providers?.google} providerStatus={health?.providerStatus?.google} checking={healthLoading} /><Integration title="Flutterwave" detail="Secure payments" ready={billingReady} /><button className="button ghost small full-width" disabled={healthLoading} onClick={() => { void loadHealth(); if (org && (role === 'owner' || role === 'admin')) void loadBillingCatalog(org.id); }}><RefreshCw size={14} className={healthLoading ? 'spin' : ''} /> {healthLoading ? 'Checking services…' : 'Refresh connection status'}</button><p className="connection-note">{health?.checkedAt ? `Last checked ${new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(health.checkedAt))}` : 'Connection checks run automatically when you open the app.'} Status checks do not use AI chat credits.</p></section></div>{(role === 'owner' || role === 'admin') && <section className="panel developer-panel"><PanelTitle eyebrow="DEVELOPER AREA" title="Technical checks" /><p className="muted">These details are for the business owner or administrator.</p><Detail label="Agent service" value={health?.status === 'ok' ? 'Operational' : 'Needs your attention'} /><Detail label="Protected data access" value={health?.databaseAdminConfigured ? 'Configured' : 'Check setup'} /><Detail label="Flutterwave payment key" value={billingReady ? 'Configured' : 'Not configured'} /><Detail label="Current build" value="Production web app" /></section>}<section className="panel account-panel"><div><div className="eyebrow">ACCOUNT SAFETY</div><h3>Your account is protected</h3><p className="muted">Your business information is kept separate and access is limited by each team member’s role.</p></div><button className="button danger-outline" onClick={() => void signOut()}><LogOut size={15} /> Sign out</button></section></>;
  }

  return <div className="app-shell">
    <aside className={'sidebar ' + (mobileMenu ? 'mobile-open' : '')}><Brand /><div className="business-switch"><div className="business-avatar">{initials(org.name)}</div><div className="business-copy"><strong>{org.name}</strong><small>{pretty(role)} · Business</small></div><ChevronDown size={14} /></div><div className="nav-caption">YOUR BUSINESS</div><nav className="side-nav">{navigation.map((item) => <button className={'nav-item ' + (page === item.id ? 'active' : '')} key={item.id} onClick={() => { setPage(item.id); setMobileMenu(false); }}><item.icon size={17} /><span>{item.label}</span>{item.id === 'approvals' && pendingApprovals > 0 && <b>{pendingApprovals}</b>}</button>)}</nav><div className="sidebar-bottom"><div className="plan-card"><Sparkles size={16} /><div><strong>{pretty(subscription?.plan_code ?? 'starter')} plan</strong><small>{statusLabel(subscription?.status ?? 'trial')}</small></div><ArrowUpRight size={14} /></div><div className="profile-row"><div className="profile-avatar">{initials(session.user.email ?? 'User')}</div><div className="profile-copy"><strong>{session.user.email}</strong><small>Business account</small></div><button className="icon-button inverse" onClick={() => void signOut()}><LogOut size={15} /></button></div></div></aside>
    {mobileMenu && <button className="mobile-scrim" aria-label="Close menu" onClick={() => setMobileMenu(false)} />}
    <main className="main-area"><header className="topbar"><div className="topbar-left"><button className="mobile-menu" onClick={() => setMobileMenu(true)}><Command size={18} /></button><div className="breadcrumb">Business <span>/</span> {pageTitle[page]}</div></div><div className="topbar-right"><span className="live-indicator"><i className={'status-dot ' + (health?.status === 'ok' ? 'online' : '')} />{health?.status === 'ok' ? 'AgentFlow ready' : 'AgentFlow checking'}</span><button className="icon-button" onClick={() => void loadBusinessAccount()} title="Refresh business account"><RefreshCw size={16} /></button><div className="topbar-avatar">{initials(session.user.email ?? 'User')}</div></div></header><div className="page-content">{error && <div className="notice error global-error"><AlertCircle size={16} /><span>{error}</span><button className="notice-close" onClick={() => setError('')}><X size={14} /></button></div>}{renderPage()}</div></main>

    {agentModal && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setAgentModal(false); }}><section className="modal-card"><div className="modal-heading"><div><div className="eyebrow">{editingAgent ? 'AGENT SETTINGS' : 'NEW AGENT'}</div><h2>{editingAgent ? 'Edit your agent' : 'Create an agent'}</h2></div><button className="icon-button" onClick={() => setAgentModal(false)}><X size={17} /></button></div><form className="form-stack" onSubmit={saveAgent}><label>Agent name<input value={agentDraft.name} onChange={(e) => setAgentDraft({ ...agentDraft, name: e.target.value })} placeholder="e.g. Customer Support" minLength={2} required /></label><label>Description<input value={agentDraft.description} onChange={(e) => setAgentDraft({ ...agentDraft, description: e.target.value })} placeholder="What should this agent own?" /></label><div className="form-grid"><label>What should this agent help with?<select value={agentDraft.agent_type} onChange={(e) => setAgentDraft({ ...agentDraft, agent_type: e.target.value })}><option value="customer_support">Customer support</option><option value="sales">Sales</option><option value="operations">Operations</option><option value="custom">Custom</option></select></label><label>Launch status<select value={agentDraft.status} onChange={(e) => setAgentDraft({ ...agentDraft, status: e.target.value })}><option value="draft">Draft</option><option value="active">Active</option><option value="paused">Paused</option></select></label></div><div className="form-grid"><label>AI service<select value={agentDraft.model_provider} onChange={(e) => { const provider = e.target.value as ProviderKey; const available = (health?.providerStatus?.[provider]?.models ?? []).filter((model) => provider !== 'google' || !/^gemini-2\.5-/i.test(model)); const preferred = provider === 'openai' ? available.find((model) => /mini/i.test(model)) : provider === 'anthropic' ? available.find((model) => /haiku/i.test(model)) : available.find((model) => model === 'gemini-3.5-flash-lite') ?? available.find((model) => /flash/i.test(model)); const suggested = preferred ?? available[0] ?? (provider === 'openai' ? 'gpt-4.1-mini' : provider === 'anthropic' ? 'claude-3-5-haiku-latest' : 'gemini-3.5-flash-lite'); setAgentDraft({ ...agentDraft, model_provider: provider, model_name: available.includes(agentDraft.model_name) ? agentDraft.model_name : suggested }); }}><option value="openai">OpenAI</option><option value="anthropic">Anthropic</option><option value="google">Google AI</option></select></label><label>AI model{(() => { const available = (health?.providerStatus?.[agentDraft.model_provider as ProviderKey]?.models ?? []).filter((model) => agentDraft.model_provider !== 'google' || !/^gemini-2\.5-/i.test(model)); const options = agentDraft.model_name && !available.includes(agentDraft.model_name) ? [agentDraft.model_name, ...available] : available; return options.length ? <select value={agentDraft.model_name} onChange={(e) => setAgentDraft({ ...agentDraft, model_name: e.target.value })} required>{options.map((model) => <option key={model} value={model}>{model}{model === agentDraft.model_name && !available.includes(model) ? ' · Current model' : ''}</option>)}</select> : <input value={agentDraft.model_name} onChange={(e) => setAgentDraft({ ...agentDraft, model_name: e.target.value })} required />; })()}<small className="field-help">{health?.providerStatus?.[agentDraft.model_provider as ProviderKey]?.state === 'connected' ? 'Choose from models returned by this provider. If none are listed, enter a model ID manually.' : 'Connect this provider to load its available models. You can still enter a model ID manually.'}</small></label></div><label>How much can this agent do?<select value={agentDraft.autonomy_level} onChange={(e) => setAgentDraft({ ...agentDraft, autonomy_level: e.target.value })}><option value="guarded">Guarded — ask before most actions</option><option value="balanced">Balanced — approval for sensitive actions</option><option value="high">High — broader autonomy within tool permissions</option></select></label><label>Instructions for this agent<textarea rows={5} value={agentDraft.system_prompt} onChange={(e) => setAgentDraft({ ...agentDraft, system_prompt: e.target.value })} required /></label><label>Welcome message<input value={agentDraft.welcome_message} onChange={(e) => setAgentDraft({ ...agentDraft, welcome_message: e.target.value })} /></label><Notice kind="info">Your agent can only use the tools you turn on. Important changes still need an owner or admin to approve them.</Notice><div className="modal-actions"><button type="button" className="button ghost" onClick={() => setAgentModal(false)}>Cancel</button><button className="button primary" disabled={busy}>{busy ? 'Saving…' : editingAgent ? 'Save changes' : 'Create agent'}<ArrowUpRight size={15} /></button></div></form></section></div>}

    {chatAgent && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setChatAgent(null); }}><section className="chat-modal"><div className="modal-heading"><div className="chat-title"><div className="agent-avatar"><Bot size={19} /></div><div><h2>{chatAgent.name}</h2><small>{pretty(chatAgent.model_provider)} · {chatAgent.model_name}</small></div></div><button className="icon-button" onClick={() => setChatAgent(null)}><X size={17} /></button></div><div className="chat-messages">{chatMessages.length ? chatMessages.map((item, index) => <div className={'chat-line ' + item.role} key={item.role + index}><small>{item.role === 'assistant' ? chatAgent.name : 'You'}</small><p>{item.content}</p></div>) : <div className="chat-welcome"><div className="agent-avatar"><Sparkles size={19} /></div><strong>{chatAgent.welcome_message}</strong><span>Send a message to see how your agent responds.</span></div>}{chatBusy && <div className="typing"><i /><i /><i /> Preparing a reply</div>}{chatError && <Notice kind="error">{chatError}</Notice>}</div><form className="chat-compose" onSubmit={sendTestMessage}><input value={chatDraft} onChange={(e) => setChatDraft(e.target.value)} placeholder="Write a test message…" disabled={chatBusy} /><button className="button primary" disabled={chatBusy || !chatDraft.trim()}><Send size={16} /></button></form><small className="chat-footnote"><ShieldCheck size={13} /> This preview does not execute external business actions.</small></section></div>}
  </div>;
}

function Brand() {
  return <div className="brand" aria-label="Goke AI AgentFlow">
    <div className="brand-mark" aria-hidden="true"><img src="/goke-ai-agentflow-mark.webp" alt="" /></div>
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
