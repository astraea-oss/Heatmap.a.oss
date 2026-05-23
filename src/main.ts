import {
  App,
  ItemView,
  Notice,
  Plugin,
  PluginSettingTab,
  Setting,
  TFile,
  WorkspaceLeaf,
} from "obsidian";

type HeatmapMetric = "fileEdits" | "wordsWritten";
type HeatmapViewMode = "day" | "month" | "year";

interface ActivityDay {
  fileEdits: number;
  hours?: Record<string, ActivityHour>;
}

interface ActivityHour {
  fileEdits: number;
}

interface ActivityDatabase {
  [date: string]: ActivityDay;
}

interface WordsCountSession {
  metrics?: {
    wordCount?: number;
  };
}

interface ActivityHeatmapSettings {
  metric: HeatmapMetric;
  daysToShow: number;
  wordsCountPluginId: string;
  wordsCountDatabasePath: string;
  colorNone: string;
  colorLow: string;
  colorHigh: string;
}

const VIEW_TYPE_ACTIVITY_HEATMAP = "activity-heatmap-view";
const ACTIVITY_DATABASE_FILE = "ActivityHeatmap.json";

const DEFAULT_SETTINGS: ActivityHeatmapSettings = {
  metric: "fileEdits",
  daysToShow: 365,
  wordsCountPluginId: "WordsCount.a.oss",
  wordsCountDatabasePath: "",
  colorNone: "#3f3320",
  colorLow: "#c7d2fe",
  colorHigh: "#22c55e",
};

export default class ActivityHeatmapPlugin extends Plugin {
  settings!: ActivityHeatmapSettings;
  activityDatabase: ActivityDatabase = {};

  async onload() {
    this.injectStyles();
    await this.loadSettings();
    await this.loadActivityDatabase();

    this.registerView(
      VIEW_TYPE_ACTIVITY_HEATMAP,
      (leaf) => new ActivityHeatmapView(leaf, this)
    );

    this.addCommand({
      id: "open-activity-heatmap",
      name: "Open Heatmap",
      callback: () => this.activateView(),
    });

    this.registerEvent(
      this.app.vault.on("modify", async (file) => {
        if (file instanceof TFile && file.extension === "md") {
          await this.recordFileEdit();
        }
      })
    );

    this.addSettingTab(new ActivityHeatmapSettingTab(this.app, this));

    this.app.workspace.onLayoutReady(() => {
      this.refreshView();
    });
  }

  onunload() {
    const styleEl = document.getElementById("activity-heatmap-styles");
    styleEl?.remove();
  }

  injectStyles() {
    const styleEl = document.createElement("style");
    styleEl.id = "activity-heatmap-styles";
    styleEl.textContent = `
      .activity-heatmap {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 6px;
        height: 100%;
        overflow: auto;
        font-family: var(--font-interface);
      }

      .activity-heatmap-toolbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 4px;
      }

      .activity-heatmap-nav-group {
        display: inline-flex;
        align-items: center;
        gap: 4px;
      }

      .activity-heatmap-mode-row {
        display: grid;
        grid-template-columns: repeat(3, 26px);
        gap: 4px;
      }

      .activity-heatmap-nav-button {
        width: 26px;
        height: 26px;
        padding: 0;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }

      .activity-heatmap-nav-button.is-active {
        background: var(--interactive-accent);
        color: var(--text-on-accent);
      }

      .activity-heatmap-date-label {
        min-width: 0;
        margin-left: auto;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        text-align: right;
        color: var(--text-normal);
        font-size: 0.9em;
        font-weight: 650;
      }

      .activity-heatmap-weekday-label {
        display: block;
        color: var(--text-muted);
        font-size: 0.72em;
        line-height: 1.1;
      }

      .activity-heatmap-date-value {
        display: block;
        line-height: 1.1;
      }

      .activity-heatmap-grid-wrap {
        overflow-x: auto;
        display: flex;
        justify-content: center;
      }

      .activity-heatmap-section {
        display: flex;
        flex-direction: column;
        gap: 4px;
      }

      .activity-heatmap-month-grid,
      .activity-heatmap-day-grid,
      .activity-heatmap-year-grid,
      .activity-heatmap-weekday-legend,
      .activity-heatmap-hour-legend,
      .activity-heatmap-year-legend {
        display: grid;
        gap: 4px;
        width: max-content;
      }

      .activity-heatmap-month-grid {
        grid-template-columns: repeat(7, 16px);
      }

      .activity-heatmap-day-grid {
        grid-template-columns: repeat(6, 18px);
      }

      .activity-heatmap-year-grid {
        grid-template-columns: repeat(4, 28px);
      }

      .activity-heatmap-weekday-legend {
        grid-template-columns: repeat(7, 16px);
      }

      .activity-heatmap-hour-legend {
        grid-template-columns: repeat(6, 18px);
      }

      .activity-heatmap-year-legend {
        grid-template-columns: repeat(4, 28px);
      }

      .activity-heatmap-legend-cell {
        color: var(--text-muted);
        font-size: 0.58em;
        line-height: 1;
        text-align: center;
        text-transform: uppercase;
      }

      .activity-heatmap-day {
        width: 16px;
        height: 16px;
        border-radius: 5px;
        background: var(--background-modifier-border);
        border: 1px solid rgba(255, 255, 255, 0.08);
      }

      .activity-heatmap-hour {
        width: 18px;
        height: 16px;
        border-radius: 5px;
        background: var(--background-modifier-border);
        border: 1px solid rgba(255, 255, 255, 0.08);
      }

      .activity-heatmap-month {
        width: 28px;
        height: 20px;
        border-radius: 6px;
        background: var(--background-modifier-border);
        border: 1px solid rgba(255, 255, 255, 0.08);
      }

      .activity-heatmap-day:hover {
        outline: 2px solid var(--interactive-accent);
        outline-offset: 1px;
      }

      .activity-heatmap-hour:hover,
      .activity-heatmap-month:hover {
        outline: 2px solid var(--interactive-accent);
        outline-offset: 1px;
      }

      .activity-heatmap-summary {
        display: flex;
        align-items: center;
        justify-content: center;
        flex-wrap: wrap;
        gap: 8px;
        color: var(--text-muted);
        font-size: 0.78em;
      }

      .activity-heatmap-summary strong {
        color: var(--text-normal);
      }

      .activity-heatmap-empty {
        padding: 4px 0;
        color: var(--text-muted);
        font-size: 0.78em;
      }
    `;
    document.head.appendChild(styleEl);
  }

  async activateView() {
    const leaves = this.app.workspace.getLeavesOfType(VIEW_TYPE_ACTIVITY_HEATMAP);
    let leaf: WorkspaceLeaf | null = leaves[0] ?? null;

    if (!leaf) {
      leaf = this.app.workspace.getRightLeaf(false);
      await leaf?.setViewState({ type: VIEW_TYPE_ACTIVITY_HEATMAP, active: true });
    }

    if (leaf) this.app.workspace.revealLeaf(leaf);
  }

  refreshView() {
    const leaves = this.app.workspace.getLeavesOfType(VIEW_TYPE_ACTIVITY_HEATMAP);
    leaves.forEach((leaf) => {
      if (leaf.view instanceof ActivityHeatmapView) {
        leaf.view.refresh();
      }
    });
  }

  async loadSettings() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }

  async saveSettings() {
    await this.saveData(this.settings);
    this.refreshView();
  }

  async loadActivityDatabase() {
    try {
      const path = `${this.manifest.dir}/${ACTIVITY_DATABASE_FILE}`;
      if (!(await this.app.vault.adapter.exists(path))) return;

      const raw = await this.app.vault.adapter.read(path);
      const parsed = JSON.parse(raw) as ActivityDatabase;
      this.activityDatabase = parsed && typeof parsed === "object" ? parsed : {};
    } catch (error) {
      console.error("Failed to load activity heatmap database:", error);
      this.activityDatabase = {};
      new Notice("Heatmap could not read its database");
    }
  }

  async saveActivityDatabase() {
    const path = `${this.manifest.dir}/${ACTIVITY_DATABASE_FILE}`;
    await this.app.vault.adapter.write(
      path,
      JSON.stringify(this.activityDatabase, null, 2)
    );
  }

  async recordFileEdit() {
    const now = new Date();
    const today = this.formatDate(now);
    const hour = String(now.getHours()).padStart(2, "0");
    const current = this.activityDatabase[today] ?? { fileEdits: 0 };
    current.fileEdits += 1;
    current.hours = current.hours ?? {};
    current.hours[hour] = current.hours[hour] ?? { fileEdits: 0 };
    current.hours[hour].fileEdits += 1;
    this.activityDatabase[today] = current;
    await this.saveActivityDatabase();

    if (this.settings.metric === "fileEdits") {
      this.refreshView();
    }
  }

  async getMetricByDate(): Promise<Record<string, number>> {
    if (this.settings.metric === "wordsWritten") {
      return this.getWordsCountByDate();
    }

    const result: Record<string, number> = {};
    for (const [date, day] of Object.entries(this.activityDatabase)) {
      result[date] = day.fileEdits || 0;
    }
    return result;
  }

  async getMetricByHour(dateKey: string): Promise<Record<string, number>> {
    if (this.settings.metric === "wordsWritten") {
      return this.getWordsCountByHour(dateKey);
    }

    const result: Record<string, number> = {};
    const hours = this.activityDatabase[dateKey]?.hours ?? {};
    for (const [hour, value] of Object.entries(hours)) {
      result[hour] = value.fileEdits || 0;
    }
    return result;
  }

  async getWordsCountByDate(): Promise<Record<string, number>> {
    const result: Record<string, number> = {};
    const path = this.getWordsCountDatabasePath();

    if (!path || !(await this.app.vault.adapter.exists(path))) {
      return result;
    }

    try {
      const raw = await this.app.vault.adapter.read(path);
      const parsed = JSON.parse(raw) as Record<string, WordsCountSession[]>;

      for (const [date, sessions] of Object.entries(parsed)) {
        if (!Array.isArray(sessions)) continue;
        result[date] = sessions.reduce((sum, session) => {
          return sum + Math.max(0, session.metrics?.wordCount ?? 0);
        }, 0);
      }
    } catch (error) {
      console.error("Failed to load WordsCount database:", error);
      new Notice("Heatmap could not read WordsCount data");
    }

    return result;
  }

  async getWordsCountByHour(dateKey: string): Promise<Record<string, number>> {
    const result: Record<string, number> = {};
    const path = this.getWordsCountDatabasePath();

    if (!path || !(await this.app.vault.adapter.exists(path))) {
      return result;
    }

    try {
      const raw = await this.app.vault.adapter.read(path);
      const parsed = JSON.parse(raw) as Record<string, WordsCountSession[]>;
      const sessions = parsed[dateKey] ?? [];

      sessions.forEach((session) => {
        const start = (session as { start?: string }).start;
        const startDate = start ? new Date(start) : null;
        if (!startDate || Number.isNaN(startDate.getTime())) return;

        const hour = String(startDate.getHours()).padStart(2, "0");
        result[hour] = (result[hour] ?? 0) + Math.max(0, session.metrics?.wordCount ?? 0);
      });
    } catch (error) {
      console.error("Failed to load WordsCount hourly data:", error);
      new Notice("Heatmap could not read WordsCount data");
    }

    return result;
  }

  getWordsCountDatabasePath(): string {
    if (this.settings.wordsCountDatabasePath.trim()) {
      return this.settings.wordsCountDatabasePath.trim();
    }

    const plugin = ((this.app as any).plugins.plugins as Record<
      string,
      Plugin | undefined
    >)[
      this.settings.wordsCountPluginId
    ];

    return `${plugin?.manifest.dir ?? this.settings.wordsCountPluginId}/database.json`;
  }

  formatDate(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  formatNumber(value: number): string {
    return new Intl.NumberFormat().format(value);
  }
}

class ActivityHeatmapView extends ItemView {
  plugin: ActivityHeatmapPlugin;
  visibleDate: Date = new Date();
  viewMode: HeatmapViewMode = "month";

  constructor(leaf: WorkspaceLeaf, plugin: ActivityHeatmapPlugin) {
    super(leaf);
    this.plugin = plugin;
  }

  getViewType(): string {
    return VIEW_TYPE_ACTIVITY_HEATMAP;
  }

  getDisplayText(): string {
    return "Heatmap";
  }

  getIcon(): string {
    return "calendar-days";
  }

  async onOpen() {
    await this.refresh();
  }

  async refresh() {
    const container = this.containerEl.children[1] as HTMLElement;
    container.empty();
    container.addClass("activity-heatmap");

    const valuesByDate = await this.plugin.getMetricByDate();
    this.renderToolbar(container);

    if (this.viewMode === "day") {
      const dateKey = this.plugin.formatDate(this.visibleDate);
      const valuesByHour = await this.plugin.getMetricByHour(dateKey);
      const hours = this.getHoursToRender(valuesByHour);
      const maxHourValue = Math.max(0, ...hours.map((hour) => hour.value));
      const total = hours.reduce((sum, hour) => sum + hour.value, 0);
      const activeHours = hours.filter((hour) => hour.value > 0).length;

      this.renderEmptyState(container, total);
      this.renderDayGrid(container, hours, maxHourValue);
      this.renderSummary(container, total, activeHours, maxHourValue, "Hours");
      return;
    }

    if (this.viewMode === "year") {
      const months = this.getYearMonthsToRender(valuesByDate, this.visibleDate);
      const maxMonthValue = Math.max(0, ...months.map((month) => month.value));
      const total = months.reduce((sum, month) => sum + month.value, 0);
      const activeMonths = months.filter((month) => month.value > 0).length;

      this.renderEmptyState(container, total);
      this.renderYearGrid(container, months, maxMonthValue);
      this.renderSummary(container, total, activeMonths, maxMonthValue, "Months");
      return;
    }

    const days = this.getMonthDaysToRender(valuesByDate, this.visibleDate);
    const maxValue = Math.max(0, ...days.map((day) => day.value));
    const total = days.reduce((sum, day) => sum + day.value, 0);
    const activeDays = days.filter((day) => day.value > 0).length;

    this.renderEmptyState(container, total);
    this.renderMonthGrid(container, days, maxValue);
    this.renderSummary(container, total, activeDays, maxValue, "Days");
  }

  renderEmptyState(container: HTMLElement, total: number) {
    if (total === 0) {
      container.createDiv({
        cls: "activity-heatmap-empty",
        text:
          this.plugin.settings.metric === "wordsWritten"
            ? "No WordsCount activity found yet."
            : "No file edit activity recorded yet.",
      });
    }
  }

  renderToolbar(container: HTMLElement) {
    const modeRow = container.createDiv({ cls: "activity-heatmap-mode-row" });
    this.renderModeButton(modeRow, "day", "D");
    this.renderModeButton(modeRow, "month", "M");
    this.renderModeButton(modeRow, "year", "Y");

    const toolbar = container.createDiv({ cls: "activity-heatmap-toolbar" });
    const navGroup = toolbar.createDiv({ cls: "activity-heatmap-nav-group" });

    const previousButton = navGroup.createEl("button", {
      cls: "activity-heatmap-nav-button",
      text: "<",
      attr: { "aria-label": "Previous" },
    });
    previousButton.addEventListener("click", async () => {
      this.moveVisibleDate(-1);
      await this.refresh();
    });

    const todayButton = navGroup.createEl("button", {
      cls: "activity-heatmap-nav-button",
      text: "T",
      attr: { "aria-label": "Today" },
    });
    todayButton.addEventListener("click", async () => {
      this.visibleDate = new Date();
      await this.refresh();
    });

    const nextButton = navGroup.createEl("button", {
      cls: "activity-heatmap-nav-button",
      text: ">",
      attr: { "aria-label": "Next" },
    });
    nextButton.addEventListener("click", async () => {
      this.moveVisibleDate(1);
      await this.refresh();
    });

    const dateLabel = toolbar.createDiv({ cls: "activity-heatmap-date-label" });
    dateLabel.createSpan({
      cls: "activity-heatmap-weekday-label",
      text: this.formatVisibleWeekday(),
    });
    dateLabel.createSpan({
      cls: "activity-heatmap-date-value",
      text: this.formatVisibleDate(),
    });
  }

  renderModeButton(container: HTMLElement, mode: HeatmapViewMode, text: string) {
    const button = container.createEl("button", {
      cls: "activity-heatmap-nav-button",
      text,
      attr: { "aria-label": mode },
    });
    if (this.viewMode === mode) button.addClass("is-active");

    button.addEventListener("click", async () => {
      this.viewMode = mode;
      await this.refresh();
    });
  }

  moveVisibleDate(direction: -1 | 1) {
    if (this.viewMode === "day") {
      this.visibleDate.setDate(this.visibleDate.getDate() + direction);
      return;
    }

    if (this.viewMode === "year") {
      this.visibleDate.setFullYear(this.visibleDate.getFullYear() + direction);
      return;
    }

    this.visibleDate.setMonth(this.visibleDate.getMonth() + direction);
  }

  renderMonthGrid(
    container: HTMLElement,
    days: Array<{ date: Date; dateKey: string; value: number; inMonth: boolean }>,
    maxValue: number
  ) {
    const section = container.createDiv({ cls: "activity-heatmap-section" });
    const gridWrap = section.createDiv({ cls: "activity-heatmap-grid-wrap" });
    const stack = gridWrap.createDiv({ cls: "activity-heatmap-section" });
    const legend = stack.createDiv({ cls: "activity-heatmap-weekday-legend" });
    ["M", "T", "W", "T", "F", "S", "S"].forEach((day) => {
      legend.createDiv({ cls: "activity-heatmap-legend-cell", text: day });
    });
    const grid = stack.createDiv({ cls: "activity-heatmap-month-grid" });

    days.forEach((day) => {
      const cell = grid.createDiv({ cls: "activity-heatmap-day" });
      cell.setAttr("aria-label", this.getCellLabel(day.dateKey, day.value));
      cell.setAttr("title", this.getCellLabel(day.dateKey, day.value));
      cell.style.backgroundColor = this.getCellColor(day.value, maxValue);
      if (!day.inMonth) cell.style.opacity = "0.35";
    });
  }

  renderDayGrid(
    container: HTMLElement,
    hours: Array<{ hour: string; value: number }>,
    maxValue: number
  ) {
    const section = container.createDiv({ cls: "activity-heatmap-section" });
    const gridWrap = section.createDiv({ cls: "activity-heatmap-grid-wrap" });
    const stack = gridWrap.createDiv({ cls: "activity-heatmap-section" });
    const legend = stack.createDiv({ cls: "activity-heatmap-hour-legend" });
    ["00", "01", "02", "03", "04", "05"].forEach((hour) => {
      legend.createDiv({ cls: "activity-heatmap-legend-cell", text: hour });
    });
    const grid = stack.createDiv({ cls: "activity-heatmap-day-grid" });

    hours.forEach((hour) => {
      const cell = grid.createDiv({ cls: "activity-heatmap-hour" });
      const label = this.getHourLabel(hour.hour, hour.value);
      cell.setAttr("aria-label", label);
      cell.setAttr("title", label);
      cell.style.backgroundColor = this.getCellColor(hour.value, maxValue);
    });
  }

  renderYearGrid(
    container: HTMLElement,
    months: Array<{ month: number; label: string; value: number }>,
    maxValue: number
  ) {
    const section = container.createDiv({ cls: "activity-heatmap-section" });
    const gridWrap = section.createDiv({ cls: "activity-heatmap-grid-wrap" });
    const stack = gridWrap.createDiv({ cls: "activity-heatmap-section" });
    const legend = stack.createDiv({ cls: "activity-heatmap-year-legend" });
    ["J", "F", "M", "A"].forEach((month) => {
      legend.createDiv({ cls: "activity-heatmap-legend-cell", text: month });
    });
    const grid = stack.createDiv({ cls: "activity-heatmap-year-grid" });

    months.forEach((month) => {
      const cell = grid.createDiv({ cls: "activity-heatmap-month" });
      const label = `${month.label}: ${this.plugin.formatNumber(month.value)}`;
      cell.setAttr("aria-label", label);
      cell.setAttr("title", label);
      cell.style.backgroundColor = this.getCellColor(month.value, maxValue);
    });
  }

  renderSummary(
    container: HTMLElement,
    total: number,
    activeCount: number,
    maxValue: number,
    activeLabel: string
  ) {
    const summary = container.createDiv({ cls: "activity-heatmap-summary" });
    summary.createSpan({
      text: "Total ",
    }).createEl("strong", { text: this.plugin.formatNumber(total) });
    summary.createSpan({
      text: `${activeLabel} `,
    }).createEl("strong", { text: this.plugin.formatNumber(activeCount) });
    summary.createSpan({
      text: "Best ",
    }).createEl("strong", { text: this.plugin.formatNumber(maxValue) });
  }

  getMonthDaysToRender(valuesByDate: Record<string, number>, visibleDate: Date) {
    const days: Array<{
      date: Date;
      dateKey: string;
      value: number;
      inMonth: boolean;
    }> = [];
    const month = visibleDate.getMonth();
    const firstOfMonth = new Date(visibleDate.getFullYear(), month, 1);
    const lastOfMonth = new Date(visibleDate.getFullYear(), month + 1, 0);

    const firstDate = new Date(firstOfMonth);
    const firstWeekday = (firstOfMonth.getDay() + 6) % 7;
    firstDate.setDate(firstOfMonth.getDate() - firstWeekday);
    const lastDate = new Date(lastOfMonth);
    const lastWeekday = (lastOfMonth.getDay() + 6) % 7;
    lastDate.setDate(lastOfMonth.getDate() + (6 - lastWeekday));

    for (
      const date = new Date(firstDate);
      date <= lastDate;
      date.setDate(date.getDate() + 1)
    ) {
      const current = new Date(date);
      const dateKey = this.plugin.formatDate(date);
      days.push({
        date: current,
        dateKey,
        value: valuesByDate[dateKey] ?? 0,
        inMonth: current.getMonth() === month,
      });
    }

    return days;
  }

  getHoursToRender(valuesByHour: Record<string, number>) {
    const hours: Array<{ hour: string; value: number }> = [];
    for (let hour = 0; hour < 24; hour++) {
      const hourKey = String(hour).padStart(2, "0");
      hours.push({
        hour: hourKey,
        value: valuesByHour[hourKey] ?? 0,
      });
    }

    return hours;
  }

  getYearMonthsToRender(valuesByDate: Record<string, number>, visibleDate: Date) {
    const year = visibleDate.getFullYear();
    const months: Array<{ month: number; label: string; value: number }> = [];

    for (let month = 0; month < 12; month++) {
      let value = 0;
      for (const [dateKey, dateValue] of Object.entries(valuesByDate)) {
        const [entryYear, entryMonth] = dateKey.split("-").map(Number);
        if (entryYear === year && entryMonth === month + 1) {
          value += dateValue;
        }
      }

      const label = new Date(year, month, 1).toLocaleDateString(undefined, {
        month: "short",
      });
      months.push({ month, label, value });
    }

    return months;
  }

  formatVisibleDate(): string {
    if (this.viewMode === "year") {
      return String(this.visibleDate.getFullYear());
    }

    if (this.viewMode === "month") {
      return this.visibleDate.toLocaleDateString(undefined, {
        month: "long",
        year: "numeric",
      });
    }

    return this.visibleDate.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  }

  formatVisibleWeekday(): string {
    if (this.viewMode === "year") return "Year";
    if (this.viewMode === "month") return "Month";

    return this.visibleDate.toLocaleDateString(undefined, {
      weekday: "long",
    });
  }

  getCellLabel(dateKey: string, value: number): string {
    const metric =
      this.plugin.settings.metric === "wordsWritten" ? "words" : "file edits";
    return `${dateKey}: ${this.plugin.formatNumber(value)} ${metric}`;
  }

  getHourLabel(hour: string, value: number): string {
    const metric =
      this.plugin.settings.metric === "wordsWritten" ? "words" : "file edits";
    return `${hour}:00: ${this.plugin.formatNumber(value)} ${metric}`;
  }

  getCellColor(value: number, maxValue: number): string {
    if (value <= 0 || maxValue <= 0) return this.plugin.settings.colorNone;

    const intensity = Math.max(0.15, value / maxValue);
    return this.mixColors(
      this.plugin.settings.colorLow,
      this.plugin.settings.colorHigh,
      intensity
    );
  }

  mixColors(low: string, high: string, amount: number): string {
    const from = this.hexToRgb(low);
    const to = this.hexToRgb(high);
    if (!from || !to) return high;

    const clamped = Math.max(0, Math.min(1, amount));
    const red = Math.round(from.red + (to.red - from.red) * clamped);
    const green = Math.round(from.green + (to.green - from.green) * clamped);
    const blue = Math.round(from.blue + (to.blue - from.blue) * clamped);
    return `rgb(${red}, ${green}, ${blue})`;
  }

  hexToRgb(value: string) {
    const normalized = value.trim().replace(/^#/, "");
    if (!/^[0-9a-fA-F]{6}$/.test(normalized)) return null;

    return {
      red: parseInt(normalized.slice(0, 2), 16),
      green: parseInt(normalized.slice(2, 4), 16),
      blue: parseInt(normalized.slice(4, 6), 16),
    };
  }
}

class ActivityHeatmapSettingTab extends PluginSettingTab {
  plugin: ActivityHeatmapPlugin;

  constructor(app: App, plugin: ActivityHeatmapPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  addColorSetting(
    containerEl: HTMLElement,
    name: string,
    placeholder: string,
    getValue: () => string,
    setValue: (value: string) => void
  ) {
    let textInput: { setValue(value: string): unknown } | null = null;

    new Setting(containerEl)
      .setName(name)
      .addText((text) => {
        textInput = text;
        text
          .setPlaceholder(placeholder)
          .setValue(getValue())
          .onChange(async (value) => {
            const nextValue = value.trim() || placeholder;
            setValue(nextValue);
            await this.plugin.saveSettings();
          });
      })
      .addColorPicker((picker) =>
        picker.setValue(getValue()).onChange(async (value) => {
          setValue(value);
          textInput?.setValue(value);
          await this.plugin.saveSettings();
        })
      );
  }

  display() {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.createEl("h2", { text: "Heatmap Settings" });

    new Setting(containerEl)
      .setName("Default Metric")
      .setDesc("Choose which activity value the heatmap opens with.")
      .addDropdown((dropdown) =>
        dropdown
          .addOptions({
            fileEdits: "Files edited",
            wordsWritten: "Words written",
          })
          .setValue(this.plugin.settings.metric)
          .onChange(async (value) => {
            this.plugin.settings.metric = value as HeatmapMetric;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Days To Show")
      .setDesc("How many recent days should be visible in the heatmap.")
      .addText((text) =>
        text
          .setPlaceholder("365")
          .setValue(String(this.plugin.settings.daysToShow))
          .onChange(async (value) => {
            const parsed = Number.parseInt(value, 10);
            this.plugin.settings.daysToShow = Number.isFinite(parsed)
              ? Math.max(7, Math.min(730, parsed))
              : DEFAULT_SETTINGS.daysToShow;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("WordsCount Plugin ID")
      .setDesc("Used to find WordsCount's database.json when no path override is set.")
      .addText((text) =>
        text
          .setValue(this.plugin.settings.wordsCountPluginId)
          .onChange(async (value) => {
            this.plugin.settings.wordsCountPluginId =
              value.trim() || DEFAULT_SETTINGS.wordsCountPluginId;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("WordsCount Database Path")
      .setDesc("Optional vault-relative path, such as .obsidian/plugins/WordsCount.a.oss/database.json.")
      .addText((text) =>
        text
          .setPlaceholder("Auto-detect from plugin ID")
          .setValue(this.plugin.settings.wordsCountDatabasePath)
          .onChange(async (value) => {
            this.plugin.settings.wordsCountDatabasePath = value.trim();
            await this.plugin.saveSettings();
          })
      );

    this.addColorSetting(
      containerEl,
      "No Activity Color",
      DEFAULT_SETTINGS.colorNone,
      () => this.plugin.settings.colorNone,
      (value) => (this.plugin.settings.colorNone = value)
    );

    this.addColorSetting(
      containerEl,
      "Low Activity Color",
      DEFAULT_SETTINGS.colorLow,
      () => this.plugin.settings.colorLow,
      (value) => (this.plugin.settings.colorLow = value)
    );

    this.addColorSetting(
      containerEl,
      "High Activity Color",
      DEFAULT_SETTINGS.colorHigh,
      () => this.plugin.settings.colorHigh,
      (value) => (this.plugin.settings.colorHigh = value)
    );
  }
}
