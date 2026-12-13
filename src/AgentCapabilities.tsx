import { useMemo, useState } from "react";
import { BookOpen, CheckCircle2, Cloud, FileSearch, Globe2, KeyRound, LockKeyhole, MessageSquare, Search, ShieldCheck, Sparkles, Users, Workflow, Wrench, XCircle } from "lucide-react";

const planMatrix = {
  starter: { tools: 1, models: "Google Gemini", whatsapp: false, followUps: false, createCustomer: false, developerStudio: false },
  growth: { tools: 2, models: "Google Gemini + OpenAI", whatsapp: true, followUps: true, createCustomer: false, developerStudio: true },
  business: { tools: 3, models: "Google Gemini + OpenAI + Claude", whatsapp: true, followUps: true, createCustomer: true, developerStudio: true }
} as const;

const capabilities = [
  { name: "Business context & channel awareness", group: "Agent skills", description: "Know the business account, selected agent, connected bot, channel identity, status and conversation context.", state: "live", icon: MessageSquare, availability: "All plans" },
  { name: "Conversation memory", group: "Agent skills", description: "Continue saved conversations and use recent turns without bypassing permissions or exposing another customer's data.", state: "live", icon: BookOpen, availability: "All plans · plan-specific memory window" },
  { name: "Read business knowledge", group: "Agent skills", description: "Use FAQs, saved business documents and knowledge sources when answering questions.", state: "live", icon: FileSearch, availability: "All plans · subject to knowledge limits" },
  { name: "Web research", group: "Agent skills", description: "Search public sources for current information and provide source links. The owner controls when ordinary agents may browse.", state: "live", icon: Globe2, availability: "All plans · usage and browsing permission apply" },
  { name: "Business planning", group: "Agent skills", description: "Break goals into steps, explain options, identify blockers and prepare follow-up plans.", state: "live", icon: Workflow, availability: "All plans" },
  { name: "Customer lookup", group: "Agent tools", description: "Find customer records by name or email. Read-only; it does not create or modify records.", state: "live", icon: Search, availability: "All plans · consumes one enabled tool slot" },
  { name: "Create follow-up tasks", group: "Agent tools", description: "Prepare a follow-up task for an owner/admin to approve before it is saved.", state: "plan", icon: Workflow, availability: "Growth and Business" },
  { name: "Create customer records", group: "Agent tools", description: "Prepare new customer records for explicit human approval. No record is created before approval.", state: "plan", icon: Users, availability: "Business" },
  { name: "Website audit and inspection", group: "Agent skills", description: "Read authorized public pages, inspect UX, accessibility, SEO and broken links. Authenticated browser actions require a connected browser/MCP provider.", state: "connector", icon: Globe2, availability: "Browser connector required · staged capability" },
  { name: "External business systems", group: "Agentic tools", description: "Connect CRM, databases, project tools and business APIs through scoped MCP servers or plugins. Write actions remain approval-gated.", state: "connector", icon: KeyRound, availability: "Connected MCP/plugin required" },
  { name: "Developer project orchestration", group: "Developer Studio", description: "Coordinate OpenCode, Codex, Claude Code and compatible MCP clients through project briefs, task queues, skills, cost reports and review gates.", state: "preview", icon: Wrench, availability: "Developer Studio rollout · project connector required" },
  { name: "Supabase, Vercel and Cloudflare engineering", group: "Developer skills", description: "Load vendor-specific skills and connect official MCP servers to read docs, inspect deployments and work within approved account scopes.", state: "connector", icon: Cloud, availability: "MCP connection required" }
] as const;

function label(state: string) {
  if (state === "live") return "Available";
  if (state === "plan") return "Plan locked";
  if (state === "connector") return "Connector required";
  return "Developer Studio preview";
}

export default function AgentCapabilities({ planCode }: { planCode: string }) {
  const plan = planMatrix[(planCode in planMatrix ? planCode : "starter") as keyof typeof planMatrix];
  const [query, setQuery] = useState("");
  const [activeGroup, setActiveGroup] = useState("All");
  const groups = ["All", "Agent skills", "Agent tools", "Agentic tools", "Developer Studio", "Developer skills"];
  const visibleCapabilities = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return capabilities.filter((item) => {
      const matchesGroup = activeGroup === "All" || item.group === activeGroup;
      const matchesQuery = !normalizedQuery || [item.name, item.group, item.description, item.availability, label(item.state)]
        .join(" ").toLowerCase().includes(normalizedQuery);
      return matchesGroup && matchesQuery;
    });
  }, [activeGroup, query]);
  const plans = [
    { code: "starter", name: "Starter", allowance: "1 tool per agent", models: planMatrix.starter.models, inclusions: ["Customer lookup", "Business knowledge", "Conversation memory", "Public web research"] },
    { code: "growth", name: "Growth", allowance: "2 tools per agent", models: planMatrix.growth.models, inclusions: ["Everything in Starter", "Follow-up task creation", "WhatsApp eligibility", "Expanded AI provider choice"] },
    { code: "business", name: "Business", allowance: "3 tools per agent", models: planMatrix.business.models, inclusions: ["Everything in Growth", "Customer creation", "Claude access", "Highest tool allowance"] }
  ];
  return <div className="capability-page">
    <div className="page-heading">
      <div><div className="eyebrow">AGENT CAPABILITIES</div><h1>See what Goke can do.</h1><p className="muted">Explore the skills, business tools and integrations available to your agents, including what unlocks on higher plans.</p></div>
      <span className="count-pill">{planCode.toUpperCase()} plan</span>
    </div>
    <section className="capability-current">
      <div><div className="eyebrow light"><Sparkles size={13}/> YOUR CURRENT PLAN</div><h2>{planCode.charAt(0).toUpperCase()+planCode.slice(1)}</h2><p>{plan.tools} enabled business tool slot{plan.tools===1?"":"s"} per agent · {plan.models}</p></div>
      <div className="capability-current-facts"><span><CheckCircle2 size={15}/> Customer lookup</span><span><LockKeyhole size={15}/> {plan.followUps ? "Follow-ups included" : "Follow-ups require Growth"}</span><span><LockKeyhole size={15}/> {plan.createCustomer ? "Customer creation included" : "Customer creation requires Business"}</span></div>
    </section>
    <section className="capability-browser" aria-label="Browse agent capabilities">
      <div className="capability-browser-top">
        <label className="capability-search">
          <Search size={16} aria-hidden="true" />
          <span className="sr-only">Search skills, tools and integrations</span>
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search skills, tools and integrations" type="search" />
        </label>
        <span className="capability-result-count" aria-live="polite">{visibleCapabilities.length} of {capabilities.length} capabilities</span>
      </div>
      <div className="capability-filters" role="group" aria-label="Filter capabilities by category">
        {groups.map((group) => <button type="button" key={group} className={activeGroup === group ? "active" : ""} aria-pressed={activeGroup === group} onClick={() => setActiveGroup(group)}>{group}</button>)}
      </div>
    </section>
    {visibleCapabilities.length > 0 ? <section className="capability-grid" aria-label="Capability results">
      {visibleCapabilities.map((item) => <article className="capability-card" key={item.name}>
        <div className="capability-card-head"><span className="capability-icon"><item.icon size={18}/></span><span className={"capability-state " + item.state}>{label(item.state)}</span></div>
        <span className="eyebrow">{item.group}</span>
        <h3>{item.name}</h3>
        <p>{item.description}</p>
        <small>{item.availability}</small>
      </article>)}
    </section> : <div className="panel capability-empty" role="status">
      <Search size={22} />
      <strong>No matching capabilities</strong>
      <p>Try another search term or choose a different category.</p>
      <button type="button" className="button secondary" onClick={() => { setQuery(""); setActiveGroup("All"); }}>Clear filters</button>
    </div>}
    <section className="panel capability-plans">
      <div className="panel-heading"><div><div className="eyebrow">SUBSCRIPTION COMPARISON</div><h3>What each plan unlocks</h3></div><span className="count-pill">Current: {planCode}</span></div>
      <div className="capability-plan-grid">{plans.map((item) => <article className={"capability-plan " + (item.code === planCode ? "current" : "")} key={item.code}>
        <div className="capability-plan-title"><strong>{item.name}</strong>{item.code===planCode && <span className="capability-state live">Your plan</span>}</div>
        <div className="capability-allowance">{item.allowance}</div>
        <small>{item.models}</small>
        <ul>{item.inclusions.map((entry) => <li key={entry}><CheckCircle2 size={13}/>{entry}</li>)}</ul>
      </article>)}</div>
    </section>
    <div className="notice info"><ShieldCheck size={15}/> A listed skill is guidance for the AI, not automatic authority to take action. Tools must be enabled, included in the subscription and connected to the correct account. Sensitive record changes, external writes and production operations require approval.</div>
  </div>;
}
