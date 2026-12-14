import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  localDateKey,
  localHourKey,
  parseActivityDayKey,
} from "../src/local-day.ts";

describe("localDateKey", () => {
  it("formats a local calendar day", () => {
    assert.equal(localDateKey(new Date(2026, 2, 7, 23, 40)), "2026-03-07");
  });

  it("pads month and day", () => {
    assert.equal(localDateKey(new Date(2026, 0, 5)), "2026-01-05");
  });
});

describe("localHourKey", () => {
  it("pads the hour", () => {
    assert.equal(localHourKey(new Date(2026, 2, 7, 9, 15)), "09");
  });
});

describe("parseActivityDayKey", () => {
  it("parses a valid day key", () => {
    assert.deepEqual(parseActivityDayKey("2026-03-07"), {
      year: 2026,
      month: 3,
      day: 7,
    });
  });

  it("rejects malformed keys", () => {
    assert.equal(parseActivityDayKey("2026-3-7"), null);
    assert.equal(parseActivityDayKey("not-a-day"), null);
    assert.equal(parseActivityDayKey("2026-03"), null);
  });

  it("rejects impossible calendar dates", () => {
    assert.equal(parseActivityDayKey("2026-02-30"), null);
    assert.equal(parseActivityDayKey("2026-13-01"), null);
  });
});
