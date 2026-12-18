import { useEffect, useState, type FormEvent } from "react";
import { MessageSquare, RefreshCw, Send, ShieldCheck, Sparkles } from "lucide-react";
import { supabase } from "./lib/supabase";

type CoachAgent = { id: string; name: string; status: string; model_provider: string; model_name: string };
type CoachProject = {
  id: string; name: string; brief: string; repository_url: string; default_branch: string;
  goke_agent_id?: string | null; coach_conversation_id?: string | null;
};
type CoachMessage = { id: string; role: "user" | "assistant"; content: string; created_at: string };

export default function DeveloperCoachPanel({
  organizationId, project, agents, role, onProjectUpdated
}: {
  organizationId: string; project: CoachProject; agents: CoachAgent[]; role: string;
  onProjectUpdated: (patch: Partial<CoachProject>) => void;
}) {
  const [selectedAgentId, setSelectedAgentId] = useState(project.goke_agent_id ?? "");
  const [messages, setMessages] = useState<CoachMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [savingAgent, setSavingAgent] = useState(false);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState("");
  const isAdmin = role === "owner" || role === "admin";
  const assignedAgent = agents.find((agent) => agent.id === project.goke_agent_id) ?? null;

  useEffect(() => {
    setSelectedAgentId(project.goke_agent_id ?? "");
  }, [project.id, project.goke_agent_id]);

  useEffect(() => {
    let cancelled = false;
    async function loadHistory() {
      setMessages([]);
      setLoadingHistory(false);
      setNotice("");
      if (!project.coach_conversation_id) return;
      setLoadingHistory(true);
      const { data, error } = await supabase.from("messages")
        .select("id,role,content,created_at")
        .eq("organization_id", organizationId)
        .eq("conversation_id", project.coach_conversation_id)
        .in("role", ["user", "assistant"])
        .order("created_at", { ascending: true })
        .limit(100);
      if (!cancelled) {
        if (error) setNotice("Project coaching history could not be loaded. Refresh and try again.");
        else setMessages((data ?? []) as CoachMessage[]);
        setLoadingHistory(false);
      }
    }
    void loadHistory();
    return () => { cancelled = true; };
  }, [organizationId, project.id, project.coach_conversation_id]);

  async function saveAgent() {
    if (!isAdmin) return;
    if (!selectedAgentId) { setNotice("Choose an active Goke agent for this project."); return; }
    const selected = agents.find((agent) => agent.id === selectedAgentId);
    if (!selected || selected.status !== "active") { setNotice("The selected Goke agent is not active. Choose an active agent."); return; }
    setSavingAgent(true); setNotice("");
    const { error } = await supabase.from("developer_projects").update({
      goke_agent_id: selectedAgentId, coach_conversation_id: null, updated_at: new Date().toISOString()
    }).eq("id", project.id).eq("organization_id", organizationId);
    if (error) setNotice(error.message);
    else {
      setMessages([]);
      onProjectUpdated({ goke_agent_id: selectedAgentId, coach_conversation_id: null });
      setNotice("Goke project coach saved. A new project conversation will begin with this agent.");
    }
    setSavingAgent(false);
  }

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = draft.trim();
    if (!message || sending) return;
    if (!project.goke_agent_id) { setNotice("Assign an active Goke agent before starting project coaching."); return; }
    if (assignedAgent?.status !== "active") { setNotice("The assigned Goke agent is not active. Select an active project coach."); return; }
    setSending(true); setNotice("");
    const body: Record<string, unknown> = {
      organizationId, agentId: project.goke_agent_id, developerProjectId: project.id, message
    };
    if (project.coach_conversation_id) body.conversationId = project.coach_conversation_id;
    const { data, error } = await supabase.functions.invoke("agentflow-agent-chat", { body });
    if (error || data?.error || !data?.reply || !data?.conversationId) {
      setNotice(data?.error || error?.message || "Goke could not complete this project-coaching reply.");
      setSending(false);
      return;
    }
    const now = new Date().toISOString();
    setMessages((current) => [
      ...current,
      { id: crypto.randomUUID(), role: "user", content: message, created_at: now },
      { id: crypto.randomUUID(), role: "assistant", content: String(data.reply), created_at: now }
    ]);
    setDraft("");
    if (data.conversationId !== project.coach_conversation_id) {
      onProjectUpdated({ coach_conversation_id: String(data.conversationId) });
    }
    setSending(false);
  }

  return <section className="panel developer-coach-panel">
    <div className="developer-coach-heading">
      <div>
        <div className="eyebrow"><Sparkles size={13}/> YOUR PROJECT PARTNER</div>
        <h3>Goke project coach</h3>
        <p>Discuss product decisions, architecture, features, UX, integrations, testing and next steps. Goke keeps this conversation with the project.</p>
      </div>
      <span className={"developer-status " + (assignedAgent ? "connected" : "paused")}>{assignedAgent ? assignedAgent.name : "Coach not assigned"}</span>
    </div>

    <div className="developer-coach-assignment">
      <label>Subscribed Goke agent
        <select value={selectedAgentId} disabled={!isAdmin || savingAgent} onChange={(event) => setSelectedAgentId(event.target.value)}>
          <option value="">Choose an active Goke agent</option>
          {agents.filter((agent) => agent.status === "active").map((agent) =>
            <option key={agent.id} value={agent.id}>{agent.name} · {agent.model_provider} / {agent.model_name}</option>
          )}
        </select>
      </label>
      {isAdmin && <button className="button ghost small" onClick={() => void saveAgent()} disabled={savingAgent || !selectedAgentId || selectedAgentId === project.goke_agent_id}>
        {savingAgent ? "Saving…" : "Save project coach"}
      </button>}
      <div className="developer-coach-assurance"><ShieldCheck size={15}/> Goke guides and plans. Your selected coding agent works in the repository through the project-scoped MCP connection. Goke does not pretend to edit files or deploy code itself.</div>
    </div>

    <div className="developer-coach-context">
      <strong>{project.name}</strong>
      <span>{project.repository_url} · {project.default_branch}</span>
    </div>

    <div className="developer-coach-messages" aria-live="polite">
      {loadingHistory && <div className="developer-coach-empty"><RefreshCw className="spin" size={16}/> Loading project conversation…</div>}
      {!loadingHistory && !messages.length && <div className="developer-coach-empty"><MessageSquare size={20}/><strong>Start with your next product or development question.</strong><span>Goke already has this project’s saved brief, tasks, enabled skills and connector status.</span></div>}
      {messages.map((item) => <article className={"developer-coach-message " + item.role} key={item.id}>
        <span>{item.role === "user" ? "You" : "Goke"}</span>
        <p>{item.content}</p>
      </article>)}
      {sending && <div className="developer-coach-typing">Goke is reviewing your project context…</div>}
    </div>

    <form className="developer-coach-compose" onSubmit={sendMessage}>
      <textarea value={draft} onChange={(event) => setDraft(event.target.value)} rows={3} maxLength={4000}
        placeholder={project.goke_agent_id ? "Ask Goke about your app, architecture, a feature, a coding-agent task or a blocker…" : "Assign a Goke project coach first."}
        disabled={!project.goke_agent_id || sending}/>
      <button className="button primary" type="submit" disabled={!project.goke_agent_id || !draft.trim() || sending}>
        {sending ? "Sending…" : "Ask Goke"} <Send size={14}/>
      </button>
    </form>
    {notice && <div className="developer-coach-notice" role="status">{notice}</div>}
  </section>;
}
