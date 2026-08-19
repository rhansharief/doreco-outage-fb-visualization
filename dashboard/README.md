# DORECO Power Interruption Monitor

A client-side dashboard for exploring power-interruption advisories published on the Davao Oriental Electric Cooperative, Inc. (DORECO) Facebook page. The interface distinguishes Facebook posts from estimated interruptions and treats all cause and responsibility labels as source-reported attribution.

## Run locally

Requirements: Node.js 20.19+ or 22.12+.

```bash
npm install
npm run dev
```

Open the local URL shown by Vite. Run the tests and create a production build with:

```bash
npm test
npm run build
```

The static production output is written to `dist/`.

## Default JSON files

Place collector exports here:

```text
public/data/doreco-outage-candidates-2026.json
public/data/doreco-posts-2026.json
```

The outage-candidates file is required. The raw-posts file is optional and is used to fill missing captions, publication timestamps, and source links when candidate `sourcePostId` values match raw post `id` values.

The loader accepts either an array of records or collector-style objects with `candidates`, `posts`, `records`, or `data` arrays. Missing fields, scalar values in array fields, nulls, and incomplete records are normalized without inventing values.

## Uploading JSON

Choose **Replace data** in the dashboard. Select an outage-candidates JSON file and, optionally, a raw-posts JSON file. Parsing happens entirely in the browser. Files are not uploaded to a server and are not retained after the page reloads.

## Deploy to Vercel

Import the `dashboard` directory as a Vercel project, or run the Vercel CLI from this directory. Use:

- Framework preset: Vite
- Build command: `npm run build`
- Output directory: `dist`

No environment variables or server functions are required.

## Deploy to Cloudflare Pages

Create a Pages project connected to this repository and set the project root to `dashboard`:

- Build command: `npm run build`
- Build output directory: `dist`
- Node.js version: 20.19 or newer

The application is a static single-page dashboard and has no backend or persistence.

## Interpretation and limitations

- Facebook posts are not a complete operational outage database.
- An advisory, update, cancellation, and restoration can describe the same interruption.
- Estimated interruptions are grouped conservatively by advisory date, exact parsed locations, and scheduled times. Records without sufficient evidence remain separate, so interruption totals may still overcount.
- Announced hours are scheduled or reported durations, counted once per estimated interruption. They are not confirmed actual downtime.
- A restoration post does not establish an interruption start time.
- Municipality-wide advisories do not populate or confirm every barangay.
- Missing locations mean unknown, not unaffected.
- NGCP, DORECO, and other attribution labels reflect DORECO's published wording and are not independently verified findings of responsibility.
- Advisory dates and Facebook publication timestamps remain separate. Publication timestamps are displayed in `Asia/Manila`; calendar advisory dates are parsed without UTC conversion.
- The municipality-to-barangay explorer uses only records that name a single municipality. It does not infer relationships from multi-municipality advisories or add location-specific mappings.

Every source record can be opened in the detail panel to inspect its original caption, parsed fields, grouping basis, review flags, and related records.
