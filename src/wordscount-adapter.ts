import { localDateKey, localHourKey } from "./local-day.ts";
import type { ActivitySource } from "./activity-source.ts";

export interface TextFileAdapter {
  exists(path: string): Promise<boolean>;
  read(path: string): Promise<string>;
}

/**
 * The subset of WordsCount's SessionData this plugin consumes. WordsCount's
 * database top-level keys are a storage index, not the source of truth for
 * grouping (Heatmap ADR-0001, WordsCount ADR-0001).
 */
export interface WordsCountSessionLike {
  start: string;
  metrics: {
    wordCount: number;
  };
}

export interface WordsCountAdapterDeps {
  files: TextFileAdapter;
  databasePath: string;
  onUnavailable?: () => void;
}

function isFiniteNonNegative(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function normalizeSessions(parsed: unknown): WordsCountSessionLike[] {
  if (typeof parsed !== "object" || parsed === null) return [];

  const sessions: WordsCountSessionLike[] = [];
  for (const bucket of Object.values(parsed as Record<string, unknown>)) {
    if (!Array.isArray(bucket)) continue;

    for (const session of bucket) {
      if (typeof session !== "object" || session === null) continue;

      const raw = session as { start?: unknown; metrics?: unknown };
      const start = typeof raw.start === "string" ? raw.start : null;
      if (!start || Number.isNaN(new Date(start).getTime())) continue;

      const wordCount = (raw.metrics as { wordCount?: unknown } | undefined)
        ?.wordCount;
      if (!isFiniteNonNegative(wordCount)) continue;

      sessions.push({ start, metrics: { wordCount } });
    }
  }

  return sessions;
}

export class WordsCountActivitySource implements ActivitySource {
  private readonly files: TextFileAdapter;
  private readonly databasePath: string;
  private readonly onUnavailable?: () => void;
  private unavailableNotified = false;

  constructor(deps: WordsCountAdapterDeps) {
    this.files = deps.files;
    this.databasePath = deps.databasePath;
    this.onUnavailable = deps.onUnavailable;
  }

  async byLocalDay(): Promise<Record<string, number>> {
    const result: Record<string, number> = {};
    for (const session of await this.loadSessions()) {
      const key = localDateKey(new Date(session.start));
      result[key] = (result[key] ?? 0) + session.metrics.wordCount;
    }
    return result;
  }

  async byLocalHour(dayKey: string): Promise<Record<string, number>> {
    const result: Record<string, number> = {};
    for (const session of await this.loadSessions()) {
      const start = new Date(session.start);
      if (localDateKey(start) !== dayKey) continue;

      const hour = localHourKey(start);
      result[hour] = (result[hour] ?? 0) + session.metrics.wordCount;
    }
    return result;
  }

  private async loadSessions(): Promise<WordsCountSessionLike[]> {
    try {
      if (!(await this.files.exists(this.databasePath))) {
        this.notifyUnavailable();
        return [];
      }

      const parsed = JSON.parse(
        await this.files.read(this.databasePath)
      ) as unknown;
      this.unavailableNotified = false;
      return normalizeSessions(parsed);
    } catch (error) {
      console.error("Failed to load WordsCount database:", error);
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
