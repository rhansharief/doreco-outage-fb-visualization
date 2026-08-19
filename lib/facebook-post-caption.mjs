import { canonicalFacebookUrl, normalizeSearchText, normalizeWhitespace } from "./outage-parser.mjs";

const CAPTION_CONTROL = /^(?:see more|see translation|see original|public|follow|following|[·•])$/i;

export function cleanPostCaption(value) {
  return normalizeWhitespace(
    String(value ?? "")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line && !CAPTION_CONTROL.test(normalizeSearchText(line)))
      .join("\n"),
  );
}

export function isUsablePostCaption(item) {
  const message = cleanPostCaption(item?.message);
  return message.length >= 12 && /\p{L}/u.test(message);
}

export function deduplicatePostCaptions(items) {
  const posts = new Map();

  for (const item of items ?? []) {
    if (!isUsablePostCaption(item)) continue;

    const message = cleanPostCaption(item.message);
    const sourceUrl = canonicalFacebookUrl(item.sourceUrl);
    const key = sourceUrl ?? normalizeSearchText(message);
    const previous = posts.get(key);

    if (!previous || message.length > previous.message.length) {
      posts.set(key, { ...item, sourceUrl, message });
    }
  }

  return [...posts.values()];
}
