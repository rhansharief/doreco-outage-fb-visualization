# DORECO Facebook advisory collector

This project turns posts visible on DORECO's Facebook page into a dataset for a
power-interruption dashboard. It runs entirely on your Mac: you sign into
Facebook yourself, the browser session stays on your computer, and the collector
exports original post captions, source links, and reviewable outage candidates.
It does not inspect comments, replies, or images.

The initial target is **January 1 through December 31, 2026**, with timestamps
interpreted in the **Asia/Manila** time zone.

## Requirements

- macOS with Node.js 18 or newer.
- Google Chrome installed.
- A Facebook account that can view the public DORECO page.

Check your Node installation:

```bash
node --version
```

## Install and run

Unzip the download, open Terminal inside the extracted folder, and run:

```bash
npm install
npm run collect -- --year 2026
```

The collector opens DORECO's **Posts** tab in a separate Google Chrome window
and **always waits for you to confirm readiness**. If Facebook asks you to sign
in, complete the sign-in directly in that window. Once DORECO's page and posts
are visible, return to Terminal and press Enter. If Facebook is still asking you
to sign in or posts have not loaded, the collector keeps Chrome open and asks
you to try again.

Leave the Chrome window open while collection is running. The terminal reports
how many DORECO post captions have been found and writes a checkpoint every
20 scrolls. Captions are read directly from the Posts feed; an unavailable
author label or hidden permalink will not cause an otherwise useful post to be
discarded. Press `Ctrl+C` **once** if you want to
stop early and save the current results. Each normal run starts fresh so a
previous failed export cannot contaminate the new dataset; use `--resume` only
when continuing an export that you have already checked.

## Output files

The files are created in `output/`:

| File | Contents |
| --- | --- |
| `doreco-posts-2026.json` | Collected post captions, source links, and timestamps. |
| `doreco-posts-2026.csv` | The same post records in spreadsheet-friendly form. |
| `doreco-outage-candidates-2026.json` | Outage-related posts with extracted dates, times, barangays, municipalities, causes, and review flags. |
| `doreco-outage-candidates-2026.csv` | Outage candidates in spreadsheet-friendly form. |

Upload the two JSON files here after collection.

## Extracted outage fields

For each outage-related post, the collector attempts to identify:

- Original Facebook post URL and publication time.
- Advisory or incident date.
- Planned start time, planned end time, and reported duration.
- Mentioned city/municipality and barangays, including Bobon when present.
- Planned or unplanned interruption.
- Advisory, update, restoration, cancellation, or reschedule.
- Stated reason and normalized cause categories.
- The entity DORECO attributes the interruption to, when stated explicitly.
- Whether additional human review is required.

## Protecting the accuracy of the future dashboard

The outage export contains **post-level candidates**, not verified incidents.
Several Facebook posts can describe the same interruption: the original
advisory, an update, a cancellation, and a restoration notice. Those records
must be matched and reviewed before counting interruptions.

Similarly, a schedule of `8:00 AM–5:00 PM` represents nine **planned** hours; it
does not prove that customers actually lost power for all nine hours. Actual
downtime requires a confirmed start, restoration, or another reliable record.

NGCP or DORECO attribution is preserved as **DORECO-reported**, not independently
verified. Public advisories can also miss unannounced interruptions and may
describe affected areas only broadly.

These distinctions matter for questions such as:

- How often was Barangay Bobon mentioned in interruption advisories?
- How many planned interruption hours were announced for Bobon?
- How did Mati City's documented interruptions change from January to February?
- What share of advisories did DORECO attribute to NGCP?
- Which interruptions have confirmed restoration times?

## Useful options

```bash
# Collect more slowly.
npm run collect -- --year 2026 --pause-ms 3000

# Stop after 100 scrolls.
npm run collect -- --year 2026 --max-scrolls 100

# Resume an existing, already-reviewed export.
npm run collect -- --year 2026 --resume

# Save files somewhere else.
npm run collect -- --year 2026 --output ~/Desktop/doreco-data

# Rebuild the outage candidate exports after manually correcting raw post data.
npm run collect -- --year 2026 --reprocess output/doreco-posts-2026.json

# Run the parser tests without visiting Facebook.
npm test

# Show all available options.
npm run collect -- --help
```

If Google Chrome is unavailable, install Playwright's bundled Chromium once:

```bash
npx playwright install chromium
npm run collect -- --year 2026 --browser chromium
```

## Privacy and Facebook access

The collector uses an isolated browser profile at `.facebook-profile/`. This
profile may contain your Facebook session. **Do not upload, email, commit, or
share this folder.** It is already excluded in `.gitignore`.

The script does not ask for, inspect, save, or export your password. It does not
export browser cookies, intercept Facebook network requests, solve CAPTCHAs, or
bypass Facebook access controls. It reads only post content visible in your own
browser and uses ordinary scrolling. Follow Facebook's terms and stop if the
site asks for additional verification.

Facebook changes its interface regularly, so date or post selectors may require
adjustment after inspecting the first export. The included parser tests verify
the data-processing rules, but a live collection can be verified only after you
sign in on your own Mac.
