import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { FileEditActivitySource } from "../src/activity-source.ts";

describe("FileEditActivitySource", () => {
  const database = {
    "2026-03-07": {
      fileEdits: 12,
      hours: {
        "09": { fileEdits: 7 },
        "22": { fileEdits: 5 },
      },
    },
    "2026-03-08": { fileEdits: 3 },
  };

  it("projects day totals", async () => {
    const source = new FileEditActivitySource(() => database);
    assert.deepEqual(await source.byLocalDay(), {
      "2026-03-07": 12,
      "2026-03-08": 3,
    });
  });

  it("projects hour totals for a day", async () => {
    const source = new FileEditActivitySource(() => database);
    assert.deepEqual(await source.byLocalHour("2026-03-07"), {
      "09": 7,
      "22": 5,
    });
    assert.deepEqual(await source.byLocalHour("2026-03-08"), {});
  });

  it("reads the live database through the getter", async () => {
    let live: Record<string, unknown> = {};
    const source = new FileEditActivitySource(() => live as never);
    assert.deepEqual(await source.byLocalDay(), {});
    live = database;
    assert.deepEqual(await source.byLocalDay(), {
      "2026-03-07": 12,
      "2026-03-08": 3,
    });
  });
});
