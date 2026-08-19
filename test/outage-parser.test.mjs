import assert from "node:assert/strict";
import test from "node:test";

import {
  canonicalFacebookUrl,
  classifyPost,
  createOutageCandidate,
  csvString,
  extractAdvisoryDate,
  extractLocations,
  extractTimeRange,
  manilaDateString,
  normalizeSearchText,
  parseClock,
  parseFacebookTimestamp,
} from "../lib/outage-parser.mjs";

const REFERENCE_DATE = new Date("2026-08-19T04:00:00.000Z");

test("parses Facebook absolute timestamps in Philippine time", () => {
  assert.equal(parseFacebookTimestamp("August 19 at 9:30 AM", REFERENCE_DATE), "2026-08-19T01:30:00.000Z");
  assert.equal(parseFacebookTimestamp("19 August 2026 at 5:00 PM", REFERENCE_DATE), "2026-08-19T09:00:00.000Z");
});

test("parses Facebook relative and yesterday timestamps", () => {
  assert.equal(parseFacebookTimestamp("3h", REFERENCE_DATE), "2026-08-19T01:00:00.000Z");
  assert.equal(parseFacebookTimestamp("Yesterday at 8:15 PM", REFERENCE_DATE), "2026-08-18T12:15:00.000Z");
});

test("parses twelve-hour and military time", () => {
  assert.deepEqual(parseClock("12:00 AM"), { hours: 0, minutes: 0 });
  assert.deepEqual(parseClock("12:30 PM"), { hours: 12, minutes: 30 });
  assert.deepEqual(parseClock("1730H"), { hours: 17, minutes: 30 });
});

test("extracts interruption durations from advisory time ranges", () => {
  assert.deepEqual(extractTimeRange("TIME: 8:00 AM - 5:30 PM"), {
    start: "08:00",
    end: "17:30",
    durationHours: 9.5,
    sourceText: "8:00 AM - 5:30 PM",
  });

  assert.equal(extractTimeRange("2300H to 0100H")?.durationHours, 2);
});

test("extracts an explicitly labeled outage date", () => {
  assert.equal(extractAdvisoryDate("ADVISORY\nDATE: February 14, 2026\nTIME: 8 AM to 4 PM", REFERENCE_DATE), "2026-02-14");
  assert.equal(manilaDateString("2026-02-13T16:00:00.000Z"), "2026-02-14");
});

test("recognizes Filipino and Cebuano month names", () => {
  assert.equal(extractAdvisoryDate("𝗗𝗔𝗧𝗘 & 𝗧𝗜𝗠𝗘:\nAGOSTO 1, 2026 (SABADO)", REFERENCE_DATE), "2026-08-01");
  assert.equal(extractAdvisoryDate("PEBRERO 14, 2026", REFERENCE_DATE), "2026-02-14");
});

test("extracts Bobon and multiple labeled barangays", () => {
  assert.deepEqual(extractLocations("Affected: Brgys. Bobon, Dahican and Matiao, Mati City"), {
    municipalities: ["Mati City"],
    barangays: ["Bobon", "Dahican", "Matiao"],
  });
});

test("keeps NGCP attribution as a source-reported claim", () => {
  const result = classifyPost("UNSCHEDULED POWER INTERRUPTION due to NGCP transmission line tripping.");
  assert.equal(result.isOutageRelated, true);
  assert.equal(result.interruptionType, "UNPLANNED");
  assert.equal(result.attributedEntity, "NGCP");
  assert.ok(result.causeCategories.includes("NGCP_TRANSMISSION"));
});

test("recognizes DORECO's mathematical-bold advisory headings", () => {
  const heading = "𝐍𝐆𝐂𝐏 𝐒𝐂𝐇𝐄𝐃𝐔𝐋𝐄𝐃 𝐏𝐎𝐖𝐄𝐑 𝐈𝐍𝐓𝐄𝐑𝐑𝐔𝐏𝐓𝐈𝐎𝐍";
  const result = classifyPost(heading);
  assert.equal(normalizeSearchText(heading), "NGCP SCHEDULED POWER INTERRUPTION");
  assert.equal(result.isOutageRelated, true);
  assert.equal(result.interruptionType, "PLANNED");
  assert.equal(result.attributedEntity, "NGCP");
});

test("parses the real DORECO advisory format from the failed collection", () => {
  const message = [
    "𝐍𝐆𝐂𝐏 𝐒𝐂𝐇𝐄𝐃𝐔𝐋𝐄𝐃 𝐏𝐎𝐖𝐄𝐑 𝐈𝐍𝐓𝐄𝐑𝐑𝐔𝐏𝐓𝐈𝐎𝐍 𝐎𝐅 𝐁𝐈𝐒𝐋𝐈𝐆-𝐂𝐀𝐓𝐄𝐄𝐋-𝐁𝐀𝐆𝐀𝐍𝐆𝐀 𝟔𝟗𝐤𝐕 𝐋𝐈𝐍𝐄",
    "𝗗𝗔𝗧𝗘 & 𝗧𝗜𝗠𝗘:",
    "AGOSTO 1, 2026 (SABADO)",
    "6:00 AM - 6:00 PM (12 ORAS)",
    "𝗔𝗣𝗘𝗞𝗧𝗔𝗗𝗢 𝗡𝗔 𝗔𝗥𝗘𝗔::",
    "MUNICIPALITIES OF BOSTN, CATEEL, BAGANGA, CARAGA GOING TO BRGY. ZARAGOSA MANAY, DAVAO ORIENTAL",
    "𝗥𝗔𝗦𝗢𝗡:",
    "Tinuig nga Preventive Maintenance sa Bislig–Baganga 69kV Line.",
  ].join("\n");

  const result = createOutageCandidate({
    id: "real-doreco-advisory",
    sourceUrl: "https://www.facebook.com/DORECO/posts/example",
    publishedAt: "2026-07-27T05:20:00.000Z",
    message,
  }, REFERENCE_DATE);

  assert.equal(result.advisoryDate, "2026-08-01");
  assert.equal(result.reportedDurationHours, 12);
  assert.equal(result.attributedEntity, "NGCP");
  assert.deepEqual(result.municipalities, ["Baganga", "Boston", "Caraga", "Cateel", "Manay"]);
  assert.deepEqual(result.barangays, ["Zaragosa"]);
  assert.match(result.statedCause, /RASON: Tinuig nga Preventive Maintenance/);
});

test("recognizes short restoration updates", () => {
  const result = classifyPost("Restored at 12:19 AM\nAugust 2, 2026");
  assert.equal(result.isOutageRelated, true);
  assert.equal(result.postType, "RESTORATION");
});

test("marks restoration notices for duplicate-incident review", () => {
  const result = createOutageCandidate({
    id: "example-restoration",
    sourceUrl: "https://www.facebook.com/DORECO/posts/example",
    sourceTimestamp: "February 14 at 6:00 PM",
    publishedAt: "2026-02-14T10:00:00.000Z",
    message: "POWER HAS BEEN RESTORED in Brgy. Bobon, Mati City.",
    images: [],
  }, REFERENCE_DATE);

  assert.equal(result.postType, "RESTORATION");
  assert.ok(result.reviewFlags.includes("MAY_DUPLICATE_EXISTING_INCIDENT"));
  assert.equal(result.verificationStatus, "SOURCE_REPORTED_UNVERIFIED");
});

test("extracts a complete, reviewable scheduled advisory", () => {
  const result = createOutageCandidate({
    id: "example-advisory",
    sourceUrl: "https://www.facebook.com/DORECO/posts/example",
    sourceTimestamp: "February 12, 2026",
    publishedAt: "2026-02-12T00:00:00.000Z",
    message: "SCHEDULED POWER INTERRUPTION\nDATE: February 14, 2026\nTIME: 8:00 AM - 5:00 PM\nAFFECTED: Brgy. Bobon, Mati City\nREASON: NGCP transmission line maintenance",
    images: [],
  }, REFERENCE_DATE);

  assert.equal(result.advisoryDate, "2026-02-14");
  assert.equal(result.reportedDurationHours, 9);
  assert.deepEqual(result.barangays, ["Bobon"]);
  assert.deepEqual(result.municipalities, ["Mati City"]);
  assert.equal(result.attributedEntity, "NGCP");
  assert.equal(result.reviewStatus, "NEEDS_REVIEW");
});

test("removes Facebook tracking parameters while retaining story identifiers", () => {
  assert.equal(canonicalFacebookUrl("https://www.facebook.com/DORECO/posts/123?mibextid=abc"), "https://www.facebook.com/DORECO/posts/123");
  assert.equal(canonicalFacebookUrl("https://www.facebook.com/story.php?story_fbid=123&id=456&mibextid=abc"), "https://www.facebook.com/story.php?story_fbid=123&id=456");
});

test("escapes commas, quotes, line breaks, and array values in CSV", () => {
  const result = csvString([{ note: 'a, "quoted"\nline', areas: ["Bobon", "Dahican"] }], ["note", "areas"]);
  assert.equal(result, 'note,areas\n"a, ""quoted""\nline",Bobon | Dahican\n');
});
