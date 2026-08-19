#!/usr/bin/env node

import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

import {
  canonicalFacebookUrl,
  createOutageCandidate,
  csvString,
  extractAdvisoryDate,
  manilaDateString,
  normalizeWhitespace,
  parseFacebookTimestamp,
  stablePostId,
} from "./lib/outage-parser.mjs";
import {
  FACEBOOK_POST_CAPTION_SELECTORS,
  FACEBOOK_POST_SELECTORS,
  isFacebookLoginWall,
  waitForFacebookPageReady,
} from "./lib/facebook-readiness.mjs";
import {
  cleanPostCaption,
  deduplicatePostCaptions,
} from "./lib/facebook-post-caption.mjs";

const PROJECT_DIRECTORY = dirname(fileURLToPath(import.meta.url));
const PAGE_URL = "https://www.facebook.com/DORECO/posts";

const POST_CSV_HEADERS = [
  "id", "sourceUrl", "publishedAt", "sourceTimestamp", "message", "collectedAt",
];

const CANDIDATE_CSV_HEADERS = [
  "sourcePostId", "sourceUrl", "publishedAt", "sourceTimestamp", "advisoryDate",
  "plannedStartTime", "plannedEndTime", "reportedDurationHours", "postType",
  "interruptionType", "municipalities", "barangays", "statedCause", "causeCategories",
  "attributedEntity", "verificationStatus", "reviewStatus", "reviewFlags", "sourceMessage",
];

function printHelp() {
  console.log(`
DORECO Facebook advisory collector

Usage:
  npm install
  npm run collect -- --year 2026

Options:
  --year YEAR             Calendar year to collect. Default: the current year.
  --max-scrolls NUMBER    Stop after this many page scrolls. Default: 600.
  --max-posts NUMBER      Maximum number of retained posts. Default: 3000.
  --pause-ms NUMBER       Base pause between scrolls. Default: 1800.
  --checkpoint-every N    Save progress every N scrolls. Default: 20.
  --idle-limit NUMBER     Stop after N scrolls with no new posts. Default: 12.
  --output DIRECTORY      Export directory. Default: ./output.
  --profile DIRECTORY     Local browser profile. Default: ./.facebook-profile.
  --browser NAME          chrome or chromium. Default: chrome.
  --resume                Continue from an existing clean DORECO export.
  --reprocess FILE        Reprocess an existing raw posts JSON file without opening Facebook.
  --help                  Show this help text.

Safety:
  You enter your Facebook credentials directly into the browser on your Mac.
  This script does not read passwords, export cookies, or bypass access controls.
  Your browser profile remains in .facebook-profile/ and must not be shared.
`);
}

function integerOption(value, name, minimum = 1) {
  const number = Number(value);
  if (!Number.isInteger(number) || number < minimum) {
    throw new Error(`${name} must be an integer greater than or equal to ${minimum}.`);
  }
  return number;
}

function parseArguments(args) {
  const options = {
    year: new Date().getFullYear(),
    maxScrolls: 600,
    maxPosts: 3000,
    pauseMs: 1800,
    checkpointEvery: 20,
    idleLimit: 12,
    outputDirectory: join(PROJECT_DIRECTORY, "output"),
    profileDirectory: join(PROJECT_DIRECTORY, ".facebook-profile"),
    browser: "chrome",
    resume: false,
    reprocess: null,
    help: false,
  };

  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];

    if (argument === "--help" || argument === "-h") {
      options.help = true;
      continue;
    }

    if (argument === "--resume") {
      options.resume = true;
      continue;
    }

    const value = args[index + 1];
    if (value == null || value.startsWith("--")) {
      throw new Error(`Missing a value for ${argument}.`);
    }
    index += 1;

    switch (argument) {
      case "--year": options.year = integerOption(value, argument, 2000); break;
      case "--max-scrolls": options.maxScrolls = integerOption(value, argument); break;
      case "--max-posts": options.maxPosts = integerOption(value, argument); break;
      case "--pause-ms": options.pauseMs = integerOption(value, argument, 250); break;
      case "--checkpoint-every": options.checkpointEvery = integerOption(value, argument); break;
      case "--idle-limit": options.idleLimit = integerOption(value, argument); break;
      case "--output": options.outputDirectory = resolve(value); break;
      case "--profile": options.profileDirectory = resolve(value); break;
      case "--browser": options.browser = value; break;
      case "--reprocess": options.reprocess = resolve(value); break;
      default: throw new Error(`Unknown option: ${argument}. Run with --help for usage.`);
    }
  }

  if (!["chrome", "chromium"].includes(options.browser)) {
    throw new Error('--browser must be either "chrome" or "chromium".');
  }

  return options;
}

async function ensureLoggedIn(page) {
  const terminal = createInterface({ input: stdin, output: stdout });

  try {
    await waitForFacebookPageReady(page, {
      requestedUrl: PAGE_URL,
      prompt: (question) => terminal.question(question),
    });
  } finally {
    terminal.close();
  }
}

async function expandVisiblePosts(page) {
  await page.evaluate((selectors) => {
    const root = document.querySelector('[role="main"]') || document;
    const captions = root.querySelectorAll(selectors.join(", "));
    let expanded = 0;

    for (const caption of captions) {
      if (expanded >= 15) break;

      let scope = caption;
      for (let depth = 0; scope && depth < 3; depth += 1, scope = scope.parentElement) {
        const control = Array.from(scope.querySelectorAll('[role="button"], button, a'))
          .find((element) => /^see more$/i.test((element.innerText || "").trim()));

        if (!control) continue;
        control.click();
        expanded += 1;
        break;
      }
    }
  }, FACEBOOK_POST_CAPTION_SELECTORS);
}

async function readVisiblePosts(page) {
  const items = await page.evaluate(({ captionSelectors, postSelectors }) => {
    const root = document.querySelector('[role="main"]') || document;
    const captionSelector = captionSelectors.join(", ");
    const postLinks = /\/posts\/|\/photos\/|\/videos\/|\/reel\/|story\.php|permalink\.php|story_fbid=/i;
    const datePattern = /\b(?:yesterday|\d+\s*[mhdw]|\d+\s+(?:minutes?|hours?|days?)|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\b/i;
    const usefulPattern = /\b(?:power|interruption|outage|brownout|blackout|scheduled|unscheduled|ngcp|doreco|restored|restoration|affected|apektado|rason|oras|barangay|brgy|maintenance)\b/i;

    function isVisible(node) {
      const bounds = node.getBoundingClientRect();
      return bounds.width >= 30 && bounds.height >= 10;
    }

    function findPostContainer(caption) {
      const directContainer = caption.closest('[role="article"], div[data-pagelet*="FeedUnit"]');
      if (directContainer) return directContainer;

      let current = caption.parentElement;
      let best = current || caption;

      for (let depth = 0; current && depth < 10; depth += 1, current = current.parentElement) {
        best = current;
        if (current.querySelector('a[href*="/posts/"], a[href*="story.php"], a[href*="permalink.php"]')) {
          return current;
        }
        if (current.getAttribute("role") === "feed") break;
      }

      return best;
    }

    function extractPost(caption, container = findPostContainer(caption)) {
      if (!isVisible(caption)) return null;

      const message = (caption.innerText || "").trim().slice(0, 30_000);
      if (message.length < 12) return null;

      const links = Array.from(container.querySelectorAll("a[href]"));
      const permalink = links.find((link) => postLinks.test(link.href));
      const dateCandidates = [];

      for (const link of links.slice(0, 25)) {
        const label = link.getAttribute("aria-label");
        const title = link.getAttribute("title");
        const text = (link.innerText || "").trim();
        const values = [label, title, text].filter(Boolean);

        if (link === permalink || values.some((value) => datePattern.test(value))) {
          dateCandidates.push(...values);
        }
      }

      return {
        sourceUrl: permalink?.href ?? null,
        timestampCandidates: [...new Set(dateCandidates)].slice(0, 8),
        message,
      };
    }

    const directCaptions = Array.from(root.querySelectorAll(captionSelector))
      .filter((node) => !node.parentElement?.closest(captionSelector));
    const directPosts = directCaptions.map((caption) => extractPost(caption)).filter(Boolean);
    if (directPosts.length > 0) return directPosts;

    const units = [...new Set(postSelectors.flatMap((selector) => Array.from(root.querySelectorAll(selector))))];
    const fallbackPosts = [];

    for (const unit of units) {
      const bounds = unit.getBoundingClientRect();
      if (bounds.width < 180 || bounds.height < 80) continue;

      const blocks = Array.from(unit.querySelectorAll('[dir="auto"]')).slice(0, 20)
        .filter((node) => isVisible(node) && (node.innerText || "").trim().length >= 12)
        .map((node, position) => {
          const text = (node.innerText || "").trim();
          const plain = text.normalize("NFKC");
          const score = Math.min(text.length, 2500)
            + (usefulPattern.test(plain) ? 1200 : 0)
            + (/\b\d{1,2}\s*(?::\s*\d{2})?\s*(?:am|pm)\b/i.test(plain) ? 500 : 0)
            - position * 8;
          return { node, score };
        })
        .sort((left, right) => right.score - left.score);

      const caption = blocks[0]?.node;
      if (!caption) continue;

      const post = extractPost(caption, unit);
      if (post) fallbackPosts.push(post);
    }

    return fallbackPosts;
  }, {
    captionSelectors: FACEBOOK_POST_CAPTION_SELECTORS,
    postSelectors: FACEBOOK_POST_SELECTORS,
  });

  return deduplicatePostCaptions(items);
}

function normalizePost(item, collectedAt = new Date()) {
  const timestampCandidates = [...new Set(item.timestampCandidates ?? [])];
  let sourceTimestamp = null;
  let publishedAt = null;

  for (const timestamp of timestampCandidates) {
    const parsed = parseFacebookTimestamp(timestamp, collectedAt);
    if (parsed) {
      sourceTimestamp = normalizeWhitespace(timestamp);
      publishedAt = parsed;
      break;
    }
  }

  sourceTimestamp ??= timestampCandidates.length ? normalizeWhitespace(timestampCandidates[0]) : null;

  const post = {
    sourceUrl: canonicalFacebookUrl(item.sourceUrl),
    sourceTimestamp,
    publishedAt,
    message: cleanPostCaption(item.message),
    collectedAt: collectedAt.toISOString(),
  };

  post.id = stablePostId(post);
  return post;
}

function inferPostYear(post) {
  const publicationDate = manilaDateString(post.publishedAt);
  if (publicationDate) return Number(publicationDate.slice(0, 4));

  const advisoryDate = extractAdvisoryDate(post.message, new Date(post.collectedAt ?? Date.now()));
  return advisoryDate ? Number(advisoryDate.slice(0, 4)) : null;
}

async function restoreExistingPosts(options) {
  const path = join(options.outputDirectory, `doreco-posts-${options.year}.json`);

  try {
    const previous = JSON.parse(await readFile(path, "utf8"));
    const posts = Array.isArray(previous) ? previous : previous.posts;
    if (!Array.isArray(posts)) return [];
    console.log(`Resuming with ${posts.length} previously collected posts.`);
    return posts;
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw new Error(`Could not read the existing export at ${path}: ${error.message}`);
  }
}

async function scrollFacebookFeed(page) {
  return page.evaluate(() => {
    const feed = document.querySelector('[role="feed"]');
    let scrollable = feed;

    while (scrollable) {
      const style = window.getComputedStyle(scrollable);
      if (/(?:auto|scroll)/i.test(style.overflowY) && scrollable.scrollHeight > scrollable.clientHeight + 100) {
        const before = scrollable.scrollTop;
        scrollable.scrollBy({ top: Math.max(scrollable.clientHeight, 1100), behavior: "instant" });
        return { mode: "feed-container", before, after: scrollable.scrollTop };
      }
      scrollable = scrollable.parentElement;
    }

    const documentScroller = document.scrollingElement || document.documentElement;
    const before = documentScroller.scrollTop;
    documentScroller.scrollBy({ top: Math.max(window.innerHeight * 1.6, 1400), behavior: "instant" });

    if (documentScroller.scrollTop === before && feed?.lastElementChild) {
      feed.lastElementChild.scrollIntoView({ block: "end", behavior: "instant" });
    }

    return { mode: "document", before, after: documentScroller.scrollTop };
  });
}

async function saveExports(posts, options) {
  await mkdir(options.outputDirectory, { recursive: true });
  const generatedAt = new Date().toISOString();
  const candidates = posts.map((post) => createOutageCandidate(post)).filter(Boolean);

  const metadata = {
    source: "DORECO public Facebook page posts visible in a manually authenticated local browser",
    sourceUrl: PAGE_URL,
    targetYear: options.year,
    timeZone: "Asia/Manila",
    generatedAt,
    collectedPostCount: posts.length,
    outageCandidateCount: candidates.length,
    limitations: [
      "Facebook posts are not a complete record of actual power interruptions.",
      "An advisory, update, cancellation, and restoration can refer to the same interruption.",
      "Durations extracted from scheduled times are not verified actual outage durations.",
      "Entity attribution is reported by DORECO and is not independently verified.",
      "Posts without exact publication dates must be reviewed before year-based analysis.",
    ],
  };

  const rawJson = join(options.outputDirectory, `doreco-posts-${options.year}.json`);
  const rawCsv = join(options.outputDirectory, `doreco-posts-${options.year}.csv`);
  const outageJson = join(options.outputDirectory, `doreco-outage-candidates-${options.year}.json`);
  const outageCsv = join(options.outputDirectory, `doreco-outage-candidates-${options.year}.csv`);

  await Promise.all([
    writeFile(rawJson, JSON.stringify({ metadata, posts }, null, 2) + "\n"),
    writeFile(rawCsv, csvString(posts, POST_CSV_HEADERS)),
    writeFile(outageJson, JSON.stringify({ metadata, candidates }, null, 2) + "\n"),
    writeFile(outageCsv, csvString(candidates, CANDIDATE_CSV_HEADERS)),
  ]);

  return { metadata, paths: { rawJson, rawCsv, outageJson, outageCsv } };
}

function postIdentity(post) {
  if (post.sourceUrl) return post.sourceUrl;
  const text = normalizeWhitespace(post.message).toLocaleLowerCase();
  return createHash("sha256").update(`${post.sourceTimestamp ?? ""}\n${text}`).digest("hex");
}

async function reprocessExistingFile(options) {
  const content = JSON.parse(await readFile(options.reprocess, "utf8"));
  const posts = Array.isArray(content) ? content : content.posts;
  if (!Array.isArray(posts)) {
    throw new Error("The reprocess file must contain either a posts array or a top-level array of posts.");
  }

  const normalized = posts.map((post) => ({ ...post, id: post.id ?? stablePostId(post) }));
  const result = await saveExports(normalized, options);
  console.log(`Reprocessed ${normalized.length} posts into ${result.metadata.outageCandidateCount} outage candidates.`);
  printExportPaths(result.paths);
}

function printExportPaths(paths) {
  console.log("\nFiles written:");
  for (const path of Object.values(paths)) console.log(`  ${path}`);
}

async function collect(options) {
  let chromium;

  try {
    ({ chromium } = await import("playwright"));
  } catch {
    throw new Error('Playwright is not installed. Run "npm install" inside the collector directory first.');
  }

  await mkdir(options.outputDirectory, { recursive: true });
  await mkdir(options.profileDirectory, { recursive: true });

  const contextOptions = {
    headless: false,
    viewport: { width: 1440, height: 1050 },
    locale: "en-PH",
    timezoneId: "Asia/Manila",
  };

  if (options.browser === "chrome") contextOptions.channel = "chrome";

  let context;
  try {
    context = await chromium.launchPersistentContext(options.profileDirectory, contextOptions);
  } catch (error) {
    const guidance = options.browser === "chrome"
      ? 'Google Chrome could not be started. Install Chrome or run "npx playwright install chromium" followed by "npm run collect -- --year 2026 --browser chromium".'
      : 'Playwright Chromium could not be started. Run "npx playwright install chromium" and try again.';
    throw new Error(`${guidance}\nOriginal error: ${error.message}`);
  }

  const page = context.pages()[0] ?? await context.newPage();
  const posts = options.resume ? await restoreExistingPosts(options) : [];
  const identities = new Set(posts.map(postIdentity));
  let stopRequested = false;

  const onInterrupt = () => {
    if (stopRequested) return;
    stopRequested = true;
    console.log("\nStopping after the current scroll and saving collected posts...");
  };

  process.on("SIGINT", onInterrupt);

  try {
    console.log(`Opening ${PAGE_URL}`);
    await page.goto(PAGE_URL, { waitUntil: "domcontentloaded", timeout: 60_000 });
    await ensureLoggedIn(page);

    console.log(`\nCollecting visible DORECO post captions for ${options.year}.`);
    console.log("Leave the browser open. Press Ctrl+C once to stop and save progress.\n");

    let idleScrolls = 0;
    let consecutiveOlderPosts = 0;

    for (let scroll = 1; scroll <= options.maxScrolls; scroll += 1) {
      if (stopRequested || posts.length >= options.maxPosts) break;
      if (await isFacebookLoginWall(page)) {
        console.log("Facebook is requesting sign-in again. Saving the collected data.");
        break;
      }

      await expandVisiblePosts(page);
      const visiblePosts = await readVisiblePosts(page);
      let newCount = 0;

      for (const item of visiblePosts) {
        const post = normalizePost(item);
        if (!post.message) continue;

        const year = inferPostYear(post);
        if (year != null && year < options.year) {
          consecutiveOlderPosts += 1;
          continue;
        }
        if (year != null && year > options.year) continue;

        const identity = postIdentity(post);
        if (identities.has(identity)) continue;

        identities.add(identity);
        consecutiveOlderPosts = 0;
        posts.push(post);
        newCount += 1;
      }

      idleScrolls = newCount === 0 ? idleScrolls + 1 : 0;

      if (scroll === 1 || newCount > 0 || scroll % 10 === 0) {
        console.log(`Scroll ${scroll}/${options.maxScrolls}: ${posts.length} DORECO post captions collected; ${newCount} new.`);
      }

      if (scroll % options.checkpointEvery === 0) {
        const checkpoint = await saveExports(posts, options);
        console.log(`Checkpoint saved: ${checkpoint.metadata.outageCandidateCount} outage-related post candidates.`);
      }

      if (consecutiveOlderPosts >= 8) {
        console.log(`Reached posts older than ${options.year}; stopping.`);
        break;
      }

      if (idleScrolls >= options.idleLimit) {
        console.log("No additional DORECO post captions were detected; stopping.");
        break;
      }

      await scrollFacebookFeed(page);
      await page.waitForTimeout(options.pauseMs + Math.floor(Math.random() * 700));
    }

    const result = await saveExports(posts, options);
    console.log(`\nFinished: ${posts.length} collected posts; ${result.metadata.outageCandidateCount} outage-related post candidates.`);
    console.log("Review candidate records before calculating interruption counts or actual downtime.");
    printExportPaths(result.paths);
  } finally {
    process.off("SIGINT", onInterrupt);
    await context.close();
  }
}

async function main() {
  const options = parseArguments(process.argv.slice(2));
  if (options.help) {
    printHelp();
    return;
  }

  if (options.reprocess) {
    await reprocessExistingFile(options);
    return;
  }

  await collect(options);
}

main().catch((error) => {
  console.error(`\nError: ${error.message}`);
  process.exitCode = 1;
});
