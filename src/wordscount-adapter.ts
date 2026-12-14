import { localDateKey, localHourKey } from "./local-day.ts";
import type { ActivitySource } from "./activity-source.ts";

export interface TextFileAdapter {
  exists(path: string): Promise<boolean>;
  read(path: string): Promise<string>;
  /** Optional: enables an mtime-keyed cache of parsed sessions. */
  stat?(path: string): Promise<{ mtime: number } | null>;
}

export interface WordsCountAdapterDeps {
  files: TextFileAdapter;
  databasePath: string;
  onUnavailable?: () => void;
}

/**
 * A session validated against the fields that gate our reading, with its
 * start timestamp parsed once. WordsCount's database top-level keys are a
 * storage index, not the source of truth for grouping (Heatmap ADR-0001,
 * WordsCount ADR-0001). `metrics.duration` is part of the upstream schema
 * but is not consumed, so it is deliberately not gated here.
 */
interface NormalizedSession {
  start: Date;
  wordCount: number;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNonNegative(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function addKeyed(result: Record<string, number>, key: string, value: number) {
  result[key] = (result[key] ?? 0) + value;
}

function normalizeSessions(parsed: unknown): NormalizedSession[] {
  if (!isPlainObject(parsed)) return [];

  const sessions: NormalizedSession[] = [];
  for (const bucket of Object.values(parsed)) {
    if (!Array.isArray(bucket)) continue;

    for (const session of bucket) {
      if (!isPlainObject(session)) continue;

      const { schemaVersion, session: id, start, type, metrics } = session;
      if (schemaVersion !== 1) continue;
      if (typeof id !== "string" || id.length === 0) continue;
      if (type !== "count") continue;
      if (typeof start !== "string") continue;

      const startDate = new Date(start);
      if (Number.isNaN(startDate.getTime())) continue;

      const wordCount = isPlainObject(metrics) ? metrics.wordCount : undefined;
      if (!isFiniteNonNegative(wordCount)) continue;

      sessions.push({ start: startDate, wordCount });
    }
  }

  return sessions;
}

export class WordsCountActivitySource implements ActivitySource {
  private readonly files: TextFileAdapter;
  private readonly databasePath: string;
  private readonly onUnavailable?: () => void;
  private unavailableNotified = false;
  private cached: { mtime: number; sessions: NormalizedSession[] } | null =
    null;

  constructor(deps: WordsCountAdapterDeps) {
    this.files = deps.files;
    this.databasePath = deps.databasePath;
    this.onUnavailable = deps.onUnavailable;
  }

  async byLocalDay(): Promise<Record<string, number>> {
    const result: Record<string, number> = {};
    for (const session of await this.loadSessions()) {
      addKeyed(result, localDateKey(session.start), session.wordCount);
    }
    return result;
  }

  async byLocalHour(dayKey: string): Promise<Record<string, number>> {
    const result: Record<string, number> = {};
    for (const session of await this.loadSessions()) {
      if (localDateKey(session.start) !== dayKey) continue;
      addKeyed(result, localHourKey(session.start), session.wordCount);
    }
    return result;
  }

  private async loadSessions(): Promise<NormalizedSession[]> {
    try {
      if (!(await this.files.exists(this.databasePath))) {
        this.cached = null;
        this.notifyUnavailable();
        return [];
      }

      const mtime = this.files.stat
        ? ((await this.files.stat(this.databasePath))?.mtime ?? null)
        : null;
      if (mtime !== null && this.cached?.mtime === mtime) {
        this.unavailableNotified = false;
        return this.cached.sessions;
      }

      const sessions = normalizeSessions(
        JSON.parse(await this.files.read(this.databasePath)) as unknown
      );
      this.unavailableNotified = false;
      if (mtime !== null) {
        this.cached = { mtime, sessions };
      }
      return sessions;
    } catch (error) {
      console.error("Failed to load WordsCount database:", error);
      this.cached = null;
      this.notifyUnavailable();
      return [];
    }
  }

  private notifyUnavailable() {
    if (this.unavailableNotified) return;
    this.unavailableNotified = true;
    this.onUnavailable?.();
  }
}
