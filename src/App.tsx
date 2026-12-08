import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import {
  Activity, AlertCircle, ArrowUpRight, Bot, Check, CheckCircle2, ChevronDown,
  Command, CreditCard, Database, FileText, Globe, LayoutDashboard, LogOut,
  MessageCircle, MessageSquare, MoreHorizontal, Plus, RefreshCw, Send,
  Settings, ShieldCheck, Sparkles, Trash2, X, Zap
} from 'lucide-react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './lib/supabase';

type Page = 'overview' | 'agents' | 'knowledge' | 'channels' | 'inbox' | 'approvals' | 'usage' | 'settings';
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
type ChatMessage = { role: 'user' | 'assistant'; content: string };

const navigation: { id: Page; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'agents', label: 'Agent studio', icon: Bot },
  { id: 'inbox', label: 'Conversation inbox', icon: MessageSquare },
  { id: 'knowledge', label: 'Knowledge library', icon: Database },
  { id: 'channels', label: 'Channels', icon: Globe },
  { id: 'approvals', label: 'Approvals', icon: ShieldCheck },
  { id: 'usage', label: 'Usage & billing', icon: CreditCard },
  { id: 'settings', label: 'Settings', icon: Settings }
];
const blankAgent = {
  name: '', description: '', agent_type: 'customer_support', status: 'draft',
  autonomy_level: 'balanced', model_provider: 'openai', model_name: 'gpt-4.1-mini',
  system_prompt: 'You are a helpful business assistant. Use trusted business knowledge. Never claim an action was completed unless the system confirms it. Ask for approval before sensitive actions.',
  welcome_message: 'Hello! How can I help you today?'
};
const pageTitle: Record<Page, string> = {
  overview: 'Overview', agents: 'Agent studio', knowledge: 'Knowledge library',
  channels: 'Channels', inbox: 'Conversation inbox', approvals: 'Approvals',
  usage: 'Usage & billing', settings: 'Workspace settings'
};

const initials = (text: string) => text.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('') || 'AF';
const pretty = (text: string) => text.replace(/_/g, ' ').replace(/\b\w/g, (character: string) => character.toUpperCase());
const dateLabel = (value?: string | null) => value ? new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(new Date(value)) : '—';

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
  const [usage, setUsage] = useState<Usage[]>([]);
  const [subscription, setSubscription] = useState<{ plan_code: string; status: string; currency: string } | null>(null);
  const [health, setHealth] = useState<{ status?: string; databaseAdminConfigured?: boolean; providers?: Record<string, boolean> } | null>(null);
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

  async function loadHealth() {
    try {
      const { data, error: invokeError } = await supabase.functions.invoke('agentflow-agent-chat', { body: { action: 'health' } });
      if (invokeError) throw invokeError;
      setHealth(data);
    } catch {
      setHealth({ status: 'unavailable' });
    }
  }

  async function loadWorkspace() {
    if (!session?.user) return;
    setBusy(true);
    setError('');
    const { data: organizations, error: organizationError } = await supabase
      .from('organizations').select('id,name,slug').order('created_at', { ascending: true }).limit(1);
    if (organizationError) {
      setError(organizationError.message);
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
    const [member, agentRows, channelRows, knowledgeRows, conversationRows, approvalRows, usageRows, sub] = await Promise.all([
      supabase.from('organization_members').select('role').eq('organization_id', current.id).eq('user_id', session.user.id).maybeSingle(),
      supabase.from('agents').select('*').eq('organization_id', current.id).neq('status', 'archived').order('created_at', { ascending: false }),
      supabase.from('channels').select('id,display_name,channel_type,status,created_at,agent_id').eq('organization_id', current.id).order('created_at', { ascending: false }),
      supabase.from('knowledge_sources').select('id,title,source_type,content,status,created_at,agent_id').eq('organization_id', current.id).order('created_at', { ascending: false }),
      supabase.from('conversations').select('id,subject,status,last_message_at,created_at,agent_id').eq('organization_id', current.id).order('updated_at', { ascending: false }).limit(50),
      supabase.from('tool_approvals').select('id,action_summary,tool_key,status,created_at,agent_id').eq('organization_id', current.id).order('created_at', { ascending: false }).limit(50),
      supabase.from('usage_events').select('id,event_type,quantity,unit,created_at').eq('organization_id', current.id).order('created_at', { ascending: false }).limit(100),
      supabase.from('subscriptions').select('plan_code,status,currency').eq('organization_id', current.id).maybeSingle()
    ]);
    setRole(member.data?.role ?? 'member');
    setAgents((agentRows.data ?? []) as Agent[]);
    setChannels((channelRows.data ?? []) as Channel[]);
    setKnowledge((knowledgeRows.data ?? []) as Knowledge[]);
    setConversations((conversationRows.data ?? []) as Conversation[]);
    setApprovals((approvalRows.data ?? []) as Approval[]);
    setUsage((usageRows.data ?? []) as Usage[]);
    setSubscription(sub.data);
    setBusy(false);
    void loadHealth();
  }

  useEffect(() => {
    if (session?.user) void loadWorkspace();
    else {
      setOrg(null); setAgents([]); setChannels([]); setKnowledge([]);
      setConversations([]); setApprovals([]); setUsage([]); setHealth(null);
    }
  }, [session?.user.id]);

  const activeAgents = useMemo(() => agents.filter((agent) => agent.status === 'active').length, [agents]);
  const openConversations = useMemo(() => conversations.filter((item) => ['open', 'waiting'].includes(item.status)).length, [conversations]);
  const pendingApprovals = useMemo(() => approvals.filter((item) => item.status === 'pending').length, [approvals]);
  const agentName = (id: string) => agents.find((agent) => agent.id === id)?.name ?? 'Agent';

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(''); setAuthNotice('');
    if (authMode === 'signup') {
      const { data, error: signUpError } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${window.location.origin}/`, data: { full_name: fullName.trim() } } });
      if (signUpError) setError(signUpError.message);
      else if (!data.session) setAuthNotice('Account created. Check your email to confirm it, then sign in.');
      else setAuthNotice('Account created. Set up your first workspace.');
    } else {
      const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
      if (signInError) setError(signInError.message);
    }
    setBusy(false);
  }

  async function createWorkspace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session?.user || orgName.trim().length < 2) return;
    setBusy(true); setError('');
    const baseSlug = orgName.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'workspace';
    const slug = baseSlug + '-' + crypto.randomUUID().slice(0, 5);
    const { error: insertError } = await supabase.from('organizations').insert({ name: orgName.trim(), slug, created_by: session.user.id });
    if (insertError) setError(insertError.message);
    else await loadWorkspace();
    setBusy(false);
  }

  function openAgentForm(agent?: Agent) {
    setEditingAgent(agent ?? null);
    setAgentDraft(agent ? {
      name: agent.name, description: agent.description ?? '', agent_type: agent.agent_type,
      status: agent.status, autonomy_level: agent.autonomy_level,
      model_provider: agent.model_provider, model_name: agent.model_name,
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
    if (result.error) setError(result.error.message);
    else { setAgentModal(false); await loadWorkspace(); }
    setBusy(false);
  }

  async function archiveAgent(agent: Agent) {
    if (!org || !window.confirm('Archive ' + agent.name + '?')) return;
    const { error: updateError } = await supabase.from('agents').update({ status: 'archived' }).eq('id', agent.id).eq('organization_id', org.id);
    if (updateError) setError(updateError.message); else await loadWorkspace();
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
    if (insertError) setError(insertError.message);
    else { setKnowledgeTitle(''); setKnowledgeContent(''); setKnowledgeAgent(''); await loadWorkspace(); }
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
    if (insertError) setError(insertError.message);
    else { setChannelName(''); await loadWorkspace(); }
    setBusy(false);
  }

  async function decideApproval(item: Approval, status: 'approved' | 'rejected') {
    if (!org || !session?.user) return;
    const { error: updateError } = await supabase.from('tool_approvals').update({
      status, reviewed_by: session.user.id, reviewed_at: new Date().toISOString()
    }).eq('id', item.id).eq('organization_id', org.id).eq('status', 'pending');
    if (updateError) setError(updateError.message); else await loadWorkspace();
  }

  async function openConversation(item: Conversation) {
    setConversation(item);
    const { data, error: messageError } = await supabase.from('messages')
      .select('id,role,content,created_at').eq('conversation_id', item.id).eq('organization_id', org?.id)
      .order('created_at', { ascending: true });
    if (messageError) setError(messageError.message);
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
      setChatError(data?.error ?? invokeError?.message ?? 'The agent did not return a response.');
    } else {
      setChatMessages((items) => [...items, { role: 'assistant', content: data.reply as string }]);
      setChatConversationId(data.conversationId as string);
      await loadWorkspace();
    }
    setChatBusy(false);
  }

  async function signOut() { await supabase.auth.signOut(); }

  if (authLoading) return <div className="boot"><div className="brand-mark"><Command size={22} /></div><span>Loading Goke AI AgentFlow</span></div>;

  if (!session) return <div className="auth-shell">
    <aside className="auth-aside"><Brand /><div className="auth-pitch"><div className="eyebrow light"><i className="pulse-dot" /> AGENT OPERATIONS PLATFORM</div><h1>Let your business move at the speed of <em>thought.</em></h1><p>Build AI agents that understand your business, support customers and handle repeatable work with the right permissions.</p><div className="proof"><span><b>01</b> Design your agents</span><span><b>02</b> Connect your channels</span><span><b>03</b> Keep every action accountable</span></div></div><small className="auth-footer">Built for ambitious teams · Nigeria + worldwide</small></aside>
    <main className="auth-main"><div className="auth-card"><div className="mobile-brand"><Brand /></div><div className="eyebrow">YOUR OPERATIONS, REIMAGINED</div><h2>{authMode === 'signin' ? 'Welcome back.' : 'Start building.'}</h2><p className="muted">{authMode === 'signin' ? 'Sign in to your Goke AI AgentFlow workspace.' : 'Create your account and launch your first workspace.'}</p><form className="form-stack" onSubmit={signIn}>{authMode === 'signup' && <label>Full name<input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Your name" required /></label>}<label>Email address<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" autoComplete="email" required /></label><label>Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} placeholder="At least 8 characters" required /></label>{error && <Notice kind="error">{error}</Notice>}{authNotice && <Notice kind="success">{authNotice}</Notice>}<button className="button primary wide" disabled={busy}>{busy ? 'Please wait…' : authMode === 'signin' ? 'Sign in' : 'Create account'}<ArrowUpRight size={16} /></button></form><div className="auth-switch">{authMode === 'signin' ? 'New to Goke AI AgentFlow?' : 'Already have an account?'} <button className="text-button" onClick={() => { setAuthMode(authMode === 'signin' ? 'signup' : 'signin'); setError(''); setAuthNotice(''); }}>{authMode === 'signin' ? 'Create an account' : 'Sign in instead'}</button></div><small className="auth-terms">Use Goke AI responsibly and keep customer data protected.</small></div></main>
  </div>;

  if (busy && !org) return <div className="boot"><div className="brand-mark"><RefreshCw size={20} /></div><span>Preparing your workspace</span></div>;

  if (!org) return <div className="onboarding"><div className="onboarding-brand"><Brand /></div><div className="onboarding-card"><div className="eyebrow"><Sparkles size={14} /> FIRST, YOUR WORKSPACE</div><h1>Where should your agents work?</h1><p className="muted">Create a workspace for your business. You will be its owner and can invite your team later.</p><form className="form-stack" onSubmit={createWorkspace}><label>Business or workspace name<input value={orgName} onChange={(e) => setOrgName(e.target.value)} placeholder="e.g. Tobi Tech" minLength={2} required /></label>{error && <Notice kind="error">{error}</Notice>}<button className="button primary wide" disabled={busy}>{busy ? 'Creating…' : 'Create workspace'}<ArrowUpRight size={16} /></button></form><div className="onboarding-note"><ShieldCheck size={16} /> Workspace data is isolated with database access policies.</div><button className="text-button signout" onClick={() => void signOut()}>Sign out</button></div></div>;

  const metric = (label: string, value: string, note: string, Icon: typeof Activity) => <div className="metric" key={label}><div className="metric-top"><span>{label}</span><i><Icon size={17} /></i></div><strong>{value}</strong><small>{note}</small></div>;
  const agentTest = (agent: Agent) => { setChatAgent(agent); setChatConversationId(''); setChatMessages([]); setChatError(''); };

  function renderPage(): ReactNode {
    // This renderer is declared before the authentication/workspace guards below.
    // Narrow the nullable state again inside the closure for strict TypeScript.
    if (!org || !session) return null;

    if (page === 'overview') return <>
      <PageHeading eyebrow="WORKSPACE OVERVIEW" title="Good to have you here." text="A clear view of what your agents are doing and what needs attention." action={<button className="button primary" onClick={() => openAgentForm()}><Plus size={16} /> Create an agent</button>} />
      <div className="metrics">{metric('Active agents', String(activeAgents), agents.length + ' total in workspace', Bot)}{metric('Open conversations', String(openConversations), conversations.length + ' recorded', MessageCircle)}{metric('Pending approvals', String(pendingApprovals), 'Human review queue', ShieldCheck)}{metric('Usage events', String(usage.length), 'Recorded platform activity', Activity)}</div>
      <div className="overview-grid"><section className="panel"><PanelTitle eyebrow="YOUR AUTOMATION TEAM" title="Agents" action={<button className="button ghost small" onClick={() => setPage('agents')}>View all <ArrowUpRight size={14} /></button>} />{agents.length ? agents.slice(0, 5).map((agent) => <AgentRow key={agent.id} agent={agent} onEdit={() => openAgentForm(agent)} onTest={() => agentTest(agent)} />) : <Empty icon={Bot} title="No agents yet" text="Create your first customer support, sales or operations agent." action="Create an agent" onClick={() => openAgentForm()} />}</section>
        <section className="panel"><PanelTitle eyebrow="CONTROL CENTRE" title="Needs attention" action={<span className="count-pill">{pendingApprovals}</span>} />{pendingApprovals ? approvals.filter((item) => item.status === 'pending').slice(0, 4).map((item) => <div className="attention-row" key={item.id}><div className="attention-icon"><ShieldCheck size={17} /></div><div className="grow"><strong>{item.action_summary}</strong><small>{agentName(item.agent_id)} · {dateLabel(item.created_at)}</small></div><button className="icon-button" onClick={() => setPage('approvals')}><ArrowUpRight size={15} /></button></div>) : <div className="quiet-state"><CheckCircle2 size={22} /><strong>Nothing waiting for approval</strong><span>Sensitive action requests will appear here.</span></div>}<div className="panel-divider" /><SystemRow label="AgentFlow AI service" status={health?.status === 'ok' ? 'Operational' : 'Check setup'} online={health?.status === 'ok'} /><SystemRow label="Server database access" status={health?.databaseAdminConfigured ? 'Configured' : 'Check setup'} online={!!health?.databaseAdminConfigured} /></section></div>
      <section className="panel starter"><div><div className="eyebrow">THE FIRST THREE MOVES</div><h3>Build an agent that knows your business.</h3><p className="muted">Define its job, add trusted facts, then prepare the channel it will serve.</p></div><div className="starter-list"><Starter number="01" title="Create an agent" note="Define its role and operating limits" onClick={() => openAgentForm()} /><Starter number="02" title="Add business knowledge" note="FAQs, policies and product details" onClick={() => setPage('knowledge')} /><Starter number="03" title="Prepare a channel" note="Website, Telegram or WhatsApp" onClick={() => setPage('channels')} /></div></section>
    </>;

    if (page === 'agents') return <><PageHeading eyebrow="AGENT STUDIO" title="Build your digital team." text="Configure specialist agents with clear responsibilities and bounded autonomy." action={<button className="button primary" onClick={() => openAgentForm()}><Plus size={16} /> New agent</button>} />{agents.length ? <div className="agent-grid">{agents.map((agent) => <article className="agent-card" key={agent.id}><div className="agent-card-top"><div className="agent-avatar"><Bot size={20} /></div><StatusTag value={agent.status} /></div><h3>{agent.name}</h3><p>{agent.description || 'No description added yet.'}</p><div className="agent-meta"><span>{pretty(agent.agent_type)}</span><span>{pretty(agent.model_provider)} · {agent.model_name}</span><span>{pretty(agent.autonomy_level)} autonomy</span></div><div className="card-actions"><button className="button ghost small" onClick={() => openAgentForm(agent)}>Configure</button><button className="button dark small" onClick={() => agentTest(agent)}>Test agent <MessageCircle size={14} /></button><button className="icon-button" aria-label="Archive agent" onClick={() => void archiveAgent(agent)}><Trash2 size={15} /></button></div></article>)}</div> : <Empty icon={Bot} title="Your agent studio is empty" text="Start with a customer support, sales or operations agent." action="Create your first agent" onClick={() => openAgentForm()} />}</>;

    if (page === 'knowledge') return <><PageHeading eyebrow="BUSINESS CONTEXT" title="Give your agents the facts." text="Store trusted answers, policies and product information in one place." /><div className="two-column"><section className="panel"><PanelTitle eyebrow="NEW SOURCE" title="Add business knowledge" /><form className="form-stack" onSubmit={saveKnowledge}><label>Title<input value={knowledgeTitle} onChange={(e) => setKnowledgeTitle(e.target.value)} placeholder="e.g. Screen replacement policy" required /></label><label>Assign to agent<select value={knowledgeAgent} onChange={(e) => setKnowledgeAgent(e.target.value)}><option value="">Available to all agents</option>{agents.map((agent) => <option key={agent.id} value={agent.id}>{agent.name}</option>)}</select></label><label>Knowledge<textarea rows={7} value={knowledgeContent} onChange={(e) => setKnowledgeContent(e.target.value)} placeholder="Add business facts, prices, process steps, opening hours, FAQs or policies." required /></label><button className="button primary wide" disabled={busy || !agents.length}><Plus size={15} /> Save knowledge source</button>{!agents.length && <small className="field-help">Create an agent first.</small>}</form></section><section className="panel"><PanelTitle eyebrow="SAVED SOURCES" title="Knowledge library" action={<span className="count-pill">{knowledge.length}</span>} />{knowledge.length ? knowledge.map((item) => <div className="knowledge-row" key={item.id}><div className="file-icon"><FileText size={17} /></div><div className="grow"><strong>{item.title}</strong><small>{item.agent_id ? agentName(item.agent_id) : 'Shared with all agents'} · {dateLabel(item.created_at)}</small><p>{item.content.slice(0, 155)}{item.content.length > 155 ? '…' : ''}</p></div><StatusTag value={item.status} /></div>) : <Empty icon={Database} title="No sources saved" text="Add business FAQs and policies so agents can answer consistently." />}</section></div></>;

    if (page === 'channels') return <><PageHeading eyebrow="CUSTOMER TOUCHPOINTS" title="Meet customers where they are." text="Create channel records and prepare integrations for your agents." /><section className="panel channel-setup"><PanelTitle eyebrow="ADD A CHANNEL" title="Channel connection" /><form className="channel-form" onSubmit={saveChannel}><label>Channel type<select value={channelType} onChange={(e) => setChannelType(e.target.value)}><option value="website">Website chat</option><option value="telegram">Telegram</option><option value="whatsapp">WhatsApp</option></select></label><label>Display name<input value={channelName} onChange={(e) => setChannelName(e.target.value)} placeholder="e.g. Main website" required /></label><div className="channel-agent-note"><Bot size={16} /> Assigned to: <strong>{agents[0]?.name ?? 'Create an agent first'}</strong></div><button className="button primary" disabled={busy || !agents.length}><Plus size={15} /> Save channel draft</button></form><Notice kind="info">Saving a channel does not mark it connected. Website, Telegram and WhatsApp connections need provider credentials and verified webhooks.</Notice></section><div className="channel-grid">{[{ id: 'website', name: 'Website chat', description: 'Embed an assistant on your business website.', Icon: Globe }, { id: 'telegram', name: 'Telegram', description: 'Respond to customers and community questions.', Icon: Send }, { id: 'whatsapp', name: 'WhatsApp', description: 'Connect through the official WhatsApp Business Platform.', Icon: MessageCircle }].map((item) => <article className="channel-card" key={item.id}><div className="channel-icon"><item.Icon size={21} /></div><h3>{item.name}</h3><p>{item.description}</p><StatusTag value="draft" /></article>)}</div><section className="panel"><PanelTitle eyebrow="YOUR CHANNELS" title="Connection records" action={<span className="count-pill">{channels.length}</span>} />{channels.length ? channels.map((item) => <div className="channel-row" key={item.id}><div className="channel-icon small-icon">{item.channel_type === 'website' ? <Globe size={17} /> : item.channel_type === 'telegram' ? <Send size={17} /> : <MessageCircle size={17} />}</div><div className="grow"><strong>{item.display_name}</strong><small>{pretty(item.channel_type)} · created {dateLabel(item.created_at)}</small></div><StatusTag value={item.status} /></div>) : <Empty icon={Globe} title="No channel records yet" text="Create a channel draft. It remains disconnected until its integration is verified." />}</section></>;

    if (page === 'inbox') return <><PageHeading eyebrow="CUSTOMER CONVERSATIONS" title="Keep every conversation in view." text="Review messages captured from connected channels." action={<span className="count-pill">{conversations.length} total</span>} /><div className="inbox panel"><div className="conversation-list">{conversations.length ? conversations.map((item) => <button className={'conversation-item ' + (conversation?.id === item.id ? 'selected' : '')} key={item.id} onClick={() => void openConversation(item)}><div className="conversation-avatar"><MessageCircle size={16} /></div><div className="grow"><strong>{item.subject || 'New conversation'}</strong><small>{agentName(item.agent_id)} · {dateLabel(item.last_message_at ?? item.created_at)}</small></div><i className={'tiny-status ' + item.status} /></button>) : <div className="empty-inbox"><MessageSquare size={22} /><strong>No conversations yet</strong><span>Messages appear after an agent has processed a test chat or a channel receives a message.</span></div>}</div><div className="conversation-view">{conversation ? <><div className="conversation-top"><div><strong>{conversation.subject || 'Conversation'}</strong><small>{agentName(conversation.agent_id)} · {pretty(conversation.status)}</small></div><button className="icon-button" onClick={() => setConversation(null)}><X size={16} /></button></div>{messages.length ? <div className="message-stack">{messages.map((item) => <div className={'message-bubble ' + item.role} key={item.id}><small>{pretty(item.role)}</small><p>{item.content}</p><small>{dateLabel(item.created_at)}</small></div>)}</div> : <div className="empty-inbox"><MessageSquare size={20} /><span>No messages are stored in this conversation.</span></div>}</> : <div className="empty-inbox large"><MessageCircle size={26} /><strong>Select a conversation</strong><span>Choose a conversation on the left to review its history.</span></div>}</div></div></>;

    if (page === 'approvals') return <><PageHeading eyebrow="HUMAN-IN-THE-LOOP CONTROL" title="Decisions stay accountable." text="Review actions that agents have requested permission to perform." action={<span className="count-pill">{pendingApprovals} pending</span>} /><section className="panel">{approvals.length ? approvals.map((item) => <div className="approval-row" key={item.id}><div className="approval-symbol"><ShieldCheck size={18} /></div><div className="grow"><strong>{item.action_summary}</strong><small>{agentName(item.agent_id)} · {pretty(item.tool_key)} · {dateLabel(item.created_at)}</small></div><StatusTag value={item.status} />{item.status === 'pending' && (role === 'owner' || role === 'admin') && <div className="approval-actions"><button className="button approve small" onClick={() => void decideApproval(item, 'approved')}><Check size={13} /> Approve</button><button className="button reject small" onClick={() => void decideApproval(item, 'rejected')}>Reject</button></div>}</div>) : <Empty icon={ShieldCheck} title="Approval queue is clear" text="Sensitive action requests will appear here for an owner or admin to review." />}</section></>;

    if (page === 'usage') return <><PageHeading eyebrow="ACCOUNT & CONSUMPTION" title="Know what your agents use." text="Review recorded activity and subscription state." /><div className="metrics">{metric('Recorded events', String(usage.length), 'All event types', Activity)}{metric('Agent messages', String(usage.filter((item) => item.event_type === 'agent_message').length), 'Recorded AI interactions', Zap)}{metric('Current plan', pretty(subscription?.plan_code ?? 'starter'), pretty(subscription?.status ?? 'trial'), CreditCard)}{metric('Currency', subscription?.currency ?? 'NGN', 'Workspace billing currency', CreditCard)}</div><section className="panel"><PanelTitle eyebrow="EVENT LOG" title="Recent usage" action={<span className="count-pill">{usage.length}</span>} />{usage.length ? usage.map((item) => <div className="usage-row" key={item.id}><div className="usage-symbol"><Activity size={16} /></div><div className="grow"><strong>{pretty(item.event_type)}</strong><small>{item.quantity} {item.unit} · {dateLabel(item.created_at)}</small></div><small className="muted">Recorded</small></div>) : <Empty icon={Activity} title="No usage recorded" text="Usage events will be added as agents process conversations." />}</section><Notice kind="info">Payment collection is not enabled yet. Flutterwave and Stripe need merchant credentials and verified payment webhooks before customers can be charged.</Notice></>;

    return <><PageHeading eyebrow="WORKSPACE CONTROL" title="Keep your workspace in order." text="Review your business identity and connection readiness." /><div className="two-column"><section className="panel"><PanelTitle eyebrow="BUSINESS PROFILE" title={org.name} /><Detail label="Workspace name" value={org.name} /><Detail label="Workspace slug" value={org.slug} /><Detail label="Your role" value={pretty(role)} /><Detail label="Signed in as" value={session.user.email ?? ''} /><Detail label="Subscription" value={pretty(subscription?.plan_code ?? 'starter') + ' · ' + pretty(subscription?.status ?? 'trial')} /></section><section className="panel"><PanelTitle eyebrow="INTEGRATION READINESS" title="Backend connections" /><Integration title="AgentFlow AI service" detail="Authenticated AI agent endpoint" ready={health?.status === 'ok'} /><Integration title="Server database access" detail="Privileged database writes" ready={!!health?.databaseAdminConfigured} /><Integration title="OpenAI" detail="Model provider" ready={!!health?.providers?.openai} /><Integration title="Anthropic" detail="Model provider" ready={!!health?.providers?.anthropic} /><Integration title="Google AI" detail="Model provider" ready={!!health?.providers?.google} /><button className="button ghost small full-width" onClick={() => void loadHealth()}><RefreshCw size={14} /> Refresh connection status</button></section></div><section className="panel account-panel"><div><div className="eyebrow">ACCOUNT</div><h3>Signed in securely</h3><p className="muted">Supabase Auth manages your session. Workspace data access is enforced by database policies.</p></div><button className="button danger-outline" onClick={() => void signOut()}><LogOut size={15} /> Sign out</button></section></>;
  }

  return <div className="app-shell">
    <aside className={'sidebar ' + (mobileMenu ? 'mobile-open' : '')}><Brand /><div className="workspace-switch"><div className="workspace-avatar">{initials(org.name)}</div><div className="workspace-copy"><strong>{org.name}</strong><small>{pretty(role)} workspace</small></div><ChevronDown size={14} /></div><div className="nav-caption">WORKSPACE</div><nav className="side-nav">{navigation.map((item) => <button className={'nav-item ' + (page === item.id ? 'active' : '')} key={item.id} onClick={() => { setPage(item.id); setMobileMenu(false); }}><item.icon size={17} /><span>{item.label}</span>{item.id === 'approvals' && pendingApprovals > 0 && <b>{pendingApprovals}</b>}</button>)}</nav><div className="sidebar-bottom"><div className="plan-card"><Sparkles size={16} /><div><strong>{pretty(subscription?.plan_code ?? 'starter')} plan</strong><small>{pretty(subscription?.status ?? 'trial')} status</small></div><ArrowUpRight size={14} /></div><div className="profile-row"><div className="profile-avatar">{initials(session.user.email ?? 'User')}</div><div className="profile-copy"><strong>{session.user.email}</strong><small>Workspace account</small></div><button className="icon-button inverse" onClick={() => void signOut()}><LogOut size={15} /></button></div></div></aside>
    {mobileMenu && <button className="mobile-scrim" aria-label="Close menu" onClick={() => setMobileMenu(false)} />}
    <main className="main-area"><header className="topbar"><div className="topbar-left"><button className="mobile-menu" onClick={() => setMobileMenu(true)}><Command size={18} /></button><div className="breadcrumb">Workspace <span>/</span> {pageTitle[page]}</div></div><div className="topbar-right"><span className="live-indicator"><i className={'status-dot ' + (health?.status === 'ok' ? 'online' : '')} />{health?.status === 'ok' ? 'API online' : 'API setup'}</span><button className="icon-button" onClick={() => void loadWorkspace()} title="Refresh workspace"><RefreshCw size={16} /></button><div className="topbar-avatar">{initials(session.user.email ?? 'User')}</div></div></header><div className="page-content">{error && <div className="notice error global-error"><AlertCircle size={16} /><span>{error}</span><button className="notice-close" onClick={() => setError('')}><X size={14} /></button></div>}{renderPage()}</div></main>

    {agentModal && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setAgentModal(false); }}><section className="modal-card"><div className="modal-heading"><div><div className="eyebrow">{editingAgent ? 'AGENT CONFIGURATION' : 'NEW AGENT'}</div><h2>{editingAgent ? 'Configure your agent' : 'Create an agent'}</h2></div><button className="icon-button" onClick={() => setAgentModal(false)}><X size={17} /></button></div><form className="form-stack" onSubmit={saveAgent}><label>Agent name<input value={agentDraft.name} onChange={(e) => setAgentDraft({ ...agentDraft, name: e.target.value })} placeholder="e.g. Customer Support" minLength={2} required /></label><label>Description<input value={agentDraft.description} onChange={(e) => setAgentDraft({ ...agentDraft, description: e.target.value })} placeholder="What should this agent own?" /></label><div className="form-grid"><label>Agent role<select value={agentDraft.agent_type} onChange={(e) => setAgentDraft({ ...agentDraft, agent_type: e.target.value })}><option value="customer_support">Customer support</option><option value="sales">Sales</option><option value="operations">Operations</option><option value="custom">Custom</option></select></label><label>Status<select value={agentDraft.status} onChange={(e) => setAgentDraft({ ...agentDraft, status: e.target.value })}><option value="draft">Draft</option><option value="active">Active</option><option value="paused">Paused</option></select></label></div><div className="form-grid"><label>AI provider<select value={agentDraft.model_provider} onChange={(e) => setAgentDraft({ ...agentDraft, model_provider: e.target.value, model_name: e.target.value === 'openai' ? 'gpt-4.1-mini' : e.target.value === 'anthropic' ? 'claude-3-5-haiku-latest' : 'gemini-2.5-flash' })}><option value="openai">OpenAI</option><option value="anthropic">Anthropic</option><option value="google">Google AI</option></select></label><label>Model name<input value={agentDraft.model_name} onChange={(e) => setAgentDraft({ ...agentDraft, model_name: e.target.value })} required /></label></div><label>Autonomy level<select value={agentDraft.autonomy_level} onChange={(e) => setAgentDraft({ ...agentDraft, autonomy_level: e.target.value })}><option value="guarded">Guarded — ask before most actions</option><option value="balanced">Balanced — approval for sensitive actions</option><option value="high">High — broader autonomy within tool permissions</option></select></label><label>System instructions<textarea rows={5} value={agentDraft.system_prompt} onChange={(e) => setAgentDraft({ ...agentDraft, system_prompt: e.target.value })} required /></label><label>Welcome message<input value={agentDraft.welcome_message} onChange={(e) => setAgentDraft({ ...agentDraft, welcome_message: e.target.value })} /></label><Notice kind="info">Autonomy does not grant unrestricted access. Sensitive actions still require approved tools and authorization.</Notice><div className="modal-actions"><button type="button" className="button ghost" onClick={() => setAgentModal(false)}>Cancel</button><button className="button primary" disabled={busy}>{busy ? 'Saving…' : editingAgent ? 'Save changes' : 'Create agent'}<ArrowUpRight size={15} /></button></div></form></section></div>}

    {chatAgent && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setChatAgent(null); }}><section className="chat-modal"><div className="modal-heading"><div className="chat-title"><div className="agent-avatar"><Bot size={19} /></div><div><h2>{chatAgent.name}</h2><small>{pretty(chatAgent.model_provider)} · {chatAgent.model_name}</small></div></div><button className="icon-button" onClick={() => setChatAgent(null)}><X size={17} /></button></div><div className="chat-messages">{chatMessages.length ? chatMessages.map((item, index) => <div className={'chat-line ' + item.role} key={item.role + index}><small>{item.role === 'assistant' ? chatAgent.name : 'You'}</small><p>{item.content}</p></div>) : <div className="chat-welcome"><div className="agent-avatar"><Sparkles size={19} /></div><strong>{chatAgent.welcome_message}</strong><span>Send a message to test the selected model and instructions.</span></div>}{chatBusy && <div className="typing"><i /><i /><i /> Agent is thinking</div>}{chatError && <Notice kind="error">{chatError}</Notice>}</div><form className="chat-compose" onSubmit={sendTestMessage}><input value={chatDraft} onChange={(e) => setChatDraft(e.target.value)} placeholder="Write a test message…" disabled={chatBusy} /><button className="button primary" disabled={chatBusy || !chatDraft.trim()}><Send size={16} /></button></form><small className="chat-footnote"><ShieldCheck size={13} /> This preview does not execute external business actions.</small></section></div>}
  </div>;
}

function Brand() {
  return <div className="brand" aria-label="Goke AI AgentFlow">
    <div className="brand-mark" aria-hidden="true"><span className="brand-glyph">G</span></div>
    <span className="brand-lockup"><span className="brand-name">Goke AI</span><small className="brand-product">AGENTFLOW</small></span>
  </div>;
}
function PageHeading({ eyebrow, title, text, action }: { eyebrow: string; title: string; text: string; action?: ReactNode }) { return <div className="page-heading"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p className="muted">{text}</p></div>{action}</div>; }
function PanelTitle({ eyebrow, title, action }: { eyebrow: string; title: string; action?: ReactNode }) { return <div className="panel-heading"><div><div className="eyebrow">{eyebrow}</div><h3>{title}</h3></div>{action}</div>; }
function Notice({ kind, children }: { kind: 'error' | 'success' | 'info'; children: ReactNode }) { return <div className={'notice ' + kind}>{kind === 'error' ? <AlertCircle size={16} /> : kind === 'success' ? <CheckCircle2 size={16} /> : <ShieldCheck size={16} />}<span>{children}</span></div>; }
function StatusTag({ value }: { value: string }) { return <span className={'status-tag ' + value}>{pretty(value)}</span>; }
function Empty({ icon: Icon, title, text, action, onClick }: { icon: typeof Activity; title: string; text: string; action?: string; onClick?: () => void }) { return <div className="empty-state"><div className="empty-icon"><Icon size={21} /></div><strong>{title}</strong><p>{text}</p>{action && onClick && <button className="button ghost small" onClick={onClick}>{action}<ArrowUpRight size={13} /></button>}</div>; }
function AgentRow({ agent, onEdit, onTest }: { agent: Agent; onEdit: () => void; onTest: () => void }) { return <div className="agent-row"><div className="agent-avatar"><Bot size={18} /></div><div className="grow"><strong>{agent.name}</strong><small>{pretty(agent.agent_type)} · {pretty(agent.model_provider)}</small></div><StatusTag value={agent.status} /><button className="icon-button" onClick={onTest} title="Test agent"><MessageCircle size={15} /></button><button className="icon-button" onClick={onEdit} title="Configure"><MoreHorizontal size={17} /></button></div>; }
function Detail({ label, value }: { label: string; value: string }) { return <div className="detail-row"><span>{label}</span><strong>{value}</strong></div>; }
function Integration({ title, detail, ready }: { title: string; detail: string; ready: boolean }) { return <div className="integration-row"><div><strong>{title}</strong><small>{detail}</small></div><StatusTag value={ready ? 'active' : 'draft'} /></div>; }
function SystemRow({ label, status, online }: { label: string; status: string; online: boolean }) { return <div className="system-row"><span><i className={'status-dot ' + (online ? 'online' : '')} />{label}</span><small>{status}</small></div>; }
function Starter({ number, title, note, onClick }: { number: string; title: string; note: string; onClick: () => void }) { return <button onClick={onClick}><b>{number}</b><span><strong>{title}</strong><small>{note}</small></span><ArrowUpRight size={14} /></button>; }
