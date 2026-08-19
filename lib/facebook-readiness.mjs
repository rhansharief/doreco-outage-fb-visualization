export const FACEBOOK_POST_SELECTORS = [
  '[role="article"]',
  'div[data-pagelet*="FeedUnit"]',
  '[role="feed"] > div > div',
];

export const FACEBOOK_POST_CAPTION_SELECTORS = [
  '[data-ad-preview="message"]',
  '[data-ad-comet-preview="message"]',
  '[data-ad-rendering-role="story_message"]',
  '[data-testid="post_message"]',
];

export async function isFacebookLoginWall(page) {
  if (/facebook\.com\/(?:login|checkpoint)/i.test(page.url())) return true;

  try {
    return await page.locator('input[type="password"]').count() > 0;
  } catch {
    return false;
  }
}

function isRequestedFacebookPage(currentUrl, requestedUrl) {
  try {
    const current = new URL(currentUrl);
    const requested = new URL(requestedUrl);
    return current.hostname.toLowerCase().endsWith("facebook.com")
      && current.pathname.toLowerCase().startsWith(requested.pathname.toLowerCase());
  } catch {
    return false;
  }
}

async function hasVisibleFacebookPosts(page, timeoutMs) {
  try {
    await page.locator([...FACEBOOK_POST_CAPTION_SELECTORS, ...FACEBOOK_POST_SELECTORS].join(", ")).first().waitFor({
      state: "visible",
      timeout: timeoutMs,
    });
    return true;
  } catch {
    return false;
  }
}

export async function waitForFacebookPageReady(page, {
  requestedUrl,
  prompt,
  log = console.log,
  readyTimeoutMs = 12_000,
}) {
  if (typeof prompt !== "function") {
    throw new TypeError("A user confirmation prompt is required before scanning Facebook.");
  }

  log("\nChrome is open. Sign into Facebook in that browser if necessary.");
  log("Open the DORECO page and wait until its posts are visible.");
  log("The collector will not scan or close Chrome until you confirm.\n");

  while (true) {
    await prompt("Press Enter only after DORECO posts are visible in Chrome: ");

    if (typeof page.isClosed === "function" && page.isClosed()) {
      throw new Error("The Chrome window was closed before Facebook was ready. Run the collector again and leave Chrome open.");
    }

    if (await isFacebookLoginWall(page)) {
      log("Facebook still requires sign-in. Finish logging in within Chrome; the collector will keep waiting.\n");
      continue;
    }

    if (!isRequestedFacebookPage(page.url(), requestedUrl)) {
      log("Opening the DORECO page now...");
      await page.goto(requestedUrl, { waitUntil: "domcontentloaded", timeout: 60_000 });

      if (await isFacebookLoginWall(page)) {
        log("Facebook is asking you to sign in before showing DORECO. Complete sign-in in Chrome.\n");
        continue;
      }
    }

    if (!await hasVisibleFacebookPosts(page, readyTimeoutMs)) {
      log("DORECO posts are not visible yet. Let Facebook finish loading, scroll until posts appear, then press Enter again.\n");
      continue;
    }

    log("DORECO posts are visible. Starting collection.\n");
    return;
  }
}
