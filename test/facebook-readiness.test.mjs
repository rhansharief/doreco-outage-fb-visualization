import assert from "node:assert/strict";
import test from "node:test";

import {
  isFacebookLoginWall,
  waitForFacebookPageReady,
} from "../lib/facebook-readiness.mjs";

const DORECO_URL = "https://www.facebook.com/DORECO";

function mockPage(state) {
  return {
    url: () => state.url,
    isClosed: () => Boolean(state.closed),
    goto: async (url) => { state.url = url; },
    locator: (selector) => selector === 'input[type="password"]'
      ? { count: async () => state.passwordField ? 1 : 0 }
      : {
        first: () => ({
          waitFor: async () => {
            if (!state.postsVisible) throw new Error("No visible posts");
          },
        }),
      },
  };
}

test("always waits for confirmation even when Facebook is already signed in", async () => {
  const state = { url: DORECO_URL, postsVisible: true };
  let confirmations = 0;

  await waitForFacebookPageReady(mockPage(state), {
    requestedUrl: DORECO_URL,
    prompt: async () => { confirmations += 1; },
    log: () => {},
    readyTimeoutMs: 1,
  });

  assert.equal(confirmations, 1);
});

test("keeps waiting while Facebook still shows its login page", async () => {
  const state = { url: "https://www.facebook.com/login/", postsVisible: false };
  let confirmations = 0;

  await waitForFacebookPageReady(mockPage(state), {
    requestedUrl: DORECO_URL,
    prompt: async () => {
      confirmations += 1;
      if (confirmations === 2) {
        state.url = DORECO_URL;
        state.postsVisible = true;
      }
    },
    log: () => {},
    readyTimeoutMs: 1,
  });

  assert.equal(confirmations, 2);
});

test("keeps waiting when the page has loaded but posts are not visible yet", async () => {
  const state = { url: DORECO_URL, postsVisible: false };
  let confirmations = 0;

  await waitForFacebookPageReady(mockPage(state), {
    requestedUrl: DORECO_URL,
    prompt: async () => {
      confirmations += 1;
      if (confirmations === 2) state.postsVisible = true;
    },
    log: () => {},
    readyTimeoutMs: 1,
  });

  assert.equal(confirmations, 2);
});

test("detects an embedded password form without a login URL", async () => {
  const state = { url: DORECO_URL, passwordField: true, postsVisible: false };
  assert.equal(await isFacebookLoginWall(mockPage(state)), true);
});

test("reports a closed Chrome window clearly", async () => {
  const state = { url: DORECO_URL, closed: true };

  await assert.rejects(
    waitForFacebookPageReady(mockPage(state), {
      requestedUrl: DORECO_URL,
      prompt: async () => {},
      log: () => {},
      readyTimeoutMs: 1,
    }),
    /Chrome window was closed/,
  );
});
