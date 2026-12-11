import { useEffect, useState, type FormEvent } from "react";
import { AlertTriangle, ArrowUpRight, CheckCircle2, Copy, ExternalLink, KeyRound, Monitor, ShieldCheck, Smartphone, Terminal } from "lucide-react";
import "./remote-control.css";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform?: string }>;
};

const INSTALL_COMMAND = "npm install -g @opencode/cli";
const PAIR_COMMAND = "opencode pair --remote";

export default function RemoteControlPanel() {
  const [pairLink, setPairLink] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);

  useEffect(() => {
    const handleInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handleInstallPrompt);
    return () => window.removeEventListener("beforeinstallprompt", handleInstallPrompt);
  }, []);

  async function copyText(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setError("");
      setMessage("Command copied. Run it on the workstation that has your OpenCode project.");
    } catch {
      setError("Clipboard access is unavailable in this browser. Select and copy the command manually.");
    }
  }

  async function installOnPhone() {
    if (!installPrompt) {
      setMessage("On Android Chrome, open the browser menu and choose Install app or Add to Home screen.");
      return;
    }
    await installPrompt.prompt();
    const result = await installPrompt.userChoice;
    setInstallPrompt(null);
    setMessage(result.outcome === "accepted" ? "Goke is being added to your home screen." : "Installation was dismissed. You can install it later from the browser menu.");
  }

  function openPairedWorkspace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    let parsed: URL;
    try {
      parsed = new URL(pairLink.trim());
    } catch {
      setError("Paste the complete one-time pairing URL printed by OpenCode.");
      return;
    }
    if (parsed.protocol !== "https:" || !parsed.pathname.includes("/auth/connect/") || parsed.username || parsed.password) {
      setError("This does not look like an OpenCode HTTPS pairing link. Use the one-time /auth/connect/ link from opencode pair --remote.");
      return;
    }
    const anchor = document.createElement("a");
    anchor.href = parsed.toString();
    anchor.target = "_blank";
    anchor.rel = "noopener noreferrer";
    anchor.referrerPolicy = "no-referrer";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setPairLink("");
    setMessage("The one-time pairing link was opened in a new tab. Complete the OpenCode sign-in there; the link expires after five minutes and can be used once.");
  }

  return (
    <div className="remote-control">
      <div className="remote-control-heading">
        <div>
          <div className="eyebrow">GOKE MOBILE DEVELOPER CONTROL</div>
          <h2>OpenCode from your phone</h2>
          <p>Pair your workstation once, then use OpenCode's official web interface from Chrome on your phone or another browser.</p>
        </div>
        <span className="remote-control-live"><span /> Secure pairing</span>
      </div>

      {(message || error) && (
        <div className={"remote-feedback " + (error ? "is-error" : "is-success")} role="status">
          {error ? <AlertTriangle size={16} /> : <CheckCircle2 size={16} />}
          <span>{error || message}</span>
        </div>
      )}

      <section className="remote-hero">
        <div className="remote-hero-icon"><Smartphone size={22} /></div>
        <div>
          <span className="eyebrow light">WORKSTATION → PHONE</span>
          <h3>Your coding session, away from your desk.</h3>
          <p>OpenCode keeps running on your own computer. Its pairing tunnel connects your phone to that workstation without exposing a raw SSH port or asking Goke to store your terminal credentials.</p>
        </div>
        <div className="remote-hero-facts">
          <span><CheckCircle2 size={14} /> Live session output</span>
          <span><CheckCircle2 size={14} /> Permission approvals</span>
          <span><CheckCircle2 size={14} /> Stop and continue work</span>
        </div>
      </section>

      <section className="remote-steps">
        <article className="remote-step">
          <div className="remote-step-number">01</div>
          <div className="remote-step-content">
            <div className="remote-step-title"><Monitor size={17} /><h3>On your computer</h3></div>
            <p>Install the OpenCode CLI once. Open a terminal in the project folder you want to work on.</p>
            <div className="remote-command">
              <code>{INSTALL_COMMAND}</code>
              <button type="button" onClick={() => void copyText(INSTALL_COMMAND)} aria-label="Copy OpenCode install command"><Copy size={15} /> Copy</button>
            </div>
          </div>
        </article>
        <article className="remote-step">
          <div className="remote-step-number">02</div>
          <div className="remote-step-content">
            <div className="remote-step-title"><KeyRound size={17} /><h3>Start secure remote pairing</h3></div>
            <p>Run this in the same workstation environment. OpenCode asks you to confirm remote access the first time. Keep the generated link private.</p>
            <div className="remote-command">
              <code>{PAIR_COMMAND}</code>
              <button type="button" onClick={() => void copyText(PAIR_COMMAND)} aria-label="Copy OpenCode pairing command"><Copy size={15} /> Copy</button>
            </div>
            <div className="remote-step-tip"><ShieldCheck size={15} /> OpenCode generates a one-use link that expires after five minutes and also displays a QR code. Scan it directly with your phone, or paste the link below.</div>
          </div>
        </article>
        <article className="remote-step">
          <div className="remote-step-number">03</div>
          <div className="remote-step-content">
            <div className="remote-step-title"><Smartphone size={17} /><h3>Open your paired workspace</h3></div>
            <p>Paste the HTTPS pairing link printed by OpenCode. It is validated as an OpenCode pairing route and opened without saving it in Goke.</p>
            <form className="remote-pair-form" onSubmit={openPairedWorkspace}>
              <label htmlFor="opencode-pair-link">One-time OpenCode pairing link</label>
              <input
                id="opencode-pair-link"
                type="url"
                inputMode="url"
                autoComplete="off"
                spellCheck={false}
                value={pairLink}
                onChange={(event) => setPairLink(event.target.value)}
                placeholder="https://…/auth/connect/…"
                required
              />
              <button className="button primary" type="submit" disabled={!pairLink.trim()}>
                Open paired workspace <ArrowUpRight size={16} />
              </button>
            </form>
          </div>
        </article>
      </section>

      <section className="remote-capabilities">
        <div className="remote-capability">
          <Terminal size={18} />
          <div><strong>Live task output</strong><p>Watch streamed session messages, execution events, tool activity and results in OpenCode's web interface.</p></div>
        </div>
        <div className="remote-capability">
          <ShieldCheck size={18} />
          <div><strong>Permission approvals</strong><p>Review tool permission requests before allowing or rejecting sensitive operations.</p></div>
        </div>
        <div className="remote-capability">
          <Monitor size={18} />
          <div><strong>Stop and resume</strong><p>Interrupt a running session and continue the same project session when you are ready.</p></div>
        </div>
      </section>

      <section className="remote-security-note">
        <ShieldCheck size={18} />
        <div>
          <strong>Security boundaries</strong>
          <p>The remote tunnel exposes your OpenCode server to the internet, so only enable it on a workstation you control and accept OpenCode's access warning deliberately. Treat the pairing URL like a password: it is one-use and short-lived. Goke does not receive or store the OpenCode session token, provider keys, terminal output or permission decisions.</p>
          <p>When finished, disable remote access on the workstation with <code>opencode service set remote false</code>. To stop the OpenCode background service as well, run <code>opencode service stop</code>. Do not use auto-approve for untrusted work.</p>
        </div>
      </section>

      <section className="remote-install-card">
        <div className="remote-install-icon"><Smartphone size={19} /></div>
        <div>
          <strong>Use Goke like an Android app</strong>
          <p>This remote-control screen is mobile-ready and installable as a home-screen web app. A signed native APK is a separate next phase; it is not being represented as already built.</p>
        </div>
        <button className="button ghost" type="button" onClick={() => void installOnPhone()}>
          {installPrompt ? "Install Goke" : "Add to home screen"} <ArrowUpRight size={15} />
        </button>
      </section>

      <p className="remote-footnote">OpenCode is the remote execution engine. Goke provides the project workspace and pairing hand-off; the native OpenCode web client owns its live session UI and approval controls.</p>
    </div>
  );
}
