"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/main.ts
var main_exports = {};
__export(main_exports, {
  default: () => ActivityHeatmapPlugin
});
module.exports = __toCommonJS(main_exports);
var import_obsidian = require("obsidian");

// src/activity-source.ts
var FileEditActivitySource = class {
  constructor(database) {
    this.database = database;
  }
  async byLocalDay() {
    const result = {};
    for (const [date, day] of Object.entries(this.database())) {
      result[date] = day.fileEdits || 0;
    }
    return result;
  }
  async byLocalHour(dayKey) {
    const result = {};
    const hours = this.database()[dayKey]?.hours ?? {};
    for (const [hour, value] of Object.entries(hours)) {
      result[hour] = value.fileEdits || 0;
    }
    return result;
  }
};

// src/local-day.ts
function pad(value) {
  return String(value).padStart(2, "0");
}
function localDateKey(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
function localHourKey(date) {
  return pad(date.getHours());
}
function parseActivityDayKey(key) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!match) return null;
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null;
  }
  return { year, month, day };
}

// src/wordscount-adapter.ts
function isPlainObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isFiniteNonNegative(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}
function addKeyed(result, key, value) {
  result[key] = (result[key] ?? 0) + value;
}
function normalizeSessions(parsed) {
  if (!isPlainObject(parsed)) return [];
  const sessions = [];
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
      const wordCount = isPlainObject(metrics) ? metrics.wordCount : void 0;
      if (!isFiniteNonNegative(wordCount)) continue;
      sessions.push({ start: startDate, wordCount });
    }
  }
  return sessions;
}
var WordsCountActivitySource = class {
  constructor(deps) {
    this.unavailableNotified = false;
    this.cached = null;
    this.files = deps.files;
    this.databasePath = deps.databasePath;
    this.onUnavailable = deps.onUnavailable;
  }
  async byLocalDay() {
    const result = {};
    for (const session of await this.loadSessions()) {
      addKeyed(result, localDateKey(session.start), session.wordCount);
    }
    return result;
  }
  async byLocalHour(dayKey) {
    const result = {};
    for (const session of await this.loadSessions()) {
      if (localDateKey(session.start) !== dayKey) continue;
      addKeyed(result, localHourKey(session.start), session.wordCount);
    }
    return result;
  }
  async loadSessions() {
    try {
      if (!await this.files.exists(this.databasePath)) {
        this.cached = null;
        this.notifyUnavailable();
        return [];
      }
      const mtime = this.files.stat ? (await this.files.stat(this.databasePath))?.mtime ?? null : null;
      if (mtime !== null && this.cached?.mtime === mtime) {
        this.unavailableNotified = false;
        return this.cached.sessions;
      }
      const sessions = normalizeSessions(
        JSON.parse(await this.files.read(this.databasePath))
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
  notifyUnavailable() {
    if (this.unavailableNotified) return;
    this.unavailableNotified = true;
    this.onUnavailable?.();
  }
};

// src/main.ts
var VIEW_TYPE_ACTIVITY_HEATMAP = "activity-heatmap-view";
var ACTIVITY_DATABASE_FILE = "ActivityHeatmap.json";
var DEFAULT_SETTINGS = {
  metric: "fileEdits",
  daysToShow: 365,
  wordsCountPluginId: "WordsCount.a.oss",
  wordsCountDatabasePath: "",
  colorNone: "#3f3320",
  colorLow: "#c7d2fe",
  colorHigh: "#22c55e"
};
var ActivityHeatmapPlugin = class extends import_obsidian.Plugin {
  constructor() {
    super(...arguments);
    this.activityDatabase = {};
    this.wordsCountSource = null;
    this.wordsCountSourcePath = "";
  }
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
      callback: () => this.activateView()
    });
    this.registerEvent(
      this.app.vault.on("modify", async (file) => {
        if (file instanceof import_obsidian.TFile && file.extension === "md") {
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
    let leaf = leaves[0] ?? null;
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
      if (!await this.app.vault.adapter.exists(path)) return;
      const raw = await this.app.vault.adapter.read(path);
      const parsed = JSON.parse(raw);
      this.activityDatabase = parsed && typeof parsed === "object" ? parsed : {};
    } catch (error) {
      console.error("Failed to load activity heatmap database:", error);
      this.activityDatabase = {};
      new import_obsidian.Notice("Heatmap could not read its database");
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
    const now = /* @__PURE__ */ new Date();
    const today = localDateKey(now);
    const hour = localHourKey(now);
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
  activitySource() {
    if (this.settings.metric !== "wordsWritten") {
      return new FileEditActivitySource(() => this.activityDatabase);
    }
    const path = this.getWordsCountDatabasePath();
    if (!this.wordsCountSource || this.wordsCountSourcePath !== path) {
      this.wordsCountSource = new WordsCountActivitySource({
        files: this.app.vault.adapter,
        databasePath: path,
        onUnavailable: () => new import_obsidian.Notice("Heatmap couldn't locate WordsCount data")
      });
      this.wordsCountSourcePath = path;
    }
    return this.wordsCountSource;
  }
  getWordsCountDatabasePath() {
    if (this.settings.wordsCountDatabasePath.trim()) {
      return this.settings.wordsCountDatabasePath.trim();
    }
    const plugin = this.app.plugins.plugins[this.settings.wordsCountPluginId];
    return `${plugin?.manifest.dir ?? this.settings.wordsCountPluginId}/database.json`;
  }
  formatNumber(value) {
    return new Intl.NumberFormat().format(value);
  }
};
var ActivityHeatmapView = class extends import_obsidian.ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.visibleDate = /* @__PURE__ */ new Date();
    this.viewMode = "month";
    this.plugin = plugin;
  }
  getViewType() {
    return VIEW_TYPE_ACTIVITY_HEATMAP;
  }
  getDisplayText() {
    return "Heatmap";
  }
  getIcon() {
    return "calendar-days";
  }
  async onOpen() {
    await this.refresh();
  }
  async refresh() {
    const container = this.containerEl.children[1];
    container.empty();
    container.addClass("activity-heatmap");
    const valuesByDate = await this.plugin.activitySource().byLocalDay();
    this.renderToolbar(container);
    if (this.viewMode === "day") {
      const dateKey = localDateKey(this.visibleDate);
      const valuesByHour = await this.plugin.activitySource().byLocalHour(dateKey);
      const hours = this.getHoursToRender(valuesByHour);
      const maxHourValue = Math.max(0, ...hours.map((hour) => hour.value));
      const total2 = hours.reduce((sum, hour) => sum + hour.value, 0);
      const activeHours = hours.filter((hour) => hour.value > 0).length;
      this.renderEmptyState(container, total2);
      this.renderDayGrid(container, hours, maxHourValue);
      this.renderSummary(container, total2, activeHours, maxHourValue, "Hours");
      return;
    }
    if (this.viewMode === "year") {
      const months = this.getYearMonthsToRender(valuesByDate, this.visibleDate);
      const maxMonthValue = Math.max(0, ...months.map((month) => month.value));
      const total2 = months.reduce((sum, month) => sum + month.value, 0);
      const activeMonths = months.filter((month) => month.value > 0).length;
      this.renderEmptyState(container, total2);
      this.renderYearGrid(container, months, maxMonthValue);
      this.renderSummary(container, total2, activeMonths, maxMonthValue, "Months");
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
  renderEmptyState(container, total) {
    if (total === 0) {
      container.createDiv({
        cls: "activity-heatmap-empty",
        text: this.plugin.settings.metric === "wordsWritten" ? "No WordsCount activity found yet." : "No file edit activity recorded yet."
      });
    }
  }
  renderToolbar(container) {
    const modeRow = container.createDiv({ cls: "activity-heatmap-mode-row" });
    this.renderModeButton(modeRow, "day", "D");
    this.renderModeButton(modeRow, "month", "M");
    this.renderModeButton(modeRow, "year", "Y");
    const toolbar = container.createDiv({ cls: "activity-heatmap-toolbar" });
    const navGroup = toolbar.createDiv({ cls: "activity-heatmap-nav-group" });
    const previousButton = navGroup.createEl("button", {
      cls: "activity-heatmap-nav-button",
      text: "<",
      attr: { "aria-label": "Previous" }
    });
    previousButton.addEventListener("click", async () => {
      this.moveVisibleDate(-1);
      await this.refresh();
    });
    const todayButton = navGroup.createEl("button", {
      cls: "activity-heatmap-nav-button",
      text: "T",
      attr: { "aria-label": "Today" }
    });
    todayButton.addEventListener("click", async () => {
      this.visibleDate = /* @__PURE__ */ new Date();
      await this.refresh();
    });
    const nextButton = navGroup.createEl("button", {
      cls: "activity-heatmap-nav-button",
      text: ">",
      attr: { "aria-label": "Next" }
    });
    nextButton.addEventListener("click", async () => {
      this.moveVisibleDate(1);
      await this.refresh();
    });
    const dateLabel = toolbar.createDiv({ cls: "activity-heatmap-date-label" });
    dateLabel.createSpan({
      cls: "activity-heatmap-weekday-label",
      text: this.formatVisibleWeekday()
    });
    dateLabel.createSpan({
      cls: "activity-heatmap-date-value",
      text: this.formatVisibleDate()
    });
  }
  renderModeButton(container, mode, text) {
    const button = container.createEl("button", {
      cls: "activity-heatmap-nav-button",
      text,
      attr: { "aria-label": mode }
    });
    if (this.viewMode === mode) button.addClass("is-active");
    button.addEventListener("click", async () => {
      this.viewMode = mode;
      await this.refresh();
    });
  }
  moveVisibleDate(direction) {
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
  renderMonthGrid(container, days, maxValue) {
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
  renderDayGrid(container, hours, maxValue) {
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
  renderYearGrid(container, months, maxValue) {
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
  renderSummary(container, total, activeCount, maxValue, activeLabel) {
    const summary = container.createDiv({ cls: "activity-heatmap-summary" });
    summary.createSpan({
      text: "Total "
    }).createEl("strong", { text: this.plugin.formatNumber(total) });
    summary.createSpan({
      text: `${activeLabel} `
    }).createEl("strong", { text: this.plugin.formatNumber(activeCount) });
    summary.createSpan({
      text: "Best "
    }).createEl("strong", { text: this.plugin.formatNumber(maxValue) });
  }
  getMonthDaysToRender(valuesByDate, visibleDate) {
    const days = [];
    const month = visibleDate.getMonth();
    const firstOfMonth = new Date(visibleDate.getFullYear(), month, 1);
    const lastOfMonth = new Date(visibleDate.getFullYear(), month + 1, 0);
    const firstDate = new Date(firstOfMonth);
    const firstWeekday = (firstOfMonth.getDay() + 6) % 7;
    firstDate.setDate(firstOfMonth.getDate() - firstWeekday);
    const lastDate = new Date(lastOfMonth);
    const lastWeekday = (lastOfMonth.getDay() + 6) % 7;
    lastDate.setDate(lastOfMonth.getDate() + (6 - lastWeekday));
    for (const date = new Date(firstDate); date <= lastDate; date.setDate(date.getDate() + 1)) {
      const current = new Date(date);
      const dateKey = localDateKey(date);
      days.push({
        date: current,
        dateKey,
        value: valuesByDate[dateKey] ?? 0,
        inMonth: current.getMonth() === month
      });
    }
    return days;
  }
  getHoursToRender(valuesByHour) {
    const hours = [];
    for (let hour = 0; hour < 24; hour++) {
      const hourKey = String(hour).padStart(2, "0");
      hours.push({
        hour: hourKey,
        value: valuesByHour[hourKey] ?? 0
      });
    }
    return hours;
  }
  getYearMonthsToRender(valuesByDate, visibleDate) {
    const year = visibleDate.getFullYear();
    const months = [];
    for (let month = 0; month < 12; month++) {
      let value = 0;
      for (const [dateKey, dateValue] of Object.entries(valuesByDate)) {
        const parts = parseActivityDayKey(dateKey);
        if (!parts || parts.year !== year || parts.month !== month + 1) continue;
        value += dateValue;
      }
      const label = new Date(year, month, 1).toLocaleDateString(void 0, {
        month: "short"
      });
      months.push({ month, label, value });
    }
    return months;
  }
  formatVisibleDate() {
    if (this.viewMode === "year") {
      return String(this.visibleDate.getFullYear());
    }
    if (this.viewMode === "month") {
      return this.visibleDate.toLocaleDateString(void 0, {
        month: "long",
        year: "numeric"
      });
    }
    return this.visibleDate.toLocaleDateString(void 0, {
      month: "short",
      day: "numeric",
      year: "numeric"
    });
  }
  formatVisibleWeekday() {
    if (this.viewMode === "year") return "Year";
    if (this.viewMode === "month") return "Month";
    return this.visibleDate.toLocaleDateString(void 0, {
      weekday: "long"
    });
  }
  getCellLabel(dateKey, value) {
    const metric = this.plugin.settings.metric === "wordsWritten" ? "words" : "file edits";
    return `${dateKey}: ${this.plugin.formatNumber(value)} ${metric}`;
  }
  getHourLabel(hour, value) {
    const metric = this.plugin.settings.metric === "wordsWritten" ? "words" : "file edits";
    return `${hour}:00: ${this.plugin.formatNumber(value)} ${metric}`;
  }
  getCellColor(value, maxValue) {
    if (value <= 0 || maxValue <= 0) return this.plugin.settings.colorNone;
    const intensity = Math.max(0.15, value / maxValue);
    return this.mixColors(
      this.plugin.settings.colorLow,
      this.plugin.settings.colorHigh,
      intensity
    );
  }
  mixColors(low, high, amount) {
    const from = this.hexToRgb(low);
    const to = this.hexToRgb(high);
    if (!from || !to) return high;
    const clamped = Math.max(0, Math.min(1, amount));
    const red = Math.round(from.red + (to.red - from.red) * clamped);
    const green = Math.round(from.green + (to.green - from.green) * clamped);
    const blue = Math.round(from.blue + (to.blue - from.blue) * clamped);
    return `rgb(${red}, ${green}, ${blue})`;
  }
  hexToRgb(value) {
    const normalized = value.trim().replace(/^#/, "");
    if (!/^[0-9a-fA-F]{6}$/.test(normalized)) return null;
    return {
      red: parseInt(normalized.slice(0, 2), 16),
      green: parseInt(normalized.slice(2, 4), 16),
      blue: parseInt(normalized.slice(4, 6), 16)
    };
  }
};
var ActivityHeatmapSettingTab = class extends import_obsidian.PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }
  addColorSetting(containerEl, name, placeholder, getValue, setValue) {
    let textInput = null;
    new import_obsidian.Setting(containerEl).setName(name).addText((text) => {
      textInput = text;
      text.setPlaceholder(placeholder).setValue(getValue()).onChange(async (value) => {
        const nextValue = value.trim() || placeholder;
        setValue(nextValue);
        await this.plugin.saveSettings();
      });
    }).addColorPicker(
      (picker) => picker.setValue(getValue()).onChange(async (value) => {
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
    new import_obsidian.Setting(containerEl).setName("Default Metric").setDesc("Choose which activity value the heatmap opens with.").addDropdown(
      (dropdown) => dropdown.addOptions({
        fileEdits: "Files edited",
        wordsWritten: "Words written"
      }).setValue(this.plugin.settings.metric).onChange(async (value) => {
        this.plugin.settings.metric = value;
        await this.plugin.saveSettings();
      })
    );
    new import_obsidian.Setting(containerEl).setName("Days To Show").setDesc("How many recent days should be visible in the heatmap.").addText(
      (text) => text.setPlaceholder("365").setValue(String(this.plugin.settings.daysToShow)).onChange(async (value) => {
        const parsed = Number.parseInt(value, 10);
        this.plugin.settings.daysToShow = Number.isFinite(parsed) ? Math.max(7, Math.min(730, parsed)) : DEFAULT_SETTINGS.daysToShow;
        await this.plugin.saveSettings();
      })
    );
    new import_obsidian.Setting(containerEl).setName("WordsCount Plugin ID").setDesc("Used to find WordsCount's database.json when no path override is set.").addText(
      (text) => text.setValue(this.plugin.settings.wordsCountPluginId).onChange(async (value) => {
        this.plugin.settings.wordsCountPluginId = value.trim() || DEFAULT_SETTINGS.wordsCountPluginId;
        await this.plugin.saveSettings();
      })
    );
    new import_obsidian.Setting(containerEl).setName("WordsCount Database Path").setDesc("Optional vault-relative path, such as .obsidian/plugins/WordsCount.a.oss/database.json.").addText(
      (text) => text.setPlaceholder("Auto-detect from plugin ID").setValue(this.plugin.settings.wordsCountDatabasePath).onChange(async (value) => {
        this.plugin.settings.wordsCountDatabasePath = value.trim();
        await this.plugin.saveSettings();
      })
    );
    this.addColorSetting(
      containerEl,
      "No Activity Color",
      DEFAULT_SETTINGS.colorNone,
      () => this.plugin.settings.colorNone,
      (value) => this.plugin.settings.colorNone = value
    );
    this.addColorSetting(
      containerEl,
      "Low Activity Color",
      DEFAULT_SETTINGS.colorLow,
      () => this.plugin.settings.colorLow,
      (value) => this.plugin.settings.colorLow = value
    );
    this.addColorSetting(
      containerEl,
      "High Activity Color",
      DEFAULT_SETTINGS.colorHigh,
      () => this.plugin.settings.colorHigh,
      (value) => this.plugin.settings.colorHigh = value
    );
  }
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsibWFpbi50cyIsICJhY3Rpdml0eS1zb3VyY2UudHMiLCAibG9jYWwtZGF5LnRzIiwgIndvcmRzY291bnQtYWRhcHRlci50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IHtcbiAgQXBwLFxuICBJdGVtVmlldyxcbiAgTm90aWNlLFxuICBQbHVnaW4sXG4gIFBsdWdpblNldHRpbmdUYWIsXG4gIFNldHRpbmcsXG4gIFRGaWxlLFxuICBXb3Jrc3BhY2VMZWFmLFxufSBmcm9tIFwib2JzaWRpYW5cIjtcblxuaW1wb3J0IHtcbiAgRmlsZUVkaXRBY3Rpdml0eVNvdXJjZSxcbiAgdHlwZSBBY3Rpdml0eURhdGFiYXNlLFxuICB0eXBlIEFjdGl2aXR5U291cmNlLFxufSBmcm9tIFwiLi9hY3Rpdml0eS1zb3VyY2UudHNcIjtcbmltcG9ydCB7IGxvY2FsRGF0ZUtleSwgbG9jYWxIb3VyS2V5LCBwYXJzZUFjdGl2aXR5RGF5S2V5IH0gZnJvbSBcIi4vbG9jYWwtZGF5LnRzXCI7XG5pbXBvcnQgeyBXb3Jkc0NvdW50QWN0aXZpdHlTb3VyY2UgfSBmcm9tIFwiLi93b3Jkc2NvdW50LWFkYXB0ZXIudHNcIjtcblxudHlwZSBIZWF0bWFwTWV0cmljID0gXCJmaWxlRWRpdHNcIiB8IFwid29yZHNXcml0dGVuXCI7XG50eXBlIEhlYXRtYXBWaWV3TW9kZSA9IFwiZGF5XCIgfCBcIm1vbnRoXCIgfCBcInllYXJcIjtcblxuaW50ZXJmYWNlIEFjdGl2aXR5SGVhdG1hcFNldHRpbmdzIHtcbiAgbWV0cmljOiBIZWF0bWFwTWV0cmljO1xuICBkYXlzVG9TaG93OiBudW1iZXI7XG4gIHdvcmRzQ291bnRQbHVnaW5JZDogc3RyaW5nO1xuICB3b3Jkc0NvdW50RGF0YWJhc2VQYXRoOiBzdHJpbmc7XG4gIGNvbG9yTm9uZTogc3RyaW5nO1xuICBjb2xvckxvdzogc3RyaW5nO1xuICBjb2xvckhpZ2g6IHN0cmluZztcbn1cblxuY29uc3QgVklFV19UWVBFX0FDVElWSVRZX0hFQVRNQVAgPSBcImFjdGl2aXR5LWhlYXRtYXAtdmlld1wiO1xuY29uc3QgQUNUSVZJVFlfREFUQUJBU0VfRklMRSA9IFwiQWN0aXZpdHlIZWF0bWFwLmpzb25cIjtcblxuY29uc3QgREVGQVVMVF9TRVRUSU5HUzogQWN0aXZpdHlIZWF0bWFwU2V0dGluZ3MgPSB7XG4gIG1ldHJpYzogXCJmaWxlRWRpdHNcIixcbiAgZGF5c1RvU2hvdzogMzY1LFxuICB3b3Jkc0NvdW50UGx1Z2luSWQ6IFwiV29yZHNDb3VudC5hLm9zc1wiLFxuICB3b3Jkc0NvdW50RGF0YWJhc2VQYXRoOiBcIlwiLFxuICBjb2xvck5vbmU6IFwiIzNmMzMyMFwiLFxuICBjb2xvckxvdzogXCIjYzdkMmZlXCIsXG4gIGNvbG9ySGlnaDogXCIjMjJjNTVlXCIsXG59O1xuXG5leHBvcnQgZGVmYXVsdCBjbGFzcyBBY3Rpdml0eUhlYXRtYXBQbHVnaW4gZXh0ZW5kcyBQbHVnaW4ge1xuICBzZXR0aW5ncyE6IEFjdGl2aXR5SGVhdG1hcFNldHRpbmdzO1xuICBhY3Rpdml0eURhdGFiYXNlOiBBY3Rpdml0eURhdGFiYXNlID0ge307XG4gIHByaXZhdGUgd29yZHNDb3VudFNvdXJjZTogV29yZHNDb3VudEFjdGl2aXR5U291cmNlIHwgbnVsbCA9IG51bGw7XG4gIHByaXZhdGUgd29yZHNDb3VudFNvdXJjZVBhdGggPSBcIlwiO1xuXG4gIGFzeW5jIG9ubG9hZCgpIHtcbiAgICB0aGlzLmluamVjdFN0eWxlcygpO1xuICAgIGF3YWl0IHRoaXMubG9hZFNldHRpbmdzKCk7XG4gICAgYXdhaXQgdGhpcy5sb2FkQWN0aXZpdHlEYXRhYmFzZSgpO1xuXG4gICAgdGhpcy5yZWdpc3RlclZpZXcoXG4gICAgICBWSUVXX1RZUEVfQUNUSVZJVFlfSEVBVE1BUCxcbiAgICAgIChsZWFmKSA9PiBuZXcgQWN0aXZpdHlIZWF0bWFwVmlldyhsZWFmLCB0aGlzKVxuICAgICk7XG5cbiAgICB0aGlzLmFkZENvbW1hbmQoe1xuICAgICAgaWQ6IFwib3Blbi1hY3Rpdml0eS1oZWF0bWFwXCIsXG4gICAgICBuYW1lOiBcIk9wZW4gSGVhdG1hcFwiLFxuICAgICAgY2FsbGJhY2s6ICgpID0+IHRoaXMuYWN0aXZhdGVWaWV3KCksXG4gICAgfSk7XG5cbiAgICB0aGlzLnJlZ2lzdGVyRXZlbnQoXG4gICAgICB0aGlzLmFwcC52YXVsdC5vbihcIm1vZGlmeVwiLCBhc3luYyAoZmlsZSkgPT4ge1xuICAgICAgICBpZiAoZmlsZSBpbnN0YW5jZW9mIFRGaWxlICYmIGZpbGUuZXh0ZW5zaW9uID09PSBcIm1kXCIpIHtcbiAgICAgICAgICBhd2FpdCB0aGlzLnJlY29yZEZpbGVFZGl0KCk7XG4gICAgICAgIH1cbiAgICAgIH0pXG4gICAgKTtcblxuICAgIHRoaXMuYWRkU2V0dGluZ1RhYihuZXcgQWN0aXZpdHlIZWF0bWFwU2V0dGluZ1RhYih0aGlzLmFwcCwgdGhpcykpO1xuXG4gICAgdGhpcy5hcHAud29ya3NwYWNlLm9uTGF5b3V0UmVhZHkoKCkgPT4ge1xuICAgICAgdGhpcy5yZWZyZXNoVmlldygpO1xuICAgIH0pO1xuICB9XG5cbiAgb251bmxvYWQoKSB7XG4gICAgY29uc3Qgc3R5bGVFbCA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKFwiYWN0aXZpdHktaGVhdG1hcC1zdHlsZXNcIik7XG4gICAgc3R5bGVFbD8ucmVtb3ZlKCk7XG4gIH1cblxuICBpbmplY3RTdHlsZXMoKSB7XG4gICAgY29uc3Qgc3R5bGVFbCA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoXCJzdHlsZVwiKTtcbiAgICBzdHlsZUVsLmlkID0gXCJhY3Rpdml0eS1oZWF0bWFwLXN0eWxlc1wiO1xuICAgIHN0eWxlRWwudGV4dENvbnRlbnQgPSBgXG4gICAgICAuYWN0aXZpdHktaGVhdG1hcCB7XG4gICAgICAgIGRpc3BsYXk6IGZsZXg7XG4gICAgICAgIGZsZXgtZGlyZWN0aW9uOiBjb2x1bW47XG4gICAgICAgIGdhcDogOHB4O1xuICAgICAgICBwYWRkaW5nOiA2cHg7XG4gICAgICAgIGhlaWdodDogMTAwJTtcbiAgICAgICAgb3ZlcmZsb3c6IGF1dG87XG4gICAgICAgIGZvbnQtZmFtaWx5OiB2YXIoLS1mb250LWludGVyZmFjZSk7XG4gICAgICB9XG5cbiAgICAgIC5hY3Rpdml0eS1oZWF0bWFwLXRvb2xiYXIge1xuICAgICAgICBkaXNwbGF5OiBmbGV4O1xuICAgICAgICBhbGlnbi1pdGVtczogY2VudGVyO1xuICAgICAgICBqdXN0aWZ5LWNvbnRlbnQ6IHNwYWNlLWJldHdlZW47XG4gICAgICAgIGdhcDogNHB4O1xuICAgICAgfVxuXG4gICAgICAuYWN0aXZpdHktaGVhdG1hcC1uYXYtZ3JvdXAge1xuICAgICAgICBkaXNwbGF5OiBpbmxpbmUtZmxleDtcbiAgICAgICAgYWxpZ24taXRlbXM6IGNlbnRlcjtcbiAgICAgICAgZ2FwOiA0cHg7XG4gICAgICB9XG5cbiAgICAgIC5hY3Rpdml0eS1oZWF0bWFwLW1vZGUtcm93IHtcbiAgICAgICAgZGlzcGxheTogZ3JpZDtcbiAgICAgICAgZ3JpZC10ZW1wbGF0ZS1jb2x1bW5zOiByZXBlYXQoMywgMjZweCk7XG4gICAgICAgIGdhcDogNHB4O1xuICAgICAgfVxuXG4gICAgICAuYWN0aXZpdHktaGVhdG1hcC1uYXYtYnV0dG9uIHtcbiAgICAgICAgd2lkdGg6IDI2cHg7XG4gICAgICAgIGhlaWdodDogMjZweDtcbiAgICAgICAgcGFkZGluZzogMDtcbiAgICAgICAgZGlzcGxheTogaW5saW5lLWZsZXg7XG4gICAgICAgIGFsaWduLWl0ZW1zOiBjZW50ZXI7XG4gICAgICAgIGp1c3RpZnktY29udGVudDogY2VudGVyO1xuICAgICAgfVxuXG4gICAgICAuYWN0aXZpdHktaGVhdG1hcC1uYXYtYnV0dG9uLmlzLWFjdGl2ZSB7XG4gICAgICAgIGJhY2tncm91bmQ6IHZhcigtLWludGVyYWN0aXZlLWFjY2VudCk7XG4gICAgICAgIGNvbG9yOiB2YXIoLS10ZXh0LW9uLWFjY2VudCk7XG4gICAgICB9XG5cbiAgICAgIC5hY3Rpdml0eS1oZWF0bWFwLWRhdGUtbGFiZWwge1xuICAgICAgICBtaW4td2lkdGg6IDA7XG4gICAgICAgIG1hcmdpbi1sZWZ0OiBhdXRvO1xuICAgICAgICBvdmVyZmxvdzogaGlkZGVuO1xuICAgICAgICB0ZXh0LW92ZXJmbG93OiBlbGxpcHNpcztcbiAgICAgICAgd2hpdGUtc3BhY2U6IG5vd3JhcDtcbiAgICAgICAgdGV4dC1hbGlnbjogcmlnaHQ7XG4gICAgICAgIGNvbG9yOiB2YXIoLS10ZXh0LW5vcm1hbCk7XG4gICAgICAgIGZvbnQtc2l6ZTogMC45ZW07XG4gICAgICAgIGZvbnQtd2VpZ2h0OiA2NTA7XG4gICAgICB9XG5cbiAgICAgIC5hY3Rpdml0eS1oZWF0bWFwLXdlZWtkYXktbGFiZWwge1xuICAgICAgICBkaXNwbGF5OiBibG9jaztcbiAgICAgICAgY29sb3I6IHZhcigtLXRleHQtbXV0ZWQpO1xuICAgICAgICBmb250LXNpemU6IDAuNzJlbTtcbiAgICAgICAgbGluZS1oZWlnaHQ6IDEuMTtcbiAgICAgIH1cblxuICAgICAgLmFjdGl2aXR5LWhlYXRtYXAtZGF0ZS12YWx1ZSB7XG4gICAgICAgIGRpc3BsYXk6IGJsb2NrO1xuICAgICAgICBsaW5lLWhlaWdodDogMS4xO1xuICAgICAgfVxuXG4gICAgICAuYWN0aXZpdHktaGVhdG1hcC1ncmlkLXdyYXAge1xuICAgICAgICBvdmVyZmxvdy14OiBhdXRvO1xuICAgICAgICBkaXNwbGF5OiBmbGV4O1xuICAgICAgICBqdXN0aWZ5LWNvbnRlbnQ6IGNlbnRlcjtcbiAgICAgIH1cblxuICAgICAgLmFjdGl2aXR5LWhlYXRtYXAtc2VjdGlvbiB7XG4gICAgICAgIGRpc3BsYXk6IGZsZXg7XG4gICAgICAgIGZsZXgtZGlyZWN0aW9uOiBjb2x1bW47XG4gICAgICAgIGdhcDogNHB4O1xuICAgICAgfVxuXG4gICAgICAuYWN0aXZpdHktaGVhdG1hcC1tb250aC1ncmlkLFxuICAgICAgLmFjdGl2aXR5LWhlYXRtYXAtZGF5LWdyaWQsXG4gICAgICAuYWN0aXZpdHktaGVhdG1hcC15ZWFyLWdyaWQsXG4gICAgICAuYWN0aXZpdHktaGVhdG1hcC13ZWVrZGF5LWxlZ2VuZCxcbiAgICAgIC5hY3Rpdml0eS1oZWF0bWFwLWhvdXItbGVnZW5kLFxuICAgICAgLmFjdGl2aXR5LWhlYXRtYXAteWVhci1sZWdlbmQge1xuICAgICAgICBkaXNwbGF5OiBncmlkO1xuICAgICAgICBnYXA6IDRweDtcbiAgICAgICAgd2lkdGg6IG1heC1jb250ZW50O1xuICAgICAgfVxuXG4gICAgICAuYWN0aXZpdHktaGVhdG1hcC1tb250aC1ncmlkIHtcbiAgICAgICAgZ3JpZC10ZW1wbGF0ZS1jb2x1bW5zOiByZXBlYXQoNywgMTZweCk7XG4gICAgICB9XG5cbiAgICAgIC5hY3Rpdml0eS1oZWF0bWFwLWRheS1ncmlkIHtcbiAgICAgICAgZ3JpZC10ZW1wbGF0ZS1jb2x1bW5zOiByZXBlYXQoNiwgMThweCk7XG4gICAgICB9XG5cbiAgICAgIC5hY3Rpdml0eS1oZWF0bWFwLXllYXItZ3JpZCB7XG4gICAgICAgIGdyaWQtdGVtcGxhdGUtY29sdW1uczogcmVwZWF0KDQsIDI4cHgpO1xuICAgICAgfVxuXG4gICAgICAuYWN0aXZpdHktaGVhdG1hcC13ZWVrZGF5LWxlZ2VuZCB7XG4gICAgICAgIGdyaWQtdGVtcGxhdGUtY29sdW1uczogcmVwZWF0KDcsIDE2cHgpO1xuICAgICAgfVxuXG4gICAgICAuYWN0aXZpdHktaGVhdG1hcC1ob3VyLWxlZ2VuZCB7XG4gICAgICAgIGdyaWQtdGVtcGxhdGUtY29sdW1uczogcmVwZWF0KDYsIDE4cHgpO1xuICAgICAgfVxuXG4gICAgICAuYWN0aXZpdHktaGVhdG1hcC15ZWFyLWxlZ2VuZCB7XG4gICAgICAgIGdyaWQtdGVtcGxhdGUtY29sdW1uczogcmVwZWF0KDQsIDI4cHgpO1xuICAgICAgfVxuXG4gICAgICAuYWN0aXZpdHktaGVhdG1hcC1sZWdlbmQtY2VsbCB7XG4gICAgICAgIGNvbG9yOiB2YXIoLS10ZXh0LW11dGVkKTtcbiAgICAgICAgZm9udC1zaXplOiAwLjU4ZW07XG4gICAgICAgIGxpbmUtaGVpZ2h0OiAxO1xuICAgICAgICB0ZXh0LWFsaWduOiBjZW50ZXI7XG4gICAgICAgIHRleHQtdHJhbnNmb3JtOiB1cHBlcmNhc2U7XG4gICAgICB9XG5cbiAgICAgIC5hY3Rpdml0eS1oZWF0bWFwLWRheSB7XG4gICAgICAgIHdpZHRoOiAxNnB4O1xuICAgICAgICBoZWlnaHQ6IDE2cHg7XG4gICAgICAgIGJvcmRlci1yYWRpdXM6IDVweDtcbiAgICAgICAgYmFja2dyb3VuZDogdmFyKC0tYmFja2dyb3VuZC1tb2RpZmllci1ib3JkZXIpO1xuICAgICAgICBib3JkZXI6IDFweCBzb2xpZCByZ2JhKDI1NSwgMjU1LCAyNTUsIDAuMDgpO1xuICAgICAgfVxuXG4gICAgICAuYWN0aXZpdHktaGVhdG1hcC1ob3VyIHtcbiAgICAgICAgd2lkdGg6IDE4cHg7XG4gICAgICAgIGhlaWdodDogMTZweDtcbiAgICAgICAgYm9yZGVyLXJhZGl1czogNXB4O1xuICAgICAgICBiYWNrZ3JvdW5kOiB2YXIoLS1iYWNrZ3JvdW5kLW1vZGlmaWVyLWJvcmRlcik7XG4gICAgICAgIGJvcmRlcjogMXB4IHNvbGlkIHJnYmEoMjU1LCAyNTUsIDI1NSwgMC4wOCk7XG4gICAgICB9XG5cbiAgICAgIC5hY3Rpdml0eS1oZWF0bWFwLW1vbnRoIHtcbiAgICAgICAgd2lkdGg6IDI4cHg7XG4gICAgICAgIGhlaWdodDogMjBweDtcbiAgICAgICAgYm9yZGVyLXJhZGl1czogNnB4O1xuICAgICAgICBiYWNrZ3JvdW5kOiB2YXIoLS1iYWNrZ3JvdW5kLW1vZGlmaWVyLWJvcmRlcik7XG4gICAgICAgIGJvcmRlcjogMXB4IHNvbGlkIHJnYmEoMjU1LCAyNTUsIDI1NSwgMC4wOCk7XG4gICAgICB9XG5cbiAgICAgIC5hY3Rpdml0eS1oZWF0bWFwLWRheTpob3ZlciB7XG4gICAgICAgIG91dGxpbmU6IDJweCBzb2xpZCB2YXIoLS1pbnRlcmFjdGl2ZS1hY2NlbnQpO1xuICAgICAgICBvdXRsaW5lLW9mZnNldDogMXB4O1xuICAgICAgfVxuXG4gICAgICAuYWN0aXZpdHktaGVhdG1hcC1ob3VyOmhvdmVyLFxuICAgICAgLmFjdGl2aXR5LWhlYXRtYXAtbW9udGg6aG92ZXIge1xuICAgICAgICBvdXRsaW5lOiAycHggc29saWQgdmFyKC0taW50ZXJhY3RpdmUtYWNjZW50KTtcbiAgICAgICAgb3V0bGluZS1vZmZzZXQ6IDFweDtcbiAgICAgIH1cblxuICAgICAgLmFjdGl2aXR5LWhlYXRtYXAtc3VtbWFyeSB7XG4gICAgICAgIGRpc3BsYXk6IGZsZXg7XG4gICAgICAgIGFsaWduLWl0ZW1zOiBjZW50ZXI7XG4gICAgICAgIGp1c3RpZnktY29udGVudDogY2VudGVyO1xuICAgICAgICBmbGV4LXdyYXA6IHdyYXA7XG4gICAgICAgIGdhcDogOHB4O1xuICAgICAgICBjb2xvcjogdmFyKC0tdGV4dC1tdXRlZCk7XG4gICAgICAgIGZvbnQtc2l6ZTogMC43OGVtO1xuICAgICAgfVxuXG4gICAgICAuYWN0aXZpdHktaGVhdG1hcC1zdW1tYXJ5IHN0cm9uZyB7XG4gICAgICAgIGNvbG9yOiB2YXIoLS10ZXh0LW5vcm1hbCk7XG4gICAgICB9XG5cbiAgICAgIC5hY3Rpdml0eS1oZWF0bWFwLWVtcHR5IHtcbiAgICAgICAgcGFkZGluZzogNHB4IDA7XG4gICAgICAgIGNvbG9yOiB2YXIoLS10ZXh0LW11dGVkKTtcbiAgICAgICAgZm9udC1zaXplOiAwLjc4ZW07XG4gICAgICB9XG4gICAgYDtcbiAgICBkb2N1bWVudC5oZWFkLmFwcGVuZENoaWxkKHN0eWxlRWwpO1xuICB9XG5cbiAgYXN5bmMgYWN0aXZhdGVWaWV3KCkge1xuICAgIGNvbnN0IGxlYXZlcyA9IHRoaXMuYXBwLndvcmtzcGFjZS5nZXRMZWF2ZXNPZlR5cGUoVklFV19UWVBFX0FDVElWSVRZX0hFQVRNQVApO1xuICAgIGxldCBsZWFmOiBXb3Jrc3BhY2VMZWFmIHwgbnVsbCA9IGxlYXZlc1swXSA/PyBudWxsO1xuXG4gICAgaWYgKCFsZWFmKSB7XG4gICAgICBsZWFmID0gdGhpcy5hcHAud29ya3NwYWNlLmdldFJpZ2h0TGVhZihmYWxzZSk7XG4gICAgICBhd2FpdCBsZWFmPy5zZXRWaWV3U3RhdGUoeyB0eXBlOiBWSUVXX1RZUEVfQUNUSVZJVFlfSEVBVE1BUCwgYWN0aXZlOiB0cnVlIH0pO1xuICAgIH1cblxuICAgIGlmIChsZWFmKSB0aGlzLmFwcC53b3Jrc3BhY2UucmV2ZWFsTGVhZihsZWFmKTtcbiAgfVxuXG4gIHJlZnJlc2hWaWV3KCkge1xuICAgIGNvbnN0IGxlYXZlcyA9IHRoaXMuYXBwLndvcmtzcGFjZS5nZXRMZWF2ZXNPZlR5cGUoVklFV19UWVBFX0FDVElWSVRZX0hFQVRNQVApO1xuICAgIGxlYXZlcy5mb3JFYWNoKChsZWFmKSA9PiB7XG4gICAgICBpZiAobGVhZi52aWV3IGluc3RhbmNlb2YgQWN0aXZpdHlIZWF0bWFwVmlldykge1xuICAgICAgICBsZWFmLnZpZXcucmVmcmVzaCgpO1xuICAgICAgfVxuICAgIH0pO1xuICB9XG5cbiAgYXN5bmMgbG9hZFNldHRpbmdzKCkge1xuICAgIHRoaXMuc2V0dGluZ3MgPSBPYmplY3QuYXNzaWduKHt9LCBERUZBVUxUX1NFVFRJTkdTLCBhd2FpdCB0aGlzLmxvYWREYXRhKCkpO1xuICB9XG5cbiAgYXN5bmMgc2F2ZVNldHRpbmdzKCkge1xuICAgIGF3YWl0IHRoaXMuc2F2ZURhdGEodGhpcy5zZXR0aW5ncyk7XG4gICAgdGhpcy5yZWZyZXNoVmlldygpO1xuICB9XG5cbiAgYXN5bmMgbG9hZEFjdGl2aXR5RGF0YWJhc2UoKSB7XG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IHBhdGggPSBgJHt0aGlzLm1hbmlmZXN0LmRpcn0vJHtBQ1RJVklUWV9EQVRBQkFTRV9GSUxFfWA7XG4gICAgICBpZiAoIShhd2FpdCB0aGlzLmFwcC52YXVsdC5hZGFwdGVyLmV4aXN0cyhwYXRoKSkpIHJldHVybjtcblxuICAgICAgY29uc3QgcmF3ID0gYXdhaXQgdGhpcy5hcHAudmF1bHQuYWRhcHRlci5yZWFkKHBhdGgpO1xuICAgICAgY29uc3QgcGFyc2VkID0gSlNPTi5wYXJzZShyYXcpIGFzIEFjdGl2aXR5RGF0YWJhc2U7XG4gICAgICB0aGlzLmFjdGl2aXR5RGF0YWJhc2UgPSBwYXJzZWQgJiYgdHlwZW9mIHBhcnNlZCA9PT0gXCJvYmplY3RcIiA/IHBhcnNlZCA6IHt9O1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBjb25zb2xlLmVycm9yKFwiRmFpbGVkIHRvIGxvYWQgYWN0aXZpdHkgaGVhdG1hcCBkYXRhYmFzZTpcIiwgZXJyb3IpO1xuICAgICAgdGhpcy5hY3Rpdml0eURhdGFiYXNlID0ge307XG4gICAgICBuZXcgTm90aWNlKFwiSGVhdG1hcCBjb3VsZCBub3QgcmVhZCBpdHMgZGF0YWJhc2VcIik7XG4gICAgfVxuICB9XG5cbiAgYXN5bmMgc2F2ZUFjdGl2aXR5RGF0YWJhc2UoKSB7XG4gICAgY29uc3QgcGF0aCA9IGAke3RoaXMubWFuaWZlc3QuZGlyfS8ke0FDVElWSVRZX0RBVEFCQVNFX0ZJTEV9YDtcbiAgICBhd2FpdCB0aGlzLmFwcC52YXVsdC5hZGFwdGVyLndyaXRlKFxuICAgICAgcGF0aCxcbiAgICAgIEpTT04uc3RyaW5naWZ5KHRoaXMuYWN0aXZpdHlEYXRhYmFzZSwgbnVsbCwgMilcbiAgICApO1xuICB9XG5cbiAgYXN5bmMgcmVjb3JkRmlsZUVkaXQoKSB7XG4gICAgY29uc3Qgbm93ID0gbmV3IERhdGUoKTtcbiAgICBjb25zdCB0b2RheSA9IGxvY2FsRGF0ZUtleShub3cpO1xuICAgIGNvbnN0IGhvdXIgPSBsb2NhbEhvdXJLZXkobm93KTtcbiAgICBjb25zdCBjdXJyZW50ID0gdGhpcy5hY3Rpdml0eURhdGFiYXNlW3RvZGF5XSA/PyB7IGZpbGVFZGl0czogMCB9O1xuICAgIGN1cnJlbnQuZmlsZUVkaXRzICs9IDE7XG4gICAgY3VycmVudC5ob3VycyA9IGN1cnJlbnQuaG91cnMgPz8ge307XG4gICAgY3VycmVudC5ob3Vyc1tob3VyXSA9IGN1cnJlbnQuaG91cnNbaG91cl0gPz8geyBmaWxlRWRpdHM6IDAgfTtcbiAgICBjdXJyZW50LmhvdXJzW2hvdXJdLmZpbGVFZGl0cyArPSAxO1xuICAgIHRoaXMuYWN0aXZpdHlEYXRhYmFzZVt0b2RheV0gPSBjdXJyZW50O1xuICAgIGF3YWl0IHRoaXMuc2F2ZUFjdGl2aXR5RGF0YWJhc2UoKTtcblxuICAgIGlmICh0aGlzLnNldHRpbmdzLm1ldHJpYyA9PT0gXCJmaWxlRWRpdHNcIikge1xuICAgICAgdGhpcy5yZWZyZXNoVmlldygpO1xuICAgIH1cbiAgfVxuXG4gIGFjdGl2aXR5U291cmNlKCk6IEFjdGl2aXR5U291cmNlIHtcbiAgICBpZiAodGhpcy5zZXR0aW5ncy5tZXRyaWMgIT09IFwid29yZHNXcml0dGVuXCIpIHtcbiAgICAgIHJldHVybiBuZXcgRmlsZUVkaXRBY3Rpdml0eVNvdXJjZSgoKSA9PiB0aGlzLmFjdGl2aXR5RGF0YWJhc2UpO1xuICAgIH1cblxuICAgIGNvbnN0IHBhdGggPSB0aGlzLmdldFdvcmRzQ291bnREYXRhYmFzZVBhdGgoKTtcbiAgICBpZiAoIXRoaXMud29yZHNDb3VudFNvdXJjZSB8fCB0aGlzLndvcmRzQ291bnRTb3VyY2VQYXRoICE9PSBwYXRoKSB7XG4gICAgICB0aGlzLndvcmRzQ291bnRTb3VyY2UgPSBuZXcgV29yZHNDb3VudEFjdGl2aXR5U291cmNlKHtcbiAgICAgICAgZmlsZXM6IHRoaXMuYXBwLnZhdWx0LmFkYXB0ZXIsXG4gICAgICAgIGRhdGFiYXNlUGF0aDogcGF0aCxcbiAgICAgICAgb25VbmF2YWlsYWJsZTogKCkgPT5cbiAgICAgICAgICBuZXcgTm90aWNlKFwiSGVhdG1hcCBjb3VsZG4ndCBsb2NhdGUgV29yZHNDb3VudCBkYXRhXCIpLFxuICAgICAgfSk7XG4gICAgICB0aGlzLndvcmRzQ291bnRTb3VyY2VQYXRoID0gcGF0aDtcbiAgICB9XG4gICAgcmV0dXJuIHRoaXMud29yZHNDb3VudFNvdXJjZTtcbiAgfVxuXG4gIGdldFdvcmRzQ291bnREYXRhYmFzZVBhdGgoKTogc3RyaW5nIHtcbiAgICBpZiAodGhpcy5zZXR0aW5ncy53b3Jkc0NvdW50RGF0YWJhc2VQYXRoLnRyaW0oKSkge1xuICAgICAgcmV0dXJuIHRoaXMuc2V0dGluZ3Mud29yZHNDb3VudERhdGFiYXNlUGF0aC50cmltKCk7XG4gICAgfVxuXG4gICAgY29uc3QgcGx1Z2luID0gKCh0aGlzLmFwcCBhcyBhbnkpLnBsdWdpbnMucGx1Z2lucyBhcyBSZWNvcmQ8XG4gICAgICBzdHJpbmcsXG4gICAgICBQbHVnaW4gfCB1bmRlZmluZWRcbiAgICA+KVtcbiAgICAgIHRoaXMuc2V0dGluZ3Mud29yZHNDb3VudFBsdWdpbklkXG4gICAgXTtcblxuICAgIHJldHVybiBgJHtwbHVnaW4/Lm1hbmlmZXN0LmRpciA/PyB0aGlzLnNldHRpbmdzLndvcmRzQ291bnRQbHVnaW5JZH0vZGF0YWJhc2UuanNvbmA7XG4gIH1cblxuICBmb3JtYXROdW1iZXIodmFsdWU6IG51bWJlcik6IHN0cmluZyB7XG4gICAgcmV0dXJuIG5ldyBJbnRsLk51bWJlckZvcm1hdCgpLmZvcm1hdCh2YWx1ZSk7XG4gIH1cbn1cblxuY2xhc3MgQWN0aXZpdHlIZWF0bWFwVmlldyBleHRlbmRzIEl0ZW1WaWV3IHtcbiAgcGx1Z2luOiBBY3Rpdml0eUhlYXRtYXBQbHVnaW47XG4gIHZpc2libGVEYXRlOiBEYXRlID0gbmV3IERhdGUoKTtcbiAgdmlld01vZGU6IEhlYXRtYXBWaWV3TW9kZSA9IFwibW9udGhcIjtcblxuICBjb25zdHJ1Y3RvcihsZWFmOiBXb3Jrc3BhY2VMZWFmLCBwbHVnaW46IEFjdGl2aXR5SGVhdG1hcFBsdWdpbikge1xuICAgIHN1cGVyKGxlYWYpO1xuICAgIHRoaXMucGx1Z2luID0gcGx1Z2luO1xuICB9XG5cbiAgZ2V0Vmlld1R5cGUoKTogc3RyaW5nIHtcbiAgICByZXR1cm4gVklFV19UWVBFX0FDVElWSVRZX0hFQVRNQVA7XG4gIH1cblxuICBnZXREaXNwbGF5VGV4dCgpOiBzdHJpbmcge1xuICAgIHJldHVybiBcIkhlYXRtYXBcIjtcbiAgfVxuXG4gIGdldEljb24oKTogc3RyaW5nIHtcbiAgICByZXR1cm4gXCJjYWxlbmRhci1kYXlzXCI7XG4gIH1cblxuICBhc3luYyBvbk9wZW4oKSB7XG4gICAgYXdhaXQgdGhpcy5yZWZyZXNoKCk7XG4gIH1cblxuICBhc3luYyByZWZyZXNoKCkge1xuICAgIGNvbnN0IGNvbnRhaW5lciA9IHRoaXMuY29udGFpbmVyRWwuY2hpbGRyZW5bMV0gYXMgSFRNTEVsZW1lbnQ7XG4gICAgY29udGFpbmVyLmVtcHR5KCk7XG4gICAgY29udGFpbmVyLmFkZENsYXNzKFwiYWN0aXZpdHktaGVhdG1hcFwiKTtcblxuICAgIGNvbnN0IHZhbHVlc0J5RGF0ZSA9IGF3YWl0IHRoaXMucGx1Z2luLmFjdGl2aXR5U291cmNlKCkuYnlMb2NhbERheSgpO1xuICAgIHRoaXMucmVuZGVyVG9vbGJhcihjb250YWluZXIpO1xuXG4gICAgaWYgKHRoaXMudmlld01vZGUgPT09IFwiZGF5XCIpIHtcbiAgICAgIGNvbnN0IGRhdGVLZXkgPSBsb2NhbERhdGVLZXkodGhpcy52aXNpYmxlRGF0ZSk7XG4gICAgICBjb25zdCB2YWx1ZXNCeUhvdXIgPSBhd2FpdCB0aGlzLnBsdWdpbi5hY3Rpdml0eVNvdXJjZSgpLmJ5TG9jYWxIb3VyKGRhdGVLZXkpO1xuICAgICAgY29uc3QgaG91cnMgPSB0aGlzLmdldEhvdXJzVG9SZW5kZXIodmFsdWVzQnlIb3VyKTtcbiAgICAgIGNvbnN0IG1heEhvdXJWYWx1ZSA9IE1hdGgubWF4KDAsIC4uLmhvdXJzLm1hcCgoaG91cikgPT4gaG91ci52YWx1ZSkpO1xuICAgICAgY29uc3QgdG90YWwgPSBob3Vycy5yZWR1Y2UoKHN1bSwgaG91cikgPT4gc3VtICsgaG91ci52YWx1ZSwgMCk7XG4gICAgICBjb25zdCBhY3RpdmVIb3VycyA9IGhvdXJzLmZpbHRlcigoaG91cikgPT4gaG91ci52YWx1ZSA+IDApLmxlbmd0aDtcblxuICAgICAgdGhpcy5yZW5kZXJFbXB0eVN0YXRlKGNvbnRhaW5lciwgdG90YWwpO1xuICAgICAgdGhpcy5yZW5kZXJEYXlHcmlkKGNvbnRhaW5lciwgaG91cnMsIG1heEhvdXJWYWx1ZSk7XG4gICAgICB0aGlzLnJlbmRlclN1bW1hcnkoY29udGFpbmVyLCB0b3RhbCwgYWN0aXZlSG91cnMsIG1heEhvdXJWYWx1ZSwgXCJIb3Vyc1wiKTtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBpZiAodGhpcy52aWV3TW9kZSA9PT0gXCJ5ZWFyXCIpIHtcbiAgICAgIGNvbnN0IG1vbnRocyA9IHRoaXMuZ2V0WWVhck1vbnRoc1RvUmVuZGVyKHZhbHVlc0J5RGF0ZSwgdGhpcy52aXNpYmxlRGF0ZSk7XG4gICAgICBjb25zdCBtYXhNb250aFZhbHVlID0gTWF0aC5tYXgoMCwgLi4ubW9udGhzLm1hcCgobW9udGgpID0+IG1vbnRoLnZhbHVlKSk7XG4gICAgICBjb25zdCB0b3RhbCA9IG1vbnRocy5yZWR1Y2UoKHN1bSwgbW9udGgpID0+IHN1bSArIG1vbnRoLnZhbHVlLCAwKTtcbiAgICAgIGNvbnN0IGFjdGl2ZU1vbnRocyA9IG1vbnRocy5maWx0ZXIoKG1vbnRoKSA9PiBtb250aC52YWx1ZSA+IDApLmxlbmd0aDtcblxuICAgICAgdGhpcy5yZW5kZXJFbXB0eVN0YXRlKGNvbnRhaW5lciwgdG90YWwpO1xuICAgICAgdGhpcy5yZW5kZXJZZWFyR3JpZChjb250YWluZXIsIG1vbnRocywgbWF4TW9udGhWYWx1ZSk7XG4gICAgICB0aGlzLnJlbmRlclN1bW1hcnkoY29udGFpbmVyLCB0b3RhbCwgYWN0aXZlTW9udGhzLCBtYXhNb250aFZhbHVlLCBcIk1vbnRoc1wiKTtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBjb25zdCBkYXlzID0gdGhpcy5nZXRNb250aERheXNUb1JlbmRlcih2YWx1ZXNCeURhdGUsIHRoaXMudmlzaWJsZURhdGUpO1xuICAgIGNvbnN0IG1heFZhbHVlID0gTWF0aC5tYXgoMCwgLi4uZGF5cy5tYXAoKGRheSkgPT4gZGF5LnZhbHVlKSk7XG4gICAgY29uc3QgdG90YWwgPSBkYXlzLnJlZHVjZSgoc3VtLCBkYXkpID0+IHN1bSArIGRheS52YWx1ZSwgMCk7XG4gICAgY29uc3QgYWN0aXZlRGF5cyA9IGRheXMuZmlsdGVyKChkYXkpID0+IGRheS52YWx1ZSA+IDApLmxlbmd0aDtcblxuICAgIHRoaXMucmVuZGVyRW1wdHlTdGF0ZShjb250YWluZXIsIHRvdGFsKTtcbiAgICB0aGlzLnJlbmRlck1vbnRoR3JpZChjb250YWluZXIsIGRheXMsIG1heFZhbHVlKTtcbiAgICB0aGlzLnJlbmRlclN1bW1hcnkoY29udGFpbmVyLCB0b3RhbCwgYWN0aXZlRGF5cywgbWF4VmFsdWUsIFwiRGF5c1wiKTtcbiAgfVxuXG4gIHJlbmRlckVtcHR5U3RhdGUoY29udGFpbmVyOiBIVE1MRWxlbWVudCwgdG90YWw6IG51bWJlcikge1xuICAgIGlmICh0b3RhbCA9PT0gMCkge1xuICAgICAgY29udGFpbmVyLmNyZWF0ZURpdih7XG4gICAgICAgIGNsczogXCJhY3Rpdml0eS1oZWF0bWFwLWVtcHR5XCIsXG4gICAgICAgIHRleHQ6XG4gICAgICAgICAgdGhpcy5wbHVnaW4uc2V0dGluZ3MubWV0cmljID09PSBcIndvcmRzV3JpdHRlblwiXG4gICAgICAgICAgICA/IFwiTm8gV29yZHNDb3VudCBhY3Rpdml0eSBmb3VuZCB5ZXQuXCJcbiAgICAgICAgICAgIDogXCJObyBmaWxlIGVkaXQgYWN0aXZpdHkgcmVjb3JkZWQgeWV0LlwiLFxuICAgICAgfSk7XG4gICAgfVxuICB9XG5cbiAgcmVuZGVyVG9vbGJhcihjb250YWluZXI6IEhUTUxFbGVtZW50KSB7XG4gICAgY29uc3QgbW9kZVJvdyA9IGNvbnRhaW5lci5jcmVhdGVEaXYoeyBjbHM6IFwiYWN0aXZpdHktaGVhdG1hcC1tb2RlLXJvd1wiIH0pO1xuICAgIHRoaXMucmVuZGVyTW9kZUJ1dHRvbihtb2RlUm93LCBcImRheVwiLCBcIkRcIik7XG4gICAgdGhpcy5yZW5kZXJNb2RlQnV0dG9uKG1vZGVSb3csIFwibW9udGhcIiwgXCJNXCIpO1xuICAgIHRoaXMucmVuZGVyTW9kZUJ1dHRvbihtb2RlUm93LCBcInllYXJcIiwgXCJZXCIpO1xuXG4gICAgY29uc3QgdG9vbGJhciA9IGNvbnRhaW5lci5jcmVhdGVEaXYoeyBjbHM6IFwiYWN0aXZpdHktaGVhdG1hcC10b29sYmFyXCIgfSk7XG4gICAgY29uc3QgbmF2R3JvdXAgPSB0b29sYmFyLmNyZWF0ZURpdih7IGNsczogXCJhY3Rpdml0eS1oZWF0bWFwLW5hdi1ncm91cFwiIH0pO1xuXG4gICAgY29uc3QgcHJldmlvdXNCdXR0b24gPSBuYXZHcm91cC5jcmVhdGVFbChcImJ1dHRvblwiLCB7XG4gICAgICBjbHM6IFwiYWN0aXZpdHktaGVhdG1hcC1uYXYtYnV0dG9uXCIsXG4gICAgICB0ZXh0OiBcIjxcIixcbiAgICAgIGF0dHI6IHsgXCJhcmlhLWxhYmVsXCI6IFwiUHJldmlvdXNcIiB9LFxuICAgIH0pO1xuICAgIHByZXZpb3VzQnV0dG9uLmFkZEV2ZW50TGlzdGVuZXIoXCJjbGlja1wiLCBhc3luYyAoKSA9PiB7XG4gICAgICB0aGlzLm1vdmVWaXNpYmxlRGF0ZSgtMSk7XG4gICAgICBhd2FpdCB0aGlzLnJlZnJlc2goKTtcbiAgICB9KTtcblxuICAgIGNvbnN0IHRvZGF5QnV0dG9uID0gbmF2R3JvdXAuY3JlYXRlRWwoXCJidXR0b25cIiwge1xuICAgICAgY2xzOiBcImFjdGl2aXR5LWhlYXRtYXAtbmF2LWJ1dHRvblwiLFxuICAgICAgdGV4dDogXCJUXCIsXG4gICAgICBhdHRyOiB7IFwiYXJpYS1sYWJlbFwiOiBcIlRvZGF5XCIgfSxcbiAgICB9KTtcbiAgICB0b2RheUJ1dHRvbi5hZGRFdmVudExpc3RlbmVyKFwiY2xpY2tcIiwgYXN5bmMgKCkgPT4ge1xuICAgICAgdGhpcy52aXNpYmxlRGF0ZSA9IG5ldyBEYXRlKCk7XG4gICAgICBhd2FpdCB0aGlzLnJlZnJlc2goKTtcbiAgICB9KTtcblxuICAgIGNvbnN0IG5leHRCdXR0b24gPSBuYXZHcm91cC5jcmVhdGVFbChcImJ1dHRvblwiLCB7XG4gICAgICBjbHM6IFwiYWN0aXZpdHktaGVhdG1hcC1uYXYtYnV0dG9uXCIsXG4gICAgICB0ZXh0OiBcIj5cIixcbiAgICAgIGF0dHI6IHsgXCJhcmlhLWxhYmVsXCI6IFwiTmV4dFwiIH0sXG4gICAgfSk7XG4gICAgbmV4dEJ1dHRvbi5hZGRFdmVudExpc3RlbmVyKFwiY2xpY2tcIiwgYXN5bmMgKCkgPT4ge1xuICAgICAgdGhpcy5tb3ZlVmlzaWJsZURhdGUoMSk7XG4gICAgICBhd2FpdCB0aGlzLnJlZnJlc2goKTtcbiAgICB9KTtcblxuICAgIGNvbnN0IGRhdGVMYWJlbCA9IHRvb2xiYXIuY3JlYXRlRGl2KHsgY2xzOiBcImFjdGl2aXR5LWhlYXRtYXAtZGF0ZS1sYWJlbFwiIH0pO1xuICAgIGRhdGVMYWJlbC5jcmVhdGVTcGFuKHtcbiAgICAgIGNsczogXCJhY3Rpdml0eS1oZWF0bWFwLXdlZWtkYXktbGFiZWxcIixcbiAgICAgIHRleHQ6IHRoaXMuZm9ybWF0VmlzaWJsZVdlZWtkYXkoKSxcbiAgICB9KTtcbiAgICBkYXRlTGFiZWwuY3JlYXRlU3Bhbih7XG4gICAgICBjbHM6IFwiYWN0aXZpdHktaGVhdG1hcC1kYXRlLXZhbHVlXCIsXG4gICAgICB0ZXh0OiB0aGlzLmZvcm1hdFZpc2libGVEYXRlKCksXG4gICAgfSk7XG4gIH1cblxuICByZW5kZXJNb2RlQnV0dG9uKGNvbnRhaW5lcjogSFRNTEVsZW1lbnQsIG1vZGU6IEhlYXRtYXBWaWV3TW9kZSwgdGV4dDogc3RyaW5nKSB7XG4gICAgY29uc3QgYnV0dG9uID0gY29udGFpbmVyLmNyZWF0ZUVsKFwiYnV0dG9uXCIsIHtcbiAgICAgIGNsczogXCJhY3Rpdml0eS1oZWF0bWFwLW5hdi1idXR0b25cIixcbiAgICAgIHRleHQsXG4gICAgICBhdHRyOiB7IFwiYXJpYS1sYWJlbFwiOiBtb2RlIH0sXG4gICAgfSk7XG4gICAgaWYgKHRoaXMudmlld01vZGUgPT09IG1vZGUpIGJ1dHRvbi5hZGRDbGFzcyhcImlzLWFjdGl2ZVwiKTtcblxuICAgIGJ1dHRvbi5hZGRFdmVudExpc3RlbmVyKFwiY2xpY2tcIiwgYXN5bmMgKCkgPT4ge1xuICAgICAgdGhpcy52aWV3TW9kZSA9IG1vZGU7XG4gICAgICBhd2FpdCB0aGlzLnJlZnJlc2goKTtcbiAgICB9KTtcbiAgfVxuXG4gIG1vdmVWaXNpYmxlRGF0ZShkaXJlY3Rpb246IC0xIHwgMSkge1xuICAgIGlmICh0aGlzLnZpZXdNb2RlID09PSBcImRheVwiKSB7XG4gICAgICB0aGlzLnZpc2libGVEYXRlLnNldERhdGUodGhpcy52aXNpYmxlRGF0ZS5nZXREYXRlKCkgKyBkaXJlY3Rpb24pO1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGlmICh0aGlzLnZpZXdNb2RlID09PSBcInllYXJcIikge1xuICAgICAgdGhpcy52aXNpYmxlRGF0ZS5zZXRGdWxsWWVhcih0aGlzLnZpc2libGVEYXRlLmdldEZ1bGxZZWFyKCkgKyBkaXJlY3Rpb24pO1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIHRoaXMudmlzaWJsZURhdGUuc2V0TW9udGgodGhpcy52aXNpYmxlRGF0ZS5nZXRNb250aCgpICsgZGlyZWN0aW9uKTtcbiAgfVxuXG4gIHJlbmRlck1vbnRoR3JpZChcbiAgICBjb250YWluZXI6IEhUTUxFbGVtZW50LFxuICAgIGRheXM6IEFycmF5PHsgZGF0ZTogRGF0ZTsgZGF0ZUtleTogc3RyaW5nOyB2YWx1ZTogbnVtYmVyOyBpbk1vbnRoOiBib29sZWFuIH0+LFxuICAgIG1heFZhbHVlOiBudW1iZXJcbiAgKSB7XG4gICAgY29uc3Qgc2VjdGlvbiA9IGNvbnRhaW5lci5jcmVhdGVEaXYoeyBjbHM6IFwiYWN0aXZpdHktaGVhdG1hcC1zZWN0aW9uXCIgfSk7XG4gICAgY29uc3QgZ3JpZFdyYXAgPSBzZWN0aW9uLmNyZWF0ZURpdih7IGNsczogXCJhY3Rpdml0eS1oZWF0bWFwLWdyaWQtd3JhcFwiIH0pO1xuICAgIGNvbnN0IHN0YWNrID0gZ3JpZFdyYXAuY3JlYXRlRGl2KHsgY2xzOiBcImFjdGl2aXR5LWhlYXRtYXAtc2VjdGlvblwiIH0pO1xuICAgIGNvbnN0IGxlZ2VuZCA9IHN0YWNrLmNyZWF0ZURpdih7IGNsczogXCJhY3Rpdml0eS1oZWF0bWFwLXdlZWtkYXktbGVnZW5kXCIgfSk7XG4gICAgW1wiTVwiLCBcIlRcIiwgXCJXXCIsIFwiVFwiLCBcIkZcIiwgXCJTXCIsIFwiU1wiXS5mb3JFYWNoKChkYXkpID0+IHtcbiAgICAgIGxlZ2VuZC5jcmVhdGVEaXYoeyBjbHM6IFwiYWN0aXZpdHktaGVhdG1hcC1sZWdlbmQtY2VsbFwiLCB0ZXh0OiBkYXkgfSk7XG4gICAgfSk7XG4gICAgY29uc3QgZ3JpZCA9IHN0YWNrLmNyZWF0ZURpdih7IGNsczogXCJhY3Rpdml0eS1oZWF0bWFwLW1vbnRoLWdyaWRcIiB9KTtcblxuICAgIGRheXMuZm9yRWFjaCgoZGF5KSA9PiB7XG4gICAgICBjb25zdCBjZWxsID0gZ3JpZC5jcmVhdGVEaXYoeyBjbHM6IFwiYWN0aXZpdHktaGVhdG1hcC1kYXlcIiB9KTtcbiAgICAgIGNlbGwuc2V0QXR0cihcImFyaWEtbGFiZWxcIiwgdGhpcy5nZXRDZWxsTGFiZWwoZGF5LmRhdGVLZXksIGRheS52YWx1ZSkpO1xuICAgICAgY2VsbC5zZXRBdHRyKFwidGl0bGVcIiwgdGhpcy5nZXRDZWxsTGFiZWwoZGF5LmRhdGVLZXksIGRheS52YWx1ZSkpO1xuICAgICAgY2VsbC5zdHlsZS5iYWNrZ3JvdW5kQ29sb3IgPSB0aGlzLmdldENlbGxDb2xvcihkYXkudmFsdWUsIG1heFZhbHVlKTtcbiAgICAgIGlmICghZGF5LmluTW9udGgpIGNlbGwuc3R5bGUub3BhY2l0eSA9IFwiMC4zNVwiO1xuICAgIH0pO1xuICB9XG5cbiAgcmVuZGVyRGF5R3JpZChcbiAgICBjb250YWluZXI6IEhUTUxFbGVtZW50LFxuICAgIGhvdXJzOiBBcnJheTx7IGhvdXI6IHN0cmluZzsgdmFsdWU6IG51bWJlciB9PixcbiAgICBtYXhWYWx1ZTogbnVtYmVyXG4gICkge1xuICAgIGNvbnN0IHNlY3Rpb24gPSBjb250YWluZXIuY3JlYXRlRGl2KHsgY2xzOiBcImFjdGl2aXR5LWhlYXRtYXAtc2VjdGlvblwiIH0pO1xuICAgIGNvbnN0IGdyaWRXcmFwID0gc2VjdGlvbi5jcmVhdGVEaXYoeyBjbHM6IFwiYWN0aXZpdHktaGVhdG1hcC1ncmlkLXdyYXBcIiB9KTtcbiAgICBjb25zdCBzdGFjayA9IGdyaWRXcmFwLmNyZWF0ZURpdih7IGNsczogXCJhY3Rpdml0eS1oZWF0bWFwLXNlY3Rpb25cIiB9KTtcbiAgICBjb25zdCBsZWdlbmQgPSBzdGFjay5jcmVhdGVEaXYoeyBjbHM6IFwiYWN0aXZpdHktaGVhdG1hcC1ob3VyLWxlZ2VuZFwiIH0pO1xuICAgIFtcIjAwXCIsIFwiMDFcIiwgXCIwMlwiLCBcIjAzXCIsIFwiMDRcIiwgXCIwNVwiXS5mb3JFYWNoKChob3VyKSA9PiB7XG4gICAgICBsZWdlbmQuY3JlYXRlRGl2KHsgY2xzOiBcImFjdGl2aXR5LWhlYXRtYXAtbGVnZW5kLWNlbGxcIiwgdGV4dDogaG91ciB9KTtcbiAgICB9KTtcbiAgICBjb25zdCBncmlkID0gc3RhY2suY3JlYXRlRGl2KHsgY2xzOiBcImFjdGl2aXR5LWhlYXRtYXAtZGF5LWdyaWRcIiB9KTtcblxuICAgIGhvdXJzLmZvckVhY2goKGhvdXIpID0+IHtcbiAgICAgIGNvbnN0IGNlbGwgPSBncmlkLmNyZWF0ZURpdih7IGNsczogXCJhY3Rpdml0eS1oZWF0bWFwLWhvdXJcIiB9KTtcbiAgICAgIGNvbnN0IGxhYmVsID0gdGhpcy5nZXRIb3VyTGFiZWwoaG91ci5ob3VyLCBob3VyLnZhbHVlKTtcbiAgICAgIGNlbGwuc2V0QXR0cihcImFyaWEtbGFiZWxcIiwgbGFiZWwpO1xuICAgICAgY2VsbC5zZXRBdHRyKFwidGl0bGVcIiwgbGFiZWwpO1xuICAgICAgY2VsbC5zdHlsZS5iYWNrZ3JvdW5kQ29sb3IgPSB0aGlzLmdldENlbGxDb2xvcihob3VyLnZhbHVlLCBtYXhWYWx1ZSk7XG4gICAgfSk7XG4gIH1cblxuICByZW5kZXJZZWFyR3JpZChcbiAgICBjb250YWluZXI6IEhUTUxFbGVtZW50LFxuICAgIG1vbnRoczogQXJyYXk8eyBtb250aDogbnVtYmVyOyBsYWJlbDogc3RyaW5nOyB2YWx1ZTogbnVtYmVyIH0+LFxuICAgIG1heFZhbHVlOiBudW1iZXJcbiAgKSB7XG4gICAgY29uc3Qgc2VjdGlvbiA9IGNvbnRhaW5lci5jcmVhdGVEaXYoeyBjbHM6IFwiYWN0aXZpdHktaGVhdG1hcC1zZWN0aW9uXCIgfSk7XG4gICAgY29uc3QgZ3JpZFdyYXAgPSBzZWN0aW9uLmNyZWF0ZURpdih7IGNsczogXCJhY3Rpdml0eS1oZWF0bWFwLWdyaWQtd3JhcFwiIH0pO1xuICAgIGNvbnN0IHN0YWNrID0gZ3JpZFdyYXAuY3JlYXRlRGl2KHsgY2xzOiBcImFjdGl2aXR5LWhlYXRtYXAtc2VjdGlvblwiIH0pO1xuICAgIGNvbnN0IGxlZ2VuZCA9IHN0YWNrLmNyZWF0ZURpdih7IGNsczogXCJhY3Rpdml0eS1oZWF0bWFwLXllYXItbGVnZW5kXCIgfSk7XG4gICAgW1wiSlwiLCBcIkZcIiwgXCJNXCIsIFwiQVwiXS5mb3JFYWNoKChtb250aCkgPT4ge1xuICAgICAgbGVnZW5kLmNyZWF0ZURpdih7IGNsczogXCJhY3Rpdml0eS1oZWF0bWFwLWxlZ2VuZC1jZWxsXCIsIHRleHQ6IG1vbnRoIH0pO1xuICAgIH0pO1xuICAgIGNvbnN0IGdyaWQgPSBzdGFjay5jcmVhdGVEaXYoeyBjbHM6IFwiYWN0aXZpdHktaGVhdG1hcC15ZWFyLWdyaWRcIiB9KTtcblxuICAgIG1vbnRocy5mb3JFYWNoKChtb250aCkgPT4ge1xuICAgICAgY29uc3QgY2VsbCA9IGdyaWQuY3JlYXRlRGl2KHsgY2xzOiBcImFjdGl2aXR5LWhlYXRtYXAtbW9udGhcIiB9KTtcbiAgICAgIGNvbnN0IGxhYmVsID0gYCR7bW9udGgubGFiZWx9OiAke3RoaXMucGx1Z2luLmZvcm1hdE51bWJlcihtb250aC52YWx1ZSl9YDtcbiAgICAgIGNlbGwuc2V0QXR0cihcImFyaWEtbGFiZWxcIiwgbGFiZWwpO1xuICAgICAgY2VsbC5zZXRBdHRyKFwidGl0bGVcIiwgbGFiZWwpO1xuICAgICAgY2VsbC5zdHlsZS5iYWNrZ3JvdW5kQ29sb3IgPSB0aGlzLmdldENlbGxDb2xvcihtb250aC52YWx1ZSwgbWF4VmFsdWUpO1xuICAgIH0pO1xuICB9XG5cbiAgcmVuZGVyU3VtbWFyeShcbiAgICBjb250YWluZXI6IEhUTUxFbGVtZW50LFxuICAgIHRvdGFsOiBudW1iZXIsXG4gICAgYWN0aXZlQ291bnQ6IG51bWJlcixcbiAgICBtYXhWYWx1ZTogbnVtYmVyLFxuICAgIGFjdGl2ZUxhYmVsOiBzdHJpbmdcbiAgKSB7XG4gICAgY29uc3Qgc3VtbWFyeSA9IGNvbnRhaW5lci5jcmVhdGVEaXYoeyBjbHM6IFwiYWN0aXZpdHktaGVhdG1hcC1zdW1tYXJ5XCIgfSk7XG4gICAgc3VtbWFyeS5jcmVhdGVTcGFuKHtcbiAgICAgIHRleHQ6IFwiVG90YWwgXCIsXG4gICAgfSkuY3JlYXRlRWwoXCJzdHJvbmdcIiwgeyB0ZXh0OiB0aGlzLnBsdWdpbi5mb3JtYXROdW1iZXIodG90YWwpIH0pO1xuICAgIHN1bW1hcnkuY3JlYXRlU3Bhbih7XG4gICAgICB0ZXh0OiBgJHthY3RpdmVMYWJlbH0gYCxcbiAgICB9KS5jcmVhdGVFbChcInN0cm9uZ1wiLCB7IHRleHQ6IHRoaXMucGx1Z2luLmZvcm1hdE51bWJlcihhY3RpdmVDb3VudCkgfSk7XG4gICAgc3VtbWFyeS5jcmVhdGVTcGFuKHtcbiAgICAgIHRleHQ6IFwiQmVzdCBcIixcbiAgICB9KS5jcmVhdGVFbChcInN0cm9uZ1wiLCB7IHRleHQ6IHRoaXMucGx1Z2luLmZvcm1hdE51bWJlcihtYXhWYWx1ZSkgfSk7XG4gIH1cblxuICBnZXRNb250aERheXNUb1JlbmRlcih2YWx1ZXNCeURhdGU6IFJlY29yZDxzdHJpbmcsIG51bWJlcj4sIHZpc2libGVEYXRlOiBEYXRlKSB7XG4gICAgY29uc3QgZGF5czogQXJyYXk8e1xuICAgICAgZGF0ZTogRGF0ZTtcbiAgICAgIGRhdGVLZXk6IHN0cmluZztcbiAgICAgIHZhbHVlOiBudW1iZXI7XG4gICAgICBpbk1vbnRoOiBib29sZWFuO1xuICAgIH0+ID0gW107XG4gICAgY29uc3QgbW9udGggPSB2aXNpYmxlRGF0ZS5nZXRNb250aCgpO1xuICAgIGNvbnN0IGZpcnN0T2ZNb250aCA9IG5ldyBEYXRlKHZpc2libGVEYXRlLmdldEZ1bGxZZWFyKCksIG1vbnRoLCAxKTtcbiAgICBjb25zdCBsYXN0T2ZNb250aCA9IG5ldyBEYXRlKHZpc2libGVEYXRlLmdldEZ1bGxZZWFyKCksIG1vbnRoICsgMSwgMCk7XG5cbiAgICBjb25zdCBmaXJzdERhdGUgPSBuZXcgRGF0ZShmaXJzdE9mTW9udGgpO1xuICAgIGNvbnN0IGZpcnN0V2Vla2RheSA9IChmaXJzdE9mTW9udGguZ2V0RGF5KCkgKyA2KSAlIDc7XG4gICAgZmlyc3REYXRlLnNldERhdGUoZmlyc3RPZk1vbnRoLmdldERhdGUoKSAtIGZpcnN0V2Vla2RheSk7XG4gICAgY29uc3QgbGFzdERhdGUgPSBuZXcgRGF0ZShsYXN0T2ZNb250aCk7XG4gICAgY29uc3QgbGFzdFdlZWtkYXkgPSAobGFzdE9mTW9udGguZ2V0RGF5KCkgKyA2KSAlIDc7XG4gICAgbGFzdERhdGUuc2V0RGF0ZShsYXN0T2ZNb250aC5nZXREYXRlKCkgKyAoNiAtIGxhc3RXZWVrZGF5KSk7XG5cbiAgICBmb3IgKFxuICAgICAgY29uc3QgZGF0ZSA9IG5ldyBEYXRlKGZpcnN0RGF0ZSk7XG4gICAgICBkYXRlIDw9IGxhc3REYXRlO1xuICAgICAgZGF0ZS5zZXREYXRlKGRhdGUuZ2V0RGF0ZSgpICsgMSlcbiAgICApIHtcbiAgICAgIGNvbnN0IGN1cnJlbnQgPSBuZXcgRGF0ZShkYXRlKTtcbiAgICAgIGNvbnN0IGRhdGVLZXkgPSBsb2NhbERhdGVLZXkoZGF0ZSk7XG4gICAgICBkYXlzLnB1c2goe1xuICAgICAgICBkYXRlOiBjdXJyZW50LFxuICAgICAgICBkYXRlS2V5LFxuICAgICAgICB2YWx1ZTogdmFsdWVzQnlEYXRlW2RhdGVLZXldID8/IDAsXG4gICAgICAgIGluTW9udGg6IGN1cnJlbnQuZ2V0TW9udGgoKSA9PT0gbW9udGgsXG4gICAgICB9KTtcbiAgICB9XG5cbiAgICByZXR1cm4gZGF5cztcbiAgfVxuXG4gIGdldEhvdXJzVG9SZW5kZXIodmFsdWVzQnlIb3VyOiBSZWNvcmQ8c3RyaW5nLCBudW1iZXI+KSB7XG4gICAgY29uc3QgaG91cnM6IEFycmF5PHsgaG91cjogc3RyaW5nOyB2YWx1ZTogbnVtYmVyIH0+ID0gW107XG4gICAgZm9yIChsZXQgaG91ciA9IDA7IGhvdXIgPCAyNDsgaG91cisrKSB7XG4gICAgICBjb25zdCBob3VyS2V5ID0gU3RyaW5nKGhvdXIpLnBhZFN0YXJ0KDIsIFwiMFwiKTtcbiAgICAgIGhvdXJzLnB1c2goe1xuICAgICAgICBob3VyOiBob3VyS2V5LFxuICAgICAgICB2YWx1ZTogdmFsdWVzQnlIb3VyW2hvdXJLZXldID8/IDAsXG4gICAgICB9KTtcbiAgICB9XG5cbiAgICByZXR1cm4gaG91cnM7XG4gIH1cblxuICBnZXRZZWFyTW9udGhzVG9SZW5kZXIodmFsdWVzQnlEYXRlOiBSZWNvcmQ8c3RyaW5nLCBudW1iZXI+LCB2aXNpYmxlRGF0ZTogRGF0ZSkge1xuICAgIGNvbnN0IHllYXIgPSB2aXNpYmxlRGF0ZS5nZXRGdWxsWWVhcigpO1xuICAgIGNvbnN0IG1vbnRoczogQXJyYXk8eyBtb250aDogbnVtYmVyOyBsYWJlbDogc3RyaW5nOyB2YWx1ZTogbnVtYmVyIH0+ID0gW107XG5cbiAgICBmb3IgKGxldCBtb250aCA9IDA7IG1vbnRoIDwgMTI7IG1vbnRoKyspIHtcbiAgICAgIGxldCB2YWx1ZSA9IDA7XG4gICAgICBmb3IgKGNvbnN0IFtkYXRlS2V5LCBkYXRlVmFsdWVdIG9mIE9iamVjdC5lbnRyaWVzKHZhbHVlc0J5RGF0ZSkpIHtcbiAgICAgICAgY29uc3QgcGFydHMgPSBwYXJzZUFjdGl2aXR5RGF5S2V5KGRhdGVLZXkpO1xuICAgICAgICBpZiAoIXBhcnRzIHx8IHBhcnRzLnllYXIgIT09IHllYXIgfHwgcGFydHMubW9udGggIT09IG1vbnRoICsgMSkgY29udGludWU7XG4gICAgICAgIHZhbHVlICs9IGRhdGVWYWx1ZTtcbiAgICAgIH1cblxuICAgICAgY29uc3QgbGFiZWwgPSBuZXcgRGF0ZSh5ZWFyLCBtb250aCwgMSkudG9Mb2NhbGVEYXRlU3RyaW5nKHVuZGVmaW5lZCwge1xuICAgICAgICBtb250aDogXCJzaG9ydFwiLFxuICAgICAgfSk7XG4gICAgICBtb250aHMucHVzaCh7IG1vbnRoLCBsYWJlbCwgdmFsdWUgfSk7XG4gICAgfVxuXG4gICAgcmV0dXJuIG1vbnRocztcbiAgfVxuXG4gIGZvcm1hdFZpc2libGVEYXRlKCk6IHN0cmluZyB7XG4gICAgaWYgKHRoaXMudmlld01vZGUgPT09IFwieWVhclwiKSB7XG4gICAgICByZXR1cm4gU3RyaW5nKHRoaXMudmlzaWJsZURhdGUuZ2V0RnVsbFllYXIoKSk7XG4gICAgfVxuXG4gICAgaWYgKHRoaXMudmlld01vZGUgPT09IFwibW9udGhcIikge1xuICAgICAgcmV0dXJuIHRoaXMudmlzaWJsZURhdGUudG9Mb2NhbGVEYXRlU3RyaW5nKHVuZGVmaW5lZCwge1xuICAgICAgICBtb250aDogXCJsb25nXCIsXG4gICAgICAgIHllYXI6IFwibnVtZXJpY1wiLFxuICAgICAgfSk7XG4gICAgfVxuXG4gICAgcmV0dXJuIHRoaXMudmlzaWJsZURhdGUudG9Mb2NhbGVEYXRlU3RyaW5nKHVuZGVmaW5lZCwge1xuICAgICAgbW9udGg6IFwic2hvcnRcIixcbiAgICAgIGRheTogXCJudW1lcmljXCIsXG4gICAgICB5ZWFyOiBcIm51bWVyaWNcIixcbiAgICB9KTtcbiAgfVxuXG4gIGZvcm1hdFZpc2libGVXZWVrZGF5KCk6IHN0cmluZyB7XG4gICAgaWYgKHRoaXMudmlld01vZGUgPT09IFwieWVhclwiKSByZXR1cm4gXCJZZWFyXCI7XG4gICAgaWYgKHRoaXMudmlld01vZGUgPT09IFwibW9udGhcIikgcmV0dXJuIFwiTW9udGhcIjtcblxuICAgIHJldHVybiB0aGlzLnZpc2libGVEYXRlLnRvTG9jYWxlRGF0ZVN0cmluZyh1bmRlZmluZWQsIHtcbiAgICAgIHdlZWtkYXk6IFwibG9uZ1wiLFxuICAgIH0pO1xuICB9XG5cbiAgZ2V0Q2VsbExhYmVsKGRhdGVLZXk6IHN0cmluZywgdmFsdWU6IG51bWJlcik6IHN0cmluZyB7XG4gICAgY29uc3QgbWV0cmljID1cbiAgICAgIHRoaXMucGx1Z2luLnNldHRpbmdzLm1ldHJpYyA9PT0gXCJ3b3Jkc1dyaXR0ZW5cIiA/IFwid29yZHNcIiA6IFwiZmlsZSBlZGl0c1wiO1xuICAgIHJldHVybiBgJHtkYXRlS2V5fTogJHt0aGlzLnBsdWdpbi5mb3JtYXROdW1iZXIodmFsdWUpfSAke21ldHJpY31gO1xuICB9XG5cbiAgZ2V0SG91ckxhYmVsKGhvdXI6IHN0cmluZywgdmFsdWU6IG51bWJlcik6IHN0cmluZyB7XG4gICAgY29uc3QgbWV0cmljID1cbiAgICAgIHRoaXMucGx1Z2luLnNldHRpbmdzLm1ldHJpYyA9PT0gXCJ3b3Jkc1dyaXR0ZW5cIiA/IFwid29yZHNcIiA6IFwiZmlsZSBlZGl0c1wiO1xuICAgIHJldHVybiBgJHtob3VyfTowMDogJHt0aGlzLnBsdWdpbi5mb3JtYXROdW1iZXIodmFsdWUpfSAke21ldHJpY31gO1xuICB9XG5cbiAgZ2V0Q2VsbENvbG9yKHZhbHVlOiBudW1iZXIsIG1heFZhbHVlOiBudW1iZXIpOiBzdHJpbmcge1xuICAgIGlmICh2YWx1ZSA8PSAwIHx8IG1heFZhbHVlIDw9IDApIHJldHVybiB0aGlzLnBsdWdpbi5zZXR0aW5ncy5jb2xvck5vbmU7XG5cbiAgICBjb25zdCBpbnRlbnNpdHkgPSBNYXRoLm1heCgwLjE1LCB2YWx1ZSAvIG1heFZhbHVlKTtcbiAgICByZXR1cm4gdGhpcy5taXhDb2xvcnMoXG4gICAgICB0aGlzLnBsdWdpbi5zZXR0aW5ncy5jb2xvckxvdyxcbiAgICAgIHRoaXMucGx1Z2luLnNldHRpbmdzLmNvbG9ySGlnaCxcbiAgICAgIGludGVuc2l0eVxuICAgICk7XG4gIH1cblxuICBtaXhDb2xvcnMobG93OiBzdHJpbmcsIGhpZ2g6IHN0cmluZywgYW1vdW50OiBudW1iZXIpOiBzdHJpbmcge1xuICAgIGNvbnN0IGZyb20gPSB0aGlzLmhleFRvUmdiKGxvdyk7XG4gICAgY29uc3QgdG8gPSB0aGlzLmhleFRvUmdiKGhpZ2gpO1xuICAgIGlmICghZnJvbSB8fCAhdG8pIHJldHVybiBoaWdoO1xuXG4gICAgY29uc3QgY2xhbXBlZCA9IE1hdGgubWF4KDAsIE1hdGgubWluKDEsIGFtb3VudCkpO1xuICAgIGNvbnN0IHJlZCA9IE1hdGgucm91bmQoZnJvbS5yZWQgKyAodG8ucmVkIC0gZnJvbS5yZWQpICogY2xhbXBlZCk7XG4gICAgY29uc3QgZ3JlZW4gPSBNYXRoLnJvdW5kKGZyb20uZ3JlZW4gKyAodG8uZ3JlZW4gLSBmcm9tLmdyZWVuKSAqIGNsYW1wZWQpO1xuICAgIGNvbnN0IGJsdWUgPSBNYXRoLnJvdW5kKGZyb20uYmx1ZSArICh0by5ibHVlIC0gZnJvbS5ibHVlKSAqIGNsYW1wZWQpO1xuICAgIHJldHVybiBgcmdiKCR7cmVkfSwgJHtncmVlbn0sICR7Ymx1ZX0pYDtcbiAgfVxuXG4gIGhleFRvUmdiKHZhbHVlOiBzdHJpbmcpIHtcbiAgICBjb25zdCBub3JtYWxpemVkID0gdmFsdWUudHJpbSgpLnJlcGxhY2UoL14jLywgXCJcIik7XG4gICAgaWYgKCEvXlswLTlhLWZBLUZdezZ9JC8udGVzdChub3JtYWxpemVkKSkgcmV0dXJuIG51bGw7XG5cbiAgICByZXR1cm4ge1xuICAgICAgcmVkOiBwYXJzZUludChub3JtYWxpemVkLnNsaWNlKDAsIDIpLCAxNiksXG4gICAgICBncmVlbjogcGFyc2VJbnQobm9ybWFsaXplZC5zbGljZSgyLCA0KSwgMTYpLFxuICAgICAgYmx1ZTogcGFyc2VJbnQobm9ybWFsaXplZC5zbGljZSg0LCA2KSwgMTYpLFxuICAgIH07XG4gIH1cbn1cblxuY2xhc3MgQWN0aXZpdHlIZWF0bWFwU2V0dGluZ1RhYiBleHRlbmRzIFBsdWdpblNldHRpbmdUYWIge1xuICBwbHVnaW46IEFjdGl2aXR5SGVhdG1hcFBsdWdpbjtcblxuICBjb25zdHJ1Y3RvcihhcHA6IEFwcCwgcGx1Z2luOiBBY3Rpdml0eUhlYXRtYXBQbHVnaW4pIHtcbiAgICBzdXBlcihhcHAsIHBsdWdpbik7XG4gICAgdGhpcy5wbHVnaW4gPSBwbHVnaW47XG4gIH1cblxuICBhZGRDb2xvclNldHRpbmcoXG4gICAgY29udGFpbmVyRWw6IEhUTUxFbGVtZW50LFxuICAgIG5hbWU6IHN0cmluZyxcbiAgICBwbGFjZWhvbGRlcjogc3RyaW5nLFxuICAgIGdldFZhbHVlOiAoKSA9PiBzdHJpbmcsXG4gICAgc2V0VmFsdWU6ICh2YWx1ZTogc3RyaW5nKSA9PiB2b2lkXG4gICkge1xuICAgIGxldCB0ZXh0SW5wdXQ6IHsgc2V0VmFsdWUodmFsdWU6IHN0cmluZyk6IHVua25vd24gfSB8IG51bGwgPSBudWxsO1xuXG4gICAgbmV3IFNldHRpbmcoY29udGFpbmVyRWwpXG4gICAgICAuc2V0TmFtZShuYW1lKVxuICAgICAgLmFkZFRleHQoKHRleHQpID0+IHtcbiAgICAgICAgdGV4dElucHV0ID0gdGV4dDtcbiAgICAgICAgdGV4dFxuICAgICAgICAgIC5zZXRQbGFjZWhvbGRlcihwbGFjZWhvbGRlcilcbiAgICAgICAgICAuc2V0VmFsdWUoZ2V0VmFsdWUoKSlcbiAgICAgICAgICAub25DaGFuZ2UoYXN5bmMgKHZhbHVlKSA9PiB7XG4gICAgICAgICAgICBjb25zdCBuZXh0VmFsdWUgPSB2YWx1ZS50cmltKCkgfHwgcGxhY2Vob2xkZXI7XG4gICAgICAgICAgICBzZXRWYWx1ZShuZXh0VmFsdWUpO1xuICAgICAgICAgICAgYXdhaXQgdGhpcy5wbHVnaW4uc2F2ZVNldHRpbmdzKCk7XG4gICAgICAgICAgfSk7XG4gICAgICB9KVxuICAgICAgLmFkZENvbG9yUGlja2VyKChwaWNrZXIpID0+XG4gICAgICAgIHBpY2tlci5zZXRWYWx1ZShnZXRWYWx1ZSgpKS5vbkNoYW5nZShhc3luYyAodmFsdWUpID0+IHtcbiAgICAgICAgICBzZXRWYWx1ZSh2YWx1ZSk7XG4gICAgICAgICAgdGV4dElucHV0Py5zZXRWYWx1ZSh2YWx1ZSk7XG4gICAgICAgICAgYXdhaXQgdGhpcy5wbHVnaW4uc2F2ZVNldHRpbmdzKCk7XG4gICAgICAgIH0pXG4gICAgICApO1xuICB9XG5cbiAgZGlzcGxheSgpIHtcbiAgICBjb25zdCB7IGNvbnRhaW5lckVsIH0gPSB0aGlzO1xuICAgIGNvbnRhaW5lckVsLmVtcHR5KCk7XG4gICAgY29udGFpbmVyRWwuY3JlYXRlRWwoXCJoMlwiLCB7IHRleHQ6IFwiSGVhdG1hcCBTZXR0aW5nc1wiIH0pO1xuXG4gICAgbmV3IFNldHRpbmcoY29udGFpbmVyRWwpXG4gICAgICAuc2V0TmFtZShcIkRlZmF1bHQgTWV0cmljXCIpXG4gICAgICAuc2V0RGVzYyhcIkNob29zZSB3aGljaCBhY3Rpdml0eSB2YWx1ZSB0aGUgaGVhdG1hcCBvcGVucyB3aXRoLlwiKVxuICAgICAgLmFkZERyb3Bkb3duKChkcm9wZG93bikgPT5cbiAgICAgICAgZHJvcGRvd25cbiAgICAgICAgICAuYWRkT3B0aW9ucyh7XG4gICAgICAgICAgICBmaWxlRWRpdHM6IFwiRmlsZXMgZWRpdGVkXCIsXG4gICAgICAgICAgICB3b3Jkc1dyaXR0ZW46IFwiV29yZHMgd3JpdHRlblwiLFxuICAgICAgICAgIH0pXG4gICAgICAgICAgLnNldFZhbHVlKHRoaXMucGx1Z2luLnNldHRpbmdzLm1ldHJpYylcbiAgICAgICAgICAub25DaGFuZ2UoYXN5bmMgKHZhbHVlKSA9PiB7XG4gICAgICAgICAgICB0aGlzLnBsdWdpbi5zZXR0aW5ncy5tZXRyaWMgPSB2YWx1ZSBhcyBIZWF0bWFwTWV0cmljO1xuICAgICAgICAgICAgYXdhaXQgdGhpcy5wbHVnaW4uc2F2ZVNldHRpbmdzKCk7XG4gICAgICAgICAgfSlcbiAgICAgICk7XG5cbiAgICBuZXcgU2V0dGluZyhjb250YWluZXJFbClcbiAgICAgIC5zZXROYW1lKFwiRGF5cyBUbyBTaG93XCIpXG4gICAgICAuc2V0RGVzYyhcIkhvdyBtYW55IHJlY2VudCBkYXlzIHNob3VsZCBiZSB2aXNpYmxlIGluIHRoZSBoZWF0bWFwLlwiKVxuICAgICAgLmFkZFRleHQoKHRleHQpID0+XG4gICAgICAgIHRleHRcbiAgICAgICAgICAuc2V0UGxhY2Vob2xkZXIoXCIzNjVcIilcbiAgICAgICAgICAuc2V0VmFsdWUoU3RyaW5nKHRoaXMucGx1Z2luLnNldHRpbmdzLmRheXNUb1Nob3cpKVxuICAgICAgICAgIC5vbkNoYW5nZShhc3luYyAodmFsdWUpID0+IHtcbiAgICAgICAgICAgIGNvbnN0IHBhcnNlZCA9IE51bWJlci5wYXJzZUludCh2YWx1ZSwgMTApO1xuICAgICAgICAgICAgdGhpcy5wbHVnaW4uc2V0dGluZ3MuZGF5c1RvU2hvdyA9IE51bWJlci5pc0Zpbml0ZShwYXJzZWQpXG4gICAgICAgICAgICAgID8gTWF0aC5tYXgoNywgTWF0aC5taW4oNzMwLCBwYXJzZWQpKVxuICAgICAgICAgICAgICA6IERFRkFVTFRfU0VUVElOR1MuZGF5c1RvU2hvdztcbiAgICAgICAgICAgIGF3YWl0IHRoaXMucGx1Z2luLnNhdmVTZXR0aW5ncygpO1xuICAgICAgICAgIH0pXG4gICAgICApO1xuXG4gICAgbmV3IFNldHRpbmcoY29udGFpbmVyRWwpXG4gICAgICAuc2V0TmFtZShcIldvcmRzQ291bnQgUGx1Z2luIElEXCIpXG4gICAgICAuc2V0RGVzYyhcIlVzZWQgdG8gZmluZCBXb3Jkc0NvdW50J3MgZGF0YWJhc2UuanNvbiB3aGVuIG5vIHBhdGggb3ZlcnJpZGUgaXMgc2V0LlwiKVxuICAgICAgLmFkZFRleHQoKHRleHQpID0+XG4gICAgICAgIHRleHRcbiAgICAgICAgICAuc2V0VmFsdWUodGhpcy5wbHVnaW4uc2V0dGluZ3Mud29yZHNDb3VudFBsdWdpbklkKVxuICAgICAgICAgIC5vbkNoYW5nZShhc3luYyAodmFsdWUpID0+IHtcbiAgICAgICAgICAgIHRoaXMucGx1Z2luLnNldHRpbmdzLndvcmRzQ291bnRQbHVnaW5JZCA9XG4gICAgICAgICAgICAgIHZhbHVlLnRyaW0oKSB8fCBERUZBVUxUX1NFVFRJTkdTLndvcmRzQ291bnRQbHVnaW5JZDtcbiAgICAgICAgICAgIGF3YWl0IHRoaXMucGx1Z2luLnNhdmVTZXR0aW5ncygpO1xuICAgICAgICAgIH0pXG4gICAgICApO1xuXG4gICAgbmV3IFNldHRpbmcoY29udGFpbmVyRWwpXG4gICAgICAuc2V0TmFtZShcIldvcmRzQ291bnQgRGF0YWJhc2UgUGF0aFwiKVxuICAgICAgLnNldERlc2MoXCJPcHRpb25hbCB2YXVsdC1yZWxhdGl2ZSBwYXRoLCBzdWNoIGFzIC5vYnNpZGlhbi9wbHVnaW5zL1dvcmRzQ291bnQuYS5vc3MvZGF0YWJhc2UuanNvbi5cIilcbiAgICAgIC5hZGRUZXh0KCh0ZXh0KSA9PlxuICAgICAgICB0ZXh0XG4gICAgICAgICAgLnNldFBsYWNlaG9sZGVyKFwiQXV0by1kZXRlY3QgZnJvbSBwbHVnaW4gSURcIilcbiAgICAgICAgICAuc2V0VmFsdWUodGhpcy5wbHVnaW4uc2V0dGluZ3Mud29yZHNDb3VudERhdGFiYXNlUGF0aClcbiAgICAgICAgICAub25DaGFuZ2UoYXN5bmMgKHZhbHVlKSA9PiB7XG4gICAgICAgICAgICB0aGlzLnBsdWdpbi5zZXR0aW5ncy53b3Jkc0NvdW50RGF0YWJhc2VQYXRoID0gdmFsdWUudHJpbSgpO1xuICAgICAgICAgICAgYXdhaXQgdGhpcy5wbHVnaW4uc2F2ZVNldHRpbmdzKCk7XG4gICAgICAgICAgfSlcbiAgICAgICk7XG5cbiAgICB0aGlzLmFkZENvbG9yU2V0dGluZyhcbiAgICAgIGNvbnRhaW5lckVsLFxuICAgICAgXCJObyBBY3Rpdml0eSBDb2xvclwiLFxuICAgICAgREVGQVVMVF9TRVRUSU5HUy5jb2xvck5vbmUsXG4gICAgICAoKSA9PiB0aGlzLnBsdWdpbi5zZXR0aW5ncy5jb2xvck5vbmUsXG4gICAgICAodmFsdWUpID0+ICh0aGlzLnBsdWdpbi5zZXR0aW5ncy5jb2xvck5vbmUgPSB2YWx1ZSlcbiAgICApO1xuXG4gICAgdGhpcy5hZGRDb2xvclNldHRpbmcoXG4gICAgICBjb250YWluZXJFbCxcbiAgICAgIFwiTG93IEFjdGl2aXR5IENvbG9yXCIsXG4gICAgICBERUZBVUxUX1NFVFRJTkdTLmNvbG9yTG93LFxuICAgICAgKCkgPT4gdGhpcy5wbHVnaW4uc2V0dGluZ3MuY29sb3JMb3csXG4gICAgICAodmFsdWUpID0+ICh0aGlzLnBsdWdpbi5zZXR0aW5ncy5jb2xvckxvdyA9IHZhbHVlKVxuICAgICk7XG5cbiAgICB0aGlzLmFkZENvbG9yU2V0dGluZyhcbiAgICAgIGNvbnRhaW5lckVsLFxuICAgICAgXCJIaWdoIEFjdGl2aXR5IENvbG9yXCIsXG4gICAgICBERUZBVUxUX1NFVFRJTkdTLmNvbG9ySGlnaCxcbiAgICAgICgpID0+IHRoaXMucGx1Z2luLnNldHRpbmdzLmNvbG9ySGlnaCxcbiAgICAgICh2YWx1ZSkgPT4gKHRoaXMucGx1Z2luLnNldHRpbmdzLmNvbG9ySGlnaCA9IHZhbHVlKVxuICAgICk7XG4gIH1cbn1cbiIsICJleHBvcnQgaW50ZXJmYWNlIEFjdGl2aXR5SG91ciB7XG4gIGZpbGVFZGl0czogbnVtYmVyO1xufVxuXG5leHBvcnQgaW50ZXJmYWNlIEFjdGl2aXR5RGF5IHtcbiAgZmlsZUVkaXRzOiBudW1iZXI7XG4gIGhvdXJzPzogUmVjb3JkPHN0cmluZywgQWN0aXZpdHlIb3VyPjtcbn1cblxuZXhwb3J0IGludGVyZmFjZSBBY3Rpdml0eURhdGFiYXNlIHtcbiAgW2RhdGU6IHN0cmluZ106IEFjdGl2aXR5RGF5O1xufVxuXG5leHBvcnQgaW50ZXJmYWNlIEFjdGl2aXR5U291cmNlIHtcbiAgYnlMb2NhbERheSgpOiBQcm9taXNlPFJlY29yZDxzdHJpbmcsIG51bWJlcj4+O1xuICBieUxvY2FsSG91cihkYXlLZXk6IHN0cmluZyk6IFByb21pc2U8UmVjb3JkPHN0cmluZywgbnVtYmVyPj47XG59XG5cbmV4cG9ydCBjbGFzcyBGaWxlRWRpdEFjdGl2aXR5U291cmNlIGltcGxlbWVudHMgQWN0aXZpdHlTb3VyY2Uge1xuICBwcml2YXRlIHJlYWRvbmx5IGRhdGFiYXNlOiAoKSA9PiBBY3Rpdml0eURhdGFiYXNlO1xuXG4gIGNvbnN0cnVjdG9yKGRhdGFiYXNlOiAoKSA9PiBBY3Rpdml0eURhdGFiYXNlKSB7XG4gICAgdGhpcy5kYXRhYmFzZSA9IGRhdGFiYXNlO1xuICB9XG5cbiAgYXN5bmMgYnlMb2NhbERheSgpOiBQcm9taXNlPFJlY29yZDxzdHJpbmcsIG51bWJlcj4+IHtcbiAgICBjb25zdCByZXN1bHQ6IFJlY29yZDxzdHJpbmcsIG51bWJlcj4gPSB7fTtcbiAgICBmb3IgKGNvbnN0IFtkYXRlLCBkYXldIG9mIE9iamVjdC5lbnRyaWVzKHRoaXMuZGF0YWJhc2UoKSkpIHtcbiAgICAgIHJlc3VsdFtkYXRlXSA9IGRheS5maWxlRWRpdHMgfHwgMDtcbiAgICB9XG4gICAgcmV0dXJuIHJlc3VsdDtcbiAgfVxuXG4gIGFzeW5jIGJ5TG9jYWxIb3VyKGRheUtleTogc3RyaW5nKTogUHJvbWlzZTxSZWNvcmQ8c3RyaW5nLCBudW1iZXI+PiB7XG4gICAgY29uc3QgcmVzdWx0OiBSZWNvcmQ8c3RyaW5nLCBudW1iZXI+ID0ge307XG4gICAgY29uc3QgaG91cnMgPSB0aGlzLmRhdGFiYXNlKClbZGF5S2V5XT8uaG91cnMgPz8ge307XG4gICAgZm9yIChjb25zdCBbaG91ciwgdmFsdWVdIG9mIE9iamVjdC5lbnRyaWVzKGhvdXJzKSkge1xuICAgICAgcmVzdWx0W2hvdXJdID0gdmFsdWUuZmlsZUVkaXRzIHx8IDA7XG4gICAgfVxuICAgIHJldHVybiByZXN1bHQ7XG4gIH1cbn1cbiIsICJmdW5jdGlvbiBwYWQodmFsdWU6IG51bWJlcik6IHN0cmluZyB7XG4gIHJldHVybiBTdHJpbmcodmFsdWUpLnBhZFN0YXJ0KDIsIFwiMFwiKTtcbn1cblxuZXhwb3J0IGZ1bmN0aW9uIGxvY2FsRGF0ZUtleShkYXRlOiBEYXRlKTogc3RyaW5nIHtcbiAgcmV0dXJuIGAke2RhdGUuZ2V0RnVsbFllYXIoKX0tJHtwYWQoZGF0ZS5nZXRNb250aCgpICsgMSl9LSR7cGFkKGRhdGUuZ2V0RGF0ZSgpKX1gO1xufVxuXG5leHBvcnQgZnVuY3Rpb24gbG9jYWxIb3VyS2V5KGRhdGU6IERhdGUpOiBzdHJpbmcge1xuICByZXR1cm4gcGFkKGRhdGUuZ2V0SG91cnMoKSk7XG59XG5cbmV4cG9ydCBpbnRlcmZhY2UgQWN0aXZpdHlEYXlQYXJ0cyB7XG4gIHllYXI6IG51bWJlcjtcbiAgbW9udGg6IG51bWJlcjtcbiAgZGF5OiBudW1iZXI7XG59XG5cbmV4cG9ydCBmdW5jdGlvbiBwYXJzZUFjdGl2aXR5RGF5S2V5KGtleTogc3RyaW5nKTogQWN0aXZpdHlEYXlQYXJ0cyB8IG51bGwge1xuICBjb25zdCBtYXRjaCA9IC9eKFxcZHs0fSktKFxcZHsyfSktKFxcZHsyfSkkLy5leGVjKGtleSk7XG4gIGlmICghbWF0Y2gpIHJldHVybiBudWxsO1xuXG4gIGNvbnN0IFt5ZWFyLCBtb250aCwgZGF5XSA9IG1hdGNoLnNsaWNlKDEpLm1hcChOdW1iZXIpO1xuICBjb25zdCBkYXRlID0gbmV3IERhdGUoeWVhciwgbW9udGggLSAxLCBkYXkpO1xuICBpZiAoXG4gICAgZGF0ZS5nZXRGdWxsWWVhcigpICE9PSB5ZWFyIHx8XG4gICAgZGF0ZS5nZXRNb250aCgpICE9PSBtb250aCAtIDEgfHxcbiAgICBkYXRlLmdldERhdGUoKSAhPT0gZGF5XG4gICkge1xuICAgIHJldHVybiBudWxsO1xuICB9XG5cbiAgcmV0dXJuIHsgeWVhciwgbW9udGgsIGRheSB9O1xufVxuIiwgImltcG9ydCB7IGxvY2FsRGF0ZUtleSwgbG9jYWxIb3VyS2V5IH0gZnJvbSBcIi4vbG9jYWwtZGF5LnRzXCI7XG5pbXBvcnQgdHlwZSB7IEFjdGl2aXR5U291cmNlIH0gZnJvbSBcIi4vYWN0aXZpdHktc291cmNlLnRzXCI7XG5cbmV4cG9ydCBpbnRlcmZhY2UgVGV4dEZpbGVBZGFwdGVyIHtcbiAgZXhpc3RzKHBhdGg6IHN0cmluZyk6IFByb21pc2U8Ym9vbGVhbj47XG4gIHJlYWQocGF0aDogc3RyaW5nKTogUHJvbWlzZTxzdHJpbmc+O1xuICAvKiogT3B0aW9uYWw6IGVuYWJsZXMgYW4gbXRpbWUta2V5ZWQgY2FjaGUgb2YgcGFyc2VkIHNlc3Npb25zLiAqL1xuICBzdGF0PyhwYXRoOiBzdHJpbmcpOiBQcm9taXNlPHsgbXRpbWU6IG51bWJlciB9IHwgbnVsbD47XG59XG5cbmV4cG9ydCBpbnRlcmZhY2UgV29yZHNDb3VudEFkYXB0ZXJEZXBzIHtcbiAgZmlsZXM6IFRleHRGaWxlQWRhcHRlcjtcbiAgZGF0YWJhc2VQYXRoOiBzdHJpbmc7XG4gIG9uVW5hdmFpbGFibGU/OiAoKSA9PiB2b2lkO1xufVxuXG4vKipcbiAqIEEgc2Vzc2lvbiB2YWxpZGF0ZWQgYWdhaW5zdCB0aGUgZmllbGRzIHRoYXQgZ2F0ZSBvdXIgcmVhZGluZywgd2l0aCBpdHNcbiAqIHN0YXJ0IHRpbWVzdGFtcCBwYXJzZWQgb25jZS4gV29yZHNDb3VudCdzIGRhdGFiYXNlIHRvcC1sZXZlbCBrZXlzIGFyZSBhXG4gKiBzdG9yYWdlIGluZGV4LCBub3QgdGhlIHNvdXJjZSBvZiB0cnV0aCBmb3IgZ3JvdXBpbmcgKEhlYXRtYXAgQURSLTAwMDEsXG4gKiBXb3Jkc0NvdW50IEFEUi0wMDAxKS4gYG1ldHJpY3MuZHVyYXRpb25gIGlzIHBhcnQgb2YgdGhlIHVwc3RyZWFtIHNjaGVtYVxuICogYnV0IGlzIG5vdCBjb25zdW1lZCwgc28gaXQgaXMgZGVsaWJlcmF0ZWx5IG5vdCBnYXRlZCBoZXJlLlxuICovXG5pbnRlcmZhY2UgTm9ybWFsaXplZFNlc3Npb24ge1xuICBzdGFydDogRGF0ZTtcbiAgd29yZENvdW50OiBudW1iZXI7XG59XG5cbmZ1bmN0aW9uIGlzUGxhaW5PYmplY3QodmFsdWU6IHVua25vd24pOiB2YWx1ZSBpcyBSZWNvcmQ8c3RyaW5nLCB1bmtub3duPiB7XG4gIHJldHVybiB0eXBlb2YgdmFsdWUgPT09IFwib2JqZWN0XCIgJiYgdmFsdWUgIT09IG51bGwgJiYgIUFycmF5LmlzQXJyYXkodmFsdWUpO1xufVxuXG5mdW5jdGlvbiBpc0Zpbml0ZU5vbk5lZ2F0aXZlKHZhbHVlOiB1bmtub3duKTogdmFsdWUgaXMgbnVtYmVyIHtcbiAgcmV0dXJuIHR5cGVvZiB2YWx1ZSA9PT0gXCJudW1iZXJcIiAmJiBOdW1iZXIuaXNGaW5pdGUodmFsdWUpICYmIHZhbHVlID49IDA7XG59XG5cbmZ1bmN0aW9uIGFkZEtleWVkKHJlc3VsdDogUmVjb3JkPHN0cmluZywgbnVtYmVyPiwga2V5OiBzdHJpbmcsIHZhbHVlOiBudW1iZXIpIHtcbiAgcmVzdWx0W2tleV0gPSAocmVzdWx0W2tleV0gPz8gMCkgKyB2YWx1ZTtcbn1cblxuZnVuY3Rpb24gbm9ybWFsaXplU2Vzc2lvbnMocGFyc2VkOiB1bmtub3duKTogTm9ybWFsaXplZFNlc3Npb25bXSB7XG4gIGlmICghaXNQbGFpbk9iamVjdChwYXJzZWQpKSByZXR1cm4gW107XG5cbiAgY29uc3Qgc2Vzc2lvbnM6IE5vcm1hbGl6ZWRTZXNzaW9uW10gPSBbXTtcbiAgZm9yIChjb25zdCBidWNrZXQgb2YgT2JqZWN0LnZhbHVlcyhwYXJzZWQpKSB7XG4gICAgaWYgKCFBcnJheS5pc0FycmF5KGJ1Y2tldCkpIGNvbnRpbnVlO1xuXG4gICAgZm9yIChjb25zdCBzZXNzaW9uIG9mIGJ1Y2tldCkge1xuICAgICAgaWYgKCFpc1BsYWluT2JqZWN0KHNlc3Npb24pKSBjb250aW51ZTtcblxuICAgICAgY29uc3QgeyBzY2hlbWFWZXJzaW9uLCBzZXNzaW9uOiBpZCwgc3RhcnQsIHR5cGUsIG1ldHJpY3MgfSA9IHNlc3Npb247XG4gICAgICBpZiAoc2NoZW1hVmVyc2lvbiAhPT0gMSkgY29udGludWU7XG4gICAgICBpZiAodHlwZW9mIGlkICE9PSBcInN0cmluZ1wiIHx8IGlkLmxlbmd0aCA9PT0gMCkgY29udGludWU7XG4gICAgICBpZiAodHlwZSAhPT0gXCJjb3VudFwiKSBjb250aW51ZTtcbiAgICAgIGlmICh0eXBlb2Ygc3RhcnQgIT09IFwic3RyaW5nXCIpIGNvbnRpbnVlO1xuXG4gICAgICBjb25zdCBzdGFydERhdGUgPSBuZXcgRGF0ZShzdGFydCk7XG4gICAgICBpZiAoTnVtYmVyLmlzTmFOKHN0YXJ0RGF0ZS5nZXRUaW1lKCkpKSBjb250aW51ZTtcblxuICAgICAgY29uc3Qgd29yZENvdW50ID0gaXNQbGFpbk9iamVjdChtZXRyaWNzKSA/IG1ldHJpY3Mud29yZENvdW50IDogdW5kZWZpbmVkO1xuICAgICAgaWYgKCFpc0Zpbml0ZU5vbk5lZ2F0aXZlKHdvcmRDb3VudCkpIGNvbnRpbnVlO1xuXG4gICAgICBzZXNzaW9ucy5wdXNoKHsgc3RhcnQ6IHN0YXJ0RGF0ZSwgd29yZENvdW50IH0pO1xuICAgIH1cbiAgfVxuXG4gIHJldHVybiBzZXNzaW9ucztcbn1cblxuZXhwb3J0IGNsYXNzIFdvcmRzQ291bnRBY3Rpdml0eVNvdXJjZSBpbXBsZW1lbnRzIEFjdGl2aXR5U291cmNlIHtcbiAgcHJpdmF0ZSByZWFkb25seSBmaWxlczogVGV4dEZpbGVBZGFwdGVyO1xuICBwcml2YXRlIHJlYWRvbmx5IGRhdGFiYXNlUGF0aDogc3RyaW5nO1xuICBwcml2YXRlIHJlYWRvbmx5IG9uVW5hdmFpbGFibGU/OiAoKSA9PiB2b2lkO1xuICBwcml2YXRlIHVuYXZhaWxhYmxlTm90aWZpZWQgPSBmYWxzZTtcbiAgcHJpdmF0ZSBjYWNoZWQ6IHsgbXRpbWU6IG51bWJlcjsgc2Vzc2lvbnM6IE5vcm1hbGl6ZWRTZXNzaW9uW10gfSB8IG51bGwgPVxuICAgIG51bGw7XG5cbiAgY29uc3RydWN0b3IoZGVwczogV29yZHNDb3VudEFkYXB0ZXJEZXBzKSB7XG4gICAgdGhpcy5maWxlcyA9IGRlcHMuZmlsZXM7XG4gICAgdGhpcy5kYXRhYmFzZVBhdGggPSBkZXBzLmRhdGFiYXNlUGF0aDtcbiAgICB0aGlzLm9uVW5hdmFpbGFibGUgPSBkZXBzLm9uVW5hdmFpbGFibGU7XG4gIH1cblxuICBhc3luYyBieUxvY2FsRGF5KCk6IFByb21pc2U8UmVjb3JkPHN0cmluZywgbnVtYmVyPj4ge1xuICAgIGNvbnN0IHJlc3VsdDogUmVjb3JkPHN0cmluZywgbnVtYmVyPiA9IHt9O1xuICAgIGZvciAoY29uc3Qgc2Vzc2lvbiBvZiBhd2FpdCB0aGlzLmxvYWRTZXNzaW9ucygpKSB7XG4gICAgICBhZGRLZXllZChyZXN1bHQsIGxvY2FsRGF0ZUtleShzZXNzaW9uLnN0YXJ0KSwgc2Vzc2lvbi53b3JkQ291bnQpO1xuICAgIH1cbiAgICByZXR1cm4gcmVzdWx0O1xuICB9XG5cbiAgYXN5bmMgYnlMb2NhbEhvdXIoZGF5S2V5OiBzdHJpbmcpOiBQcm9taXNlPFJlY29yZDxzdHJpbmcsIG51bWJlcj4+IHtcbiAgICBjb25zdCByZXN1bHQ6IFJlY29yZDxzdHJpbmcsIG51bWJlcj4gPSB7fTtcbiAgICBmb3IgKGNvbnN0IHNlc3Npb24gb2YgYXdhaXQgdGhpcy5sb2FkU2Vzc2lvbnMoKSkge1xuICAgICAgaWYgKGxvY2FsRGF0ZUtleShzZXNzaW9uLnN0YXJ0KSAhPT0gZGF5S2V5KSBjb250aW51ZTtcbiAgICAgIGFkZEtleWVkKHJlc3VsdCwgbG9jYWxIb3VyS2V5KHNlc3Npb24uc3RhcnQpLCBzZXNzaW9uLndvcmRDb3VudCk7XG4gICAgfVxuICAgIHJldHVybiByZXN1bHQ7XG4gIH1cblxuICBwcml2YXRlIGFzeW5jIGxvYWRTZXNzaW9ucygpOiBQcm9taXNlPE5vcm1hbGl6ZWRTZXNzaW9uW10+IHtcbiAgICB0cnkge1xuICAgICAgaWYgKCEoYXdhaXQgdGhpcy5maWxlcy5leGlzdHModGhpcy5kYXRhYmFzZVBhdGgpKSkge1xuICAgICAgICB0aGlzLmNhY2hlZCA9IG51bGw7XG4gICAgICAgIHRoaXMubm90aWZ5VW5hdmFpbGFibGUoKTtcbiAgICAgICAgcmV0dXJuIFtdO1xuICAgICAgfVxuXG4gICAgICBjb25zdCBtdGltZSA9IHRoaXMuZmlsZXMuc3RhdFxuICAgICAgICA/ICgoYXdhaXQgdGhpcy5maWxlcy5zdGF0KHRoaXMuZGF0YWJhc2VQYXRoKSk/Lm10aW1lID8/IG51bGwpXG4gICAgICAgIDogbnVsbDtcbiAgICAgIGlmIChtdGltZSAhPT0gbnVsbCAmJiB0aGlzLmNhY2hlZD8ubXRpbWUgPT09IG10aW1lKSB7XG4gICAgICAgIHRoaXMudW5hdmFpbGFibGVOb3RpZmllZCA9IGZhbHNlO1xuICAgICAgICByZXR1cm4gdGhpcy5jYWNoZWQuc2Vzc2lvbnM7XG4gICAgICB9XG5cbiAgICAgIGNvbnN0IHNlc3Npb25zID0gbm9ybWFsaXplU2Vzc2lvbnMoXG4gICAgICAgIEpTT04ucGFyc2UoYXdhaXQgdGhpcy5maWxlcy5yZWFkKHRoaXMuZGF0YWJhc2VQYXRoKSkgYXMgdW5rbm93blxuICAgICAgKTtcbiAgICAgIHRoaXMudW5hdmFpbGFibGVOb3RpZmllZCA9IGZhbHNlO1xuICAgICAgaWYgKG10aW1lICE9PSBudWxsKSB7XG4gICAgICAgIHRoaXMuY2FjaGVkID0geyBtdGltZSwgc2Vzc2lvbnMgfTtcbiAgICAgIH1cbiAgICAgIHJldHVybiBzZXNzaW9ucztcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgY29uc29sZS5lcnJvcihcIkZhaWxlZCB0byBsb2FkIFdvcmRzQ291bnQgZGF0YWJhc2U6XCIsIGVycm9yKTtcbiAgICAgIHRoaXMuY2FjaGVkID0gbnVsbDtcbiAgICAgIHRoaXMubm90aWZ5VW5hdmFpbGFibGUoKTtcbiAgICAgIHJldHVybiBbXTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIG5vdGlmeVVuYXZhaWxhYmxlKCkge1xuICAgIGlmICh0aGlzLnVuYXZhaWxhYmxlTm90aWZpZWQpIHJldHVybjtcbiAgICB0aGlzLnVuYXZhaWxhYmxlTm90aWZpZWQgPSB0cnVlO1xuICAgIHRoaXMub25VbmF2YWlsYWJsZT8uKCk7XG4gIH1cbn1cbiJdLAogICJtYXBwaW5ncyI6ICI7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7O0FBQUE7QUFBQTtBQUFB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QUN6QixjQUFNLFNBQVMsT0FBTyxTQUFTLE9BQU8sRUFBRTtBQUN4QyxhQUFLLE9BQU8sU0FBUyxhQUFhLE9BQU8sU0FBUyxNQUFNLElBQ3BELEtBQUssSUFBSSxHQUFHLEtBQUssSUFBSSxLQUFLLE1BQU0sQ0FBQyxJQUNqQyxpQkFBaUI7QUFDckIsY0FBTSxLQUFLLE9BQU8sYUFBYTtBQUFBLE1BQ2pDLENBQUM7QUFBQSxJQUNMO0FBRUYsUUFBSSx3QkFBUSxXQUFXLEVBQ3BCLFFBQVEsc0JBQXNCLEVBQzlCLFFBQVEsdUVBQXVFLEVBQy9FO0FBQUEsTUFBUSxDQUFDLFNBQ1IsS0FDRyxTQUFTLEtBQUssT0FBTyxTQUFTLGtCQUFrQixFQUNoRCxTQUFTLE9BQU8sVUFBVTtBQUN6QixhQUFLLE9BQU8sU0FBUyxxQkFDbkIsTUFBTSxLQUFLLEtBQUssaUJBQWlCO0FBQ25DLGNBQU0sS0FBSyxPQUFPLGFBQWE7QUFBQSxNQUNqQyxDQUFDO0FBQUEsSUFDTDtBQUVGLFFBQUksd0JBQVEsV0FBVyxFQUNwQixRQUFRLDBCQUEwQixFQUNsQyxRQUFRLHlGQUF5RixFQUNqRztBQUFBLE1BQVEsQ0FBQyxTQUNSLEtBQ0csZUFBZSw0QkFBNEIsRUFDM0MsU0FBUyxLQUFLLE9BQU8sU0FBUyxzQkFBc0IsRUFDcEQsU0FBUyxPQUFPLFVBQVU7QUFDekIsYUFBSyxPQUFPLFNBQVMseUJBQXlCLE1BQU0sS0FBSztBQUN6RCxjQUFNLEtBQUssT0FBTyxhQUFhO0FBQUEsTUFDakMsQ0FBQztBQUFBLElBQ0w7QUFFRixTQUFLO0FBQUEsTUFDSDtBQUFBLE1BQ0E7QUFBQSxNQUNBLGlCQUFpQjtBQUFBLE1BQ2pCLE1BQU0sS0FBSyxPQUFPLFNBQVM7QUFBQSxNQUMzQixDQUFDLFVBQVcsS0FBSyxPQUFPLFNBQVMsWUFBWTtBQUFBLElBQy9DO0FBRUEsU0FBSztBQUFBLE1BQ0g7QUFBQSxNQUNBO0FBQUEsTUFDQSxpQkFBaUI7QUFBQSxNQUNqQixNQUFNLEtBQUssT0FBTyxTQUFTO0FBQUEsTUFDM0IsQ0FBQyxVQUFXLEtBQUssT0FBTyxTQUFTLFdBQVc7QUFBQSxJQUM5QztBQUVBLFNBQUs7QUFBQSxNQUNIO0FBQUEsTUFDQTtBQUFBLE1BQ0EsaUJBQWlCO0FBQUEsTUFDakIsTUFBTSxLQUFLLE9BQU8sU0FBUztBQUFBLE1BQzNCLENBQUMsVUFBVyxLQUFLLE9BQU8sU0FBUyxZQUFZO0FBQUEsSUFDL0M7QUFBQSxFQUNGO0FBQ0Y7IiwKICAibmFtZXMiOiBbInRvdGFsIl0KfQo=
