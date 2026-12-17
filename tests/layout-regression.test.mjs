import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const [app, globalCss, communityCss, missionsCss, developerCss, remoteCss, whatsappCss, xCss] = await Promise.all([
  readFile(new URL("../src/App.tsx", import.meta.url), "utf8"),
  readFile(new URL("../src/index.css", import.meta.url), "utf8"),
  readFile(new URL("../src/community-operations.css", import.meta.url), "utf8"),
  readFile(new URL("../src/community-missions.css", import.meta.url), "utf8"),
  readFile(new URL("../src/developer-studio.css", import.meta.url), "utf8"),
  readFile(new URL("../src/remote-control.css", import.meta.url), "utf8"),
  readFile(new URL("../src/whatsapp-groups.css", import.meta.url), "utf8"),
  readFile(new URL("../src/x-engagement.css", import.meta.url), "utf8"),
]);

test("mobile navigation is independently scrollable on short and long screens", () => {
  const hardening = globalCss.split("Shared responsive guardrails for every AgentFlow page")[1] ?? "";
  assert.match(hardening, /\.sidebar\{[^}]*overflow-y:auto/);
  assert.match(hardening, /\.sidebar\{[^}]*min-height:0/);
  assert.match(hardening, /overscroll-behavior:contain/);
  assert.match(hardening, /-webkit-overflow-scrolling:touch/);
  assert.match(hardening, /max-height:100dvh/);
  assert.match(hardening, /@media\(max-height:640px\) and \(max-width:800px\)/);
});

test("mobile drawer prevents background scrolling and closes on Escape", () => {
  assert.match(app, /document\.body\.style\.overflow = 'hidden'/);
  assert.match(app, /window\.addEventListener\('keydown', closeOnEscapeAndContainFocus\)/);
  assert.match(app, /event\.key === 'Escape'/);
  assert.match(app, /window\.removeEventListener\('keydown', closeOnEscapeAndContainFocus\)/);
  assert.match(app, /document\.body\.style\.overflow = previousBodyOverflow/);
});

test("mobile navigation drawer is a focus-managed dialog with an explicit close control", () => {
  assert.match(app, /ref={mobileSidebarRef} id="agentflow-navigation"/);
  assert.match(app, /role={mobileMenu \? 'dialog' : undefined}/);
  assert.match(app, /aria-modal={mobileMenu \? true : undefined}/);
  assert.match(app, /className="mobile-drawer-close"/);
  assert.match(app, /firstFocusable\?\.focus\(\)/);
  assert.match(app, /event\.key !== 'Tab'/);
  assert.match(app, /event\.shiftKey && document\.activeElement === first/);
  assert.match(app, /!event\.shiftKey && document\.activeElement === last/);
  assert.match(app, /mobileMenuTriggerRef = useRef<HTMLButtonElement>\(null\)/);
  assert.match(app, /ref={mobileMenuTriggerRef}/);
  assert.match(app, /if \(previouslyFocused\?\.isConnected\) previouslyFocused\.focus\(\)/);
  assert.match(globalCss, /\.mobile-drawer-close\{position:absolute/);
  assert.match(app, /tabIndex={-1}/);
});

test("navigation and main content expose accessible skip and control targets", () => {
  assert.match(app, /className="skip-link" href="#page-content"/);
  assert.match(app, /id="page-content" className="page-content"/);
  assert.match(app, /id="agentflow-navigation"[^>]*aria-label="Main navigation"/);
  assert.match(app, /aria-controls="agentflow-navigation" aria-expanded=\{mobileMenu\}/);
});

test("application shell and pages guard against horizontal collapse", () => {
  const hardening = globalCss.split("Shared responsive guardrails for every AgentFlow page")[1] ?? "";
  assert.match(hardening, /\.app-shell\{[^}]*overflow-x:clip/);
  assert.match(hardening, /\.main-area\{[^}]*min-width:0/);
  assert.match(hardening, /\.page-content\{[^}]*min-width:0/);
  assert.match(hardening, /overflow-wrap:anywhere/);
  assert.match(hardening, /env\(safe-area-inset-bottom\)/);
});

test("feature panels retain responsive breakpoints", () => {
  for (const [name, css] of [
    ["Community Operations", communityCss],
    ["Community Missions", missionsCss],
    ["Developer Studio", developerCss],
    ["Remote Control", remoteCss],
    ["WhatsApp Groups", whatsappCss],
    ["X Engagement", xCss],
  ]) {
    assert.match(css, /@media\s*\(/, `${name} needs at least one responsive breakpoint`);
  }
});

test("plan allowance admin panel does not claim all plans are unlimited", () => {
  assert.doesNotMatch(app, /All three plans currently have unlimited usage and enforcement off/i);
  assert.match(app, /active plan-wide defaults loaded from the backend/i);
});

test("platform finance summary labels contribution as non-net-profit and keeps wide tables scrollable", () => {
  assert.match(app, /platform_profit_summary/);
  assert.match(app, /This is not net profit/);
  assert.match(app, /combined 30% cost ceiling is not yet enforced/);
  assert.match(globalCss, /\.platform-finance-table-wrap\{[^}]*overflow-x:auto/);
  assert.match(globalCss, /@media\(max-width:520px\)\{\.platform-finance-stats\{grid-template-columns:1fr/);
});

test("chat workspace keeps message scrolling separate from its anchored multiline composer", () => {
  assert.match(app, /chatMessagesRef = useRef<HTMLDivElement>\(null\)/);
  assert.match(app, /messagePane\.scrollTop = messagePane\.scrollHeight/);
  assert.match(app, /ref={chatMessagesRef} className="chat-messages" role="log"/);
  assert.match(app, /className="modal-backdrop chat-modal-backdrop"/);
  assert.match(app, /className="chat-input" rows={1}/);
  assert.match(app, /event\.key === 'Enter' && !event\.shiftKey/);
  assert.match(app, /event\.currentTarget\.form\?\.requestSubmit\(\)/);
  assert.match(globalCss, /\.chat-modal\{[^}]*overflow:hidden/);
  assert.match(globalCss, /\.chat-modal>\.chat-messages\{[^}]*flex:1 1 0/);
  assert.match(globalCss, /\.chat-compose \.chat-input\{[^}]*max-height:132px/);
  assert.match(globalCss, /\.chat-modal-backdrop\{[^}]*align-items:end/);
  assert.match(globalCss, /env\(safe-area-inset-bottom\)/);
});

test("channel setup opens in an accessible dialog instead of expanding inline", () => {
  const channelPage = app.slice(app.indexOf("if (page === 'channels')"), app.indexOf("if (page === 'inbox')"));
  assert.ok(app.includes("const [channelSetupOpen, setChannelSetupOpen] = useState(false)"));
  assert.ok(channelPage.includes("channel-setup-backdrop"));
  assert.ok(channelPage.includes('role="dialog" aria-modal="true"'));
  assert.ok(channelPage.includes('aria-labelledby="channel-setup-title"'));
  assert.ok(!channelPage.includes('channelDraft.displayName && <section className="panel">'));
  assert.match(app, /event\.key === 'Escape'[\s\S]*?closeChannelSetup\(\)/);
  assert.ok(globalCss.includes(".channel-setup-backdrop{position:fixed"));
  assert.ok(globalCss.includes(".channel-setup-backdrop{align-items:flex-end"));
});


test("Add customer opens in an accessible dialog instead of expanding inline", () => {
  const customerPage = app.slice(app.indexOf("if (page === 'customers')"), app.indexOf("if (page === 'tasks')"));
  assert.match(customerPage, /customer-form-backdrop/);
  assert.match(customerPage, /role="dialog" aria-modal="true"/);
  assert.match(customerPage, /aria-labelledby="customer-form-title"/);
  assert.match(customerPage, /aria-describedby="customer-form-description"/);
  assert.match(customerPage, /ref={customerNameInputRef}/);
  assert.match(customerPage, /aria-haspopup="dialog" aria-expanded={customerFormOpen}/);
  assert.doesNotMatch(customerPage, /customer-form-panel/);
  assert.match(app, /const keepFocusInDialog = \(event: KeyboardEvent\)/);
  assert.match(app, /querySelectorAll<HTMLElement>\(focusableSelector\)/);
  assert.match(app, /event.key === 'Escape'[\s\S]*?setCustomerFormOpen\(false\)/);
  assert.match(app, /if \(previouslyFocused\?\.isConnected\) previouslyFocused\.focus\(\)/);
  assert.match(globalCss, /\.customer-form-backdrop\{display:flex/);
  assert.match(globalCss, /\.customer-form-dialog \.customer-form\{grid-template-columns:minmax\(0,1fr\)/);
  assert.match(globalCss, /@media\(max-width:700px\)[\s\S]*?\.customer-form-backdrop\{align-items:flex-end/);
});


test("workflow scheduling opens in a responsive dialog", () => {
  const automationPage = app.slice(app.indexOf("if (page === 'automations')"), app.indexOf("if (page === 'channels')"));
  assert.match(automationPage, /automation-form-backdrop/);
  assert.match(automationPage, /role="dialog" aria-modal="true"/);
  assert.match(automationPage, /aria-labelledby="automation-form-title"/);
  assert.match(automationPage, /aria-haspopup="dialog" aria-expanded={automationFormOpen}/);
  assert.doesNotMatch(automationPage, /automation-create-panel/);
  assert.match(globalCss, /\.automation-form-backdrop\{display:flex/);
  assert.match(globalCss, /@media\(max-width:700px\)[\s\S]*?\.automation-form-backdrop\{align-items:flex-end/);
  assert.match(automationPage, /Save workflow/);
  assert.match(automationPage, /approval request/);
});


test("mobile drawer scrolls as one surface without a nested navigation scroll trap", () => {
  const drawerFix = globalCss.split("Mobile drawer scroll fix: keep the whole drawer scrollable on short and tall phones.")[1] ?? "";
  assert.match(drawerFix, /@media\(max-width:800px\)/);
  assert.match(drawerFix, /\.sidebar\{[^}]*overflow-y:auto/);
  assert.match(drawerFix, /\.sidebar\{[^}]*height:100dvh/);
  assert.match(drawerFix, /\.sidebar\{[^}]*overscroll-behavior-y:contain/);
  assert.match(drawerFix, /\.side-nav\{[^}]*flex:0 0 auto/);
  assert.match(drawerFix, /\.side-nav\{[^}]*overflow:visible/);
  assert.match(drawerFix, /-webkit-overflow-scrolling:touch/);
  assert.match(drawerFix, /scrollbar-gutter:stable/);
  assert.match(drawerFix, /\.mobile-drawer-close\{[^}]*position:sticky/);
});


test("responsive page headings and panel actions wrap without colliding on mobile", () => {
  const responsiveHeaders = globalCss.split("Responsive page headings and panel actions: prevent title/action collisions on tablets and phones.")[1] ?? "";
  assert.match(responsiveHeaders, /@media\(max-width:800px\)/);
  assert.match(responsiveHeaders, /\.page-heading\{[^}]*flex-direction:column/);
  assert.match(responsiveHeaders, /\.page-heading>\.button,[\s\S]*?width:100%/);
  assert.match(responsiveHeaders, /\.heading-actions\{[^}]*flex-wrap:wrap|\.heading-actions\{[^}]*justify-content:flex-start/);
  assert.match(responsiveHeaders, /\.panel-heading\{[^}]*flex-wrap:wrap/);
  assert.match(responsiveHeaders, /\.panel-heading>\*\{[^}]*max-width:100%/);
  assert.match(responsiveHeaders, /@media\(max-width:480px\)/);
  assert.match(responsiveHeaders, /overflow-wrap:anywhere/);
});


test("mobile navigation drawer has a clear visual hierarchy and comfortable touch targets", () => {
  const visualPolish = globalCss.split("Mobile navigation visual polish: clearer spacing, active state and account hierarchy.")[1] ?? "";
  assert.match(visualPolish, /@media\(max-width:800px\)/);
  assert.match(visualPolish, /\.sidebar>\.brand\{[^}]*border-bottom/);
  assert.match(visualPolish, /\.business-switch\{[^}]*min-height:60px/);
  assert.match(visualPolish, /\.nav-item\{[^}]*min-height:46px/);
  assert.match(visualPolish, /\.nav-item\.active\{[^}]*linear-gradient/);
  assert.match(visualPolish, /\.mobile-drawer-close\{[^}]*border-radius:12px/);
  assert.match(visualPolish, /\.sidebar-bottom\{[^}]*border-top/);
  assert.match(visualPolish, /@media\(max-width:420px\)/);
  assert.match(app, /setPage\(item\.id\); setMobileMenu\(false\)/);
});


test("business knowledge creation opens in a dedicated accessible dialog instead of an inline panel", () => {
  const knowledgePage = app.slice(app.indexOf("if (page === 'knowledge')"), app.indexOf("if (page === 'automations')"));
  assert.match(knowledgePage, /action=\{\(role === 'owner' \|\| role === 'admin'\) \? <button ref=\{knowledgeFormTriggerRef\}/);
  assert.match(knowledgePage, /aria-haspopup="dialog" aria-expanded=\{knowledgeFormOpen\}/);
  assert.doesNotMatch(knowledgePage, /<PanelTitle eyebrow="ADD INFORMATION"/);
  assert.match(knowledgePage, /knowledge-list-panel/);
  assert.match(knowledgePage, /knowledgeFormOpen && \(role === 'owner' \|\| role === 'admin'\)/);
  assert.match(knowledgePage, /role="dialog" aria-modal="true"/);
  assert.match(knowledgePage, /aria-labelledby="knowledge-form-title"/);
  assert.match(knowledgePage, /aria-describedby="knowledge-form-description"/);
  assert.match(knowledgePage, /onSubmit=\{saveKnowledge\}/);
});

test("knowledge source dialog manages focus, keyboard dismissal and background scrolling", () => {
  assert.match(app, /if \(!knowledgeFormOpen \|\| \(role !== 'owner' && role !== 'admin'\)\) return/);
  assert.match(app, /knowledgeTitleInputRef\.current\?\.focus\(\)/);
  assert.match(app, /if \(event\.key === 'Escape'\)[\s\S]*?knowledgeFormSavingRef\.current/);
  assert.match(app, /event\.key !== 'Tab'/);
  assert.match(app, /knowledgeFormDialogRef\.current/);
  assert.match(app, /document\.body\.style\.overflow = 'hidden'/);
  assert.match(app, /if \(previouslyFocused\?\.isConnected\) previouslyFocused\.focus\(\)/);
  assert.match(app, /knowledgeFormTriggerRef = useRef<HTMLButtonElement>\(null\)/);
});

test("knowledge document upload limits, private storage and agent assignment remain intact", () => {
  const knowledgeSave = app.slice(app.indexOf("async function saveKnowledge"), app.indexOf("async function", app.indexOf("async function saveKnowledge") + 20));
  assert.match(knowledgeSave, /knowledgeFile\.size > 10 \* 1024 \* 1024/);
  assert.match(knowledgeSave, /extractKnowledgeText\(knowledgeFile\)/);
  assert.match(knowledgeSave, /storage\.from\('agentflow-knowledge'\)\.upload/);
  assert.match(knowledgeSave, /agent_id: knowledgeAgent \|\| null/);
  assert.match(knowledgeSave, /if \(uploadedPath\).*remove/s);
  assert.match(app, /accept="\.pdf,\.docx,\.txt,\.md,\.csv,\.json/);
});

test("knowledge dialog adapts into a scrollable mobile bottom sheet with safe-area spacing", () => {
  const knowledgeDialogCss = globalCss.split("Business knowledge creation: focused dialog on desktop and bottom sheet on phones.")[1] ?? "";
  assert.match(knowledgeDialogCss, /\.knowledge-form-dialog\{[^}]*max-height:min\(90dvh,860px\)/);
  assert.match(knowledgeDialogCss, /overflow-y:auto/);
  assert.match(knowledgeDialogCss, /@media\(max-width:700px\)/);
  assert.match(knowledgeDialogCss, /\.knowledge-form-backdrop\{[^}]*align-items:flex-end/);
  assert.match(knowledgeDialogCss, /max-height:94dvh/);
  assert.match(knowledgeDialogCss, /env\(safe-area-inset-bottom\)/);
  assert.match(knowledgeDialogCss, /@media\(max-width:380px\)/);
});


test("monthly AI budget settings open in an accessible responsive dialog", () => {
  const usagePage = app.slice(app.indexOf("if (page === 'usage')"), app.indexOf("return <><PageHeading eyebrow=\"BUSINESS SETTINGS\""));
  assert.match(usagePage, /usage-policy-summary/);
  assert.match(usagePage, /ref={usagePolicyTriggerRef}/);
  assert.match(usagePage, /aria-haspopup="dialog" aria-expanded={usagePolicyOpen}/);
  assert.match(usagePage, /usagePolicyOpen && \(role === 'owner' \|\| role === 'admin'\)/);
  assert.match(usagePage, /role="dialog" aria-modal="true"/);
  assert.match(usagePage, /aria-labelledby="usage-policy-title"/);
  assert.match(usagePage, /aria-describedby="usage-policy-description"/);
  assert.match(usagePage, /onSubmit={saveUsagePolicy}/);
  assert.match(usagePage, /Monthly AI request allowance/);
  assert.match(usagePage, /Monthly AI token allowance/);
  assert.match(usagePage, /Monthly estimated spending budget/);
  assert.match(usagePage, /Enable in-app usage alerts/);
  assert.match(usagePage, /Block new requests before provider calls/);
});

test("monthly AI budget dialog locks background scroll, traps focus and prevents dismissal while saving", () => {
  assert.match(app, /if \(!usagePolicyOpen \|\| \(role !== 'owner' && role !== 'admin'\)\) return/);
  assert.match(app, /usagePolicyDialogRef\.current/);
  assert.match(app, /\.usage-policy-form input, \.usage-policy-form select/);
  assert.match(app, /usagePolicySavingRef\.current/);
  assert.match(app, /if \(previouslyFocused\?\.isConnected\) previouslyFocused\.focus\(\)/);
  assert.match(app, /document\.body\.style\.overflow = 'hidden'/);
  assert.match(app, /aria-label="Close monthly AI budget dialog"/);
});

test("monthly AI budget dialog is a scrollable mobile bottom sheet with safe-area spacing", () => {
  const dialogCss = globalCss.split("Monthly AI budget editor: keep the billing page focused and use an accessible mobile sheet.")[1] ?? "";
  assert.match(dialogCss, /\.usage-policy-dialog\{[^}]*max-height:min\(90dvh,860px\)/);
  assert.match(dialogCss, /overflow-y:auto/);
  assert.match(dialogCss, /overscroll-behavior:contain/);
  assert.match(dialogCss, /@media\(max-width:700px\)/);
  assert.match(dialogCss, /\.usage-policy-backdrop\{[^}]*align-items:flex-end/);
  assert.match(dialogCss, /max-height:94dvh/);
  assert.match(dialogCss, /env\(safe-area-inset-bottom\)/);
  assert.match(dialogCss, /@media\(max-width:380px\)/);
});

test("monthly AI budget save handler still updates the existing business usage policy action", () => {
  const saveHandler = app.slice(app.indexOf("async function saveUsagePolicy"), app.indexOf("async function savePlanAllowance"));
  assert.match(saveHandler, /action: 'update_usage_policy'/);
  assert.match(saveHandler, /maxMonthlyAiRequests/);
  assert.match(saveHandler, /maxMonthlyAiTokens/);
  assert.match(saveHandler, /maxMonthlyEstimatedSpendUsd/);
  assert.match(saveHandler, /warningThresholds: thresholds/);
  assert.match(saveHandler, /enforcementMode: usagePolicyDraft\.enforcementMode/);
  assert.match(saveHandler, /alertsEnabled: usagePolicyAlertsEnabled/);
});


test("platform-wide plan allowance cards show defaults without rendering all editors inline", () => {
  const usagePage = app.slice(app.indexOf("if (page === 'usage')"), app.indexOf('return <><PageHeading eyebrow="BUSINESS SETTINGS"'));
  assert.match(usagePage, /plan-allowance-summary-card/);
  assert.match(usagePage, /Monthly requests/);
  assert.match(usagePage, /Monthly tokens/);
  assert.match(usagePage, /Estimated AI spend/);
  assert.match(usagePage, /Edit \{pretty\(plan\.plan_code\)\} defaults/);
  assert.doesNotMatch(usagePage, /className="plan-allowance-card"[^>]*onSubmit/);
  assert.match(usagePage, /role="dialog" aria-modal="true"/);
  assert.match(usagePage, /aria-labelledby="plan-allowance-title"/);
  assert.match(usagePage, /aria-describedby="plan-allowance-description"/);
});

test("plan allowance dialog preserves platform-admin access, save action and all plan limit fields", () => {
  assert.match(app, /if \(!planAllowanceOpen \|\| !monthlyUsage\?\.isPlatformAdmin\) return/);
  assert.match(app, /action: 'update_plan_usage_allowance'/);
  assert.match(app, /maxMonthlyAiRequests: draft\.maxMonthlyAiRequests/);
  assert.match(app, /maxMonthlyAiTokens: draft\.maxMonthlyAiTokens/);
  assert.match(app, /maxMonthlyEstimatedSpendUsd: draft\.maxMonthlyEstimatedSpendUsd/);
  assert.match(app, /warningThresholds: thresholds/);
  assert.match(app, /enforcementMode: draft\.enforcementMode/);
});

test("plan allowance dialog traps focus, locks the page and prevents closing during saves", () => {
  assert.match(app, /planAllowanceDialogRef\.current/);
  assert.match(app, /planAllowanceSavingRef\.current/);
  assert.match(app, /if \(previouslyFocused\?\.isConnected\) previouslyFocused\.focus\(\)/);
  assert.match(app, /aria-label="Close plan allowance editor"/);
  assert.match(app, /document\.body\.style\.overflow = 'hidden'/);
});

test("plan allowance editor uses a scrollable phone bottom sheet with safe-area padding", () => {
  const dialogCss = globalCss.split("Platform plan allowances: view the defaults at a glance and edit one plan at a time.")[1] ?? "";
  assert.match(dialogCss, /\.plan-allowance-dialog\{[^}]*max-height:min\(90dvh,820px\)/);
  assert.match(dialogCss, /overflow-y:auto/);
  assert.match(dialogCss, /overscroll-behavior:contain/);
  assert.match(dialogCss, /@media\(max-width:700px\)/);
  assert.match(dialogCss, /\.plan-allowance-backdrop\{align-items:flex-end/);
  assert.match(dialogCss, /max-height:94dvh/);
  assert.match(dialogCss, /env\(safe-area-inset-bottom\)/);
  assert.match(dialogCss, /@media\(max-width:380px\)/);
});


test("mobile unified inbox shows either the conversation list or the selected thread, not a stacked pair", () => {
  const inboxPage = app.slice(app.indexOf("if (page === 'inbox')"), app.indexOf("if (page === 'approvals')"));
  assert.match(inboxPage, /className=\{"inbox panel " \+ \(conversation \? "conversation-open" : "conversation-list-open"\)\}/);
  assert.match(inboxPage, /aria-label="Back to conversation list"/);
  assert.match(inboxPage, /setConversation\(null\); setMessages\(\[\]\)/);
  assert.match(inboxPage, /onClick=\{\(\) => void openConversation\(item\)\}/);
  assert.match(app, /function openConversation\(item: Conversation\)[\s\S]*?setConversation\(item\);\s*setMessages\(\[\]\)/);
});

test("mobile inbox thread has a scrollable message pane and a visible return-to-list control", () => {
  const mobileInbox = globalCss.split("Mobile unified inbox: focus on one conversation pane at a time")[1] ?? "";
  assert.match(mobileInbox, /@media\(max-width:700px\)/);
  assert.match(mobileInbox, /\.inbox\.conversation-list-open \.conversation-view\{display:none\}/);
  assert.match(mobileInbox, /\.inbox\.conversation-open \.conversation-list\{display:none\}/);
  assert.match(mobileInbox, /\.inbox\.conversation-open \.conversation-view\{display:flex/);
  assert.match(mobileInbox, /\.inbox\.conversation-open \.message-stack\{[^}]*overflow-y:auto/);
  assert.match(mobileInbox, /\.inbox-back-button span\{display:inline/);
});

test("inbox conversation history distinguishes loading and retryable failures from an empty thread", () => {
  const inboxStart = app.indexOf("if (page === 'inbox')");
  const inboxEnd = app.indexOf("if (page === 'approvals')", inboxStart);
  const inboxPage = app.slice(inboxStart, inboxEnd);
  assert.match(app, /const \[conversationLoading, setConversationLoading\] = useState\(false\)/);
  assert.match(app, /const \[conversationLoadError, setConversationLoadError\] = useState\(''\)/);
  assert.match(app, /const conversationLoadSequenceRef = useRef\(0\)/);
  assert.match(app, /const requestId = \+\+conversationLoadSequenceRef\.current/);
  assert.match(app, /if \(requestId !== conversationLoadSequenceRef\.current\) return/);
  assert.match(inboxPage, /conversationLoading \?/);
  assert.match(inboxPage, /conversationLoadError \?/);
  assert.match(inboxPage, /role="status"/);
  assert.match(inboxPage, /role="alert"/);
  assert.match(inboxPage, /onClick=\{\(\) => void openConversation\(conversation\)\}>Try again/);
  assert.match(inboxPage, /conversationLoadSequenceRef\.current \+= 1/);
  assert.match(globalCss, /\.inbox-message-state\{display:grid/);
});



test("channel provider choices open in a focused picker dialog instead of staying inline", () => {
  const channelPageStart = app.indexOf("if (page === 'channels')");
  const channelPageEnd = app.indexOf("if (page === 'inbox')", channelPageStart);
  const channelPage = app.slice(channelPageStart, channelPageEnd > channelPageStart ? channelPageEnd : channelPageStart + 18000);
  assert.match(channelPage, /onClick=\{\(\) => openChannelPicker\(\)\}/);
  assert.doesNotMatch(channelPage, /className="panel channel-setup"/);
  assert.match(channelPage, /channelSetupOpen && \(channelPickerOpen \?/);
  assert.match(channelPage, /className="channel-picker-dialog"/);
  assert.match(channelPage, /aria-describedby="channel-picker-description"/);
  assert.match(channelPage, /className="channel-picker-card"/);
  assert.match(app, /function openChannelPicker\(\) \{\s*setChannelFeedback\('info', ''\);\s*setChannelPickerOpen\(true\);\s*setChannelSetupOpen\(true\);\s*\}/);
});

test("channel provider picker is a mobile-safe bottom sheet with keyboard close support", () => {
  const pickerCss = globalCss.split("Channel picker: keep provider choice off the main page")[1] ?? "";
  assert.match(pickerCss, /\.channel-picker-dialog\{[^}]*max-height:min\(86dvh,680px\)/);
  assert.match(pickerCss, /overflow-y:auto/);
  assert.match(pickerCss, /\.channel-picker-card:focus-visible/);
  assert.match(pickerCss, /@media\(max-width:700px\)/);
  assert.match(pickerCss, /env\(safe-area-inset-bottom\)/);
  assert.match(pickerCss, /@media\(max-width:380px\)/);
  assert.match(app, /event\.key === 'Escape'[\s\S]*?closeChannelSetup\(\)/);
});


test("Agent Studio form uses an accessible, independently scrollable dialog", () => {
  assert.match(app, /className="modal-card agent-form-dialog" role="dialog" aria-modal="true" aria-labelledby="agent-form-title"/);
  assert.match(app, /id="agent-form-title"/);
  assert.match(app, /aria-label="Close agent form"/);
  assert.match(app, /agent-form-backdrop[^]*!busy\) setAgentModal\(false\)/);
  assert.match(globalCss, /agent-form-dialog>form[^]*overflow-y:auto/);
  assert.match(globalCss, /agent-form-dialog .modal-actions[^]*position:sticky/);
  assert.match(globalCss, /safe-area-inset-bottom/);
});

test("Agent Studio form becomes a safe-area-aware mobile bottom sheet", () => {
  const styles = globalCss.split("Agent Studio: long configuration form")[1] ?? "";
  assert.match(styles, /@media\(max-width:700px\)/);
  assert.match(styles, /align-items:flex-end/);
  assert.match(styles, /max-height:94dvh/);
  assert.match(styles, /agent-form-dialog .form-grid\{grid-template-columns:1fr\}/);
  assert.match(styles, /@media\(max-height:620px\) and \(max-width:700px\)/);
});


test("agent capabilities catalogue supports accessible search, category filters and empty-state reset", async () => {
  const capabilities = await readFile(new URL("../src/AgentCapabilities.tsx", import.meta.url), "utf8");
  assert.match(capabilities, /useMemo, useState/);
  assert.match(capabilities, /Search skills, tools and integrations/);
  assert.match(capabilities, /aria-label="Filter capabilities by category"/);
  assert.match(capabilities, /aria-pressed=\{activeGroup === group\}/);
  assert.match(capabilities, /visibleCapabilities\.length/);
  assert.match(capabilities, /No matching capabilities/);
  assert.match(capabilities, /setQuery\(""\); setActiveGroup\("All"\)/);
  assert.match(globalCss, /\.capability-filters\{[^}]*overflow-x:auto/);
  assert.match(globalCss, /\.capability-search:focus-within/);
});


test("inbox filters include channel, agent and status with an active-filter reset", () => {
  const inboxStart = app.indexOf("if (page === 'inbox')");
  const inboxEnd = app.indexOf("if (page === 'approvals')", inboxStart);
  const inboxPage = app.slice(inboxStart, inboxEnd);
  assert.match(app, /const \[inboxStatusFilter, setInboxStatusFilter\] = useState\('all'\)/);
  assert.match(inboxPage, /inboxStatusFilter === 'all' \|\| item\.status === inboxStatusFilter/);
  assert.match(inboxPage, /<option value="waiting">Waiting<\/option>/);
  assert.match(inboxPage, /<option value="closed">Closed<\/option>/);
  assert.match(inboxPage, /activeInboxFilters/);
  assert.match(inboxPage, /onClick=\{clearInboxFilters\}/);
  assert.match(globalCss, /\.inbox-filter-grid\{display:grid;grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
  assert.match(globalCss, /@media\(max-width:560px\)\{\.inbox-filter-panel/);
});


test("customer directory search shows result context and a one-tap clear action", () => {
  const customerPage = app.slice(app.indexOf("if (page === 'customers')"), app.indexOf("if (page === 'tasks')"));
  assert.match(customerPage, /aria-label="Search customers"/);
  assert.match(customerPage, /directory-results-meta/);
  assert.match(customerPage, /\{filtered\.length\} of \{customers\.length\} customers/);
  assert.match(customerPage, /aria-label="Clear customer search"/);
  assert.match(customerPage, /onClick=\{\(\) => setCustomerSearch\(""\)\}/);
  assert.match(customerPage, /or clear your filters/);
  assert.match(globalCss, /\.customer-directory-toolbar\{align-items:center/);
  assert.match(globalCss, /\.directory-results-meta\{[^}]*white-space:nowrap/);
});


test("task manager exposes count-labelled status filters and a clear-filter empty state", () => {
  const taskPage = app.slice(app.indexOf("if (page === 'tasks')"), app.indexOf("if (page === 'knowledge')"));
  assert.match(taskPage, /const taskCounts = \{/);
  assert.match(taskPage, /taskCounts\.in_progress/);
  assert.match(taskPage, /taskCounts\.completed/);
  assert.match(taskPage, /role="group" aria-label="Filter tasks by status"/);
  assert.match(taskPage, /aria-pressed=\{taskFilter === filter\.value\}/);
  assert.match(taskPage, /Showing \{filtered\.length\} of \{tasks\.length\} tasks/);
  assert.match(taskPage, /const clearTaskFilters = \(\) => \{ setTaskSearch\(''\); setTaskFilter\('all'\); setTaskDueFilter\('all'\); \}/);
  assert.match(taskPage, /onClick=\{clearTaskFilters\}/);
  assert.match(taskPage, /action=\{hasTaskFilters \? 'Clear filters' : undefined\}/);
  assert.match(globalCss, /\.task-filter-chips\{display:flex;min-width:0;flex:1/);
  assert.match(globalCss, /\.task-filter-chip:focus-visible/);
  assert.match(globalCss, /@media\(max-width:700px\)\{\.task-filter-toolbar/);
});


test("business knowledge library supports searchable FAQ and document filters", () => {
  const knowledgePage = app.slice(app.indexOf("if (page === 'knowledge')"), app.indexOf("if (page === 'automations')"));
  assert.match(knowledgePage, /const visibleKnowledge = knowledge\.filter/);
  assert.match(knowledgePage, /aria-label="Search business knowledge"/);
  assert.match(knowledgePage, /aria-label="Filter knowledge by source type"/);
  assert.match(knowledgePage, /label: 'FAQs'/);
  assert.match(knowledgePage, /label: 'Documents'/);
  assert.match(knowledgePage, /aria-pressed=\{knowledgeSourceFilter === filter\.value\}/);
  assert.match(knowledgePage, /\{visibleKnowledge\.length\} of \{knowledge\.length\}/);
  assert.match(knowledgePage, /Clear filters/);
  assert.match(knowledgePage, /No matching knowledge sources/);
  assert.match(globalCss, /\.knowledge-browser\{display:grid;grid-template-columns:minmax\(220px,1fr\) auto auto/);
  assert.match(globalCss, /\.knowledge-source-filter:focus-visible/);
  assert.match(globalCss, /@media\(max-width:560px\)\{\.knowledge-browser/);
});


test("business overview has a scoped, accessible responsive dashboard layout", () => {
  const overviewStart = app.indexOf("if (page === 'overview')");
  const overviewEnd = app.indexOf("if (page === 'agents')", overviewStart);
  const overview = app.slice(overviewStart, overviewEnd);
  assert.match(overview, /className="overview-dashboard"/);
  assert.match(overview, /className="metrics overview-metrics" aria-label="Business performance summary"/);
  assert.match(overview, /YOUR AUTOMATION TEAM/);
  assert.match(overview, /Needs your attention/);
  assert.match(globalCss, /\.overview-dashboard \.overview-metrics\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(globalCss, /\.overview-dashboard \.overview-grid\{grid-template-columns:minmax\(0,1fr\)/);
  assert.match(globalCss, /\.overview-dashboard \.starter-list button:focus-visible/);
  assert.match(globalCss, /@media\(prefers-reduced-motion:reduce\)[\s\S]*?\.overview-dashboard \.starter-list button\{transition:none\}/);
});


test("Agent Studio directory supports search, status counts, accessible filters and a reset state", () => {
  const agentPage = app.slice(app.indexOf("if (page === 'agents')"), app.indexOf("if (page === 'customers')"));
  assert.match(app, /const \[agentSearch, setAgentSearch\] = useState\(''\)/);
  assert.match(app, /const \[agentStatusFilter, setAgentStatusFilter\] = useState\('all'\)/);
  assert.match(agentPage, /const visibleAgents = agents\.filter/);
  assert.match(agentPage, /agent\.model_provider, agent\.model_name/);
  assert.match(agentPage, /agentStatusCounts = \{/);
  assert.match(agentPage, /role="group" aria-label="Filter agents by launch status"/);
  assert.match(agentPage, /aria-pressed=\{agentStatusFilter === filter\.value\}/);
  assert.match(agentPage, /aria-label="Search agents"/);
  assert.match(agentPage, /aria-label="Clear agent search"/);
  assert.match(agentPage, /\{visibleAgents\.length\} of \{agents\.length\} agents/);
  assert.match(agentPage, /No matching agents/);
  assert.match(agentPage, /Clear filters/);
  assert.match(agentPage, /onClick=\{\(\) => \{ setAgentSearch\(''\); setAgentStatusFilter\('all'\); \}\}/);
  assert.match(globalCss, /\.agent-directory-toolbar\{display:flex/);
  assert.match(globalCss, /\.agent-filter-chip:focus-visible/);
  assert.match(globalCss, /@media\(max-width:560px\)\{[\s\S]*?\.agent-directory-toolbar/);
});


test("customer directory filters by available contact details with live counts and reset", () => {
  const customerPage = app.slice(app.indexOf("if (page === 'customers')"), app.indexOf("if (page === 'knowledge')"));
  assert.match(app, /const \[customerContactFilter, setCustomerContactFilter\] = useState\('all'\)/);
  assert.match(customerPage, /contactCounts = \{/);
  assert.match(customerPage, /customers\.filter\(hasEmail\)/);
  assert.match(customerPage, /customers\.filter\(hasPhone\)/);
  assert.match(customerPage, /customerContactFilter === 'both'/);
  assert.match(customerPage, /role="group" aria-label="Filter customers by available contact details"/);
  assert.match(customerPage, /aria-pressed=\{customerContactFilter === filter\.value\}/);
  assert.match(customerPage, /Showing \{filtered\.length\} of \{customers\.length\} customers/);
  assert.match(customerPage, /Clear filters/);
  assert.match(customerPage, /No matching customers/);
  assert.match(globalCss, /\.customer-contact-filters\{display:flex;min-width:0/);
  assert.match(globalCss, /\.customer-contact-filter:focus-visible/);
  assert.match(globalCss, /@media\(max-width:620px\)\{[\s\S]*?\.customer-directory-row/);
});


test("workflow directory supports combined search, count-labelled status filters and reset", () => {
  const workflowPage = app.slice(app.indexOf("if (page === 'automations')"), app.indexOf("if (page === 'channels')"));
  assert.match(app, /const \[automationSearch, setAutomationSearch\] = useState\(''\)/);
  assert.match(app, /const \[automationStatusFilter, setAutomationStatusFilter\] = useState\('all'\)/);
  assert.match(app, /const visibleAutomationRules = automationRules\.filter/);
  assert.match(app, /agentName\(rule\.agent_id\)/);
  assert.match(workflowPage, /aria-label="Search workflows"/);
  assert.match(workflowPage, /Filter workflows by status/);
  assert.match(workflowPage, /aria-pressed=\{automationStatusFilter === filter\.value\}/);
  assert.match(workflowPage, /Showing \{visibleAutomationRules\.length\} of \{automationRules\.length\} workflows/);
  assert.match(workflowPage, /No matching workflows/);
  assert.match(workflowPage, /setAutomationSearch\(''\); setAutomationStatusFilter\('all'\)/);
  assert.match(globalCss, /\.automation-directory-toolbar\{display:grid/);
  assert.match(globalCss, /\.automation-filter-chip:focus-visible/);
  assert.match(globalCss, /@media\(max-width:640px\)\{\.automation-directory-toolbar/);
});


test("sign-in and signup use a scalable vector brand mark on desktop and mobile", () => {
  const brandComponent = app.slice(app.lastIndexOf("function Brand()"));
  const authView = app.slice(app.indexOf("if (!session) return"), app.indexOf("if (busy && !org)"));
  assert.match(brandComponent, /<svg className="brand-symbol" viewBox="0 0 96 96"/);
  assert.doesNotMatch(brandComponent, /goke-ai-agentflow-mark\.webp/);
  assert.match(authView, /<aside className="auth-aside"><Brand \/>/);
  assert.match(authView, /<div className="mobile-brand"><Brand \/><\/div>/);
  assert.match(globalCss, /\.brand-mark \.brand-symbol\{display:block/);
  assert.match(globalCss, /\.auth-aside \.brand-mark,\.mobile-brand \.brand-mark\{width:54px;height:54px/);
});

test("customer directory legacy search regression matches the current clear-filter empty state", () => {
  const customerPage = app.slice(app.indexOf("if (page === 'customers')"), app.indexOf("if (page === 'tasks')"));
  assert.match(customerPage, /or clear your filters/);
});


test("follow-up task directory searches task details and agent while preserving status filters", () => {
  const taskPage = app.slice(app.indexOf("if (page === 'tasks')"), app.indexOf("if (page === 'knowledge')"));
  assert.match(app, /const \[taskSearch, setTaskSearch\] = useState\(''\)/);
  assert.match(taskPage, /const normalizedTaskSearch = taskSearch\.trim\(\)\.toLowerCase\(\)/);
  assert.match(taskPage, /agentName\(item\.agent_id\)/);
  assert.match(taskPage, /return matchesStatus && matchesSearch/);
  assert.match(taskPage, /aria-label="Search follow-up tasks"/);
  assert.match(taskPage, /Showing \{filtered\.length\} of \{tasks\.length\} tasks/);
  assert.match(taskPage, /aria-pressed=\{taskFilter === filter\.value\}/);
  assert.match(taskPage, /const clearTaskFilters = \(\) => \{ setTaskSearch\(''\); setTaskFilter\('all'\); setTaskDueFilter\('all'\); \}/);
  assert.match(taskPage, /No matching tasks/);
  assert.match(taskPage, /onClick=\{clearTaskFilters\}/);
  assert.match(globalCss, /\.task-directory-toolbar\{display:grid/);
  assert.match(globalCss, /\.task-search-field:focus-within/);
  assert.match(globalCss, /@media\(max-width:640px\)\{\.task-directory-toolbar/);
});


test("unified inbox searches conversation, assigned agent and channel while preserving all filters", () => {
  const inboxStart = app.indexOf("if (page === 'inbox')");
  const inboxEnd = app.indexOf("if (page === 'approvals')", inboxStart);
  const inboxPage = app.slice(inboxStart, inboxEnd);
  assert.match(app, /const \[inboxSearch, setInboxSearch\] = useState\(''\)/);
  assert.match(inboxPage, /const normalizedInboxSearch = inboxSearch\.trim\(\)\.toLowerCase\(\)/);
  assert.match(inboxPage, /\[item\.subject, agentName\(item\.agent_id\), channelLabel\]/);
  assert.match(inboxPage, /return matchesSearch[\s\S]*inboxChannelFilter[\s\S]*inboxAgentFilter[\s\S]*inboxStatusFilter/);
  assert.match(inboxPage, /aria-label="Search conversations"/);
  assert.match(inboxPage, /aria-label="Clear conversation search"/);
  assert.match(inboxPage, /\{visibleConversations\.length\} of \{conversations\.length\} conversations/);
  assert.match(inboxPage, /const clearInboxFilters = \(\) => \{[\s\S]*setInboxSearch\(''\)/);
  assert.match(inboxPage, /No matching conversations/);
  assert.match(inboxPage, /Try another search or filter/);
  assert.match(globalCss, /\.inbox-search-field\{display:flex/);
  assert.match(globalCss, /\.inbox-search-field:focus-within/);
  assert.match(globalCss, /@media\(max-width:560px\)[\s\S]*?\.inbox-search-field input\{font-size:16px\}/);
});


test("Inbox exposes manual sending only for verified X mentions and preserves explicit consent", () => {
  assert.match(app, /replyToXMention\(/);
  assert.match(app, /result\?\.ok !== true/);
  assert.match(app, /confirmedOptIn: true/);
  assert.match(app, /inboxReplyConsent/);
  assert.match(app, /\^\[0-9\]\{5,30\}\$/);
  assert.match(app, /Array\.from\(replyText\)\.length > 260/);
  assert.match(app, /activeChannel\?\.channel_type === 'x'/);
  assert.match(app, /Manual replies for this channel are not enabled in the Inbox yet/);
  assert.match(app, /delivery_status/);
  assert.match(globalCss, /\.inbox-reply-composer/);
});


test("mobile Inbox opens a selected thread as a focused detail view and preserves back navigation", () => {
  const inboxStart = app.indexOf("if (page === 'inbox')");
  const inboxEnd = app.indexOf("if (page === 'approvals'", inboxStart);
  const inboxPage = app.slice(inboxStart, inboxEnd);
  assert.match(inboxPage, /conversation \? "conversation-open" : "conversation-list-open"/);
  assert.match(inboxPage, /aria-label="Back to conversation list"/);
  const mobileInboxStyles = globalCss.split("Mobile Inbox conversation focus mode")[1] ?? "";
  assert.match(mobileInboxStyles, /@media\(max-width:600px\)/);
  assert.match(mobileInboxStyles, /\.inbox\.conversation-open \.conversation-list\{display:none\}/);
  assert.match(mobileInboxStyles, /\.inbox\.conversation-open \.conversation-view\{/);
  assert.match(mobileInboxStyles, /\.inbox\.conversation-open \.inbox-back-button\{min-height:40px/);
});


test("Inbox conversation list shows readable and accessible status labels", () => {
  const inboxStart = app.indexOf("if (page === 'inbox')");
  const inboxEnd = app.indexOf("if (page === 'approvals'", inboxStart);
  const inboxPage = app.slice(inboxStart, inboxEnd);
  assert.match(inboxPage, /className=\{'conversation-status ' \+ item\.status\}/);
  assert.match(inboxPage, /aria-label=\{'Status: ' \+ statusLabel\(item\.status\)\}/);
  assert.match(inboxPage, /\{statusLabel\(item\.status\)\}/);
  assert.match(globalCss, /\.conversation-status\{display:inline-flex/);
  assert.match(globalCss, /\.conversation-status\.open\{/);
  assert.match(globalCss, /\.conversation-status\.waiting\{/);
  assert.match(globalCss, /\.conversation-status\.closed\{/);
});

test("Inbox messages visually distinguish inbound and outbound direction and delivery metadata", () => {
  const inboxStart = app.indexOf("if (page === 'inbox')");
  const inboxEnd = app.indexOf("if (page === 'approvals'", inboxStart);
  const inboxPage = app.slice(inboxStart, inboxEnd);
  assert.match(inboxPage, /item\.direction === 'inbound' \? ' inbound' : item\.direction === 'outbound' \? ' outbound'/);
  assert.match(inboxPage, /message-direction/);
  assert.match(inboxPage, /<time dateTime=\{item\.created_at\}>/);
  assert.match(inboxPage, /message-delivery-status/);
  assert.match(inboxPage, /aria-label=\{'Delivery status: ' \+ pretty\(item\.delivery_status\)\}/);
  assert.match(globalCss, /\.message-bubble\.inbound\{/);
  assert.match(globalCss, /\.message-bubble\.outbound\{/);
  assert.match(globalCss, /\.message-direction\.inbound\{/);
  assert.match(globalCss, /\.message-direction\.outbound\{/);
  assert.match(globalCss, /\.message-delivery-status\{/);
});

test("approval queue supports searchable status triage with counts and a reset path", () => {
  const approvalPage = app.slice(app.indexOf("if (page === 'approvals')"), app.indexOf("if (page === 'usage')"));
  assert.match(app, /const \[approvalSearch, setApprovalSearch\] = useState\(''\)/);
  assert.match(app, /const \[approvalStatusFilter, setApprovalStatusFilter\] = useState\('pending'\)/);
  assert.match(app, /const visibleApprovals = useMemo/);
  assert.match(approvalPage, /aria-label="Search approvals"/);
  assert.match(approvalPage, /Filter approvals by status/);
  assert.match(approvalPage, /aria-pressed=\{approvalStatusFilter === filter\.value\}/);
  assert.match(approvalPage, /approvalStatusCounts\[filter\.value\]/);
  assert.match(approvalPage, /Showing \{visibleApprovals\.length\} of \{approvals\.length\} requests/);
  assert.match(approvalPage, /setApprovalSearch\(''\); setApprovalStatusFilter\('pending'\)/);
  assert.match(approvalPage, /No matching approval requests/);
  assert.match(approvalPage, /decideApproval\(item, 'approve'\)/);
  assert.match(approvalPage, /decideApproval\(item, 'reject'\)/);
  assert.match(globalCss, /\.approval-directory-toolbar\{display:grid/);
  assert.match(globalCss, /\.approval-filter-chip\.active\{/);
  assert.match(globalCss, /@media\(max-width:720px\)\{\.approval-directory-toolbar/);
});

test("customer CSV export is restricted to owners and admins and uses the active filtered customer list", () => {
  const customerStart = app.indexOf("if (page === 'customers')");
  const customerEnd = app.indexOf("if (page === 'tasks')", customerStart);
  const customerPage = app.slice(customerStart, customerEnd);
  assert.match(app, /const exportCustomersCsv = \(items: Customer\[\]\)/);
  assert.match(app, /const safe =/);
  assert.match(app, /join\('\\r\\n'\)/);
  assert.match(app, /const csv =/);
  assert.match(app, /URL\.createObjectURL\(new Blob\(\[csv\]/);
  assert.match(customerPage, /role === 'owner' \|\| role === 'admin'/);
  assert.match(customerPage, /onClick=\{\(\) => exportCustomersCsv\(filtered\)\}/);
  assert.match(customerPage, /disabled=\{!filtered\.length\}/);
  assert.match(customerPage, /Export CSV/);
});


test("task due dates show clear overdue, today, soon and upcoming labels", () => {
  const taskStart = app.indexOf("if (page === 'tasks')");
  const taskEnd = app.indexOf("if (page === 'knowledge')", taskStart);
  const taskPage = app.slice(taskStart, taskEnd);
  assert.match(app, /const taskDueState = \(value: string\)/);
  assert.match(app, /label: 'Overdue', tone: 'overdue'/);
  assert.match(app, /label: 'Due today', tone: 'today'/);
  assert.match(app, /label: 'Due soon', tone: 'soon'/);
  assert.match(app, /label: 'Upcoming', tone: 'upcoming'/);
  assert.match(taskPage, /taskDueState\(item\.due_at\)/);
  assert.match(taskPage, /aria-label=\{due\.label \+ ': ' \+ dateLabel\(item\.due_at\)\}/);
  assert.match(globalCss, /\.task-due-label\.overdue/);
  assert.match(globalCss, /\.task-due-label\.today/);
  assert.match(globalCss, /@media\(max-width:640px\)\{\.task-row \.task-due-label/);
});


test("channel page summarizes verified, unchecked and attention-needed connections", () => {
  const channelStart = app.indexOf("if (page === 'channels')");
  const channelEnd = app.indexOf("if (page === 'inbox')", channelStart);
  const channelPage = app.slice(channelStart, channelEnd);

  assert.match(app, /const channelHealthSummary = useMemo\(\(\) => channels\.reduce/);
  assert.match(app, /const providerCheck = channelHealth\[item\.id\]/);
  assert.match(app, /item\.settings\?\.connection_state === 'disconnected' \|\| item\.status !== 'connected'/);
  assert.match(app, /providerCheck && providerCheck\.status !== 'ok'/);
  assert.match(app, /providerCheck\?\.status === 'ok'/);
  assert.match(channelPage, /channels\.length > 0 && <section className="channel-health-summary"/);
  assert.match(channelPage, /channelHealthSummary\.verifiedHealthy/);
  assert.match(channelPage, /channelHealthSummary\.needsAttention/);
  assert.match(channelPage, /channelHealthSummary\.notChecked/);
  assert.match(channelPage, /Verified healthy/);
  assert.match(channelPage, /Needs attention/);
  assert.match(channelPage, /Not checked yet/);
  assert.match(globalCss, /\.channel-health-summary\{display:grid;grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
  assert.match(globalCss, /@media\(max-width:560px\)\{\s*\.channel-health-summary\{grid-template-columns:minmax\(0,1fr\);gap:7px\}/);
});


test("AI usage activity export is limited to owners and admins and exports the currently filtered records", () => {
  const usagePage = app.slice(app.indexOf("if (page === 'usage')"), app.indexOf('return <><PageHeading eyebrow="BUSINESS SETTINGS"'));
  assert.match(app, /const exportUsageActivityCsv = \(items: Usage\[\]\) => \{/);
  assert.match(app, /\['Activity type', 'Quantity', 'Unit', 'Created at \(ISO 8601\)'\]/);
  const usageExportStart = app.indexOf("const exportUsageActivityCsv");
  const usageExportEnd = app.indexOf("const friendlyError", usageExportStart);
  const usageExport = app.slice(usageExportStart, usageExportEnd);
  assert.ok(usageExport.includes("const safe = /^[\\s]*[=+\\-@]/.test(text)"));
  assert.match(usageExport, /const csv =/);
  assert.match(usageExport, /text\/csv;charset=utf-8/);
  assert.match(usageExport, /join\('\\r\\n'\)/);
  assert.match(app, /goke-ai-agentflow-usage-activity-/);
  assert.match(usagePage, /usage-activity-heading-actions/);
  assert.match(usagePage, /role === 'owner' \|\| role === 'admin'/);
  assert.match(usagePage, /onClick=\{\(\) => exportUsageActivityCsv\(visibleActivity\)\}/);
  assert.match(usagePage, /disabled=\{!visibleActivity\.length\}/);
  assert.match(globalCss, /\.usage-activity-heading-actions\{/);
  assert.match(globalCss, /@media\(max-width:560px\)\{\.usage-activity-heading-actions/);
});


test("mobile Safari form fields avoid focus zoom and primary controls meet 44px touch targets", () => {
  const deviceStyles = globalCss.slice(globalCss.lastIndexOf("/* iOS and mobile touch-target polish. */"));
  assert.match(deviceStyles, /-webkit-text-size-adjust:\s*100%/);
  assert.match(deviceStyles, /input:not\(\[type="checkbox"\]\):not\(\[type="radio"\]\),\s*select,\s*textarea\s*\{\s*font-size:\s*16px/);
  assert.match(deviceStyles, /\.icon-button,\s*\.mobile-menu,\s*\.mobile-drawer-close\s*\{\s*min-width:\s*44px;\s*min-height:\s*44px/);
  assert.match(deviceStyles, /\.text-button,\s*\.button,\s*\.button\.small,\s*\.nav-item,\s*\.approval-filter-chip\s*\{\s*min-height:\s*48px/);
  assert.match(deviceStyles, /\.auth-card \.button\.primary\s*\{\s*height:\s*48px;\s*min-height:\s*48px;/);
  assert.match(globalCss, /\.auth-card \.form-stack > \.button\.primary\s*\{\s*height:\s*48px;\s*min-height:\s*48px;\s*-webkit-appearance:\s*none;\s*appearance:\s*none;/);
  assert.match(globalCss, /\.auth-card \.auth-submit\s*\{[\s\S]*height:\s*48px;[\s\S]*min-height:\s*48px;[\s\S]*max-height:\s*48px;[\s\S]*-webkit-appearance:\s*none;/);
  assert.match(app, /className="button primary wide auth-submit" style=\{\{ height: 48, minHeight: 48, WebkitAppearance: 'none', appearance: 'none' \}\}/);
});

test("device smoke suite covers desktop, mobile widths and iPhone WebKit", async () => {
  const smokeSuite = await readFile(new URL("./device-smoke.mjs", import.meta.url), "utf8");
  assert.match(smokeSuite, /desktop-chromium/);
  assert.match(smokeSuite, /mobile-chromium-320/);
  assert.match(smokeSuite, /mobile-chromium-360/);
  assert.match(smokeSuite, /mobile-chromium-390/);
  assert.match(smokeSuite, /mobile-chromium-412/);
  assert.match(smokeSuite, /compact-desktop-chromium-1024/);
  assert.match(smokeSuite, /ios-webkit-iphone/);
  assert.match(smokeSuite, /scrollWidth/);
  assert.match(smokeSuite, /screenshot/);
});


test("channel picker and setup dialogs trap keyboard focus and restore the opener", () => {
  const channelDialogEffect = app.slice(
    app.indexOf("if (!channelSetupOpen) {"),
    app.indexOf("if (!customerFormOpen")
  );
  assert.match(app, /channelPickerDialogRef = useRef/);
  assert.match(app, /channelSetupDialogRef = useRef/);
  assert.match(app, /channelSetupReturnFocusRef = useRef/);
  assert.match(channelDialogEffect, /event\.key === 'Escape'/);
  assert.match(channelDialogEffect, /event\.key !== 'Tab'/);
  assert.match(channelDialogEffect, /last\.focus\(\)/);
  assert.match(channelDialogEffect, /first\.focus\(\)/);
  assert.match(channelDialogEffect, /returnFocus\.focus\(\)/);
  assert.match(app, /ref=\{channelPickerDialogRef\} tabIndex=\{-1\}/);
  assert.match(app, /ref=\{channelSetupDialogRef\} tabIndex=\{-1\}/);
});


test("channel connection checks expose checking and webhook repair progress before awaiting the gateway", () => {
  assert.match(app, /connecting: 'Connecting'/);
  assert.match(app, /reconnecting: 'Reconnecting'/);
  const checkHandler = app.slice(app.indexOf("async function checkChannelStatus"), app.indexOf("async function", app.indexOf("async function checkChannelStatus") + 20));
  assert.match(checkHandler, /status: repairWebhook \? 'reconnecting' : 'checking'/);
  assert.match(checkHandler, /Checking provider credentials, webhook and response/);
  assert.match(checkHandler, /Re-registering the provider webhook/);
  assert.match(checkHandler, /await gatewayClient\(\)\.checkChannel\(channel\.id, repairWebhook\)/);
});


test("channel setup validates provider-specific values before calling the gateway", () => {
  const validatorStart = app.indexOf("function validateChannelSetupDraft");
  const validatorEnd = app.indexOf("const statusLabel", validatorStart);
  const validator = app.slice(validatorStart, validatorEnd);
  assert.ok(validatorStart >= 0 && validatorEnd > validatorStart);
  assert.match(validator, /displayName\.length < 2/);
  assert.match(validator, /displayName\.length > 100/);
  assert.match(validator, /hasActiveAgent/);
  assert.match(validator, /origins\.length > 20/);
  assert.match(validator, /parsed\.protocol === 'https:'/);
  assert.match(validator, /\['localhost', '127\.0\.0\.1'\]/);
  assert.match(validator, /!draft\.channelId && !draft\.botToken\.trim\(\)/);
  assert.match(validator, /operatorTelegramUserIds/);
  assert.match(validator, /new Set\(ids\)/);
  assert.match(validator, /phoneNumberId\.trim\(\)/);
  assert.match(validator, /wabaId\.trim\(\)/);
  assert.match(app, /const validationErrors = validateChannelSetupDraft/);
  assert.match(app, /setChannelFieldErrors\(validationErrors\)/);
  assert.match(app, /document\.getElementById\('channel-field-' \+ firstInvalidField\)\?\.focus\(\)/);
  assert.match(app, /<form className="form-stack" noValidate onSubmit=\{saveChannel\}>/);
  assert.match(app, /aria-invalid=\{Boolean\(channelFieldErrors\.displayName\)\}/);
  assert.match(app, /className="field-error" role="alert"/);
  assert.match(app, /channel-field-phoneNumberId/);
  assert.match(app, /channel-field-wabaId/);
});

test("channel setup validation feedback clears when a field is corrected and remains accessible", () => {
  assert.match(app, /setChannelFieldErrors\(current=>\(\{\.\.\.current,displayName:undefined\}\)\)/);
  assert.match(app, /setChannelFieldErrors\(current=>\(\{\.\.\.current,allowedOrigins:undefined\}\)\)/);
  assert.match(app, /aria-describedby=\{channelFieldErrors\.botToken \? "channel-error-botToken" : undefined\}/);
  assert.match(globalCss, /\.channel-setup-dialog \.field-error/);
  assert.match(globalCss, /input\[aria-invalid="true"\]/);
});


test("channel setup shows provider-specific success guidance and WhatsApp pending instructions", () => {
  assert.match(app, /channelNoticeKind, setChannelNoticeKind/);
  assert.match(app, /channelNoticeAdvice, setChannelNoticeAdvice/);
  assert.match(app, /setChannelFeedback\('success', 'Your website chat widget is ready to install\.'/);
  assert.match(app, /copy the embed code below, add it to each allowed website origin/);
  assert.match(app, /setChannelFeedback\('success', 'Telegram accepted the bot token and registered the webhook\.'/);
  assert.match(app, /send \/start, then use Check connection/);
  assert.match(app, /setChannelFeedback\('info', 'WhatsApp credentials were accepted\. The channel is not fully live yet\.'/);
  assert.match(app, /subscribe to the messages webhook field/);
  assert.match(app, /channel-setup-output/);
});

test("channel setup errors include actionable provider-specific next steps", () => {
  const adviceStart = app.indexOf("function channelErrorAdvice");
  const adviceEnd = app.indexOf("type ChannelSetupDraft", adviceStart);
  const advice = app.slice(adviceStart, adviceEnd);
  assert.match(advice, /Sign in again/);
  assert.match(advice, /channel allowance/);
  assert.match(advice, /@BotFather/);
  assert.match(advice, /Phone Number ID and WhatsApp Business Account ID/);
  assert.match(advice, /X_CLIENT_ID and X_REDIRECT_URI/);
  assert.match(advice, /HTTPS/);
  assert.match(advice, /Do not paste credentials into support messages/);
  assert.match(app, /setChannelFeedback\('error', message, channelErrorAdvice\(message, channelDraft\.channelType\)\)/);
  assert.match(app, /setChannelFeedback\('error', message, channelErrorAdvice\(message, 'x'\)\)/);
});

test("channel connect, disconnect, health check and X sync show distinct feedback outcomes", () => {
  assert.match(app, /setChannelFeedback\('info', 'Sending your provider details securely/);
  assert.match(app, /setChannelFeedback\(result\.warning \? 'info' : 'success'/);
  assert.match(app, /setChannelFeedback\(result\.status === 'ok' \? 'success' : 'error'/);
  assert.match(app, /setChannelFeedback\(result\.failed > 0 \? 'info' : 'success'/);
  assert.match(app, /<Notice kind=\{channelNoticeKind\}>/);
  assert.match(app, /channelNoticeAdvice && <small className="channel-feedback-advice">/);
  assert.match(globalCss, /\.channel-feedback-advice/);
});

test("status and error notices announce outcomes to assistive technology", () => {
  assert.match(app, /role=\{kind === 'error' \? 'alert' : 'status'\}/);
  assert.match(app, /aria-live=\{kind === 'error' \? 'assertive' : 'polite'\}/);
});



test("device smoke suite validates authenticated workspace, inbox, channels and mobile dialogs", async () => {
  const smokeSuite = await readFile(new URL("./device-smoke.mjs", import.meta.url), "utf8");
  assert.ok(smokeSuite.includes("const qaOrganization"));
  assert.ok(smokeSuite.includes("sb-device-test-auth-token"));
  assert.ok(smokeSuite.includes("await runAuthenticatedWorkspaceSmoke(browser, profile)"));
  assert.ok(smokeSuite.includes("One inbox for every channel."));
  assert.ok(smokeSuite.includes("Connect real customer channels."));
  assert.ok(smokeSuite.includes("channel-picker-dialog"));
  assert.ok(smokeSuite.includes("aria-modal"));
  assert.ok(smokeSuite.includes("document.body.style.overflow"));
  assert.ok(smokeSuite.includes("document.activeElement"));
  assert.ok(smokeSuite.includes("device-workspace-"));
  assert.ok(smokeSuite.includes("Unexpected request in isolated device smoke test"));
});


test("short iPhone device smoke test verifies the drawer scroll range and final controls", async () => {
  const smokeSuite = await readFile(new URL("./device-smoke.mjs", import.meta.url), "utf8");
  assert.ok(smokeSuite.includes("ios-webkit-iphone-short"));
  assert.ok(smokeSuite.includes("viewport: { width: 390, height: 568 }"));
  assert.ok(smokeSuite.includes("const scrollableDrawer = drawer"));
  assert.ok(smokeSuite.includes('document.querySelector("#agentflow-navigation")'));
  assert.ok(smokeSuite.includes("initialScroll.scrollHeight > initialScroll.clientHeight + 80"));
  assert.ok(smokeSuite.includes('overflowY: getComputedStyle(element).overflowY'));
  assert.ok(smokeSuite.includes('touchAction: getComputedStyle(element).touchAction'));
  assert.ok(smokeSuite.includes("element.scrollTop = element.scrollHeight"));
  assert.ok(smokeSuite.includes("scrollTop + element.clientHeight >= element.scrollHeight - 2"));
  assert.ok(smokeSuite.includes('(await finalNavigationItem.innerText()).trim(), "Settings"'));
  assert.ok(smokeSuite.includes("the account and sign-out controls cannot be reached"));
  assert.ok(smokeSuite.includes("the close control is lost while the drawer is scrolled"));
  assert.ok(smokeSuite.includes("device-drawer-short-iphone-bottom.png"));
  assert.ok(smokeSuite.includes("const drawerScrollState = await drawer.evaluate"));
  assert.ok(smokeSuite.includes("function isBoundsWithin(elementBounds, containerBounds)"));
  assert.ok(smokeSuite.includes("elementBounds.y + elementBounds.height <= containerBounds.y + containerBounds.height + 1"));
  assert.ok(smokeSuite.includes("assert.ok(isBoundsWithin(finalItemBounds, drawerBounds)"));
  assert.ok(smokeSuite.includes("assert.ok(isBoundsWithin(accountFooterBounds, drawerBounds)"));
  assert.ok(smokeSuite.includes("assert.ok(isBoundsWithin(closeControlBounds, drawerBounds)"));
  assert.ok(!smokeSuite.includes("finalItemBounds.top >= drawerBounds.top"));
  assert.ok(!smokeSuite.includes("accountFooterBounds.bottom <= drawerBounds.bottom"));
  assert.ok(!smokeSuite.includes("page.mouse.wheel"));
  assert.match(globalCss, /Mobile drawer scroll fix: keep the whole drawer scrollable on short and tall phones\.[\s\S]*?\.sidebar\{[\s\S]*?overflow-y:auto;[\s\S]*?\.side-nav\{[\s\S]*?overflow:visible;/);
});
