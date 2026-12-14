export interface ActivityHour {
  fileEdits: number;
}

export interface ActivityDay {
  fileEdits: number;
  hours?: Record<string, ActivityHour>;
}

export interface ActivityDatabase {
  [date: string]: ActivityDay;
}

export interface ActivitySource {
  byLocalDay(): Promise<Record<string, number>>;
  byLocalHour(dayKey: string): Promise<Record<string, number>>;
}

export class FileEditActivitySource implements ActivitySource {
  private readonly database: () => ActivityDatabase;

  constructor(database: () => ActivityDatabase) {
    this.database = database;
  }

  async byLocalDay(): Promise<Record<string, number>> {
    const result: Record<string, number> = {};
    for (const [date, day] of Object.entries(this.database())) {
      result[date] = day.fileEdits || 0;
    }
    return result;
  }

  async byLocalHour(dayKey: string): Promise<Record<string, number>> {
    const result: Record<string, number> = {};
    const hours = this.database()[dayKey]?.hours ?? {};
    for (const [hour, value] of Object.entries(hours)) {
      result[hour] = value.fileEdits || 0;
    }
    return result;
  }
}
