import { useState } from "react";
import { Activity, Check, ClipboardList, Copy, MessageCircle, ShieldCheck, Users } from "lucide-react";
import "./telegram-command-menu.css";

type Command = { command: string; title: string; description: string; usage?: string };
const groups: { title: string; description: string; icon: typeof Activity; commands: Command[] }[] = [
  {
    title: "Inspect your community",
    description: "Read-only reports from activity observed by your connected Telegram bot.",
    icon: Activity,
    commands: [
      { command: "/help", title: "Operator help", description: "Show commands available to your authorised Telegram operator account." },
      { command: "/community", title: "List communities", description: "Show connected Telegram groups and channels with their chat IDs." },
      { command: "/members CHAT_ID", title: "View members", description: "Show observed members and recent activity for one community." },
      { command: "/activity CHAT_ID", title: "Activity report", description: "Show observed messages, active members and joins/leaves over seven days." },
      { command: "/actions CHAT_ID", title: "Approval queue", description: "List pending operator actions and their action IDs." }
    ]
  },
  {
    title: "Prepare and publish",
    description: "Create drafts first. Publication still checks the community's permissions and approval state.",
    icon: ClipboardList,
    commands: [
      { command: "/create_task CHAT_ID | title | description | points", title: "Create task draft", description: "Prepare a community challenge and proof task for approval." },
      { command: "/publish_post CHAT_ID | message", title: "Prepare a post", description: "Queue a post draft; it is not published immediately." },
      { command: "/approve_action ACTION_ID", title: "Approve an action", description: "Approve and publish an eligible pending task or post after policy checks." }
    ]
  },
  {
    title: "Review and moderate",
    description: "Review member submissions and moderation cases. Destructive moderation requires explicit approval.",
    icon: ShieldCheck,
    commands: [
      { command: "/review_submissions CHAT_ID", title: "Review submissions", description: "List pending proof submissions for a community." },
      { command: "/verify_submission SUBMISSION_ID", title: "Verify submission", description: "Verify a member's submitted proof and apply eligible points once." },
      { command: "/reject_submission SUBMISSION_ID | reason", title: "Reject submission", description: "Reject a pending proof submission with an optional reason." },
      { command: "/moderation CHAT_ID", title: "View moderation cases", description: "List open moderation cases for a community." },
      { command: "/approve_moderation CASE_ID", title: "Approve moderation", description: "Approve the supported Telegram message deletion action after policy checks." }
    ]
  }
];

export default function TelegramCommandMenu() {
  const [copied, setCopied] = useState("");
  const [copyError, setCopyError] = useState("");

  async function copyCommand(command: string) {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(command);
      setCopyError("");
      window.setTimeout(() => setCopied((current) => current === command ? "" : current), 1800);
    } catch {
      setCopyError("Clipboard access is unavailable. Select and copy the command text manually.");
    }
  }

  return (
    <section className="panel tcmd-panel" aria-labelledby="telegram-command-title">
      <div className="tcmd-heading">
        <div>
          <div className="eyebrow">CHANNEL COMMAND CENTER</div>
          <h2 id="telegram-command-title">Commands & actions</h2>
          <p>Telegram slash commands plus shortcuts to the connected X and WhatsApp actions. Every shortcut opens the real, permission-checked dashboard controls.</p>
        </div>
        <div className="tcmd-heading-icon"><MessageCircle size={21}/></div>
      </div>
      <div className="tcmd-access-note"><Users size={15}/><span>Only Telegram user IDs added to the channel's authorised operator list can use management commands. Replace CHAT_ID, ACTION_ID, CASE_ID and SUBMISSION_ID with the values returned by the bot.</span></div>
      <div className="tcmd-groups">
        {groups.map((group) => {
          const Icon = group.icon;
          return (
            <section className="tcmd-group" key={group.title}>
              <div className="tcmd-group-heading"><Icon size={17}/><div><strong>{group.title}</strong><p>{group.description}</p></div></div>
              <div className="tcmd-list">
                {group.commands.map((item) => (
                  <article className="tcmd-item" key={item.command}>
                    <div className="tcmd-item-copy"><strong>{item.title}</strong><p>{item.description}</p><code>{item.command}</code></div>
                    <button className="button ghost small tcmd-copy" type="button" onClick={() => void copyCommand(item.command)} aria-label={"Copy " + item.title + " command"}>
                      {copied === item.command ? <Check size={14}/> : <Copy size={14}/>}
                      {copied === item.command ? "Copied" : "Copy"}
                    </button>
                  </article>
                ))}
              </div>
            </section>
          );
        })}
      </div>
      <div className="tcmd-platform-actions" aria-label="X and WhatsApp dashboard actions">
        <section className="tcmd-platform-card">
          <div><div className="eyebrow">X OPERATOR ACTIONS</div><strong>Mentions, queue and publishing</strong><p>Refresh engagement, inspect the summary and approval queue, draft business-aware replies, then review and explicitly send or publish.</p></div>
          <button className="button ghost small" type="button" onClick={() => document.getElementById("x-engagement-panel")?.scrollIntoView({ behavior: "smooth", block: "start" })}>Open X controls</button>
        </section>
        <section className="tcmd-platform-card">
          <div><div className="eyebrow">WHATSAPP GROUP ACTIONS</div><strong>Manage API-connected groups</strong><p>Sync or create eligible Meta groups, retrieve/reset invite links, send confirmed group updates and enable AI replies only to direct mentions or replies.</p></div>
          <button className="button ghost small" type="button" onClick={() => document.getElementById("whatsapp-groups-panel")?.scrollIntoView({ behavior: "smooth", block: "start" })}>Open WhatsApp controls</button>
        </section>
      </div>
      <p className="tcmd-channel-note">X and WhatsApp do not use Telegram-style slash commands here. These shortcuts open their live dashboard controls, which call the connected channel backend after permission and confirmation checks.</p>
      {copyError && <p className="tcmd-copy-error" role="status">{copyError}</p>}
      <div className="tcmd-footer"><ShieldCheck size={15}/><span>Commands cannot bypass AgentFlow permissions. Task/post creation is approval-gated; moderation remains separately authorised and audited.</span></div>
    </section>
  );
}
