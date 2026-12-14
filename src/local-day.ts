function pad(value: number, length = 2): string {
  return String(value).padStart(length, "0");
}

export function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function localHourKey(date: Date): string {
  return pad(date.getHours());
}

export interface ActivityDayParts {
  year: number;
  month: number;
  day: number;
}

export function parseActivityDayKey(key: string): ActivityDayParts | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!match) return null;

  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }

  return { year, month, day };
}
