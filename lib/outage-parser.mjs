import { createHash } from "node:crypto";

export const DEFAULT_TIME_ZONE = "Asia/Manila";

const MONTHS = new Map([
  ["jan", 1], ["january", 1], ["enero", 1],
  ["feb", 2], ["february", 2], ["febrero", 2], ["pebrero", 2],
  ["mar", 3], ["march", 3], ["marso", 3],
  ["apr", 4], ["april", 4], ["abril", 4],
  ["may", 5], ["mayo", 5],
  ["jun", 6], ["june", 6], ["junio", 6], ["hunyo", 6],
  ["jul", 7], ["july", 7], ["julio", 7], ["hulyo", 7],
  ["aug", 8], ["august", 8], ["agosto", 8],
  ["sep", 9], ["sept", 9], ["september", 9], ["septiembre", 9], ["setyembre", 9], ["septyembre", 9],
  ["oct", 10], ["october", 10], ["octubre", 10], ["oktubre", 10],
  ["nov", 11], ["november", 11], ["noviembre", 11], ["nobyembre", 11],
  ["dec", 12], ["december", 12], ["diciembre", 12], ["disyembre", 12],
]);

const MONTH_NAME = "(?:Jan(?:uary)?|Enero|Feb(?:ruary|rero)?|Pebrero|Mar(?:ch|so)?|Apr(?:il)?|Abril|May(?:o)?|Jun(?:e|io)?|Hunyo|Jul(?:y|io)?|Hulyo|Aug(?:ust)?|Agosto|Sep(?:t(?:ember|iembre)?|tyembre)?|Setyembre|Oct(?:ober|ubre)?|Oktubre|Nov(?:ember|iembre)?|Nobyembre|Dec(?:ember)?|Diciembre|Disyembre)";

const CLOCK_TOKEN = "(?:[01]?\\d|2[0-3])(?::[0-5]\\d)?\\s*(?:a\\.?m\\.?|p\\.?m\\.?)|(?:[01]\\d|2[0-3])[0-5]\\d\\s*(?:h|hrs?)|(?:[01]?\\d|2[0-3]):[0-5]\\d";

const MUNICIPALITIES = [
  { name: "Mati City", expression: /\b(?:city\s+of\s+mati|mati\s+city|mati)\b/i },
  { name: "Baganga", expression: /\bbaganga\b/i },
  { name: "Banaybanay", expression: /\bbanaybanay\b/i },
  { name: "Boston", expression: /\b(?:boston|bostn)\b/i },
  { name: "Caraga", expression: /\bcaraga\b/i },
  { name: "Cateel", expression: /\bcateel\b/i },
  { name: "Governor Generoso", expression: /\b(?:governor\s+generoso|gov\.?\s+generoso)\b/i },
  { name: "Lupon", expression: /\blupon\b/i },
  { name: "Manay", expression: /\bmanay\b/i },
  { name: "San Isidro", expression: /\bsan\s+isidro\b/i },
  { name: "Tarragona", expression: /\btarragona\b/i },
];

const CAUSE_RULES = [
  {
    category: "NGCP_TRANSMISSION",
    expression: /\b(?:ngcp|national\s+grid|grid\s+disturbance|transmission\s+line|transmission\s+facility)\b/i,
  },
  {
    category: "WEATHER",
    expression: /\b(?:typhoon|storm|heavy\s+rain|heavy\s+rainfall|lightning|flood(?:ing)?|strong\s+winds?|inclement\s+weather)\b/i,
  },
  {
    category: "VEGETATION",
    expression: /\b(?:tree|trees|bamboo|vegetation|pruning|fallen\s+branch|tree\s+clearing)\b/i,
  },
  {
    category: "EQUIPMENT_OR_LINE_FAULT",
    expression: /\b(?:transformer|insulator|breaker|recloser|conductor|cut[ -]?out|equipment\s+failure|line\s+fault|broken\s+pole|tripp(?:ed|ing)|hotspot|hot\s+spot|loose\s+connection)\b/i,
  },
  {
    category: "SCHEDULED_MAINTENANCE",
    expression: /\b(?:preventive\s+maintenance|maintenance\s+activities|maintenance\s+activity|line\s+maintenance|system\s+maintenance|line\s+upgrading|line\s+upgrade|rehabilitation|improvement\s+works?)\b/i,
  },
  {
    category: "THIRD_PARTY",
    expression: /\b(?:vehicular\s+accident|vehicle\s+accident|road\s+widening|third[ -]party|dpwh|construction\s+activities)\b/i,
  },
  {
    category: "GENERATION_OR_SUPPLY",
    expression: /\b(?:generation\s+deficiency|generation\s+shortfall|insufficient\s+(?:power\s+)?supply|load\s+shedding|power\s+supply\s+shortage)\b/i,
  },
];

const OUTAGE_KEYWORDS = /\b(?:power\s+interruptions?|power\s+outages?|power\s+restoration|restoration\s+update|scheduled\s+interruption|unscheduled\s+interruption|emergency\s+interruption|brown\s*outs?|brow\s*outs?|black\s*outs?|no\s+power|(?:wala|walay)\s+(?:suga|kuryente)|power\s+has\s+been\s+restored|power\s+is\s+restored|restored\s+at|re-?energiz(?:ed|ation)|line\s+tripp(?:ed|ing)|ngcp|line\s+maintenance)\b/i;

function pad(value) {
  return String(value).padStart(2, "0");
}

export function normalizeWhitespace(value) {
  return String(value ?? "")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[\t ]+/g, " ").trim())
    .filter(Boolean)
    .join("\n")
    .trim();
}

export function normalizeSearchText(value) {
  return normalizeWhitespace(String(value ?? "").normalize("NFKC"));
}

function manilaParts(date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: DEFAULT_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  return Object.fromEntries(
    parts.filter(({ type }) => type !== "literal").map(({ type, value }) => [type, Number(value)]),
  );
}

function buildManilaDate(year, month, day, hours = 0, minutes = 0) {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return null;
  }

  const result = new Date(Date.UTC(year, month - 1, day, hours - 8, minutes));
  const actual = manilaParts(result);

  if (actual.year !== year || actual.month !== month || actual.day !== day) {
    return null;
  }

  return result;
}

export function manilaDateString(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const parts = manilaParts(date);
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`;
}

export function parseClock(value) {
  if (!value) return null;

  const normalized = String(value).toLowerCase().replace(/\./g, "").replace(/\s+/g, "").trim();
  const military = normalized.match(/^(\d{2})(\d{2})(?:h|hrs?)$/);

  if (military) {
    const hours = Number(military[1]);
    const minutes = Number(military[2]);
    return hours < 24 && minutes < 60 ? { hours, minutes } : null;
  }

  const match = normalized.match(/^(\d{1,2})(?::(\d{2}))?(am|pm)?$/);
  if (!match) return null;

  let hours = Number(match[1]);
  const minutes = Number(match[2] ?? 0);
  const meridiem = match[3];

  if (minutes > 59 || hours > 23 || (meridiem && (hours < 1 || hours > 12))) {
    return null;
  }

  if (meridiem === "am") hours %= 12;
  if (meridiem === "pm") hours = (hours % 12) + 12;

  return { hours, minutes };
}

function parseAbsoluteDate(value, referenceDate) {
  value = normalizeSearchText(value);
  const currentYear = manilaParts(referenceDate).year;

  const monthFirst = value.match(new RegExp(`\\b(${MONTH_NAME})\\.?\\s+(\\d{1,2})(?!\\d)(?:st|nd|rd|th)?(?:\\s*,?\\s*(\\d{4}))?`, "i"));
  const dayFirst = value.match(new RegExp(`\\b(\\d{1,2})(?!\\d)(?:st|nd|rd|th)?\\s+(${MONTH_NAME})\\.?(?:\\s*,?\\s*(\\d{4}))?`, "i"));

  if (monthFirst || dayFirst) {
    const monthName = (monthFirst ? monthFirst[1] : dayFirst[2]).toLowerCase();
    const month = MONTHS.get(monthName);
    const day = Number(monthFirst ? monthFirst[2] : dayFirst[1]);
    const year = Number((monthFirst ? monthFirst[3] : dayFirst[3]) ?? currentYear);
    const time = value.match(/\b(\d{1,2}(?::\d{2})?\s*(?:a\.?m\.?|p\.?m\.?))\b/i);
    const clock = parseClock(time?.[1]);
    return buildManilaDate(year, month, day, clock?.hours ?? 0, clock?.minutes ?? 0);
  }

  const iso = value.match(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/);
  if (iso) return buildManilaDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));

  const numeric = value.match(/\b(\d{1,2})\/(\d{1,2})\/(20\d{2})\b/);
  if (numeric) {
    let month = Number(numeric[1]);
    let day = Number(numeric[2]);
    if (month > 12 && day <= 12) [month, day] = [day, month];
    return buildManilaDate(Number(numeric[3]), month, day);
  }

  return null;
}

export function parseFacebookTimestamp(value, referenceDate = new Date()) {
  const raw = normalizeSearchText(value).replace(/\n/g, " ");
  if (!raw) return null;

  const absolute = parseAbsoluteDate(raw, referenceDate);
  if (absolute) return absolute.toISOString();

  if (/\b(?:just\s+now|a\s+moment\s+ago)\b/i.test(raw)) {
    return referenceDate.toISOString();
  }

  const yesterday = raw.match(/\byesterday(?:\s+at\s+(\d{1,2}(?::\d{2})?\s*(?:a\.?m\.?|p\.?m\.?)))?/i);
  if (yesterday) {
    const previousDay = new Date(referenceDate.getTime() - 24 * 60 * 60 * 1000);
    const parts = manilaParts(previousDay);
    const clock = parseClock(yesterday[1]);
    return buildManilaDate(parts.year, parts.month, parts.day, clock?.hours ?? 0, clock?.minutes ?? 0)?.toISOString() ?? null;
  }

  const relative = raw.match(/\b(\d+)\s*(minutes?|mins?|m|hours?|hrs?|h|days?|d|weeks?|w)\b/i);
  if (!relative) return null;

  const amount = Number(relative[1]);
  const unit = relative[2].toLowerCase();
  const multiplier = unit.startsWith("w")
    ? 7 * 24 * 60 * 60 * 1000
    : unit.startsWith("d")
      ? 24 * 60 * 60 * 1000
      : unit.startsWith("h")
        ? 60 * 60 * 1000
        : 60 * 1000;

  return new Date(referenceDate.getTime() - amount * multiplier).toISOString();
}

export function extractAdvisoryDate(text, referenceDate = new Date()) {
  const normalized = normalizeSearchText(text);
  const labeledLine = normalized
    .split("\n")
    .find((line) => /^\s*(?:date|schedule|scheduled\s+date)\s*[:\-]/i.test(line));

  const parsed = parseAbsoluteDate(labeledLine ?? normalized, referenceDate);
  return parsed ? manilaDateString(parsed) : null;
}

export function extractTimeRange(text) {
  const expression = new RegExp(`\\b(${CLOCK_TOKEN})\\s*(?:-|–|—|to|until|through)\\s*(${CLOCK_TOKEN})\\b`, "i");
  const match = normalizeSearchText(text).match(expression);
  if (!match) return null;

  const start = parseClock(match[1]);
  const end = parseClock(match[2]);
  if (!start || !end) return null;

  const startMinutes = start.hours * 60 + start.minutes;
  let endMinutes = end.hours * 60 + end.minutes;
  if (endMinutes < startMinutes) endMinutes += 24 * 60;

  return {
    start: `${pad(start.hours)}:${pad(start.minutes)}`,
    end: `${pad(end.hours)}:${pad(end.minutes)}`,
    durationHours: Math.round(((endMinutes - startMinutes) / 60) * 100) / 100,
    sourceText: normalizeWhitespace(match[0]),
  };
}

function titleCase(value) {
  return value
    .toLowerCase()
    .split(/\s+/)
    .map((word) => word ? word[0].toUpperCase() + word.slice(1) : word)
    .join(" ");
}

function uniqueStrings(values) {
  const seen = new Set();
  return values.filter((value) => {
    const key = value.toLocaleLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function extractLocations(text) {
  const source = normalizeSearchText(text);
  const municipalities = MUNICIPALITIES
    .filter(({ expression }) => expression.test(source))
    .map(({ name }) => name);

  const barangays = [];
  const matches = source.matchAll(/\b(?:brgys?\.?|barangays?)\s*[:\-]?\s*([^\n;]+)/gi);

  for (const match of matches) {
    const portion = match[1]
      .replace(/\b(?:affected\s+areas?|scheduled|due\s+to|because\s+of|under|within|including|from|until|portion\s+of)\b.*$/i, "")
      .replace(/\b(?:mati\s+city|city\s+of\s+mati|municipality\s+of\s+\w+|davao\s+oriental)\b.*$/i, "")
      .replace(/\s+\b(?:baganga|banaybanay|boston|bostn|caraga|cateel|governor\s+generoso|lupon|manay|san\s+isidro|tarragona)\b.*$/i, "")
      .replace(/\([^)]*\)/g, "");

    for (const item of portion.split(/\s*(?:,|\/|&|\band\b)\s*/i)) {
      const candidate = item
        .replace(/^\s*(?:brgys?\.?|barangays?)\s*/i, "")
        .replace(/\s*[-:]\s*$/, "")
        .replace(/[.!]+$/, "")
        .trim();

      if (!candidate || candidate.length > 50 || /^\d/.test(candidate)) continue;
      if (MUNICIPALITIES.some(({ expression }) => expression.test(candidate))) continue;
      barangays.push(titleCase(candidate));
    }
  }

  if (/\bbobon\b/i.test(source)) barangays.push("Bobon");

  return {
    municipalities: uniqueStrings(municipalities),
    barangays: uniqueStrings(barangays),
  };
}

export function classifyPost(text) {
  const source = normalizeSearchText(text);
  const related = OUTAGE_KEYWORDS.test(source);

  let postType = "OTHER";
  if (/\b(?:cancelled|canceled|postponed|rescheduled)\b/i.test(source)) {
    postType = "CANCELLATION_OR_RESCHEDULE";
  } else if (/\b(?:power\s+(?:has\s+been\s+)?restored|power\s+is\s+restored|power\s+supply\s+(?:has\s+been\s+)?restored|fully\s+restored|restored\s+at|re-?energized)\b/i.test(source)) {
    postType = "RESTORATION";
  } else if (/\b(?:update|ongoing\s+restoration|restoration\s+ongoing)\b/i.test(source)) {
    postType = "UPDATE";
  } else if (related) {
    postType = "ADVISORY";
  }

  let interruptionType = "UNKNOWN";
  if (/\b(?:unscheduled|unplanned|emergency|unexpected|tripp(?:ed|ing)|fault|brownout|blackout)\b/i.test(source)) {
    interruptionType = "UNPLANNED";
  } else if (/\b(?:scheduled|planned|preventive\s+maintenance|maintenance\s+activit(?:y|ies))\b/i.test(source)) {
    interruptionType = "PLANNED";
  }

  const causeCategories = CAUSE_RULES
    .filter(({ expression }) => expression.test(source))
    .map(({ category }) => category);

  let attributedEntity = "UNKNOWN";
  if (/\b(?:ngcp|national\s+grid\s+corporation)\b/i.test(source)) {
    attributedEntity = "NGCP";
  } else if (/\b(?:dpwh|third[ -]party|vehicular\s+accident|vehicle\s+accident)\b/i.test(source)) {
    attributedEntity = "THIRD_PARTY";
  } else if (/\b(?:doreco(?:'s)?\s+(?:maintenance|crew|line|distribution)|our\s+(?:maintenance\s+)?crew)\b/i.test(source)) {
    attributedEntity = "DORECO";
  }

  const lines = source.split("\n");
  const causeIndex = lines.findIndex((line) => /\b(?:cause|reason|purpose|rason)\s*[:\-]|\bdue\s+to\b/i.test(line));
  let causeLine = causeIndex >= 0 ? lines[causeIndex] : null;

  if (causeLine && /^\s*(?:cause|reason|purpose|rason)\s*[:\-]+\s*$/i.test(causeLine) && lines[causeIndex + 1]) {
    causeLine = `${causeLine} ${lines[causeIndex + 1]}`;
  }

  return {
    isOutageRelated: related,
    postType,
    interruptionType,
    causeCategories: causeCategories.length ? causeCategories : ["UNKNOWN"],
    attributedEntity,
    statedCause: causeLine ? normalizeWhitespace(causeLine) : null,
  };
}

export function stablePostId(post) {
  const value = `${post.sourceUrl ?? ""}\n${post.sourceTimestamp ?? ""}\n${normalizeWhitespace(post.message)}`;
  return createHash("sha256").update(value).digest("hex").slice(0, 20);
}

export function createOutageCandidate(post, referenceDate = new Date()) {
  const evidence = normalizeWhitespace(post.message);
  const classification = classifyPost(evidence);
  if (!classification.isOutageRelated) return null;

  const published = post.publishedAt ? new Date(post.publishedAt) : referenceDate;
  const advisoryDate = extractAdvisoryDate(evidence, Number.isNaN(published.getTime()) ? referenceDate : published);
  const timeRange = extractTimeRange(evidence);
  const { municipalities, barangays } = extractLocations(evidence);
  const reviewFlags = [];

  if (!post.publishedAt) reviewFlags.push("PUBLICATION_TIME_UNCONFIRMED");
  if (!advisoryDate) reviewFlags.push("ADVISORY_DATE_MISSING");
  if (!timeRange) reviewFlags.push("DURATION_UNCONFIRMED");
  if (!municipalities.length && !barangays.length) reviewFlags.push("AFFECTED_AREAS_MISSING");
  if (classification.postType !== "ADVISORY") reviewFlags.push("MAY_DUPLICATE_EXISTING_INCIDENT");
  return {
    sourcePostId: post.id ?? stablePostId(post),
    sourceUrl: post.sourceUrl ?? null,
    publishedAt: post.publishedAt ?? null,
    sourceTimestamp: post.sourceTimestamp ?? null,
    advisoryDate,
    plannedStartTime: timeRange?.start ?? null,
    plannedEndTime: timeRange?.end ?? null,
    reportedDurationHours: timeRange?.durationHours ?? null,
    postType: classification.postType,
    interruptionType: classification.interruptionType,
    municipalities,
    barangays,
    statedCause: classification.statedCause,
    causeCategories: classification.causeCategories,
    attributedEntity: classification.attributedEntity,
    verificationStatus: "SOURCE_REPORTED_UNVERIFIED",
    reviewStatus: "NEEDS_REVIEW",
    reviewFlags,
    sourceMessage: normalizeWhitespace(post.message),
  };
}

export function canonicalFacebookUrl(value) {
  if (!value) return null;

  try {
    const url = new URL(value, "https://www.facebook.com");
    if (!/(^|\.)facebook\.com$/i.test(url.hostname)) return null;
    url.hash = "";

    if (url.pathname.endsWith("story.php") || url.pathname.endsWith("permalink.php")) {
      const keep = new URLSearchParams();
      for (const key of ["story_fbid", "id", "fbid"]) {
        const item = url.searchParams.get(key);
        if (item) keep.set(key, item);
      }
      url.search = keep.toString();
    } else {
      url.search = "";
    }

    return url.toString();
  } catch {
    return null;
  }
}

export function csvString(rows, headers) {
  const escape = (value) => {
    const plain = value == null
      ? ""
      : Array.isArray(value)
        ? value.join(" | ")
        : typeof value === "object"
          ? JSON.stringify(value)
          : String(value);

    return /[",\r\n]/.test(plain) ? `"${plain.replace(/"/g, '""')}"` : plain;
  };

  return [headers.join(","), ...rows.map((row) => headers.map((header) => escape(row[header])).join(","))].join("\n") + "\n";
}
