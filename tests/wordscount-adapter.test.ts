import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  WordsCountActivitySource,
  type TextFileAdapter,
} from "../src/wordscount-adapter.ts";
import { localDateKey, localHourKey } from "../src/local-day.ts";

class FakeFileAdapter implements TextFileAdapter {
  private files: Map<string, string | null>;

  constructor(files: Record<string, string | null>) {
    this.files = new Map(Object.entries(files));
  }

  async exists(path: string): Promise<boolean> {
    return this.files.has(path);
  }

  async read(path: string): Promise<string> {
    const content = this.files.get(path);
    if (content === null || content === undefined) {
      throw new Error(`File not found: ${path}`);
    }
    return content;
  }
}

function database(json: unknown): string {
  return JSON.stringify(json);
}

function session(start: Date, wordCount: number) {
  return {
    schemaVersion: 1,
    session: "id",
    start: start.toISOString(),
    type: "count",
    metrics: { wordCount, duration: 0 },
  };
}

const PATH = "plugins/WordsCount.a.oss/database.json";

describe("WordsCountActivitySource.byLocalDay", () => {
  it("groups by the local day of session.start, ignoring bucket keys", async () => {
    // Both sessions sit in legacy UTC-keyed buckets: the bucket key is the
    // UTC date of the session, which differs from the local day in any
    // timezone offset from UTC.
    const lateEvening = new Date("2026-03-07T23:40:00Z");
    const morning = new Date("2026-03-07T09:00:00Z");

    const source = new WordsCountActivitySource({
      files: new FakeFileAdapter({
        [PATH]: database({
          "2026-03-07": [session(morning, 50)],
          "2026-03-08": [session(lateEvening, 120)],
        }),
      }),
      databasePath: PATH,
    });

    const expected: Record<string, number> = {};
    for (const date of [morning, lateEvening]) {
      const key = localDateKey(date);
      expected[key] = (expected[key] ?? 0) + (date === morning ? 50 : 120);
    }

    assert.deepEqual(await source.byLocalDay(), expected);
  });

  it("counts a midnight-crossing session in the day it started", async () => {
    // The bucket key is the flush day (next day); the session started
    // at 23:30 local on the previous day.
    const started = new Date(2026, 2, 7, 23, 30, 0, 0);
    const flushed = new Date(2026, 2, 8, 0, 5, 0, 0);

    const source = new WordsCountActivitySource({
      files: new FakeFileAdapter({
        [PATH]: database({
          [localDateKey(flushed)]: [session(started, 300)],
        }),
      }),
      databasePath: PATH,
    });

    assert.deepEqual(await source.byLocalDay(), {
      [localDateKey(started)]: 300,
    });
  });

  it("merges legacy and new buckets for the same local day", async () => {
    const start = new Date(2026, 2, 7, 8, 0, 0, 0);
    const localKey = localDateKey(start);
    const utcKey = start.toISOString().slice(0, 10);

    // The legacy bucket is keyed by UTC date, the new bucket by local day.
    // When the two coincide (UTC machine), both sessions share one bucket.
    const fixture: Record<string, unknown[]> = {};
    if (utcKey === localKey) {
      fixture[localKey] = [session(start, 100), session(start, 200)];
    } else {
      fixture[utcKey] = [session(start, 100)];
      fixture[localKey] = [session(start, 200)];
    }

    const source = new WordsCountActivitySource({
      files: new FakeFileAdapter({ [PATH]: database(fixture) }),
      databasePath: PATH,
    });

    assert.deepEqual(await source.byLocalDay(), { [localKey]: 300 });
  });

  it("skips sessions without a parseable start instead of trusting the bucket key", async () => {
    const start = new Date(2026, 2, 7, 12, 0, 0, 0);
    const key = localDateKey(start);
    // A session in an arbitrarily-keyed bucket still counts, grouped by its
    // own start — so put it on a different local day to observe it separately.
    const otherDay = new Date(2026, 2, 6, 12, 0, 0, 0);
    const otherKey = localDateKey(otherDay);

    const source = new WordsCountActivitySource({
      files: new FakeFileAdapter({
        [PATH]: database({
          [key]: [
            { metrics: { wordCount: 999 } }, // no start
            { start: "not-a-date", metrics: { wordCount: 999 } },
            { start: session(start, 40).start, metrics: { wordCount: -5 } },
            session(start, 40),
          ],
          "junk-key": [session(otherDay, 123)],
          "not-an-array": { metrics: { wordCount: 5 } },
        }),
      }),
      databasePath: PATH,
    });

    assert.deepEqual(await source.byLocalDay(), {
      [key]: 40,
      [otherKey]: 123,
    });
  });

  it("validates the upstream session schema fields that gate reading", async () => {
    const start = new Date(2026, 2, 7, 12, 0, 0, 0);
    const key = localDateKey(start);

    const source = new WordsCountActivitySource({
      files: new FakeFileAdapter({
        [PATH]: database({
          [key]: [
            { ...session(start, 10), type: "other" }, // non-count type
            { ...session(start, 10), schemaVersion: 2 },
            { ...session(start, 10), session: "" },
            { ...session(start, 10), session: undefined },
            session(start, 30),
          ],
        }),
      }),
      databasePath: PATH,
    });

    assert.deepEqual(await source.byLocalDay(), { [key]: 30 });
  });

  it("returns an empty record for missing, empty, and invalid files", async () => {
    const missing = new WordsCountActivitySource({
      files: new FakeFileAdapter({}),
      databasePath: PATH,
    });
    const empty = new WordsCountActivitySource({
      files: new FakeFileAdapter({ [PATH]: database({}) }),
      databasePath: PATH,
    });
    const invalid = new WordsCountActivitySource({
      files: new FakeFileAdapter({ [PATH]: "{not json" }),
      databasePath: PATH,
    });

    assert.deepEqual(await missing.byLocalDay(), {});
    assert.deepEqual(await empty.byLocalDay(), {});
    assert.deepEqual(await invalid.byLocalDay(), {});
  });
});

describe("WordsCountActivitySource.byLocalHour", () => {
  it("buckets sessions by their local hour on the requested day", async () => {
    const dayKey = "2026-03-07";
    const morning = new Date(2026, 2, 7, 9, 15, 0, 0);
    const evening = new Date(2026, 2, 7, 21, 45, 0, 0);

    const source = new WordsCountActivitySource({
      files: new FakeFileAdapter({
        [PATH]: database({
          [dayKey]: [
            session(morning, 10),
            session(morning, 20),
            session(evening, 5),
          ],
        }),
      }),
      databasePath: PATH,
    });

    assert.deepEqual(await source.byLocalHour(dayKey), {
      [localHourKey(morning)]: 30,
      [localHourKey(evening)]: 5,
    });
  });

  it("excludes sessions from other local days even when their bucket key matches", async () => {
    const dayKey = localDateKey(new Date(2026, 2, 7, 12, 0, 0, 0));
    const otherDay = new Date(2026, 2, 6, 12, 0, 0, 0);

    const source = new WordsCountActivitySource({
      files: new FakeFileAdapter({
        [PATH]: database({
          [dayKey]: [session(otherDay, 999)],
        }),
      }),
      databasePath: PATH,
    });

    assert.deepEqual(await source.byLocalHour(dayKey), {});
  });
});

describe("WordsCountActivitySource mtime cache", () => {
  it("reads the file once per unchanged mtime across projections", async () => {
    let reads = 0;
    let mtime = 100;
    const dayKey = "2026-03-07";
    const morning = new Date(2026, 2, 7, 9, 0, 0, 0);
    const files = {
      exists: async () => true,
      read: async () => {
        reads += 1;
        return database({ [dayKey]: [session(morning, 50)] });
      },
      stat: async () => ({ mtime }),
    };

    const source = new WordsCountActivitySource({
      files,
      databasePath: PATH,
    });

    assert.deepEqual(await source.byLocalDay(), {
      [localDateKey(morning)]: 50,
    });
    assert.deepEqual(await source.byLocalHour(dayKey), { "09": 50 });
    assert.equal(reads, 1);

    mtime = 200;
    assert.deepEqual(await source.byLocalHour(dayKey), { "09": 50 });
    assert.equal(reads, 2);
  });

  it("does not cache when the adapter cannot stat the file", async () => {
    let reads = 0;
    const files = {
      exists: async () => true,
      read: async () => {
        reads += 1;
        return database({});
      },
    };

    const source = new WordsCountActivitySource({
      files,
      databasePath: PATH,
    });
    await source.byLocalDay();
    await source.byLocalDay();
    assert.equal(reads, 2);
  });
});

describe("WordsCountActivitySource unavailable feedback", () => {
  it("notifies once when the database cannot be located or read", async () => {
    let notices = 0;
    const missing = new WordsCountActivitySource({
      files: new FakeFileAdapter({}),
      databasePath: PATH,
      onUnavailable: () => {
        notices += 1;
      },
    });
    const broken = new WordsCountActivitySource({
      files: new FakeFileAdapter({ [PATH]: "{not json" }),
      databasePath: PATH,
      onUnavailable: () => {
        notices += 1;
      },
    });

    await missing.byLocalDay();
    await missing.byLocalHour("2026-03-07");
    await missing.byLocalDay();
    assert.equal(notices, 1);

    await broken.byLocalDay();
    assert.equal(notices, 2);

    await broken.byLocalDay();
    assert.equal(notices, 2);
  });

  it("notifies again after a recovery and a new failure", async () => {
    let notices = 0;
    let file: string | null = null;
    const files = {
      exists: async () => file !== null,
      read: async () => {
        if (file === null) throw new Error("missing");
        return file;
      },
    };
    const source = new WordsCountActivitySource({
      files,
      databasePath: PATH,
      onUnavailable: () => {
        notices += 1;
      },
    });

    await source.byLocalDay();
    assert.equal(notices, 1);

    file = database({});
    assert.deepEqual(await source.byLocalDay(), {});

    file = "{not json";
    await source.byLocalDay();
    assert.equal(notices, 2);
  });
});
