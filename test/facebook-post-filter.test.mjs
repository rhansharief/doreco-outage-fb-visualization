import assert from "node:assert/strict";
import test from "node:test";

import { deduplicatePostCaptions } from "../lib/facebook-post-caption.mjs";

test("deduplicates post captions by text when Facebook omits source links", () => {
  const items = [
    { sourceUrl: null, message: "POWER INTERRUPTION\nBarangay Bobon" },
    { sourceUrl: null, message: "POWER INTERRUPTION\nBarangay Bobon" },
  ];

  assert.equal(deduplicatePostCaptions(items).length, 1);
});
