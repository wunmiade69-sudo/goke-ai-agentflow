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
    name: "ios-webkit-iphone",
    engine: webkit,
    context: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }
  }
];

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

    const layout = await page.evaluate(() => ({
      viewportWidth: window.innerWidth,
      documentWidth: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
      cardWidth: document.querySelector(".auth-card")?.getBoundingClientRect().width ?? 0,
      primaryButtonHeight: document.querySelector(".auth-card .button.primary")?.getBoundingClientRect().height ?? 0,
      emailFontSize: getComputedStyle(document.querySelector('input[type="email"]')).fontSize,
      switchButtonHeight: document.querySelector(".auth-switch .text-button")?.getBoundingClientRect().height ?? 0
    }));

    assert.ok(
      layout.documentWidth <= layout.viewportWidth + 1,
      `${profile.name}: horizontal overflow (${layout.documentWidth}px content in ${layout.viewportWidth}px viewport)`
    );
    assert.ok(layout.cardWidth > 0 && layout.cardWidth <= layout.viewportWidth, `${profile.name}: auth card exceeds viewport`);

    const isPhone = profile.name.includes("mobile-") || profile.name.startsWith("ios-");
    if (isPhone) {
      assert.ok(Number.parseFloat(layout.emailFontSize) >= 16, `${profile.name}: input font-size is below iOS zoom threshold (${layout.emailFontSize})`);
      assert.ok(layout.primaryButtonHeight >= 44, `${profile.name}: primary button is smaller than 44px`);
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
  } finally {
    await browser.close();
  }
}

console.log(`Passed ${profiles.length} desktop, tablet, mobile and iPhone-WebKit profiles.`);
