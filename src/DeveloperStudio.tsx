import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Activity, AlertTriangle, ArrowRight, BookOpen, Check, CheckCircle2, Clock3, Copy, ExternalLink, GitBranch, KeyRound, Link2, Plus, Puzzle, RefreshCw, Server, ShieldAlert, ShieldCheck, Sparkles, Smartphone, Terminal, X, XCircle } from "lucide-react";
import { supabase } from "./lib/supabase";
import "./developer-studio.css";
import RemoteControlPanel from "./RemoteControlPanel";
import DeveloperCoachPanel from "./DeveloperCoachPanel";
import { developerSkillLibrary, developerSkillMarkdown } from "../supabase/functions/agentflow-developer-mcp/developer-skill-library";
import { developerConnectorCatalog } from "./developer-connector-catalog";

type Project = {
  id: string; organization_id: string; name: string; repository_url: string; default_branch: string;
  brief: string; instructions: string; status: string; budget_limit_usd: number; auto_accept_safe_results?: boolean;
  goke_agent_id?: string | null; coach_conversation_id?: string | null;
  goke_spend_usd: number; reported_external_spend_usd: number; enabled_skills?: string[]; created_at: string;
};
import { planRows } from './planRows';
type Task = {
  id: string; project_id: string; phase: number; title: string; description: string;
  acceptance_criteria: unknown; dependency_task_ids: string[]; priority: string; status: string;
  progress_percent: number; assigned_agent: string | null; branch_name: string | null;
  commit_sha: string | null; pull_request_url: string | null; tests_passed: boolean | null;
  test_summary: string | null; changed_files: string[]; risk_flags: string[]; result_summary: string | null;
};
type Event = { id: string; event_type: string; actor_type: string; actor_label: string; summary: string; created_at: string; task_id: string | null };
type Approval = { id: string; task_id: string | null; approval_type: string; title: string; summary: string; payload: Record<string, any>; risk_level: string; status: string; requested_at: string };
type Agent = { id: string; name: string; status: string; model_provider: string; model_name: string };
type Connector = { id: string; label: string; provider: string; token_prefix: string; scopes?: string[]; created_at: string; last_used_at: string | null; revoked_at: string | null };
type Provider = "opencode" | "codex" | "claude_code" | "other";
type ProjectIntegration = { id: string; project_id: string; integration_key: string; display_name: string; integration_type: string; endpoint_url: string | null; auth_mode: string; status: string; metadata: Record<string, unknown> };
const DEVELOPER_SKILLS = [
  { slug: "project-planning", name: "Project planning", category: "Planning", description: "Break product goals into phases, dependencies, milestones and acceptance criteria." },
  { slug: "web-research", name: "Live web research", category: "Research", description: "Research current libraries, APIs, release notes, pricing and official vendor documentation." },
  { slug: "supabase-engineering", name: "Supabase engineering", category: "Platform", description: "Schema design, SQL migrations, RLS, Auth, Edge Functions, Storage and Realtime." },
  { slug: "vercel-deployments", name: "Vercel deployments", category: "Platform", description: "Preview builds, deployment logs, runtime diagnostics and release safety." },
  { slug: "cloudflare-engineering", name: "Cloudflare engineering", category: "Platform", description: "Workers, Pages, D1, R2, Queues, Durable Objects and security configuration." },
  { slug: "testing-qa", name: "Testing & QA", category: "Quality", description: "Acceptance-driven unit, integration, browser, accessibility and end-to-end testing." },
  { slug: "security-review", name: "Security review", category: "Quality", description: "Authentication, RLS, tenant isolation, secrets, SSRF and dependency risk review." },
  { slug: "website-audit", name: "Website audit", category: "Quality", description: "Review authorized websites for UX, accessibility, SEO, mobile behavior and broken journeys." },
  { slug: "browser-automation", name: "Browser automation", category: "Browser", description: "Use an approved Playwright or Browserbase session to inspect authorized pages, test journeys and capture evidence." },
  { slug: "github-workflows", name: "GitHub engineering", category: "Platform", description: "Work with repositories, branches, pull requests, issues, Actions and code review." },
  { slug: "api-integrations", name: "API & MCP integrations", category: "Integrations", description: "Connect external services with OAuth, scoped credentials, retries and approvals." },
  { slug: "cost-management", name: "Cost management", category: "Operations", description: "Estimate and monitor model, hosting, database and third-party service costs." }
];
const DEVELOPER_CONNECTORS = [
  { key: "supabase-mcp", name: "Supabase MCP", type: "mcp", endpoint: "https://mcp.supabase.com/mcp?project_ref=YOUR_SUPABASE_PROJECT_REF&read_only=true&features=docs%2Cdatabase%2Cdebugging%2Cdevelopment%2Cfunctions", auth: "OAuth", description: "Project-scoped database, docs, debugging and functions. Requires a target project ref and starts in read-only mode." },
  { key: "vercel-mcp", name: "Vercel MCP", type: "mcp", endpoint: "https://mcp.vercel.com", auth: "OAuth", description: "Search Vercel docs, inspect projects, deployments and logs." },
  { key: "cloudflare-mcp", name: "Cloudflare MCP", type: "mcp", endpoint: "https://mcp.cloudflare.com/mcp", auth: "OAuth", description: "Cloudflare Workers, DNS, account, security and platform operations." },
  { key: "github-mcp", name: "GitHub MCP", type: "mcp", endpoint: "https://api.githubcopilot.com/mcp/", auth: "OAuth", description: "Repositories, code search, branches, issues, pull requests and Actions. Grant only the repository permissions this project needs." },
  { key: "playwright-mcp", name: "Playwright MCP · local browser", type: "mcp", endpoint: "npx @playwright/mcp@latest", auth: "Local stdio", description: "Local browser automation in the developer's coding-agent environment. Use only owner-authorized domains and test accounts." },
  { key: "browserbase-mcp", name: "Browserbase MCP · cloud browser", type: "mcp", endpoint: "https://mcp.browserbase.com/mcp?browserbaseApiKey=YOUR_BROWSERBASE_API_KEY", auth: "API key in local secret", description: "Remote browser sessions for authorised website QA. Replace the key placeholder locally; never paste a real key into Goke or commit it." },
  { key: "openai-docs-mcp", name: "OpenAI Developer Docs", type: "mcp", endpoint: "https://developers.openai.com/mcp", auth: "Read-only", description: "Current OpenAI API, Codex, Agents SDK and platform documentation." },
  { key: "context7-mcp", name: "Context7", type: "mcp", endpoint: "https://mcp.context7.com/mcp", auth: "OAuth / API key", description: "Fetch current library and framework docs into a coding agent's context." },
  { key: "cloudflare-skills", name: "Cloudflare Skills", type: "skill_source", endpoint: "https://github.com/cloudflare/skills", auth: "Public repository", description: "Reusable Cloudflare skills for Workers, storage, AI, networking and security." },
  { key: "openai-developer-plugin", name: "OpenAI Developers plugin", type: "plugin", endpoint: "https://developers.openai.com/learn/developers-codex-plugin", auth: "Client install", description: "OpenAI API setup guidance, docs and Agents SDK workflows for supported coding clients." }
];

const ALL_DEVELOPER_SKILLS = [...DEVELOPER_SKILLS, ...developerSkillLibrary];
const ALL_DEVELOPER_CONNECTORS = [...DEVELOPER_CONNECTORS, ...developerConnectorCatalog];


const endpoint = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/agentflow-developer-mcp`;
const statusLabel = (value: string) => value.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
const dateLabel = (value: string) => new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(value));

export default function DeveloperStudio({ organizationId, userId, role }: { organizationId: string; userId: string; role: string }) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [events, setEvents] = useState<Event[]>([]);
  const [approvals, setApprovals] = useState<Approval[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [connectors, setConnectors] = useState<Connector[]>([]);
  const [projectIntegrations, setProjectIntegrations] = useState<ProjectIntegration[]>([]);
  const [workspaceTab, setWorkspaceTab] = useState<"board" | "skills" | "connections" | "remote" | "coach">("board");
  const [selectedSkills, setSelectedSkills] = useState<string[]>(["project-planning", "web-research", "supabase-engineering", "vercel-deployments", "cloudflare-engineering", "testing-qa", "security-review", "website-audit", "api-integrations", "cost-management", "browser-automation", "github-workflows"]);
  const [integrationBusy, setIntegrationBusy] = useState("");
  const [supabaseProjectRef, setSupabaseProjectRef] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [projectName, setProjectName] = useState("");
  const [repositoryUrl, setRepositoryUrl] = useState("");
  const [defaultBranch, setDefaultBranch] = useState("main");
  const [brief, setBrief] = useState("");
  const [instructions, setInstructions] = useState("");
  const [budget, setBudget] = useState("25");
  const [plannerAgentId, setPlannerAgentId] = useState("");
  const [connectorProvider, setConnectorProvider] = useState<Provider>("opencode");
  const [connectorLabel, setConnectorLabel] = useState("OpenCode workspace");
  const [connectorWriteAccess, setConnectorWriteAccess] = useState(false);
  const [newTokenScopes, setNewTokenScopes] = useState<string[]>(["project:read"]);
  const [newToken, setNewToken] = useState("");
  const [tokenProvider, setTokenProvider] = useState<Provider>("opencode");
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskDescription, setNewTaskDescription] = useState("");
  const [budgetDraft, setBudgetDraft] = useState("");
  const [skillSearch, setSkillSearch] = useState("");
  const [connectorSearch, setConnectorSearch] = useState("");

  const selectedProject = useMemo(() => projects.find((item) => item.id === selectedId) ?? null, [projects, selectedId]);
  const visibleSkills = useMemo(() => ALL_DEVELOPER_SKILLS.filter((skill) => (skill.name + " " + skill.category + " " + skill.description).toLowerCase().includes(skillSearch.trim().toLowerCase())), [skillSearch]);
  const visibleConnectors = useMemo(() => ALL_DEVELOPER_CONNECTORS.filter((item) => (item.name + " " + item.type + " " + item.description).toLowerCase().includes(connectorSearch.trim().toLowerCase())), [connectorSearch]);
  const isAdmin = role === "owner" || role === "admin";
  useEffect(() => {
    if (selectedProject) setSelectedSkills(Array.isArray(selectedProject.enabled_skills) ? selectedProject.enabled_skills : ["project-planning", "web-research", "testing-qa", "security-review"]);
  }, [selectedId]);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    const [{ data: p, error: pError }, { data: a }] = await Promise.all([
      supabase.from("developer_projects").select("*").eq("organization_id", organizationId).order("created_at", { ascending: false }),
      supabase.from("agents").select("id,name,status,model_provider,model_name").eq("organization_id", organizationId).eq("status", "active").order("created_at", { ascending: false })
    ]);
    if (pError) {
      setNotice("Developer Studio database is not ready yet. Apply the Developer Studio migration before using this workspace.");
      setLoading(false);
      return;
    }
    const list = (p ?? []) as Project[];
    setProjects(list);
    setAgents((a ?? []) as Agent[]);
    if (!selectedId && list[0]) setSelectedId(list[0].id);
    if (selectedId && !list.some((item) => item.id === selectedId)) setSelectedId(list[0]?.id ?? "");
    const projectId = selectedId || list[0]?.id;
    if (projectId) {
      const [t, e, ap, integrations] = await Promise.all([
        supabase.from("developer_tasks").select("*").eq("organization_id", organizationId).eq("project_id", projectId).order("phase").order("created_at"),
        supabase.from("developer_project_events").select("*").eq("organization_id", organizationId).eq("project_id", projectId).order("created_at", { ascending: false }).limit(30),
        supabase.from("developer_approvals").select("*").eq("organization_id", organizationId).eq("project_id", projectId).order("requested_at", { ascending: false }).limit(30),
        supabase.from("developer_project_integrations").select("*").eq("organization_id", organizationId).eq("project_id", projectId).order("created_at", { ascending: false })
      ]);
      setTasks((t.data ?? []) as Task[]);
      setEvents((e.data ?? []) as Event[]);
      setApprovals((ap.data ?? []) as Approval[]);
      setProjectIntegrations((integrations.data ?? []) as ProjectIntegration[]);
      const { data: tokenData } = await supabase.functions.invoke("agentflow-developer-mcp", { body: { action: "list_tokens", organizationId, projectId } });
      setConnectors((tokenData?.tokens ?? []) as Connector[]);
    } else {
      setTasks([]); setEvents([]); setApprovals([]); setProjectIntegrations([]);
    }
    setLoading(false);
  }, [organizationId, selectedId]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const timer = window.setInterval(() => { void load(true); }, 12000);
    return () => window.clearInterval(timer);
  }, [load]);

  async function generateProjectPlan(project: Project, selectedAgentId: string) {
    const agent = agents.find((item) => item.id === selectedAgentId);
    if (!agent) throw new Error("Create and activate a Goke AI agent before asking Goke to plan this project.");
    const prompt = [
      "Act as Goke's senior software architect and project delivery lead.",
      "Research online before planning. Use current official vendor docs, framework guides, API references, release notes and security advisories. Include sources in the summary and distinguish verified facts from assumptions. The Developer Studio plan mode has internet access for this request.\nCreate an implementation plan for this software project. Break it into small, independently verifiable tasks in dependency order. Include setup, architecture, backend, frontend, tests, security, deployment preparation and handover when relevant.",
      "Return ONLY valid JSON with this exact shape: { \"summary\": string, \"phases\": [{ \"phase\": number, \"name\": string, \"tasks\": [{ \"title\": string, \"description\": string, \"acceptance_criteria\": string[], \"priority\": \"low\"|\"medium\"|\"high\"|\"critical\", \"depends_on\": number[] }] }] }.",
      "depends_on contains earlier task indexes in the flattened task list, starting at zero. Do not include markdown fences.",
      "Project: " + project.name,
      "Repository: " + project.repository_url,
      "Default branch: " + project.default_branch,
      "Project brief:\n" + project.brief,
      "Owner instructions:\n" + (project.instructions || "No extra instructions.")
    ].join("\n\n");
    const { data, error } = await supabase.functions.invoke("agentflow-agent-chat", {
      body: { organizationId, agentId: agent.id, developerProjectId: project.id, message: prompt }
    });
    if (error || data?.error || !data?.reply) throw new Error(data?.error || "Goke could not generate the project plan. Check the AI agent connection and retry.");
    const raw = String(data.reply);
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error("Goke replied, but the plan was not valid JSON. The project was saved; try generating the plan again.");
    const parsed = JSON.parse(jsonMatch[0]);
    const planned = planRows(parsed.phases, organizationId, project.id);
    const { data: existing, error: checkError } = await supabase.from('developer_tasks').select('id').eq('project_id', project.id).limit(1);
    if (checkError || existing?.length) throw new Error('Could not confirm an empty board. Refresh and check existing tasks.');
    const { error: insertError } = await supabase.from('developer_tasks').insert(planned);
    if (insertError) throw new Error('Could not confirm the plan was saved. Refresh before retrying.');
    const { data: latestProject } = await supabase.from("developer_projects").select("status,budget_limit_usd,goke_spend_usd,reported_external_spend_usd")
      .eq("id", project.id).eq("organization_id", organizationId).maybeSingle();
    const totalSpend = Number(latestProject?.goke_spend_usd ?? 0) + Number(latestProject?.reported_external_spend_usd ?? 0);
    const projectStatus = latestProject?.status === "budget_paused" || totalSpend >= Number(latestProject?.budget_limit_usd ?? project.budget_limit_usd) ? "budget_paused" : "ready";
    const { error: statusError } = await supabase.from("developer_projects").update({ status: projectStatus, updated_at: new Date().toISOString() }).eq("id", project.id).eq('status','planning');
    if (statusError) throw new Error('Tasks saved, but project status could not be updated. Refresh to review.');
    return { count: planned.length, summary: String(parsed.summary ?? "") };
  }

  async function retryPlan(project: Project) {
    if (!isAdmin || saving || !project.goke_agent_id || project.status !== 'planning') return;
    setSaving(true);
    setNotice('Generating a plan with Goke…');
    try {
      const result = await generateProjectPlan(project, project.goke_agent_id);
      setNotice(`Goke generated ${result.count} tasks. ${result.summary}`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Unable to generate the plan.');
    } finally {
      setSaving(false);
      await load(true);
    }
  }

  async function createProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isAdmin) return;
    const amount = Number(budget);
    if (!Number.isFinite(amount) || amount <= 0) { setNotice("Enter a positive project budget in USD."); return; }
    if (!/^https:\/\/(github\.com|gitlab\.com|bitbucket\.org)\/[^/]+\/[^/]+/i.test(repositoryUrl.trim())) {
      setNotice("Use a repository URL from GitHub, GitLab or Bitbucket."); return;
    }
    const coachAgentId = plannerAgentId || agents[0]?.id || "";
    if (!coachAgentId) { setNotice("Activate a subscribed Goke agent first. Every Developer Studio project needs a Goke project coach."); return; }
    setSaving(true); setNotice("");
    const { data: project, error } = await supabase.from("developer_projects").insert({
      organization_id: organizationId, created_by: userId, name: projectName.trim(),
      repository_url: repositoryUrl.trim().replace(/\.git$/i, ""), default_branch: defaultBranch.trim() || "main",
      brief: brief.trim(), instructions: instructions.trim(), budget_limit_usd: amount, enabled_skills: selectedSkills,
      goke_agent_id: coachAgentId, status: "planning", auto_accept_safe_results: true, require_human_merge: true
    }).select("*").single();
    if (error || !project) { setNotice(error?.message || "Project could not be saved."); setSaving(false); return; }
    const saved = project as Project;
    setProjects((current) => [saved, ...current]);
    setSelectedId(saved.id);
    try {
      const result = await generateProjectPlan(saved, coachAgentId);
      setNotice("Project created. Goke generated " + result.count + " tasks. " + result.summary);
      setFormOpen(false); setProjectName(""); setRepositoryUrl(""); setBrief(""); setInstructions("");
      await load(true);
    } catch (planError) {
      setFormOpen(false);
      setNotice(planError instanceof Error ? planError.message : "Project saved, but Goke could not finish the plan.");
    }
    setSaving(false);
  }

  function downloadTextFile(filename: string, text: string, mimeType: string) {
    const blob = new Blob([text], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url; anchor.download = filename;
    document.body.appendChild(anchor); anchor.click(); anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function downloadSkill(skill: typeof ALL_DEVELOPER_SKILLS[number]) {
    downloadTextFile(skill.slug + ".md", developerSkillMarkdown(skill), "text/markdown;charset=utf-8");
  }
  function downloadConnectorSetup(item: typeof ALL_DEVELOPER_CONNECTORS[number]) {
    const setup = {
      name: item.name, key: item.key, type: item.type, documentation_or_endpoint: item.endpoint,
      authentication: item.auth, project_scope: selectedProject?.name ?? null,
      credential_policy: "Store credentials in the provider's OAuth flow or local secret manager. Never commit API keys or paste private keys into this template.",
      status: "setup_template_only",
      note: "Downloading this template does not connect or authenticate the service."
    };
    downloadTextFile(item.key + "-setup.json", JSON.stringify(setup, null, 2), "application/json;charset=utf-8");
  }

  async function toggleIntegration(item: typeof ALL_DEVELOPER_CONNECTORS[number]) {
    if (!selectedProject || !isAdmin) return;
    setIntegrationBusy(item.key); setNotice("");
    if (item.key === "supabase-mcp" && !/^[a-z0-9]{20}$/.test(supabaseProjectRef.trim())) { setNotice("Enter the 20-character Supabase project ref to scope this connector."); setIntegrationBusy(""); return; }
    const integrationEndpoint = item.key === "supabase-mcp" ? item.endpoint.replace("YOUR_SUPABASE_PROJECT_REF", supabaseProjectRef.trim()) : item.endpoint;
    const existing = projectIntegrations.find((row) => row.integration_key === item.key && row.status !== "disabled");
    if (existing) {
      const { error } = await supabase.from("developer_project_integrations").update({ status: "disabled", updated_at: new Date().toISOString() }).eq("id", existing.id).eq("project_id", selectedProject.id);
      if (error) setNotice(error.message); else setNotice(item.name + " disabled for this project.");
    } else {
      const { error } = await supabase.from("developer_project_integrations").upsert({
        organization_id: organizationId, project_id: selectedProject.id, integration_key: item.key,
        display_name: item.name, integration_type: item.type, endpoint_url: integrationEndpoint,
        auth_mode: item.auth.toLowerCase().includes("oauth") ? "oauth" : item.auth.toLowerCase().includes("key") ? "local_env" : "none",
        status: item.auth === "Read-only" || item.auth === "Public repository" || item.auth === "Local stdio" ? "configured" : "needs_auth",
        scopes: item.key === "supabase-mcp" ? ["docs", "database", "debugging", "development", "functions"] : [],
        created_by: userId, metadata: { description: item.description, authentication: item.auth }
      }, { onConflict: "project_id,integration_key" });
      if (error) setNotice(error.message); else setNotice(item.name + " added. Complete provider authentication inside your coding-agent client.");
    }
    await load(true); setIntegrationBusy("");
  }

  async function saveProjectSkills() {
    if (!selectedProject || !isAdmin) return;
    setSaving(true);
    const { error } = await supabase.from("developer_projects").update({ enabled_skills: selectedSkills, updated_at: new Date().toISOString() }).eq("id", selectedProject.id).eq("organization_id", organizationId);
    if (error) setNotice(error.message); else { setNotice("Project skill permissions saved."); await load(true); }
    setSaving(false);
  }

  async function connectAgent() {
    if (!selectedProject || !isAdmin) return;
    const scopes = ["project:read", ...(connectorWriteAccess ? ["tasks:write", "events:write"] : [])];
    setSaving(true); setNotice(""); setNewToken("");
    const { data, error } = await supabase.functions.invoke("agentflow-developer-mcp", {
      body: { action: "create_token", organizationId, projectId: selectedProject.id, provider: connectorProvider, label: connectorLabel.trim() || statusLabel(connectorProvider), scopes }
    });
    if (error || data?.error || !data?.token) setNotice(data?.error || error?.message || "Connector token could not be created. Deploy the MCP Edge Function first.");
    else { setNewToken(data.token); setNewTokenScopes(scopes); setTokenProvider(connectorProvider); setNotice("Connector created. Copy this token now; Goke will not show it again."); await load(true); }
    setSaving(false);
  }

  async function addTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedProject || !isAdmin) return;
    const { error } = await supabase.from("developer_tasks").insert({
      organization_id: organizationId, project_id: selectedProject.id,
      title: newTaskTitle.trim(), description: newTaskDescription.trim(), status: "ready", phase: Math.max(1, ...tasks.map((task) => task.phase))
    });
    if (error) setNotice(error.message);
    else { setNewTaskTitle(""); setNewTaskDescription(""); setNotice("Task added to the ready queue."); await load(true); }
  }

  async function setAutoAcceptSafeResults(enabled: boolean) {
    if (!selectedProject || !isAdmin) return;
    const { error } = await supabase.from("developer_projects").update({ auto_accept_safe_results: enabled, updated_at: new Date().toISOString() })
      .eq("id", selectedProject.id).eq("organization_id", organizationId);
    if (error) setNotice(error.message);
    else { setNotice(enabled ? "Low-risk task auto-accept enabled. Completion evidence remains coding-agent reported." : "Automatic task acceptance disabled. Task results will wait for human review."); await load(true); }
  }

  async function saveBudget(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedProject || !isAdmin) return;
    const value = Number(budgetDraft);
    if (!Number.isFinite(value) || value <= 0) { setNotice("Budget must be greater than zero."); return; }
    const totalSpent = Number(selectedProject.reported_external_spend_usd) + Number(selectedProject.goke_spend_usd);
    const nextStatus = selectedProject.status === "budget_paused" ? (totalSpent >= value ? "budget_paused" : "building") : selectedProject.status;
    const { error } = await supabase.from("developer_projects").update({ budget_limit_usd: value, status: nextStatus, updated_at: new Date().toISOString() }).eq("id", selectedProject.id);
    if (error) setNotice(error.message); else { setNotice("Project budget updated."); await load(true); }
  }

  async function reviewApproval(item: Approval, decision: "approved" | "rejected" | "changes_requested") {
    if (!isAdmin || !selectedProject) return;
    const { error } = await supabase.from("developer_approvals").update({ status: decision, reviewed_by: userId, reviewed_at: new Date().toISOString() }).eq("id", item.id).eq("organization_id", organizationId);
    if (error) { setNotice(error.message); return; }
    if (item.approval_type === "plan_change" && item.payload?.plan_submission === true) {
      const taskIds = Array.isArray(item.payload.task_ids) ? item.payload.task_ids.filter((value: unknown) => typeof value === "string") : [];
      if (taskIds.length) {
        const nextTaskStatus = decision === "approved" ? "backlog" : decision === "rejected" ? "rejected" : "blocked";
        await supabase.from("developer_tasks").update({ status: nextTaskStatus, updated_at: new Date().toISOString() })
          .in("id", taskIds).eq("project_id", selectedProject.id).eq("organization_id", organizationId);
        if (decision === "approved") {
          const { data: plannedTasks } = await supabase.from("developer_tasks").select("id,dependency_task_ids")
            .in("id", taskIds).eq("project_id", selectedProject.id).eq("organization_id", organizationId);
          const readyIds = (plannedTasks ?? [])
            .filter((task: any) => !Array.isArray(task.dependency_task_ids) || task.dependency_task_ids.length === 0)
            .map((task: any) => task.id);
          if (readyIds.length) await supabase.from("developer_tasks").update({ status: "ready", updated_at: new Date().toISOString() }).in("id", readyIds);
        }
      }
      await supabase.from("developer_projects").update({ status: decision === "approved" ? "ready" : "blocked", updated_at: new Date().toISOString() }).eq("id", selectedProject.id);
    } else {
      if (item.task_id) {
        if (item.approval_type === "risky_code" || item.approval_type === "manual_review") {
          await supabase.from("developer_tasks").update({ status: decision === "approved" ? "accepted" : decision === "rejected" ? "rejected" : "blocked", completed_at: decision === "approved" ? new Date().toISOString() : null, updated_at: new Date().toISOString() }).eq("id", item.task_id);
        } else if (item.approval_type === "plan_change") {
          const { data: task } = await supabase.from("developer_tasks").select("description").eq("id", item.task_id).eq("project_id", selectedProject.id).maybeSingle();
          const approvedChange = String(item.payload?.proposed_change ?? "").trim();
          const revisedDescription = decision === "approved" && approvedChange
            ? String(task?.description ?? "") + "\n\nOwner-approved plan change: " + approvedChange
            : String(task?.description ?? "");
          await supabase.from("developer_tasks").update({
            status: decision === "approved" ? "ready" : "blocked",
            ...(decision === "approved" && approvedChange ? { description: revisedDescription } : {}),
            updated_at: new Date().toISOString()
          }).eq("id", item.task_id);
        }
      } else if (item.approval_type === "plan_change" && decision === "approved") {
        const approvedChange = String(item.payload?.proposed_change ?? "").trim();
        if (approvedChange) {
          const revisedInstructions = String(selectedProject.instructions ?? "") + "\n\nOwner-approved plan change: " + approvedChange;
          await supabase.from("developer_projects").update({ instructions: revisedInstructions, updated_at: new Date().toISOString() }).eq("id", selectedProject.id);
        }
      }
      if (item.approval_type !== "budget_overrun") await supabase.from("developer_projects").update({ status: decision === "approved" ? "building" : "blocked", updated_at: new Date().toISOString() }).eq("id", selectedProject.id);
    }
    setNotice("Review decision saved."); await load(true);
  }

  async function copyText(value: string) {
    try { await navigator.clipboard.writeText(value); setNotice("Copied to clipboard."); }
    catch { setNotice("Clipboard access is unavailable. Select and copy the text manually."); }
  }

  const config = useMemo(() => {
    if (!newToken) return "";
    const url = endpoint;
    if (tokenProvider === "opencode") return JSON.stringify({
      "$schema": "https://opencode.ai/config.json",
      mcp: { servers: { "goke-agentflow": { type: "remote", url, oauth: false, headers: { Authorization: "Bearer {env:GOKE_AGENTFLOW_TOKEN}" } } } }
    }, null, 2);
    if (tokenProvider === "codex") return [
      "[mcp_servers.goke_agentflow]",
      `url = "${url}"`,
      'bearer_token_env_var = "GOKE_AGENTFLOW_TOKEN"',
      'enabled = true'
    ].join("\n");
    return `# Set GOKE_AGENTFLOW_TOKEN in your shell environment before running Claude Code.\nexport GOKE_AGENTFLOW_TOKEN="PASTE_TOKEN_HERE"\nclaude mcp add --transport http --scope user --header "Authorization: Bearer $GOKE_AGENTFLOW_TOKEN" goke-agentflow ${url}`;
  }, [newToken, tokenProvider]);

  const activeTasks = tasks.filter((task) => ["ready", "backlog", "in_progress", "blocked", "review_pending"].includes(task.status)).length;
  const completedTasks = tasks.filter((task) => task.status === "accepted").length;
  const pendingApprovals = approvals.filter((item) => item.status === "pending").length;
  const externalSpend = Number(selectedProject?.reported_external_spend_usd ?? 0);
  const gokeSpend = Number(selectedProject?.goke_spend_usd ?? 0);
  const totalSpend = externalSpend + gokeSpend;
  const budgetLimit = Number(selectedProject?.budget_limit_usd ?? 0);
  const progress = tasks.length ? Math.round(tasks.reduce((sum, task) => sum + (task.status === "accepted" ? 100 : task.progress_percent), 0) / tasks.length) : 0;

  if (loading && !projects.length) return <section className="panel"><div className="developer-loading"><RefreshCw className="spin" /> Loading Developer Studio…</div></section>;

  return <div className="developer-studio">
    <div className="page-heading">
      <div><div className="eyebrow">GOKE DEVELOPER STUDIO</div><h1>Turn your project plan into shipped work.</h1><p className="muted">Goke coordinates the plan, gives coding agents bounded project instructions, records progress and pauses for human decisions when risk or scope changes.</p></div>
      {isAdmin && <button className="button primary" onClick={() => setFormOpen((value) => !value)}><Plus size={16} /> New project</button>}
    </div>
    {notice && <div className="notice info"><Activity size={15} /><span>{notice}</span><button className="icon-button" onClick={() => setNotice("")}><X size={14} /></button></div>}
    <section className="developer-hero">
      <div><div className="eyebrow light"><Sparkles size={13} /> PROJECT ORCHESTRATION</div><h2>One plan. Multiple coding agents. One accountable delivery flow.</h2><p>OpenCode, Codex, Claude Code and compatible MCP clients work against the same Goke task queue. Goke remembers the goal, rules, dependencies, decisions and progress.</p></div>
      <div className="developer-hero-stats"><div><strong>{projects.length}</strong><span>Projects</span></div><div><strong>{activeTasks}</strong><span>Open tasks</span></div><div><strong>{pendingApprovals}</strong><span>Need review</span></div></div>
    </section>

    {formOpen && <section className="panel developer-create">
      <div className="panel-heading"><div><div className="eyebrow">NEW SOFTWARE PROJECT</div><h3>Give Goke the project brief</h3></div><button className="icon-button" onClick={() => setFormOpen(false)}><X size={16} /></button></div>
      <form className="form-stack" onSubmit={createProject}>
        <div className="form-grid"><label>Project name<input value={projectName} onChange={(e) => setProjectName(e.target.value)} placeholder="e.g. Customer portal" minLength={2} required /></label><label>Repository URL<input type="url" value={repositoryUrl} onChange={(e) => setRepositoryUrl(e.target.value)} placeholder="https://github.com/owner/repository" required /></label></div>
        <div className="form-grid"><label>Default branch<input value={defaultBranch} onChange={(e) => setDefaultBranch(e.target.value)} placeholder="main" /></label><label>Project budget (USD)<input type="number" min="1" step="0.01" value={budget} onChange={(e) => setBudget(e.target.value)} required /></label></div>
        <label>What are we building?<textarea rows={5} value={brief} onChange={(e) => setBrief(e.target.value)} placeholder="Describe the product, users, features, stack, expected outcome and constraints…" required /></label>
        <label>Permanent project instructions<textarea rows={3} value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder="Coding standards, preferred stack, architecture rules, deployment restrictions, design system…" /></label>
        <label>Goke planning agent<select value={plannerAgentId} onChange={(e) => setPlannerAgentId(e.target.value)}><option value="">Use the first active Goke agent</option>{agents.map((agent) => <option key={agent.id} value={agent.id}>{agent.name} · {agent.model_provider} / {agent.model_name}</option>)}</select></label>
        <section className="developer-skill-selection">
          <div className="eyebrow">PROJECT SKILLS</div>
          <p className="muted">Select the guidance connected coding agents can load for this project.</p>
          <div className="developer-skill-picks">{ALL_DEVELOPER_SKILLS.map((skill) => <label key={skill.slug}><input type="checkbox" checked={selectedSkills.includes(skill.slug)} onChange={(event) => setSelectedSkills((current) => event.target.checked ? [...current, skill.slug] : current.filter((name) => name !== skill.slug))} /><span><strong>{skill.name}</strong><small>{skill.description}</small></span></label>)}</div>
        </section>
        <div className="notice info"><ShieldCheck size={15} /> Goke will generate phases, task dependencies and acceptance criteria using your existing AgentFlow AI allowance. It will not grant the coding agent access to other projects.</div>
        <button className="button primary" disabled={saving}>{saving ? "Creating project and generating plan…" : "Create project and generate plan"} <ArrowRight size={15} /></button>
      </form>
    </section>}

    <div className="developer-workspace-tabs">
      <button className={workspaceTab === "board" ? "active" : ""} onClick={() => setWorkspaceTab("board")}><GitBranch size={14}/> Project board</button>
      <button className={workspaceTab === "skills" ? "active" : ""} onClick={() => setWorkspaceTab("skills")}><BookOpen size={14}/> Skills & tools</button>
      <button className={workspaceTab === "connections" ? "active" : ""} onClick={() => setWorkspaceTab("connections")}><Link2 size={14}/> MCP & plugins</button>
      <button className={workspaceTab === "coach" ? "active" : ""} onClick={() => setWorkspaceTab("coach")}><Sparkles size={14}/> Goke Coach</button>
      <button className={workspaceTab === "remote" ? "active" : ""} onClick={() => setWorkspaceTab("remote")}><Smartphone size={14}/> Phone control</button>
    </div>
    {workspaceTab === "coach" && (selectedProject
      ? <DeveloperCoachPanel organizationId={organizationId} project={selectedProject} agents={agents} role={role} onProjectUpdated={(patch) => setProjects((current) => current.map((item) => item.id === selectedProject.id ? { ...item, ...patch } : item))} />
      : <section className="panel"><div className="remote-empty">Create or select a software project to start working with its Goke coach.</div></section>
    )}
    {workspaceTab === "remote" && (selectedProject
      ? <RemoteControlPanel organizationId={organizationId} projectId={selectedProject.id} projectName={selectedProject.name} role={role} />
      : <section className="panel"><div className="remote-empty">Create or select a Developer Studio project before pairing a workstation.</div></section>
    )}
    {workspaceTab === "skills" && <section className="panel developer-catalog">
      <div className="panel-heading"><div><div className="eyebrow">ON-DEMAND CAPABILITIES</div><h3>Developer skills library</h3></div><span className="count-pill">{ALL_DEVELOPER_SKILLS.length} skills</span></div>
      <p className="muted">A downloaded .md file is saved to this device for manual installation; it is not sent to the AI agent. To give a connected coding agent a skill, enable it under Project skill access below and save. The agent can then load that skill through the Goke MCP connection.</p>
      <label className="developer-supabase-project-ref">Search skills<input value={skillSearch} onChange={(event) => setSkillSearch(event.target.value)} placeholder="Search e-commerce, fintech, game development, security…" /></label>
      <div className="developer-skill-grid">{visibleSkills.map((skill) => <article key={skill.slug} className="developer-skill-card"><div className="developer-skill-icon"><BookOpen size={17}/></div><span className="eyebrow">{skill.category}</span><strong>{skill.name}</strong><p>{skill.description}</p><span className={"developer-status " + ((selectedProject?.enabled_skills ?? selectedSkills).includes(skill.slug) ? "connected" : "paused")}>{(selectedProject?.enabled_skills ?? selectedSkills).includes(skill.slug) ? "Enabled for selected project" : "Available in catalog"}</span><button className="button ghost small" onClick={() => downloadSkill(skill)}><BookOpen size={13}/> Download .md to device</button></article>)}</div>
      {!visibleSkills.length && <div className="developer-subempty">No skills match this search.</div>}
      {selectedProject && <div className="developer-skill-manage"><div><strong>Project skill access</strong><p className="muted">Choose the guidance connected coding agents may load in this project.</p></div><div className="developer-skill-picks">{ALL_DEVELOPER_SKILLS.map((skill) => <label key={skill.slug}><input type="checkbox" checked={selectedSkills.includes(skill.slug)} onChange={(event) => setSelectedSkills((current) => event.target.checked ? [...current, skill.slug] : current.filter((name) => name !== skill.slug))}/><span><strong>{skill.name}</strong><small>{skill.description}</small></span></label>)}</div><button className="button primary small" disabled={saving || !isAdmin} onClick={() => void saveProjectSkills()}>{saving ? "Saving…" : "Save project skills"} <Check size={13}/></button></div>}
      <div className="notice info"><ShieldCheck size={15}/> Runtime access still follows plan limits, enabled project skills, explicit tool permissions and connected provider accounts.</div>
    </section>}
    {workspaceTab === "connections" && <section className="panel developer-catalog">
      <div className="panel-heading"><div><div className="eyebrow">CONNECTIVITY HUB</div><h3>MCP servers, plugins and platform tools</h3></div><span className="count-pill">{projectIntegrations.filter((item) => item.status !== "disabled").length} configured</span></div>
      <p className="muted">Goke stores connection metadata only. OAuth tokens and API credentials remain in the coding-agent client or vendor secret manager.</p>
      <label className="developer-supabase-project-ref">Target Supabase project ref<input value={supabaseProjectRef} onChange={(event) => setSupabaseProjectRef(event.target.value.trim())} placeholder="20-character Supabase project ref" maxLength={20}/></label>
      <label className="developer-supabase-project-ref">Search integrations and build tools<input value={connectorSearch} onChange={(event) => setConnectorSearch(event.target.value)} placeholder="Search analytics, flights, payments, movie data, wallets, security…" /></label>
      <div className="developer-connector-grid">{visibleConnectors.map((item) => {
        const existing = projectIntegrations.find((row) => row.integration_key === item.key && row.status !== "disabled");
        const integrationUrl = item.key === "supabase-mcp" ? item.endpoint.replace("YOUR_SUPABASE_PROJECT_REF", supabaseProjectRef || "YOUR_SUPABASE_PROJECT_REF") : item.endpoint;
        return <article key={item.key} className="developer-connector-card">
          <div className="developer-connector-top"><div className="developer-skill-icon">{item.type === "mcp" ? <Server size={17}/> : item.type === "plugin" ? <Puzzle size={17}/> : <BookOpen size={17}/>}</div><span className={"developer-status " + (existing ? existing.status : "paused")}>{existing ? statusLabel(existing.status) : "Not added"}</span></div>
          <span className="eyebrow">{statusLabel(item.type)} · {item.auth}</span><strong>{item.name}</strong><p>{item.description}</p>
          {integrationUrl.startsWith("https://") && !integrationUrl.includes("YOUR_BROWSERBASE_API_KEY")
            ? <a href={integrationUrl} target="_blank" rel="noreferrer">{integrationUrl} <ExternalLink size={12}/></a>
            : <div className="developer-local-command"><small>{item.auth === "Local stdio" ? "Run in your coding-agent client" : "Configure with a local secret"}</small><code>{integrationUrl}</code></div>}
          <div className="developer-connector-actions"><button className="button ghost small" onClick={() => downloadConnectorSetup(item)}><BookOpen size={13}/> Download setup</button><button className="button ghost small" onClick={() => void copyText(integrationUrl)}><Copy size={13}/> Copy link</button>{isAdmin && <button className="button ghost small" disabled={integrationBusy === item.key} onClick={() => void toggleIntegration(item)}>{integrationBusy === item.key ? "Saving…" : existing ? "Disable" : "Add to project"}</button>}</div>
        </article>;
      })}</div>
      {!visibleConnectors.length && <div className="developer-subempty">No integrations match this search.</div>}
      <div className="notice info"><ShieldAlert size={15}/> This directory provides connector documentation and safe setup templates. “Add to project” records the selected integration; it does not sign in or establish live API access. Complete vendor OAuth/API-key setup before use. Keep secrets in a secret manager, use least privilege and require approval for payments, bookings, wallet signatures, production changes and destructive actions.</div>
    </section>}
    {workspaceTab === "board" && (!projects.length ? <section className="panel developer-empty"><div className="developer-empty-icon"><Terminal size={24} /></div><h3>Your first build workspace starts here.</h3><p>Create a project, give Goke the brief and let it produce a task plan. Then connect OpenCode, Codex or Claude Code from inside that project.</p>{isAdmin && <button className="button primary" onClick={() => setFormOpen(true)}><Plus size={15} /> Create first project</button>}</section> :
    <div className="developer-layout">
      <aside className="developer-project-list panel">
        <div className="panel-heading"><div><div className="eyebrow">WORKSPACES</div><h3>Your projects</h3></div><button className="icon-button" title="Refresh" onClick={() => void load()}><RefreshCw size={15} /></button></div>
        {projects.map((project) => <button key={project.id} className={"developer-project-option " + (project.id === selectedProject?.id ? "selected" : "")} onClick={() => { setSelectedId(project.id); setNewToken(""); }}>
          <span className="developer-project-icon"><GitBranch size={16} /></span><span className="developer-project-label"><strong>{project.name}</strong><small>{project.repository_url.replace("https://github.com/", "")}</small></span><span className={"developer-status " + project.status}>{statusLabel(project.status)}</span>
        </button>)}
      </aside>
      {selectedProject && <div className="developer-main">
        <section className="panel developer-project-summary">
          <div className="developer-summary-top"><div><div className="eyebrow">SELECTED PROJECT</div><h2>{selectedProject.name}</h2><a href={selectedProject.repository_url} target="_blank" rel="noreferrer">{selectedProject.repository_url}</a></div><span className={"developer-status " + selectedProject.status}>{statusLabel(selectedProject.status)}</span></div>
          <p>{selectedProject.brief}</p>
          <div className="developer-auto-accept">
            <label><input type="checkbox" checked={selectedProject.auto_accept_safe_results !== false} disabled={!isAdmin} onChange={(event) => void setAutoAcceptSafeResults(event.target.checked)} /><span><strong>Auto-accept low-risk task reports</strong><small>Goke accepts tasks when the coding agent reports passing tests and supplies commit, pull-request and changed-file evidence. This does not independently verify CI or inspect the repository diff. Turn this off to review every completion manually.</small></span></label>
          </div>
          <div className="developer-progress"><div><span>Delivery progress</span><strong>{progress}%</strong></div><div className="developer-progress-track"><i style={{ width: progress + "%" }} /></div></div>
          <div className="developer-metrics">
            <div><span>Tasks accepted</span><strong>{completedTasks}/{tasks.length}</strong></div>
            <div><span>Goke AI spend</span><strong>${gokeSpend.toFixed(4)}</strong></div>
            <div><span>Coding-agent spend</span><strong>${externalSpend.toFixed(2)}</strong></div>
            <div><span>Budget remaining</span><strong>${Math.max(0, budgetLimit - totalSpend).toFixed(2)}</strong></div>
          </div>
          {isAdmin && <form className="developer-budget-form" onSubmit={saveBudget}><label>Project budget (USD)<input type="number" min="0.01" step="0.01" value={budgetDraft || String(selectedProject.budget_limit_usd)} onChange={(e) => setBudgetDraft(e.target.value)} /></label><button className="button ghost small">Update budget</button></form>}
          <small className="developer-footnote">Goke AI spend uses recorded model token-price estimates where pricing is available. External coding-agent spend is reported by the connected agent and is not provider-verified without a billing integration. Both count toward the project budget; a budget pause prevents new task claims.</small>
        </section>

        <section className="panel developer-connect">
          <div className="panel-heading"><div><div className="eyebrow">CONNECT A CODING AGENT</div><h3>Give your coding agent the Goke task channel</h3></div><KeyRound size={18} /></div>
          <p className="muted">Create a project-only credential. It cannot access another workspace. Keep it in your local environment, never commit it to the repository.</p>
          {isAdmin && <><div className="developer-connector-form"><label>Agent<select value={connectorProvider} onChange={(e) => setConnectorProvider(e.target.value as Provider)}><option value="opencode">OpenCode</option><option value="codex">Codex</option><option value="claude_code">Claude Code</option><option value="other">Other MCP client</option></select></label><label>Connection label<input value={connectorLabel} onChange={(e) => setConnectorLabel(e.target.value)} /></label><button className="button dark" disabled={saving} onClick={() => void connectAgent()}><KeyRound size={14} /> {saving ? "Creating…" : "Create project token"}</button></div><label className="developer-access-scope"><input type="checkbox" checked={connectorWriteAccess} disabled={saving} onChange={(event) => setConnectorWriteAccess(event.target.checked)} /><span><strong>Allow task and workflow writes</strong><small>When enabled, this coding agent can submit plans, claim ready tasks, report progress and results, request plan changes, and report project spend. Read-only access remains available without this permission.</small></span></label></>}
          {newToken && <div className="developer-token-box"><div className="eyebrow">ONE-TIME TOKEN · SAVE IT NOW</div><code>{newToken}</code><button className="button ghost small" onClick={() => void copyText(newToken)}><Copy size={14} /> Copy token</button><p className="muted">Permissions: {newTokenScopes.includes("tasks:write") ? "project read + task and workflow writes." : "read-only project access."} This token is shown once. Goke stores only its SHA-256 hash. You can revoke this connector from the active access list below.</p><div className="developer-config"><div className="developer-config-heading"><strong>{statusLabel(tokenProvider)}</strong><button className="button ghost small" onClick={() => void copyText(config)}><Copy size={13} /> Copy setup</button></div><pre>{config}</pre></div></div>}
          <div className="developer-setup-note"><ShieldCheck size={15} /><span>Use <code>GOKE_AGENTFLOW_TOKEN</code> as a local environment variable. The MCP server exposes project context, task claim/progress/result, plan-change requests and external spend reporting.</span></div>
        </section>

        <section className="panel developer-connectors">
          <div className="panel-heading"><div><div className="eyebrow">PROJECT ACCESS</div><h3>Connected coding agents</h3></div><span className="count-pill">{connectors.filter((item) => !item.revoked_at).length} active</span></div>
          {connectors.length ? connectors.map((item) => <div className="developer-event" key={item.id}>
            <span className="developer-event-icon"><KeyRound size={15} /></span>
            <div className="grow"><strong>{item.label} · {statusLabel(item.provider)}</strong><small>{item.token_prefix}… · {item.scopes?.includes("tasks:write") ? "Read + workflow writes" : "Read-only"} · Created {dateLabel(item.created_at)} · {item.last_used_at ? "Last used " + dateLabel(item.last_used_at) : "Not used yet"}</small></div>
            {item.revoked_at ? <span className="developer-status rejected">Revoked</span> : isAdmin && <button className="button danger-outline small" disabled={saving} onClick={async () => {
              if (!window.confirm("Revoke this project token? The connected coding agent will lose access immediately.")) return;
              setSaving(true);
              const { data, error } = await supabase.functions.invoke("agentflow-developer-mcp", { body: { action: "revoke_token", organizationId, projectId: selectedProject.id, tokenId: item.id } });
              if (error || data?.error) setNotice(data?.error || "Token could not be revoked.");
              else { setNotice("Project token revoked."); await load(true); }
              setSaving(false);
            }}>Revoke</button>}
          </div>) : <div className="developer-subempty">No coding-agent tokens have been created for this project.</div>}
        </section>

        <section className="panel developer-tasks">
          <div className="panel-heading"><div><div className="eyebrow">DELIVERY PLAN</div><h3>Tasks and milestones</h3></div><span className="count-pill">{tasks.length} tasks</span></div>
          {tasks.length ? tasks.map((task) => <article className="developer-task" key={task.id}>
            <div className="developer-task-status">{task.status === "accepted" ? <CheckCircle2 size={17} /> : task.status === "needs_human_review" || task.status === "review_pending" ? <AlertTriangle size={17} /> : task.status === "blocked" ? <XCircle size={17} /> : <Clock3 size={17} />}</div>
            <div className="developer-task-content"><div className="developer-task-title"><strong>{task.title}</strong><span className={"developer-status " + task.status}>{statusLabel(task.status)}</span></div><p>{task.description}</p><div className="developer-task-meta"><span>Phase {task.phase}</span><span>{statusLabel(task.priority)} priority</span>{task.assigned_agent && <span>Assigned to {task.assigned_agent}</span>}{task.tests_passed !== null && <span>Tests {task.tests_passed ? "passed" : "failed"}</span>}</div>{task.progress_percent > 0 && <div className="developer-task-progress"><i style={{ width: task.progress_percent + "%" }} /></div>}{task.pull_request_url && <a href={task.pull_request_url} target="_blank" rel="noreferrer">Open pull request ↗</a>}{task.risk_flags?.length > 0 && <small className="developer-risk">Review flags: {task.risk_flags.join(", ")}</small>}</div>
            {task.project_id === selectedProject.id && <details>
              <summary>Task details</summary>
              {Array.isArray(task.acceptance_criteria) && <ul>{task.acceptance_criteria.map((c,i) => <li key={i}>{String(c)}</li>)}</ul>}
              {task.dependency_task_ids?.map(id => {
                const dep = tasks.find(t => t.id === id);
                return <p key={id}>Requires: {dep ? `${dep.title} (${statusLabel(dep.status)})` : 'Unavailable'}</p>;
              })}
              {task.result_summary && <p>{task.result_summary}</p>}
              {task.test_summary && <p>Tests: {task.test_summary}</p>}
              {isAdmin && task.status === 'ready' && <button className="button ghost small" onClick={() => void copyText([
                `Use Goke MCP get_project_context and list_project_tasks. Verify project ${selectedProject.id} and task ${task.id}.`,
                `Respect dependencies, budget and approvals. Call claim_next_task with task_id ${task.id}. Only implement if this exact task is returned. Otherwise stop and report the blocker.`,
                task.title, task.description, `Acceptance criteria: ${JSON.stringify(task.acceptance_criteria)}`,
                'Run tests and submit_task_result with changed files, test evidence, commit and PR. Leave merging and deployment to the owner.'
              ].join('\n'))}>Copy coding-agent handoff</button>}
            </details>}
          </article>) : <div className="developer-subempty">No tasks yet.
            {isAdmin && selectedProject.status === 'planning' && selectedProject.goke_agent_id && <button className="button ghost small" disabled={saving || loading} onClick={() => void retryPlan(selectedProject)}>Generate plan with Goke</button>}
          </div>}
          {isAdmin && <form className="developer-add-task" onSubmit={addTask}><input value={newTaskTitle} onChange={(e) => setNewTaskTitle(e.target.value)} placeholder="Add a manual task…" minLength={2} required /><input value={newTaskDescription} onChange={(e) => setNewTaskDescription(e.target.value)} placeholder="Implementation notes (optional)" /><button className="button ghost small"><Plus size={14} /> Add task</button></form>}
        </section>

        <section className="panel developer-approvals">
          <div className="panel-heading"><div><div className="eyebrow">HUMAN CHECKPOINTS</div><h3>Review queue</h3></div><span className="count-pill">{pendingApprovals} pending</span></div>
          {approvals.filter((item) => item.status === "pending").length ? approvals.filter((item) => item.status === "pending").map((item) => <article className="developer-approval" key={item.id}><div><div className="developer-task-title"><strong>{item.title}</strong><span className={"developer-risk-level " + item.risk_level}>{statusLabel(item.risk_level)} risk</span></div><p>{item.summary}</p><small>{statusLabel(item.approval_type)} · {dateLabel(item.requested_at)}</small>{item.payload?.pull_request_url && <p><a href={item.payload.pull_request_url} target="_blank" rel="noreferrer">Review pull request ↗</a></p>}{item.payload?.proposed_change && <p><strong>Proposed change:</strong> {item.payload.proposed_change}</p>}</div>{isAdmin && <div className="developer-review-actions"><button className="button approve small" onClick={() => void reviewApproval(item, "approved")}>Approve</button><button className="button ghost small" onClick={() => void reviewApproval(item, "changes_requested")}>Request changes</button><button className="button reject small" onClick={() => void reviewApproval(item, "rejected")}>Reject</button></div>}</article>) : <div className="developer-subempty">No project decisions are waiting for review.</div>}
        </section>

        <section className="panel developer-activity">
          <div className="panel-heading"><div><div className="eyebrow">LIVE ACTIVITY</div><h3>What the coding agents are doing</h3></div><span className="live-indicator"><i className="status-dot online" /> Refreshes every 12 seconds</span></div>
          {events.length ? events.map((event) => <div className="developer-event" key={event.id}><span className="developer-event-icon"><Activity size={15} /></span><div><strong>{event.summary}</strong><small>{event.actor_label} · {dateLabel(event.created_at)}</small></div></div>) : <div className="developer-subempty">Agent claims, progress, results, blockers and spend reports will appear here.</div>}
        </section>
      </div>}
    </div>)}
    {workspaceTab === "board" && <div className="developer-policy"><ShieldCheck size={15} /><span>Goke may auto-accept a low-risk task report based on the coding agent's test attestation, valid project pull-request metadata and changed-file evidence; CI and repository contents are not independently verified in this version. Risky files, failed tests, missing evidence and plan changes pause for human review. Task acceptance never merges code or deploys to production.</span></div>}
  </div>;
}
