import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium, webkit } from "playwright";

const baseUrl = process.env.AGENTFLOW_DEVICE_TEST_URL ?? "http://127.0.0.1:4173/";
const profiles = [
  {
    name: "desktop-chromium",
    engine: chromium,
    context: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }
  },
  {
    name: "tablet-chromium",
    engine: chromium,
    context: { viewport: { width: 768, height: 1024 }, deviceScaleFactor: 1 }
  },
  {
    name: "mobile-chromium-390",
    engine: chromium,
    context: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
  },
  {
    name: "mobile-chromium-320",
    engine: chromium,
    context: { viewport: { width: 320, height: 720 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
  },
  {
    name: "mobile-chromium-360",
    engine: chromium,
    context: { viewport: { width: 360, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
  },
  {
    name: "mobile-chromium-412",
    engine: chromium,
    context: { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
  },
  {
    name: "compact-desktop-chromium-1024",
    engine: chromium,
    context: { viewport: { width: 1024, height: 768 }, deviceScaleFactor: 1 }
  },
  {
    name: "ios-webkit-iphone",
    engine: webkit,
    context: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }
  },
  {
    name: "ios-webkit-iphone-short",
    engine: webkit,
    context: { viewport: { width: 390, height: 568 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }
  }
];


// Exercise the authenticated product shell with a deterministic, isolated Supabase fixture.
// This keeps CI independent of real customer data, accounts, provider tokens and live writes.
const qaUserId = "11111111-1111-4111-8111-111111111111";
const qaOrganization = {
  id: "22222222-2222-4222-8222-222222222222",
  name: "Goke QA Workspace",
  slug: "goke-qa-workspace"
};
const qaAgent = {
  id: "33333333-3333-4333-8333-333333333333",
  organization_id: qaOrganization.id,
  name: "QA Support Agent",
  description: "Isolated browser-test agent.",
  agent_type: "customer_support",
  status: "active",
  autonomy_level: "balanced",
  model_provider: "google",
  model_name: "gemini-3.5-flash-lite",
  system_prompt: "You are a test agent.",
  welcome_message: "Hello from the QA workspace.",
  settings: {}
};
const qaChannel = {
  id: "44444444-4444-4444-8444-444444444444",
  display_name: "QA Website Channel",
  channel_type: "website",
  status: "connected",
  created_at: "2026-12-17T00:00:00.000Z",
  agent_id: qaAgent.id,
  public_identifier: "qa-website",
  connected_at: "2026-12-17T00:00:00.000Z",
  settings: { connection_state: "connected" }
};
const qaConversation = {
  id: "55555555-5555-4555-8555-555555555555",
  subject: "Test customer conversation",
  status: "open",
  last_message_at: "2026-12-17T00:05:00.000Z",
  created_at: "2026-12-17T00:00:00.000Z",
  agent_id: qaAgent.id,
  channel_id: qaChannel.id
};
const qaNow = Math.floor(Date.now() / 1000);
const encodeJwtPart = value => Buffer.from(JSON.stringify(value)).toString("base64url");
const qaAccessToken = [
  encodeJwtPart({ alg: "HS256", typ: "JWT" }),
  encodeJwtPart({
    aud: "authenticated",
    exp: qaNow + 3600,
    sub: qaUserId,
    role: "authenticated",
    email: "device-smoke@example.invalid"
  }),
  "device-smoke-signature"
].join(".");
const qaSession = {
  access_token: qaAccessToken,
  token_type: "bearer",
  expires_in: 3600,
  expires_at: qaNow + 3600,
  refresh_token: "device-smoke-refresh-token",
  user: {
    id: qaUserId,
    aud: "authenticated",
    role: "authenticated",
    email: "device-smoke@example.invalid",
    email_confirmed_at: "2026-12-17T00:00:00.000Z",
    app_metadata: { provider: "email", providers: ["email"] },
    user_metadata: {},
    identities: [],
    created_at: "2026-12-17T00:00:00.000Z",
    updated_at: "2026-12-17T00:00:00.000Z"
  }
};

// Playwright boundingBox() returns x/y/width/height, not top/bottom.
function isBoundsWithin(elementBounds, containerBounds) {
  if (!elementBounds || !containerBounds) return false;
  const elementBottom = elementBounds.y + elementBounds.height;
  const containerBottom = containerBounds.y + containerBounds.height;
  return elementBounds.y >= containerBounds.y - 1 &&
    elementBottom <= containerBottom + 1;
}

async function runAuthenticatedWorkspaceSmoke(browser, profile) {
  const context = await browser.newContext({
    ...profile.context,
    serviceWorkers: "block",
    reducedMotion: "reduce"
  });
  const page = await context.newPage();
  const pageErrors = [];

  page.on("pageerror", error => pageErrors.push(error.message));
  await page.addInitScript(({ storageKey, session }) => {
    if (location.protocol === "http:" || location.protocol === "https:") {
      localStorage.setItem(storageKey, JSON.stringify(session));
    }
  }, {
    // The CI workflow builds with VITE_SUPABASE_URL=https://device-test.invalid.
    storageKey: "sb-device-test-auth-token",
    session: qaSession
  });

  await page.route("https://device-test.invalid/**", async route => {
    const request = route.request();
    const url = new URL(request.url());
    const commonHeaders = {
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "GET, POST, PATCH, PUT, DELETE, OPTIONS",
      "access-control-allow-headers": "authorization, apikey, content-type, x-client-info, prefer, range, accept, accept-profile, content-profile",
      "access-control-expose-headers": "content-range, x-supabase-api-version",
      "cache-control": "no-store"
    };

    if (request.method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: commonHeaders, body: "" });
      return;
    }

    let body = {};
    let status = 200;
    if (url.pathname.startsWith("/rest/v1/")) {
      const table = url.pathname.split("/").filter(Boolean).at(-1);
      switch (table) {
        case "organizations":
          body = [qaOrganization];
          break;
        case "organization_members":
          body = { role: "owner" };
          break;
        case "agents":
          body = [qaAgent];
          break;
        case "channels":
          body = [qaChannel];
          break;
        case "conversations":
          body = [qaConversation];
          break;
        case "subscriptions":
          body = { plan_code: "starter", status: "active", currency: "USD", current_period_end: null };
          break;
        case "organization_billing_preferences":
          body = { currency: "USD", payment_provider: "flutterwave" };
          break;
        default:
          body = [];
      }
    } else if (url.pathname.endsWith("/auth/v1/user")) {
      body = qaSession.user;
    } else if (url.pathname.startsWith("/functions/v1/")) {
      let payload = {};
      try { payload = request.postDataJSON() ?? {}; } catch { /* Requests without JSON use the empty fixture. */ }

      if (url.pathname.endsWith("/agentflow-agent-chat") && payload.action === "health") {
        body = {
          status: "ok",
          checkedAt: new Date().toISOString(),
          providers: { google: false, openai: false, anthropic: false },
          providerStatus: {}
        };
      } else if (url.pathname.endsWith("/flutterwave-billing") && payload.action === "catalog") {
        body = { plans: [], firstPurchaseDiscount: { available: false } };
      } else if (url.pathname.endsWith("/flutterwave-billing") && payload.action === "health") {
        body = { configured: false, webhookConfigured: false };
      }
    } else {
      status = 404;
      body = { error: "Unexpected request in isolated device smoke test", path: url.pathname };
    }

    await route.fulfill({
      status,
      headers: { ...commonHeaders, "content-type": "application/json; charset=utf-8" },
      body: JSON.stringify(body)
    });
  });

  try {
    const response = await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
    assert.ok(response && response.status() < 400, profile.name + ": authenticated workspace did not return a successful response");
    await page.locator(".app-shell").waitFor({ state: "visible", timeout: 20000 });
    const isCompact = profile.context.viewport.width <= 800;
    const menuToggle = page.getByRole("button", { name: "Open navigation menu" });
    if (isCompact) {
      await menuToggle.waitFor({ state: "visible" });
    } else {
      await page.getByRole("button", { name: "Overview", exact: true }).waitFor({ state: "visible" });
    }
    assert.equal(await page.locator(".business-copy strong").innerText(), qaOrganization.name);

    const assertWorkspaceFits = async surface => {
      const layout = await page.evaluate(() => ({
        viewportWidth: window.innerWidth,
        documentWidth: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
        shellWidth: document.querySelector(".app-shell")?.getBoundingClientRect().width ?? 0,
        contentWidth: document.querySelector("#page-content")?.getBoundingClientRect().width ?? 0
      }));
      assert.ok(
        layout.documentWidth <= layout.viewportWidth + 1,
        profile.name + ": " + surface + " has horizontal overflow (" + layout.documentWidth + "px in " + layout.viewportWidth + "px)"
      );
      assert.ok(layout.shellWidth > 0 && layout.shellWidth <= layout.viewportWidth + 1, profile.name + ": " + surface + " app shell exceeds the viewport");
      assert.ok(layout.contentWidth > 0 && layout.contentWidth <= layout.viewportWidth + 1, profile.name + ": " + surface + " content exceeds the viewport");
    };

    await assertWorkspaceFits("Overview");

    if (isCompact) {
      await menuToggle.click();
      const drawer = page.locator("#agentflow-navigation");
      await drawer.waitFor({ state: "visible" });
      assert.equal(await drawer.getAttribute("role"), "dialog", profile.name + ": mobile navigation is not exposed as a dialog");
      assert.equal(await drawer.getAttribute("aria-modal"), "true", profile.name + ": mobile navigation is not modal");
      assert.equal(await menuToggle.getAttribute("aria-expanded"), "true");
      const drawerWidth = await drawer.evaluate(element => element.getBoundingClientRect().width);
      assert.ok(drawerWidth > 0 && drawerWidth <= profile.context.viewport.width, profile.name + ": navigation drawer exceeds the viewport");
      assert.equal(await page.evaluate(() => document.body.style.overflow), "hidden", profile.name + ": background scroll was not locked");

      if (profile.name === "ios-webkit-iphone-short") {
        // The drawer, not the inner navigation list, is the scroll container on
        // short phones. Mobile WebKit does not support Playwright mouse.wheel(),
        // so exercise the drawer's real scroll range directly and preserve the
        // pan-y touch behavior used by a finger gesture.
        const scrollableDrawer = drawer;
        const initialScroll = await scrollableDrawer.evaluate(element => ({
          scrollHeight: element.scrollHeight,
          clientHeight: element.clientHeight,
          scrollTop: element.scrollTop,
          overflowY: getComputedStyle(element).overflowY,
          touchAction: getComputedStyle(element).touchAction
        }));
        assert.ok(initialScroll.scrollHeight > initialScroll.clientHeight + 80,
          profile.name + ": fixture did not create a scrollable mobile drawer");
        assert.equal(initialScroll.overflowY, "auto",
          profile.name + ": mobile drawer is not configured as a scrollable region");
        assert.equal(initialScroll.touchAction, "pan-y",
          profile.name + ": mobile drawer does not preserve vertical touch scrolling");

        await scrollableDrawer.evaluate(element => {
          element.scrollTop = Math.min(120, element.scrollHeight - element.clientHeight);
        });
        await page.waitForFunction(() => {
          const element = document.querySelector("#agentflow-navigation");
          return element instanceof HTMLElement && element.scrollTop > 0;
        }, { timeout: 5000 });
        await scrollableDrawer.evaluate(element => {
          element.scrollTop = element.scrollHeight;
        });
        await page.waitForFunction(() => {
          const element = document.querySelector("#agentflow-navigation");
          return element instanceof HTMLElement && element.scrollTop + element.clientHeight >= element.scrollHeight - 2;
        }, { timeout: 5000 });

        const finalNavigationItem = page.locator(".side-nav .nav-item").last();
        assert.equal((await finalNavigationItem.innerText()).trim(), "Settings",
          profile.name + ": the final navigation destination is not present");
        const finalItemBounds = await finalNavigationItem.boundingBox();
        const drawerBounds = await drawer.boundingBox();
        const accountFooterBounds = await page.locator(".sidebar-bottom").boundingBox();
        const closeControlBounds = await page.locator(".mobile-drawer-close").boundingBox();
        const drawerScrollState = await drawer.evaluate(element => ({
          scrollTop: element.scrollTop,
          scrollHeight: element.scrollHeight,
          clientHeight: element.clientHeight,
          overflowY: getComputedStyle(element).overflowY
        }));
        await page.screenshot({ path: "artifacts/device-drawer-short-iphone-bottom.png" });
        assert.ok(isBoundsWithin(finalItemBounds, drawerBounds),
          profile.name + ": the final navigation item cannot be reached inside the drawer; " +
          JSON.stringify({ finalItemBounds, drawerBounds, drawerScrollState, accountFooterBounds, closeControlBounds }));
        assert.ok(isBoundsWithin(accountFooterBounds, drawerBounds),
          profile.name + ": the account and sign-out controls cannot be reached at the bottom of the drawer; " +
          JSON.stringify({ accountFooterBounds, drawerBounds, drawerScrollState }));
        assert.ok(isBoundsWithin(closeControlBounds, drawerBounds),
          profile.name + ": the close control is lost while the drawer is scrolled; " +
          JSON.stringify({ closeControlBounds, drawerBounds, drawerScrollState }));

        await scrollableDrawer.evaluate(element => {
          element.scrollTop = 0;
        });
        await page.waitForFunction(() => {
          const element = document.querySelector("#agentflow-navigation");
          return element instanceof HTMLElement && element.scrollTop <= 1;
        }, { timeout: 5000 });
      }

      await page.keyboard.press("Escape");
      await page.waitForFunction(() => document.querySelector("#agentflow-navigation")?.classList.contains("mobile-open") === false);
      assert.equal(await menuToggle.getAttribute("aria-expanded"), "false");
      assert.equal(
        await page.evaluate(() => document.activeElement?.getAttribute("aria-label")),
        "Open navigation menu",
        profile.name + ": closing the drawer did not restore focus"
      );
    }

    const selectNavigationItem = async label => {
      if (isCompact) {
        await menuToggle.click();
        await page.getByRole("button", { name: label, exact: true }).click();
        await page.waitForFunction(() => document.querySelector("#agentflow-navigation")?.classList.contains("mobile-open") === false);
      } else {
        await page.getByRole("button", { name: label, exact: true }).click();
      }
    };

    await selectNavigationItem("Inbox");
    await page.getByRole("heading", { name: "One inbox for every channel." }).waitFor({ state: "visible" });
    assert.ok((await page.locator("#page-content").innerText()).includes(qaConversation.subject), profile.name + ": fixture conversation is not visible in the Inbox");
    await assertWorkspaceFits("Inbox");

    await selectNavigationItem("Channels");
    await page.getByRole("heading", { name: "Connect real customer channels." }).waitFor({ state: "visible" });
    assert.equal(await page.locator(".channel-row-responsive").count(), 1, profile.name + ": connected channel fixture did not render");
    await assertWorkspaceFits("Channels");

    await page.getByRole("button", { name: /Configure channel/ }).click();
    const picker = page.locator(".channel-picker-dialog");
    await picker.waitFor({ state: "visible" });
    const pickerBounds = await picker.evaluate(element => {
      const bounds = element.getBoundingClientRect();
      return { left: bounds.left, right: bounds.right, top: bounds.top, bottom: bounds.bottom, width: bounds.width };
    });
    assert.ok(pickerBounds.width > 0 && pickerBounds.left >= -1 && pickerBounds.right <= profile.context.viewport.width + 1,
      profile.name + ": channel picker exceeds the viewport");
    assert.ok(pickerBounds.top >= -1 && pickerBounds.bottom <= profile.context.viewport.height + 1,
      profile.name + ": channel picker exceeds the viewport height");
    await assertWorkspaceFits("Channel setup picker");
    await page.keyboard.press("Escape");
    await picker.waitFor({ state: "hidden" });

    await page.screenshot({ path: "artifacts/device-workspace-" + profile.name + ".png", fullPage: true });
    assert.deepEqual(pageErrors, [], profile.name + ": uncaught authenticated-workspace browser errors");
    console.log("PASS " + profile.name + ": authenticated Overview, Inbox, Channels, navigation and channel picker");
  } finally {
    await context.close();
  }
}


await mkdir("artifacts", { recursive: true });

for (const profile of profiles) {
  const browser = await profile.engine.launch({ headless: true });
  try {
    const context = await browser.newContext({
      ...profile.context,
      serviceWorkers: "block",
      reducedMotion: "reduce"
    });
    const page = await context.newPage();
    const pageErrors = [];
    page.on("pageerror", error => pageErrors.push(error.message));

    const response = await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
    assert.ok(response && response.status() < 400, `${profile.name}: app did not return a successful response`);
    await page.getByRole("heading", { name: "Welcome back." }).waitFor({ state: "visible", timeout: 20000 });

    const layout = await page.evaluate(() => {
      const overflowingElements = Array.from(document.body.querySelectorAll("*")).map(element => {
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        return {
          tag: element.tagName.toLowerCase(),
          className: typeof element.className === "string" ? element.className : "",
          left: Math.round(rect.left * 100) / 100,
          right: Math.round(rect.right * 100) / 100,
          width: Math.round(rect.width * 100) / 100,
          scrollWidth: element.scrollWidth,
          clientWidth: element.clientWidth,
          position: style.position,
          transform: style.transform,
          overflowX: style.overflowX
        };
      }).filter(element => element.width > 0 && (element.left < -1 || element.right > window.innerWidth + 1)).slice(0, 20);
      return {
        viewportWidth: window.innerWidth,
        documentWidth: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
        cardWidth: document.querySelector(".auth-card")?.getBoundingClientRect().width ?? 0,
        primaryButtonHeight: document.querySelector(".auth-card .auth-submit")?.getBoundingClientRect().height ?? 0,
        emailFontSize: getComputedStyle(document.querySelector('input[type="email"]')).fontSize,
        switchButtonHeight: document.querySelector(".auth-switch .text-button")?.getBoundingClientRect().height ?? 0,
        overflowingElements
      };
    });
    await page.screenshot({ path: "artifacts/device-auth-" + profile.name + ".png", fullPage: true });

    assert.ok(
      layout.documentWidth <= layout.viewportWidth + 1,
      `${profile.name}: horizontal overflow (${layout.documentWidth}px content in ${layout.viewportWidth}px viewport); elements: ${JSON.stringify(layout.overflowingElements)}`
    );
    assert.ok(layout.cardWidth > 0 && layout.cardWidth <= layout.viewportWidth, `${profile.name}: auth card exceeds viewport`);

    const isPhone = profile.name.includes("mobile-") || profile.name.startsWith("ios-");
    if (isPhone) {
      assert.ok(Number.parseFloat(layout.emailFontSize) >= 16, `${profile.name}: input font-size is below iOS zoom threshold (${layout.emailFontSize})`);
      assert.ok(layout.primaryButtonHeight >= 44, `${profile.name}: auth submit button is ${layout.primaryButtonHeight}px; expected at least 44px`);
      assert.ok(layout.switchButtonHeight >= 44, `${profile.name}: auth switch target is smaller than 44px`);
    }

    await page.getByRole("button", { name: "Create an account" }).click();
    await page.getByLabel("Full name").waitFor({ state: "visible" });
    await page.getByRole("heading", { name: "Start building." }).waitFor({ state: "visible" });

    const signupLayout = await page.evaluate(() => ({
      documentWidth: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
      viewportWidth: window.innerWidth,
      submitHeight: document.querySelector(".auth-card .button.primary")?.getBoundingClientRect().height ?? 0
    }));
    assert.ok(
      signupLayout.documentWidth <= signupLayout.viewportWidth + 1,
      `${profile.name}: signup screen has horizontal overflow`
    );
    if (isPhone) assert.ok(signupLayout.submitHeight >= 44, `${profile.name}: signup submit target is smaller than 44px`);

    await page.screenshot({ path: `artifacts/device-smoke-${profile.name}.png`, fullPage: true });
    assert.deepEqual(pageErrors, [], `${profile.name}: uncaught browser errors`);
    console.log(`PASS ${profile.name}: ${layout.viewportWidth}x${profile.context.viewport.height}, signup and no horizontal overflow`);
    await context.close();
    await runAuthenticatedWorkspaceSmoke(browser, profile);
  } finally {
    await browser.close();
  }
}

console.log(`Passed ${profiles.length} desktop, tablet, mobile and iPhone-WebKit profiles for authentication and the authenticated workspace.`);
