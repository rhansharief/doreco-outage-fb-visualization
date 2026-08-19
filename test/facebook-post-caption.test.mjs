import assert from "node:assert/strict";
import test from "node:test";

import {
  cleanPostCaption,
  deduplicatePostCaptions,
  isUsablePostCaption,
} from "../lib/facebook-post-caption.mjs";

test("accepts a DORECO post caption without inspecting an author", () => {
  const item = {
    message: "𝐍𝐆𝐂𝐏 𝐒𝐂𝐇𝐄𝐃𝐔𝐋𝐄𝐃 𝐏𝐎𝐖𝐄𝐑 𝐈𝐍𝐓𝐄𝐑𝐑𝐔𝐏𝐓𝐈𝐎𝐍\nAGOSTO 1, 2026",
  };

  assert.equal(isUsablePostCaption(item), true);
});

test("retains a useful post even when Facebook hides its permalink", () => {
  const items = [{
    sourceUrl: null,
    timestampCandidates: [],
    message: "Restored at 12:19 AM\nAugust 2, 2026",
  }];

  assert.deepEqual(deduplicatePostCaptions(items), items);
});

test("removes interface controls without changing caption content", () => {
  const caption = "SCHEDULED POWER INTERRUPTION\nDATE: AGOSTO 1, 2026\nSee more\nSee translation";
  assert.equal(cleanPostCaption(caption), "SCHEDULED POWER INTERRUPTION\nDATE: AGOSTO 1, 2026");
});

test("keeps the most complete caption when Facebook renders a post twice", () => {
  const items = [
    { sourceUrl: "https://www.facebook.com/DORECO/posts/123?ref=share", message: "Scheduled interruption" },
    { sourceUrl: "https://www.facebook.com/DORECO/posts/123", message: "Scheduled interruption\nBarangay Bobon, Mati City" },
  ];

  const results = deduplicatePostCaptions(items);
  assert.equal(results.length, 1);
  assert.match(results[0].message, /Barangay Bobon/);
});

test("ignores short Facebook interface labels", () => {
  assert.equal(isUsablePostCaption({ message: "See more" }), false);
  assert.equal(isUsablePostCaption({ message: "Following" }), false);
});
