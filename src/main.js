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
  async getMetricByDate() {
    if (this.settings.metric === "wordsWritten") {
      return this.getWordsCountByDate();
    }
    const result = {};
    for (const [date, day] of Object.entries(this.activityDatabase)) {
      result[date] = day.fileEdits || 0;
    }
    return result;
  }
  async getMetricByHour(dateKey) {
    if (this.settings.metric === "wordsWritten") {
      return this.getWordsCountByHour(dateKey);
    }
    const result = {};
    const hours = this.activityDatabase[dateKey]?.hours ?? {};
    for (const [hour, value] of Object.entries(hours)) {
      result[hour] = value.fileEdits || 0;
    }
    return result;
  }
  async getWordsCountByDate() {
    const result = {};
    const path = this.getWordsCountDatabasePath();
    if (!path || !await this.app.vault.adapter.exists(path)) {
      return result;
    }
    try {
      const raw = await this.app.vault.adapter.read(path);
      const parsed = JSON.parse(raw);
      for (const [date, sessions] of Object.entries(parsed)) {
        if (!Array.isArray(sessions)) continue;
        result[date] = sessions.reduce((sum, session) => {
          return sum + Math.max(0, session.metrics?.wordCount ?? 0);
        }, 0);
      }
    } catch (error) {
      console.error("Failed to load WordsCount database:", error);
      new import_obsidian.Notice("Heatmap could not read WordsCount data");
    }
    return result;
  }
  async getWordsCountByHour(dateKey) {
    const result = {};
    const path = this.getWordsCountDatabasePath();
    if (!path || !await this.app.vault.adapter.exists(path)) {
      return result;
    }
    try {
      const raw = await this.app.vault.adapter.read(path);
      const parsed = JSON.parse(raw);
      const sessions = parsed[dateKey] ?? [];
      sessions.forEach((session) => {
        const start = session.start;
        const startDate = start ? new Date(start) : null;
        if (!startDate || Number.isNaN(startDate.getTime())) return;
        const hour = String(startDate.getHours()).padStart(2, "0");
        result[hour] = (result[hour] ?? 0) + Math.max(0, session.metrics?.wordCount ?? 0);
      });
    } catch (error) {
      console.error("Failed to load WordsCount hourly data:", error);
      new import_obsidian.Notice("Heatmap could not read WordsCount data");
    }
    return result;
  }
  getWordsCountDatabasePath() {
    if (this.settings.wordsCountDatabasePath.trim()) {
      return this.settings.wordsCountDatabasePath.trim();
    }
    const plugin = this.app.plugins.plugins[this.settings.wordsCountPluginId];
    return `${plugin?.manifest.dir ?? this.settings.wordsCountPluginId}/database.json`;
  }
  formatDate(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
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
    const valuesByDate = await this.plugin.getMetricByDate();
    this.renderToolbar(container);
    if (this.viewMode === "day") {
      const dateKey = this.plugin.formatDate(this.visibleDate);
      const valuesByHour = await this.plugin.getMetricByHour(dateKey);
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
      const dateKey = this.plugin.formatDate(date);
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
        const [entryYear, entryMonth] = dateKey.split("-").map(Number);
        if (entryYear === year && entryMonth === month + 1) {
          value += dateValue;
        }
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
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsibWFpbi50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IHtcbiAgQXBwLFxuICBJdGVtVmlldyxcbiAgTm90aWNlLFxuICBQbHVnaW4sXG4gIFBsdWdpblNldHRpbmdUYWIsXG4gIFNldHRpbmcsXG4gIFRGaWxlLFxuICBXb3Jrc3BhY2VMZWFmLFxufSBmcm9tIFwib2JzaWRpYW5cIjtcblxudHlwZSBIZWF0bWFwTWV0cmljID0gXCJmaWxlRWRpdHNcIiB8IFwid29yZHNXcml0dGVuXCI7XG50eXBlIEhlYXRtYXBWaWV3TW9kZSA9IFwiZGF5XCIgfCBcIm1vbnRoXCIgfCBcInllYXJcIjtcblxuaW50ZXJmYWNlIEFjdGl2aXR5RGF5IHtcbiAgZmlsZUVkaXRzOiBudW1iZXI7XG4gIGhvdXJzPzogUmVjb3JkPHN0cmluZywgQWN0aXZpdHlIb3VyPjtcbn1cblxuaW50ZXJmYWNlIEFjdGl2aXR5SG91ciB7XG4gIGZpbGVFZGl0czogbnVtYmVyO1xufVxuXG5pbnRlcmZhY2UgQWN0aXZpdHlEYXRhYmFzZSB7XG4gIFtkYXRlOiBzdHJpbmddOiBBY3Rpdml0eURheTtcbn1cblxuaW50ZXJmYWNlIFdvcmRzQ291bnRTZXNzaW9uIHtcbiAgbWV0cmljcz86IHtcbiAgICB3b3JkQ291bnQ/OiBudW1iZXI7XG4gIH07XG59XG5cbmludGVyZmFjZSBBY3Rpdml0eUhlYXRtYXBTZXR0aW5ncyB7XG4gIG1ldHJpYzogSGVhdG1hcE1ldHJpYztcbiAgZGF5c1RvU2hvdzogbnVtYmVyO1xuICB3b3Jkc0NvdW50UGx1Z2luSWQ6IHN0cmluZztcbiAgd29yZHNDb3VudERhdGFiYXNlUGF0aDogc3RyaW5nO1xuICBjb2xvck5vbmU6IHN0cmluZztcbiAgY29sb3JMb3c6IHN0cmluZztcbiAgY29sb3JIaWdoOiBzdHJpbmc7XG59XG5cbmNvbnN0IFZJRVdfVFlQRV9BQ1RJVklUWV9IRUFUTUFQID0gXCJhY3Rpdml0eS1oZWF0bWFwLXZpZXdcIjtcbmNvbnN0IEFDVElWSVRZX0RBVEFCQVNFX0ZJTEUgPSBcIkFjdGl2aXR5SGVhdG1hcC5qc29uXCI7XG5cbmNvbnN0IERFRkFVTFRfU0VUVElOR1M6IEFjdGl2aXR5SGVhdG1hcFNldHRpbmdzID0ge1xuICBtZXRyaWM6IFwiZmlsZUVkaXRzXCIsXG4gIGRheXNUb1Nob3c6IDM2NSxcbiAgd29yZHNDb3VudFBsdWdpbklkOiBcIldvcmRzQ291bnQuYS5vc3NcIixcbiAgd29yZHNDb3VudERhdGFiYXNlUGF0aDogXCJcIixcbiAgY29sb3JOb25lOiBcIiMzZjMzMjBcIixcbiAgY29sb3JMb3c6IFwiI2M3ZDJmZVwiLFxuICBjb2xvckhpZ2g6IFwiIzIyYzU1ZVwiLFxufTtcblxuZXhwb3J0IGRlZmF1bHQgY2xhc3MgQWN0aXZpdHlIZWF0bWFwUGx1Z2luIGV4dGVuZHMgUGx1Z2luIHtcbiAgc2V0dGluZ3MhOiBBY3Rpdml0eUhlYXRtYXBTZXR0aW5ncztcbiAgYWN0aXZpdHlEYXRhYmFzZTogQWN0aXZpdHlEYXRhYmFzZSA9IHt9O1xuXG4gIGFzeW5jIG9ubG9hZCgpIHtcbiAgICB0aGlzLmluamVjdFN0eWxlcygpO1xuICAgIGF3YWl0IHRoaXMubG9hZFNldHRpbmdzKCk7XG4gICAgYXdhaXQgdGhpcy5sb2FkQWN0aXZpdHlEYXRhYmFzZSgpO1xuXG4gICAgdGhpcy5yZWdpc3RlclZpZXcoXG4gICAgICBWSUVXX1RZUEVfQUNUSVZJVFlfSEVBVE1BUCxcbiAgICAgIChsZWFmKSA9PiBuZXcgQWN0aXZpdHlIZWF0bWFwVmlldyhsZWFmLCB0aGlzKVxuICAgICk7XG5cbiAgICB0aGlzLmFkZENvbW1hbmQoe1xuICAgICAgaWQ6IFwib3Blbi1hY3Rpdml0eS1oZWF0bWFwXCIsXG4gICAgICBuYW1lOiBcIk9wZW4gSGVhdG1hcFwiLFxuICAgICAgY2FsbGJhY2s6ICgpID0+IHRoaXMuYWN0aXZhdGVWaWV3KCksXG4gICAgfSk7XG5cbiAgICB0aGlzLnJlZ2lzdGVyRXZlbnQoXG4gICAgICB0aGlzLmFwcC52YXVsdC5vbihcIm1vZGlmeVwiLCBhc3luYyAoZmlsZSkgPT4ge1xuICAgICAgICBpZiAoZmlsZSBpbnN0YW5jZW9mIFRGaWxlICYmIGZpbGUuZXh0ZW5zaW9uID09PSBcIm1kXCIpIHtcbiAgICAgICAgICBhd2FpdCB0aGlzLnJlY29yZEZpbGVFZGl0KCk7XG4gICAgICAgIH1cbiAgICAgIH0pXG4gICAgKTtcblxuICAgIHRoaXMuYWRkU2V0dGluZ1RhYihuZXcgQWN0aXZpdHlIZWF0bWFwU2V0dGluZ1RhYih0aGlzLmFwcCwgdGhpcykpO1xuXG4gICAgdGhpcy5hcHAud29ya3NwYWNlLm9uTGF5b3V0UmVhZHkoKCkgPT4ge1xuICAgICAgdGhpcy5yZWZyZXNoVmlldygpO1xuICAgIH0pO1xuICB9XG5cbiAgb251bmxvYWQoKSB7XG4gICAgY29uc3Qgc3R5bGVFbCA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKFwiYWN0aXZpdHktaGVhdG1hcC1zdHlsZXNcIik7XG4gICAgc3R5bGVFbD8ucmVtb3ZlKCk7XG4gIH1cblxuICBpbmplY3RTdHlsZXMoKSB7XG4gICAgY29uc3Qgc3R5bGVFbCA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoXCJzdHlsZVwiKTtcbiAgICBzdHlsZUVsLmlkID0gXCJhY3Rpdml0eS1oZWF0bWFwLXN0eWxlc1wiO1xuICAgIHN0eWxlRWwudGV4dENvbnRlbnQgPSBgXG4gICAgICAuYWN0aXZpdHktaGVhdG1hcCB7XG4gICAgICAgIGRpc3BsYXk6IGZsZXg7XG4gICAgICAgIGZsZXgtZGlyZWN0aW9uOiBjb2x1bW47XG4gICAgICAgIGdhcDogOHB4O1xuICAgICAgICBwYWRkaW5nOiA2cHg7XG4gICAgICAgIGhlaWdodDogMTAwJTtcbiAgICAgICAgb3ZlcmZsb3c6IGF1dG87XG4gICAgICAgIGZvbnQtZmFtaWx5OiB2YXIoLS1mb250LWludGVyZmFjZSk7XG4gICAgICB9XG5cbiAgICAgIC5hY3Rpdml0eS1oZWF0bWFwLXRvb2xiYXIge1xuICAgICAgICBkaXNwbGF5OiBmbGV4O1xuICAgICAgICBhbGlnbi1pdGVtczogY2VudGVyO1xuICAgICAgICBqdXN0aWZ5LWNvbnRlbnQ6IHNwYWNlLWJldHdlZW47XG4gICAgICAgIGdhcDogNHB4O1xuICAgICAgfVxuXG4gICAgICAuYWN0aXZpdHktaGVhdG1hcC1uYXYtZ3JvdXAge1xuICAgICAgICBkaXNwbGF5OiBpbmxpbmUtZmxleDtcbiAgICAgICAgYWxpZ24taXRlbXM6IGNlbnRlcjtcbiAgICAgICAgZ2FwOiA0cHg7XG4gICAgICB9XG5cbiAgICAgIC5hY3Rpdml0eS1oZWF0bWFwLW1vZGUtcm93IHtcbiAgICAgICAgZGlzcGxheTogZ3JpZDtcbiAgICAgICAgZ3JpZC10ZW1wbGF0ZS1jb2x1bW5zOiByZXBlYXQoMywgMjZweCk7XG4gICAgICAgIGdhcDogNHB4O1xuICAgICAgfVxuXG4gICAgICAuYWN0aXZpdHktaGVhdG1hcC1uYXYtYnV0dG9uIHtcbiAgICAgICAgd2lkdGg6IDI2cHg7XG4gICAgICAgIGhlaWdodDogMjZweDtcbiAgICAgICAgcGFkZGluZzogMDtcbiAgICAgICAgZGlzcGxheTogaW5saW5lLWZsZXg7XG4gICAgICAgIGFsaWduLWl0ZW1zOiBjZW50ZXI7XG4gICAgICAgIGp1c3RpZnktY29udGVudDogY2VudGVyO1xuICAgICAgfVxuXG4gICAgICAuYWN0aXZpdHktaGVhdG1hcC1uYXYtYnV0dG9uLmlzLWFjdGl2ZSB7XG4gICAgICAgIGJhY2tncm91bmQ6IHZhcigtLWludGVyYWN0aXZlLWFjY2VudCk7XG4gICAgICAgIGNvbG9yOiB2YXIoLS10ZXh0LW9uLWFjY2VudCk7XG4gICAgICB9XG5cbiAgICAgIC5hY3Rpdml0eS1oZWF0bWFwLWRhdGUtbGFiZWwge1xuICAgICAgICBtaW4td2lkdGg6IDA7XG4gICAgICAgIG1hcmdpbi1sZWZ0OiBhdXRvO1xuICAgICAgICBvdmVyZmxvdzogaGlkZGVuO1xuICAgICAgICB0ZXh0LW92ZXJmbG93OiBlbGxpcHNpcztcbiAgICAgICAgd2hpdGUtc3BhY2U6IG5vd3JhcDtcbiAgICAgICAgdGV4dC1hbGlnbjogcmlnaHQ7XG4gICAgICAgIGNvbG9yOiB2YXIoLS10ZXh0LW5vcm1hbCk7XG4gICAgICAgIGZvbnQtc2l6ZTogMC45ZW07XG4gICAgICAgIGZvbnQtd2VpZ2h0OiA2NTA7XG4gICAgICB9XG5cbiAgICAgIC5hY3Rpdml0eS1oZWF0bWFwLXdlZWtkYXktbGFiZWwge1xuICAgICAgICBkaXNwbGF5OiBibG9jaztcbiAgICAgICAgY29sb3I6IHZhcigtLXRleHQtbXV0ZWQpO1xuICAgICAgICBmb250LXNpemU6IDAuNzJlbTtcbiAgICAgICAgbGluZS1oZWlnaHQ6IDEuMTtcbiAgICAgIH1cblxuICAgICAgLmFjdGl2aXR5LWhlYXRtYXAtZGF0ZS12YWx1ZSB7XG4gICAgICAgIGRpc3BsYXk6IGJsb2NrO1xuICAgICAgICBsaW5lLWhlaWdodDogMS4xO1xuICAgICAgfVxuXG4gICAgICAuYWN0aXZpdHktaGVhdG1hcC1ncmlkLXdyYXAge1xuICAgICAgICBvdmVyZmxvdy14OiBhdXRvO1xuICAgICAgICBkaXNwbGF5OiBmbGV4O1xuICAgICAgICBqdXN0aWZ5LWNvbnRlbnQ6IGNlbnRlcjtcbiAgICAgIH1cblxuICAgICAgLmFjdGl2aXR5LWhlYXRtYXAtc2VjdGlvbiB7XG4gICAgICAgIGRpc3BsYXk6IGZsZXg7XG4gICAgICAgIGZsZXgtZGlyZWN0aW9uOiBjb2x1bW47XG4gICAgICAgIGdhcDogNHB4O1xuICAgICAgfVxuXG4gICAgICAuYWN0aXZpdHktaGVhdG1hcC1tb250aC1ncmlkLFxuICAgICAgLmFjdGl2aXR5LWhlYXRtYXAtZGF5LWdyaWQsXG4gICAgICAuYWN0aXZpdHktaGVhdG1hcC15ZWFyLWdyaWQsXG4gICAgICAuYWN0aXZpdHktaGVhdG1hcC13ZWVrZGF5LWxlZ2VuZCxcbiAgICAgIC5hY3Rpdml0eS1oZWF0bWFwLWhvdXItbGVnZW5kLFxuICAgICAgLmFjdGl2aXR5LWhlYXRtYXAteWVhci1sZWdlbmQge1xuICAgICAgICBkaXNwbGF5OiBncmlkO1xuICAgICAgICBnYXA6IDRweDtcbiAgICAgICAgd2lkdGg6IG1heC1jb250ZW50O1xuICAgICAgfVxuXG4gICAgICAuYWN0aXZpdHktaGVhdG1hcC1tb250aC1ncmlkIHtcbiAgICAgICAgZ3JpZC10ZW1wbGF0ZS1jb2x1bW5zOiByZXBlYXQoNywgMTZweCk7XG4gICAgICB9XG5cbiAgICAgIC5hY3Rpdml0eS1oZWF0bWFwLWRheS1ncmlkIHtcbiAgICAgICAgZ3JpZC10ZW1wbGF0ZS1jb2x1bW5zOiByZXBlYXQoNiwgMThweCk7XG4gICAgICB9XG5cbiAgICAgIC5hY3Rpdml0eS1oZWF0bWFwLXllYXItZ3JpZCB7XG4gICAgICAgIGdyaWQtdGVtcGxhdGUtY29sdW1uczogcmVwZWF0KDQsIDI4cHgpO1xuICAgICAgfVxuXG4gICAgICAuYWN0aXZpdHktaGVhdG1hcC13ZWVrZGF5LWxlZ2VuZCB7XG4gICAgICAgIGdyaWQtdGVtcGxhdGUtY29sdW1uczogcmVwZWF0KDcsIDE2cHgpO1xuICAgICAgfVxuXG4gICAgICAuYWN0aXZpdHktaGVhdG1hcC1ob3VyLWxlZ2VuZCB7XG4gICAgICAgIGdyaWQtdGVtcGxhdGUtY29sdW1uczogcmVwZWF0KDYsIDE4cHgpO1xuICAgICAgfVxuXG4gICAgICAuYWN0aXZpdHktaGVhdG1hcC15ZWFyLWxlZ2VuZCB7XG4gICAgICAgIGdyaWQtdGVtcGxhdGUtY29sdW1uczogcmVwZWF0KDQsIDI4cHgpO1xuICAgICAgfVxuXG4gICAgICAuYWN0aXZpdHktaGVhdG1hcC1sZWdlbmQtY2VsbCB7XG4gICAgICAgIGNvbG9yOiB2YXIoLS10ZXh0LW11dGVkKTtcbiAgICAgICAgZm9udC1zaXplOiAwLjU4ZW07XG4gICAgICAgIGxpbmUtaGVpZ2h0OiAxO1xuICAgICAgICB0ZXh0LWFsaWduOiBjZW50ZXI7XG4gICAgICAgIHRleHQtdHJhbnNmb3JtOiB1cHBlcmNhc2U7XG4gICAgICB9XG5cbiAgICAgIC5hY3Rpdml0eS1oZWF0bWFwLWRheSB7XG4gICAgICAgIHdpZHRoOiAxNnB4O1xuICAgICAgICBoZWlnaHQ6IDE2cHg7XG4gICAgICAgIGJvcmRlci1yYWRpdXM6IDVweDtcbiAgICAgICAgYmFja2dyb3VuZDogdmFyKC0tYmFja2dyb3VuZC1tb2RpZmllci1ib3JkZXIpO1xuICAgICAgICBib3JkZXI6IDFweCBzb2xpZCByZ2JhKDI1NSwgMjU1LCAyNTUsIDAuMDgpO1xuICAgICAgfVxuXG4gICAgICAuYWN0aXZpdHktaGVhdG1hcC1ob3VyIHtcbiAgICAgICAgd2lkdGg6IDE4cHg7XG4gICAgICAgIGhlaWdodDogMTZweDtcbiAgICAgICAgYm9yZGVyLXJhZGl1czogNXB4O1xuICAgICAgICBiYWNrZ3JvdW5kOiB2YXIoLS1iYWNrZ3JvdW5kLW1vZGlmaWVyLWJvcmRlcik7XG4gICAgICAgIGJvcmRlcjogMXB4IHNvbGlkIHJnYmEoMjU1LCAyNTUsIDI1NSwgMC4wOCk7XG4gICAgICB9XG5cbiAgICAgIC5hY3Rpdml0eS1oZWF0bWFwLW1vbnRoIHtcbiAgICAgICAgd2lkdGg6IDI4cHg7XG4gICAgICAgIGhlaWdodDogMjBweDtcbiAgICAgICAgYm9yZGVyLXJhZGl1czogNnB4O1xuICAgICAgICBiYWNrZ3JvdW5kOiB2YXIoLS1iYWNrZ3JvdW5kLW1vZGlmaWVyLWJvcmRlcik7XG4gICAgICAgIGJvcmRlcjogMXB4IHNvbGlkIHJnYmEoMjU1LCAyNTUsIDI1NSwgMC4wOCk7XG4gICAgICB9XG5cbiAgICAgIC5hY3Rpdml0eS1oZWF0bWFwLWRheTpob3ZlciB7XG4gICAgICAgIG91dGxpbmU6IDJweCBzb2xpZCB2YXIoLS1pbnRlcmFjdGl2ZS1hY2NlbnQpO1xuICAgICAgICBvdXRsaW5lLW9mZnNldDogMXB4O1xuICAgICAgfVxuXG4gICAgICAuYWN0aXZpdHktaGVhdG1hcC1ob3VyOmhvdmVyLFxuICAgICAgLmFjdGl2aXR5LWhlYXRtYXAtbW9udGg6aG92ZXIge1xuICAgICAgICBvdXRsaW5lOiAycHggc29saWQgdmFyKC0taW50ZXJhY3RpdmUtYWNjZW50KTtcbiAgICAgICAgb3V0bGluZS1vZmZzZXQ6IDFweDtcbiAgICAgIH1cblxuICAgICAgLmFjdGl2aXR5LWhlYXRtYXAtc3VtbWFyeSB7XG4gICAgICAgIGRpc3BsYXk6IGZsZXg7XG4gICAgICAgIGFsaWduLWl0ZW1zOiBjZW50ZXI7XG4gICAgICAgIGp1c3RpZnktY29udGVudDogY2VudGVyO1xuICAgICAgICBmbGV4LXdyYXA6IHdyYXA7XG4gICAgICAgIGdhcDogOHB4O1xuICAgICAgICBjb2xvcjogdmFyKC0tdGV4dC1tdXRlZCk7XG4gICAgICAgIGZvbnQtc2l6ZTogMC43OGVtO1xuICAgICAgfVxuXG4gICAgICAuYWN0aXZpdHktaGVhdG1hcC1zdW1tYXJ5IHN0cm9uZyB7XG4gICAgICAgIGNvbG9yOiB2YXIoLS10ZXh0LW5vcm1hbCk7XG4gICAgICB9XG5cbiAgICAgIC5hY3Rpdml0eS1oZWF0bWFwLWVtcHR5IHtcbiAgICAgICAgcGFkZGluZzogNHB4IDA7XG4gICAgICAgIGNvbG9yOiB2YXIoLS10ZXh0LW11dGVkKTtcbiAgICAgICAgZm9udC1zaXplOiAwLjc4ZW07XG4gICAgICB9XG4gICAgYDtcbiAgICBkb2N1bWVudC5oZWFkLmFwcGVuZENoaWxkKHN0eWxlRWwpO1xuICB9XG5cbiAgYXN5bmMgYWN0aXZhdGVWaWV3KCkge1xuICAgIGNvbnN0IGxlYXZlcyA9IHRoaXMuYXBwLndvcmtzcGFjZS5nZXRMZWF2ZXNPZlR5cGUoVklFV19UWVBFX0FDVElWSVRZX0hFQVRNQVApO1xuICAgIGxldCBsZWFmOiBXb3Jrc3BhY2VMZWFmIHwgbnVsbCA9IGxlYXZlc1swXSA/PyBudWxsO1xuXG4gICAgaWYgKCFsZWFmKSB7XG4gICAgICBsZWFmID0gdGhpcy5hcHAud29ya3NwYWNlLmdldFJpZ2h0TGVhZihmYWxzZSk7XG4gICAgICBhd2FpdCBsZWFmPy5zZXRWaWV3U3RhdGUoeyB0eXBlOiBWSUVXX1RZUEVfQUNUSVZJVFlfSEVBVE1BUCwgYWN0aXZlOiB0cnVlIH0pO1xuICAgIH1cblxuICAgIGlmIChsZWFmKSB0aGlzLmFwcC53b3Jrc3BhY2UucmV2ZWFsTGVhZihsZWFmKTtcbiAgfVxuXG4gIHJlZnJlc2hWaWV3KCkge1xuICAgIGNvbnN0IGxlYXZlcyA9IHRoaXMuYXBwLndvcmtzcGFjZS5nZXRMZWF2ZXNPZlR5cGUoVklFV19UWVBFX0FDVElWSVRZX0hFQVRNQVApO1xuICAgIGxlYXZlcy5mb3JFYWNoKChsZWFmKSA9PiB7XG4gICAgICBpZiAobGVhZi52aWV3IGluc3RhbmNlb2YgQWN0aXZpdHlIZWF0bWFwVmlldykge1xuICAgICAgICBsZWFmLnZpZXcucmVmcmVzaCgpO1xuICAgICAgfVxuICAgIH0pO1xuICB9XG5cbiAgYXN5bmMgbG9hZFNldHRpbmdzKCkge1xuICAgIHRoaXMuc2V0dGluZ3MgPSBPYmplY3QuYXNzaWduKHt9LCBERUZBVUxUX1NFVFRJTkdTLCBhd2FpdCB0aGlzLmxvYWREYXRhKCkpO1xuICB9XG5cbiAgYXN5bmMgc2F2ZVNldHRpbmdzKCkge1xuICAgIGF3YWl0IHRoaXMuc2F2ZURhdGEodGhpcy5zZXR0aW5ncyk7XG4gICAgdGhpcy5yZWZyZXNoVmlldygpO1xuICB9XG5cbiAgYXN5bmMgbG9hZEFjdGl2aXR5RGF0YWJhc2UoKSB7XG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IHBhdGggPSBgJHt0aGlzLm1hbmlmZXN0LmRpcn0vJHtBQ1RJVklUWV9EQVRBQkFTRV9GSUxFfWA7XG4gICAgICBpZiAoIShhd2FpdCB0aGlzLmFwcC52YXVsdC5hZGFwdGVyLmV4aXN0cyhwYXRoKSkpIHJldHVybjtcblxuICAgICAgY29uc3QgcmF3ID0gYXdhaXQgdGhpcy5hcHAudmF1bHQuYWRhcHRlci5yZWFkKHBhdGgpO1xuICAgICAgY29uc3QgcGFyc2VkID0gSlNPTi5wYXJzZShyYXcpIGFzIEFjdGl2aXR5RGF0YWJhc2U7XG4gICAgICB0aGlzLmFjdGl2aXR5RGF0YWJhc2UgPSBwYXJzZWQgJiYgdHlwZW9mIHBhcnNlZCA9PT0gXCJvYmplY3RcIiA/IHBhcnNlZCA6IHt9O1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBjb25zb2xlLmVycm9yKFwiRmFpbGVkIHRvIGxvYWQgYWN0aXZpdHkgaGVhdG1hcCBkYXRhYmFzZTpcIiwgZXJyb3IpO1xuICAgICAgdGhpcy5hY3Rpdml0eURhdGFiYXNlID0ge307XG4gICAgICBuZXcgTm90aWNlKFwiSGVhdG1hcCBjb3VsZCBub3QgcmVhZCBpdHMgZGF0YWJhc2VcIik7XG4gICAgfVxuICB9XG5cbiAgYXN5bmMgc2F2ZUFjdGl2aXR5RGF0YWJhc2UoKSB7XG4gICAgY29uc3QgcGF0aCA9IGAke3RoaXMubWFuaWZlc3QuZGlyfS8ke0FDVElWSVRZX0RBVEFCQVNFX0ZJTEV9YDtcbiAgICBhd2FpdCB0aGlzLmFwcC52YXVsdC5hZGFwdGVyLndyaXRlKFxuICAgICAgcGF0aCxcbiAgICAgIEpTT04uc3RyaW5naWZ5KHRoaXMuYWN0aXZpdHlEYXRhYmFzZSwgbnVsbCwgMilcbiAgICApO1xuICB9XG5cbiAgYXN5bmMgcmVjb3JkRmlsZUVkaXQoKSB7XG4gICAgY29uc3Qgbm93ID0gbmV3IERhdGUoKTtcbiAgICBjb25zdCB0b2RheSA9IHRoaXMuZm9ybWF0RGF0ZShub3cpO1xuICAgIGNvbnN0IGhvdXIgPSBTdHJpbmcobm93LmdldEhvdXJzKCkpLnBhZFN0YXJ0KDIsIFwiMFwiKTtcbiAgICBjb25zdCBjdXJyZW50ID0gdGhpcy5hY3Rpdml0eURhdGFiYXNlW3RvZGF5XSA/PyB7IGZpbGVFZGl0czogMCB9O1xuICAgIGN1cnJlbnQuZmlsZUVkaXRzICs9IDE7XG4gICAgY3VycmVudC5ob3VycyA9IGN1cnJlbnQuaG91cnMgPz8ge307XG4gICAgY3VycmVudC5ob3Vyc1tob3VyXSA9IGN1cnJlbnQuaG91cnNbaG91cl0gPz8geyBmaWxlRWRpdHM6IDAgfTtcbiAgICBjdXJyZW50LmhvdXJzW2hvdXJdLmZpbGVFZGl0cyArPSAxO1xuICAgIHRoaXMuYWN0aXZpdHlEYXRhYmFzZVt0b2RheV0gPSBjdXJyZW50O1xuICAgIGF3YWl0IHRoaXMuc2F2ZUFjdGl2aXR5RGF0YWJhc2UoKTtcblxuICAgIGlmICh0aGlzLnNldHRpbmdzLm1ldHJpYyA9PT0gXCJmaWxlRWRpdHNcIikge1xuICAgICAgdGhpcy5yZWZyZXNoVmlldygpO1xuICAgIH1cbiAgfVxuXG4gIGFzeW5jIGdldE1ldHJpY0J5RGF0ZSgpOiBQcm9taXNlPFJlY29yZDxzdHJpbmcsIG51bWJlcj4+IHtcbiAgICBpZiAodGhpcy5zZXR0aW5ncy5tZXRyaWMgPT09IFwid29yZHNXcml0dGVuXCIpIHtcbiAgICAgIHJldHVybiB0aGlzLmdldFdvcmRzQ291bnRCeURhdGUoKTtcbiAgICB9XG5cbiAgICBjb25zdCByZXN1bHQ6IFJlY29yZDxzdHJpbmcsIG51bWJlcj4gPSB7fTtcbiAgICBmb3IgKGNvbnN0IFtkYXRlLCBkYXldIG9mIE9iamVjdC5lbnRyaWVzKHRoaXMuYWN0aXZpdHlEYXRhYmFzZSkpIHtcbiAgICAgIHJlc3VsdFtkYXRlXSA9IGRheS5maWxlRWRpdHMgfHwgMDtcbiAgICB9XG4gICAgcmV0dXJuIHJlc3VsdDtcbiAgfVxuXG4gIGFzeW5jIGdldE1ldHJpY0J5SG91cihkYXRlS2V5OiBzdHJpbmcpOiBQcm9taXNlPFJlY29yZDxzdHJpbmcsIG51bWJlcj4+IHtcbiAgICBpZiAodGhpcy5zZXR0aW5ncy5tZXRyaWMgPT09IFwid29yZHNXcml0dGVuXCIpIHtcbiAgICAgIHJldHVybiB0aGlzLmdldFdvcmRzQ291bnRCeUhvdXIoZGF0ZUtleSk7XG4gICAgfVxuXG4gICAgY29uc3QgcmVzdWx0OiBSZWNvcmQ8c3RyaW5nLCBudW1iZXI+ID0ge307XG4gICAgY29uc3QgaG91cnMgPSB0aGlzLmFjdGl2aXR5RGF0YWJhc2VbZGF0ZUtleV0/LmhvdXJzID8/IHt9O1xuICAgIGZvciAoY29uc3QgW2hvdXIsIHZhbHVlXSBvZiBPYmplY3QuZW50cmllcyhob3VycykpIHtcbiAgICAgIHJlc3VsdFtob3VyXSA9IHZhbHVlLmZpbGVFZGl0cyB8fCAwO1xuICAgIH1cbiAgICByZXR1cm4gcmVzdWx0O1xuICB9XG5cbiAgYXN5bmMgZ2V0V29yZHNDb3VudEJ5RGF0ZSgpOiBQcm9taXNlPFJlY29yZDxzdHJpbmcsIG51bWJlcj4+IHtcbiAgICBjb25zdCByZXN1bHQ6IFJlY29yZDxzdHJpbmcsIG51bWJlcj4gPSB7fTtcbiAgICBjb25zdCBwYXRoID0gdGhpcy5nZXRXb3Jkc0NvdW50RGF0YWJhc2VQYXRoKCk7XG5cbiAgICBpZiAoIXBhdGggfHwgIShhd2FpdCB0aGlzLmFwcC52YXVsdC5hZGFwdGVyLmV4aXN0cyhwYXRoKSkpIHtcbiAgICAgIHJldHVybiByZXN1bHQ7XG4gICAgfVxuXG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IHJhdyA9IGF3YWl0IHRoaXMuYXBwLnZhdWx0LmFkYXB0ZXIucmVhZChwYXRoKTtcbiAgICAgIGNvbnN0IHBhcnNlZCA9IEpTT04ucGFyc2UocmF3KSBhcyBSZWNvcmQ8c3RyaW5nLCBXb3Jkc0NvdW50U2Vzc2lvbltdPjtcblxuICAgICAgZm9yIChjb25zdCBbZGF0ZSwgc2Vzc2lvbnNdIG9mIE9iamVjdC5lbnRyaWVzKHBhcnNlZCkpIHtcbiAgICAgICAgaWYgKCFBcnJheS5pc0FycmF5KHNlc3Npb25zKSkgY29udGludWU7XG4gICAgICAgIHJlc3VsdFtkYXRlXSA9IHNlc3Npb25zLnJlZHVjZSgoc3VtLCBzZXNzaW9uKSA9PiB7XG4gICAgICAgICAgcmV0dXJuIHN1bSArIE1hdGgubWF4KDAsIHNlc3Npb24ubWV0cmljcz8ud29yZENvdW50ID8/IDApO1xuICAgICAgICB9LCAwKTtcbiAgICAgIH1cbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgY29uc29sZS5lcnJvcihcIkZhaWxlZCB0byBsb2FkIFdvcmRzQ291bnQgZGF0YWJhc2U6XCIsIGVycm9yKTtcbiAgICAgIG5ldyBOb3RpY2UoXCJIZWF0bWFwIGNvdWxkIG5vdCByZWFkIFdvcmRzQ291bnQgZGF0YVwiKTtcbiAgICB9XG5cbiAgICByZXR1cm4gcmVzdWx0O1xuICB9XG5cbiAgYXN5bmMgZ2V0V29yZHNDb3VudEJ5SG91cihkYXRlS2V5OiBzdHJpbmcpOiBQcm9taXNlPFJlY29yZDxzdHJpbmcsIG51bWJlcj4+IHtcbiAgICBjb25zdCByZXN1bHQ6IFJlY29yZDxzdHJpbmcsIG51bWJlcj4gPSB7fTtcbiAgICBjb25zdCBwYXRoID0gdGhpcy5nZXRXb3Jkc0NvdW50RGF0YWJhc2VQYXRoKCk7XG5cbiAgICBpZiAoIXBhdGggfHwgIShhd2FpdCB0aGlzLmFwcC52YXVsdC5hZGFwdGVyLmV4aXN0cyhwYXRoKSkpIHtcbiAgICAgIHJldHVybiByZXN1bHQ7XG4gICAgfVxuXG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IHJhdyA9IGF3YWl0IHRoaXMuYXBwLnZhdWx0LmFkYXB0ZXIucmVhZChwYXRoKTtcbiAgICAgIGNvbnN0IHBhcnNlZCA9IEpTT04ucGFyc2UocmF3KSBhcyBSZWNvcmQ8c3RyaW5nLCBXb3Jkc0NvdW50U2Vzc2lvbltdPjtcbiAgICAgIGNvbnN0IHNlc3Npb25zID0gcGFyc2VkW2RhdGVLZXldID8/IFtdO1xuXG4gICAgICBzZXNzaW9ucy5mb3JFYWNoKChzZXNzaW9uKSA9PiB7XG4gICAgICAgIGNvbnN0IHN0YXJ0ID0gKHNlc3Npb24gYXMgeyBzdGFydD86IHN0cmluZyB9KS5zdGFydDtcbiAgICAgICAgY29uc3Qgc3RhcnREYXRlID0gc3RhcnQgPyBuZXcgRGF0ZShzdGFydCkgOiBudWxsO1xuICAgICAgICBpZiAoIXN0YXJ0RGF0ZSB8fCBOdW1iZXIuaXNOYU4oc3RhcnREYXRlLmdldFRpbWUoKSkpIHJldHVybjtcblxuICAgICAgICBjb25zdCBob3VyID0gU3RyaW5nKHN0YXJ0RGF0ZS5nZXRIb3VycygpKS5wYWRTdGFydCgyLCBcIjBcIik7XG4gICAgICAgIHJlc3VsdFtob3VyXSA9IChyZXN1bHRbaG91cl0gPz8gMCkgKyBNYXRoLm1heCgwLCBzZXNzaW9uLm1ldHJpY3M/LndvcmRDb3VudCA/PyAwKTtcbiAgICAgIH0pO1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBjb25zb2xlLmVycm9yKFwiRmFpbGVkIHRvIGxvYWQgV29yZHNDb3VudCBob3VybHkgZGF0YTpcIiwgZXJyb3IpO1xuICAgICAgbmV3IE5vdGljZShcIkhlYXRtYXAgY291bGQgbm90IHJlYWQgV29yZHNDb3VudCBkYXRhXCIpO1xuICAgIH1cblxuICAgIHJldHVybiByZXN1bHQ7XG4gIH1cblxuICBnZXRXb3Jkc0NvdW50RGF0YWJhc2VQYXRoKCk6IHN0cmluZyB7XG4gICAgaWYgKHRoaXMuc2V0dGluZ3Mud29yZHNDb3VudERhdGFiYXNlUGF0aC50cmltKCkpIHtcbiAgICAgIHJldHVybiB0aGlzLnNldHRpbmdzLndvcmRzQ291bnREYXRhYmFzZVBhdGgudHJpbSgpO1xuICAgIH1cblxuICAgIGNvbnN0IHBsdWdpbiA9ICgodGhpcy5hcHAgYXMgYW55KS5wbHVnaW5zLnBsdWdpbnMgYXMgUmVjb3JkPFxuICAgICAgc3RyaW5nLFxuICAgICAgUGx1Z2luIHwgdW5kZWZpbmVkXG4gICAgPilbXG4gICAgICB0aGlzLnNldHRpbmdzLndvcmRzQ291bnRQbHVnaW5JZFxuICAgIF07XG5cbiAgICByZXR1cm4gYCR7cGx1Z2luPy5tYW5pZmVzdC5kaXIgPz8gdGhpcy5zZXR0aW5ncy53b3Jkc0NvdW50UGx1Z2luSWR9L2RhdGFiYXNlLmpzb25gO1xuICB9XG5cbiAgZm9ybWF0RGF0ZShkYXRlOiBEYXRlKTogc3RyaW5nIHtcbiAgICBjb25zdCB5ZWFyID0gZGF0ZS5nZXRGdWxsWWVhcigpO1xuICAgIGNvbnN0IG1vbnRoID0gU3RyaW5nKGRhdGUuZ2V0TW9udGgoKSArIDEpLnBhZFN0YXJ0KDIsIFwiMFwiKTtcbiAgICBjb25zdCBkYXkgPSBTdHJpbmcoZGF0ZS5nZXREYXRlKCkpLnBhZFN0YXJ0KDIsIFwiMFwiKTtcbiAgICByZXR1cm4gYCR7eWVhcn0tJHttb250aH0tJHtkYXl9YDtcbiAgfVxuXG4gIGZvcm1hdE51bWJlcih2YWx1ZTogbnVtYmVyKTogc3RyaW5nIHtcbiAgICByZXR1cm4gbmV3IEludGwuTnVtYmVyRm9ybWF0KCkuZm9ybWF0KHZhbHVlKTtcbiAgfVxufVxuXG5jbGFzcyBBY3Rpdml0eUhlYXRtYXBWaWV3IGV4dGVuZHMgSXRlbVZpZXcge1xuICBwbHVnaW46IEFjdGl2aXR5SGVhdG1hcFBsdWdpbjtcbiAgdmlzaWJsZURhdGU6IERhdGUgPSBuZXcgRGF0ZSgpO1xuICB2aWV3TW9kZTogSGVhdG1hcFZpZXdNb2RlID0gXCJtb250aFwiO1xuXG4gIGNvbnN0cnVjdG9yKGxlYWY6IFdvcmtzcGFjZUxlYWYsIHBsdWdpbjogQWN0aXZpdHlIZWF0bWFwUGx1Z2luKSB7XG4gICAgc3VwZXIobGVhZik7XG4gICAgdGhpcy5wbHVnaW4gPSBwbHVnaW47XG4gIH1cblxuICBnZXRWaWV3VHlwZSgpOiBzdHJpbmcge1xuICAgIHJldHVybiBWSUVXX1RZUEVfQUNUSVZJVFlfSEVBVE1BUDtcbiAgfVxuXG4gIGdldERpc3BsYXlUZXh0KCk6IHN0cmluZyB7XG4gICAgcmV0dXJuIFwiSGVhdG1hcFwiO1xuICB9XG5cbiAgZ2V0SWNvbigpOiBzdHJpbmcge1xuICAgIHJldHVybiBcImNhbGVuZGFyLWRheXNcIjtcbiAgfVxuXG4gIGFzeW5jIG9uT3BlbigpIHtcbiAgICBhd2FpdCB0aGlzLnJlZnJlc2goKTtcbiAgfVxuXG4gIGFzeW5jIHJlZnJlc2goKSB7XG4gICAgY29uc3QgY29udGFpbmVyID0gdGhpcy5jb250YWluZXJFbC5jaGlsZHJlblsxXSBhcyBIVE1MRWxlbWVudDtcbiAgICBjb250YWluZXIuZW1wdHkoKTtcbiAgICBjb250YWluZXIuYWRkQ2xhc3MoXCJhY3Rpdml0eS1oZWF0bWFwXCIpO1xuXG4gICAgY29uc3QgdmFsdWVzQnlEYXRlID0gYXdhaXQgdGhpcy5wbHVnaW4uZ2V0TWV0cmljQnlEYXRlKCk7XG4gICAgdGhpcy5yZW5kZXJUb29sYmFyKGNvbnRhaW5lcik7XG5cbiAgICBpZiAodGhpcy52aWV3TW9kZSA9PT0gXCJkYXlcIikge1xuICAgICAgY29uc3QgZGF0ZUtleSA9IHRoaXMucGx1Z2luLmZvcm1hdERhdGUodGhpcy52aXNpYmxlRGF0ZSk7XG4gICAgICBjb25zdCB2YWx1ZXNCeUhvdXIgPSBhd2FpdCB0aGlzLnBsdWdpbi5nZXRNZXRyaWNCeUhvdXIoZGF0ZUtleSk7XG4gICAgICBjb25zdCBob3VycyA9IHRoaXMuZ2V0SG91cnNUb1JlbmRlcih2YWx1ZXNCeUhvdXIpO1xuICAgICAgY29uc3QgbWF4SG91clZhbHVlID0gTWF0aC5tYXgoMCwgLi4uaG91cnMubWFwKChob3VyKSA9PiBob3VyLnZhbHVlKSk7XG4gICAgICBjb25zdCB0b3RhbCA9IGhvdXJzLnJlZHVjZSgoc3VtLCBob3VyKSA9PiBzdW0gKyBob3VyLnZhbHVlLCAwKTtcbiAgICAgIGNvbnN0IGFjdGl2ZUhvdXJzID0gaG91cnMuZmlsdGVyKChob3VyKSA9PiBob3VyLnZhbHVlID4gMCkubGVuZ3RoO1xuXG4gICAgICB0aGlzLnJlbmRlckVtcHR5U3RhdGUoY29udGFpbmVyLCB0b3RhbCk7XG4gICAgICB0aGlzLnJlbmRlckRheUdyaWQoY29udGFpbmVyLCBob3VycywgbWF4SG91clZhbHVlKTtcbiAgICAgIHRoaXMucmVuZGVyU3VtbWFyeShjb250YWluZXIsIHRvdGFsLCBhY3RpdmVIb3VycywgbWF4SG91clZhbHVlLCBcIkhvdXJzXCIpO1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGlmICh0aGlzLnZpZXdNb2RlID09PSBcInllYXJcIikge1xuICAgICAgY29uc3QgbW9udGhzID0gdGhpcy5nZXRZZWFyTW9udGhzVG9SZW5kZXIodmFsdWVzQnlEYXRlLCB0aGlzLnZpc2libGVEYXRlKTtcbiAgICAgIGNvbnN0IG1heE1vbnRoVmFsdWUgPSBNYXRoLm1heCgwLCAuLi5tb250aHMubWFwKChtb250aCkgPT4gbW9udGgudmFsdWUpKTtcbiAgICAgIGNvbnN0IHRvdGFsID0gbW9udGhzLnJlZHVjZSgoc3VtLCBtb250aCkgPT4gc3VtICsgbW9udGgudmFsdWUsIDApO1xuICAgICAgY29uc3QgYWN0aXZlTW9udGhzID0gbW9udGhzLmZpbHRlcigobW9udGgpID0+IG1vbnRoLnZhbHVlID4gMCkubGVuZ3RoO1xuXG4gICAgICB0aGlzLnJlbmRlckVtcHR5U3RhdGUoY29udGFpbmVyLCB0b3RhbCk7XG4gICAgICB0aGlzLnJlbmRlclllYXJHcmlkKGNvbnRhaW5lciwgbW9udGhzLCBtYXhNb250aFZhbHVlKTtcbiAgICAgIHRoaXMucmVuZGVyU3VtbWFyeShjb250YWluZXIsIHRvdGFsLCBhY3RpdmVNb250aHMsIG1heE1vbnRoVmFsdWUsIFwiTW9udGhzXCIpO1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGNvbnN0IGRheXMgPSB0aGlzLmdldE1vbnRoRGF5c1RvUmVuZGVyKHZhbHVlc0J5RGF0ZSwgdGhpcy52aXNpYmxlRGF0ZSk7XG4gICAgY29uc3QgbWF4VmFsdWUgPSBNYXRoLm1heCgwLCAuLi5kYXlzLm1hcCgoZGF5KSA9PiBkYXkudmFsdWUpKTtcbiAgICBjb25zdCB0b3RhbCA9IGRheXMucmVkdWNlKChzdW0sIGRheSkgPT4gc3VtICsgZGF5LnZhbHVlLCAwKTtcbiAgICBjb25zdCBhY3RpdmVEYXlzID0gZGF5cy5maWx0ZXIoKGRheSkgPT4gZGF5LnZhbHVlID4gMCkubGVuZ3RoO1xuXG4gICAgdGhpcy5yZW5kZXJFbXB0eVN0YXRlKGNvbnRhaW5lciwgdG90YWwpO1xuICAgIHRoaXMucmVuZGVyTW9udGhHcmlkKGNvbnRhaW5lciwgZGF5cywgbWF4VmFsdWUpO1xuICAgIHRoaXMucmVuZGVyU3VtbWFyeShjb250YWluZXIsIHRvdGFsLCBhY3RpdmVEYXlzLCBtYXhWYWx1ZSwgXCJEYXlzXCIpO1xuICB9XG5cbiAgcmVuZGVyRW1wdHlTdGF0ZShjb250YWluZXI6IEhUTUxFbGVtZW50LCB0b3RhbDogbnVtYmVyKSB7XG4gICAgaWYgKHRvdGFsID09PSAwKSB7XG4gICAgICBjb250YWluZXIuY3JlYXRlRGl2KHtcbiAgICAgICAgY2xzOiBcImFjdGl2aXR5LWhlYXRtYXAtZW1wdHlcIixcbiAgICAgICAgdGV4dDpcbiAgICAgICAgICB0aGlzLnBsdWdpbi5zZXR0aW5ncy5tZXRyaWMgPT09IFwid29yZHNXcml0dGVuXCJcbiAgICAgICAgICAgID8gXCJObyBXb3Jkc0NvdW50IGFjdGl2aXR5IGZvdW5kIHlldC5cIlxuICAgICAgICAgICAgOiBcIk5vIGZpbGUgZWRpdCBhY3Rpdml0eSByZWNvcmRlZCB5ZXQuXCIsXG4gICAgICB9KTtcbiAgICB9XG4gIH1cblxuICByZW5kZXJUb29sYmFyKGNvbnRhaW5lcjogSFRNTEVsZW1lbnQpIHtcbiAgICBjb25zdCBtb2RlUm93ID0gY29udGFpbmVyLmNyZWF0ZURpdih7IGNsczogXCJhY3Rpdml0eS1oZWF0bWFwLW1vZGUtcm93XCIgfSk7XG4gICAgdGhpcy5yZW5kZXJNb2RlQnV0dG9uKG1vZGVSb3csIFwiZGF5XCIsIFwiRFwiKTtcbiAgICB0aGlzLnJlbmRlck1vZGVCdXR0b24obW9kZVJvdywgXCJtb250aFwiLCBcIk1cIik7XG4gICAgdGhpcy5yZW5kZXJNb2RlQnV0dG9uKG1vZGVSb3csIFwieWVhclwiLCBcIllcIik7XG5cbiAgICBjb25zdCB0b29sYmFyID0gY29udGFpbmVyLmNyZWF0ZURpdih7IGNsczogXCJhY3Rpdml0eS1oZWF0bWFwLXRvb2xiYXJcIiB9KTtcbiAgICBjb25zdCBuYXZHcm91cCA9IHRvb2xiYXIuY3JlYXRlRGl2KHsgY2xzOiBcImFjdGl2aXR5LWhlYXRtYXAtbmF2LWdyb3VwXCIgfSk7XG5cbiAgICBjb25zdCBwcmV2aW91c0J1dHRvbiA9IG5hdkdyb3VwLmNyZWF0ZUVsKFwiYnV0dG9uXCIsIHtcbiAgICAgIGNsczogXCJhY3Rpdml0eS1oZWF0bWFwLW5hdi1idXR0b25cIixcbiAgICAgIHRleHQ6IFwiPFwiLFxuICAgICAgYXR0cjogeyBcImFyaWEtbGFiZWxcIjogXCJQcmV2aW91c1wiIH0sXG4gICAgfSk7XG4gICAgcHJldmlvdXNCdXR0b24uYWRkRXZlbnRMaXN0ZW5lcihcImNsaWNrXCIsIGFzeW5jICgpID0+IHtcbiAgICAgIHRoaXMubW92ZVZpc2libGVEYXRlKC0xKTtcbiAgICAgIGF3YWl0IHRoaXMucmVmcmVzaCgpO1xuICAgIH0pO1xuXG4gICAgY29uc3QgdG9kYXlCdXR0b24gPSBuYXZHcm91cC5jcmVhdGVFbChcImJ1dHRvblwiLCB7XG4gICAgICBjbHM6IFwiYWN0aXZpdHktaGVhdG1hcC1uYXYtYnV0dG9uXCIsXG4gICAgICB0ZXh0OiBcIlRcIixcbiAgICAgIGF0dHI6IHsgXCJhcmlhLWxhYmVsXCI6IFwiVG9kYXlcIiB9LFxuICAgIH0pO1xuICAgIHRvZGF5QnV0dG9uLmFkZEV2ZW50TGlzdGVuZXIoXCJjbGlja1wiLCBhc3luYyAoKSA9PiB7XG4gICAgICB0aGlzLnZpc2libGVEYXRlID0gbmV3IERhdGUoKTtcbiAgICAgIGF3YWl0IHRoaXMucmVmcmVzaCgpO1xuICAgIH0pO1xuXG4gICAgY29uc3QgbmV4dEJ1dHRvbiA9IG5hdkdyb3VwLmNyZWF0ZUVsKFwiYnV0dG9uXCIsIHtcbiAgICAgIGNsczogXCJhY3Rpdml0eS1oZWF0bWFwLW5hdi1idXR0b25cIixcbiAgICAgIHRleHQ6IFwiPlwiLFxuICAgICAgYXR0cjogeyBcImFyaWEtbGFiZWxcIjogXCJOZXh0XCIgfSxcbiAgICB9KTtcbiAgICBuZXh0QnV0dG9uLmFkZEV2ZW50TGlzdGVuZXIoXCJjbGlja1wiLCBhc3luYyAoKSA9PiB7XG4gICAgICB0aGlzLm1vdmVWaXNpYmxlRGF0ZSgxKTtcbiAgICAgIGF3YWl0IHRoaXMucmVmcmVzaCgpO1xuICAgIH0pO1xuXG4gICAgY29uc3QgZGF0ZUxhYmVsID0gdG9vbGJhci5jcmVhdGVEaXYoeyBjbHM6IFwiYWN0aXZpdHktaGVhdG1hcC1kYXRlLWxhYmVsXCIgfSk7XG4gICAgZGF0ZUxhYmVsLmNyZWF0ZVNwYW4oe1xuICAgICAgY2xzOiBcImFjdGl2aXR5LWhlYXRtYXAtd2Vla2RheS1sYWJlbFwiLFxuICAgICAgdGV4dDogdGhpcy5mb3JtYXRWaXNpYmxlV2Vla2RheSgpLFxuICAgIH0pO1xuICAgIGRhdGVMYWJlbC5jcmVhdGVTcGFuKHtcbiAgICAgIGNsczogXCJhY3Rpdml0eS1oZWF0bWFwLWRhdGUtdmFsdWVcIixcbiAgICAgIHRleHQ6IHRoaXMuZm9ybWF0VmlzaWJsZURhdGUoKSxcbiAgICB9KTtcbiAgfVxuXG4gIHJlbmRlck1vZGVCdXR0b24oY29udGFpbmVyOiBIVE1MRWxlbWVudCwgbW9kZTogSGVhdG1hcFZpZXdNb2RlLCB0ZXh0OiBzdHJpbmcpIHtcbiAgICBjb25zdCBidXR0b24gPSBjb250YWluZXIuY3JlYXRlRWwoXCJidXR0b25cIiwge1xuICAgICAgY2xzOiBcImFjdGl2aXR5LWhlYXRtYXAtbmF2LWJ1dHRvblwiLFxuICAgICAgdGV4dCxcbiAgICAgIGF0dHI6IHsgXCJhcmlhLWxhYmVsXCI6IG1vZGUgfSxcbiAgICB9KTtcbiAgICBpZiAodGhpcy52aWV3TW9kZSA9PT0gbW9kZSkgYnV0dG9uLmFkZENsYXNzKFwiaXMtYWN0aXZlXCIpO1xuXG4gICAgYnV0dG9uLmFkZEV2ZW50TGlzdGVuZXIoXCJjbGlja1wiLCBhc3luYyAoKSA9PiB7XG4gICAgICB0aGlzLnZpZXdNb2RlID0gbW9kZTtcbiAgICAgIGF3YWl0IHRoaXMucmVmcmVzaCgpO1xuICAgIH0pO1xuICB9XG5cbiAgbW92ZVZpc2libGVEYXRlKGRpcmVjdGlvbjogLTEgfCAxKSB7XG4gICAgaWYgKHRoaXMudmlld01vZGUgPT09IFwiZGF5XCIpIHtcbiAgICAgIHRoaXMudmlzaWJsZURhdGUuc2V0RGF0ZSh0aGlzLnZpc2libGVEYXRlLmdldERhdGUoKSArIGRpcmVjdGlvbik7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgaWYgKHRoaXMudmlld01vZGUgPT09IFwieWVhclwiKSB7XG4gICAgICB0aGlzLnZpc2libGVEYXRlLnNldEZ1bGxZZWFyKHRoaXMudmlzaWJsZURhdGUuZ2V0RnVsbFllYXIoKSArIGRpcmVjdGlvbik7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgdGhpcy52aXNpYmxlRGF0ZS5zZXRNb250aCh0aGlzLnZpc2libGVEYXRlLmdldE1vbnRoKCkgKyBkaXJlY3Rpb24pO1xuICB9XG5cbiAgcmVuZGVyTW9udGhHcmlkKFxuICAgIGNvbnRhaW5lcjogSFRNTEVsZW1lbnQsXG4gICAgZGF5czogQXJyYXk8eyBkYXRlOiBEYXRlOyBkYXRlS2V5OiBzdHJpbmc7IHZhbHVlOiBudW1iZXI7IGluTW9udGg6IGJvb2xlYW4gfT4sXG4gICAgbWF4VmFsdWU6IG51bWJlclxuICApIHtcbiAgICBjb25zdCBzZWN0aW9uID0gY29udGFpbmVyLmNyZWF0ZURpdih7IGNsczogXCJhY3Rpdml0eS1oZWF0bWFwLXNlY3Rpb25cIiB9KTtcbiAgICBjb25zdCBncmlkV3JhcCA9IHNlY3Rpb24uY3JlYXRlRGl2KHsgY2xzOiBcImFjdGl2aXR5LWhlYXRtYXAtZ3JpZC13cmFwXCIgfSk7XG4gICAgY29uc3Qgc3RhY2sgPSBncmlkV3JhcC5jcmVhdGVEaXYoeyBjbHM6IFwiYWN0aXZpdHktaGVhdG1hcC1zZWN0aW9uXCIgfSk7XG4gICAgY29uc3QgbGVnZW5kID0gc3RhY2suY3JlYXRlRGl2KHsgY2xzOiBcImFjdGl2aXR5LWhlYXRtYXAtd2Vla2RheS1sZWdlbmRcIiB9KTtcbiAgICBbXCJNXCIsIFwiVFwiLCBcIldcIiwgXCJUXCIsIFwiRlwiLCBcIlNcIiwgXCJTXCJdLmZvckVhY2goKGRheSkgPT4ge1xuICAgICAgbGVnZW5kLmNyZWF0ZURpdih7IGNsczogXCJhY3Rpdml0eS1oZWF0bWFwLWxlZ2VuZC1jZWxsXCIsIHRleHQ6IGRheSB9KTtcbiAgICB9KTtcbiAgICBjb25zdCBncmlkID0gc3RhY2suY3JlYXRlRGl2KHsgY2xzOiBcImFjdGl2aXR5LWhlYXRtYXAtbW9udGgtZ3JpZFwiIH0pO1xuXG4gICAgZGF5cy5mb3JFYWNoKChkYXkpID0+IHtcbiAgICAgIGNvbnN0IGNlbGwgPSBncmlkLmNyZWF0ZURpdih7IGNsczogXCJhY3Rpdml0eS1oZWF0bWFwLWRheVwiIH0pO1xuICAgICAgY2VsbC5zZXRBdHRyKFwiYXJpYS1sYWJlbFwiLCB0aGlzLmdldENlbGxMYWJlbChkYXkuZGF0ZUtleSwgZGF5LnZhbHVlKSk7XG4gICAgICBjZWxsLnNldEF0dHIoXCJ0aXRsZVwiLCB0aGlzLmdldENlbGxMYWJlbChkYXkuZGF0ZUtleSwgZGF5LnZhbHVlKSk7XG4gICAgICBjZWxsLnN0eWxlLmJhY2tncm91bmRDb2xvciA9IHRoaXMuZ2V0Q2VsbENvbG9yKGRheS52YWx1ZSwgbWF4VmFsdWUpO1xuICAgICAgaWYgKCFkYXkuaW5Nb250aCkgY2VsbC5zdHlsZS5vcGFjaXR5ID0gXCIwLjM1XCI7XG4gICAgfSk7XG4gIH1cblxuICByZW5kZXJEYXlHcmlkKFxuICAgIGNvbnRhaW5lcjogSFRNTEVsZW1lbnQsXG4gICAgaG91cnM6IEFycmF5PHsgaG91cjogc3RyaW5nOyB2YWx1ZTogbnVtYmVyIH0+LFxuICAgIG1heFZhbHVlOiBudW1iZXJcbiAgKSB7XG4gICAgY29uc3Qgc2VjdGlvbiA9IGNvbnRhaW5lci5jcmVhdGVEaXYoeyBjbHM6IFwiYWN0aXZpdHktaGVhdG1hcC1zZWN0aW9uXCIgfSk7XG4gICAgY29uc3QgZ3JpZFdyYXAgPSBzZWN0aW9uLmNyZWF0ZURpdih7IGNsczogXCJhY3Rpdml0eS1oZWF0bWFwLWdyaWQtd3JhcFwiIH0pO1xuICAgIGNvbnN0IHN0YWNrID0gZ3JpZFdyYXAuY3JlYXRlRGl2KHsgY2xzOiBcImFjdGl2aXR5LWhlYXRtYXAtc2VjdGlvblwiIH0pO1xuICAgIGNvbnN0IGxlZ2VuZCA9IHN0YWNrLmNyZWF0ZURpdih7IGNsczogXCJhY3Rpdml0eS1oZWF0bWFwLWhvdXItbGVnZW5kXCIgfSk7XG4gICAgW1wiMDBcIiwgXCIwMVwiLCBcIjAyXCIsIFwiMDNcIiwgXCIwNFwiLCBcIjA1XCJdLmZvckVhY2goKGhvdXIpID0+IHtcbiAgICAgIGxlZ2VuZC5jcmVhdGVEaXYoeyBjbHM6IFwiYWN0aXZpdHktaGVhdG1hcC1sZWdlbmQtY2VsbFwiLCB0ZXh0OiBob3VyIH0pO1xuICAgIH0pO1xuICAgIGNvbnN0IGdyaWQgPSBzdGFjay5jcmVhdGVEaXYoeyBjbHM6IFwiYWN0aXZpdHktaGVhdG1hcC1kYXktZ3JpZFwiIH0pO1xuXG4gICAgaG91cnMuZm9yRWFjaCgoaG91cikgPT4ge1xuICAgICAgY29uc3QgY2VsbCA9IGdyaWQuY3JlYXRlRGl2KHsgY2xzOiBcImFjdGl2aXR5LWhlYXRtYXAtaG91clwiIH0pO1xuICAgICAgY29uc3QgbGFiZWwgPSB0aGlzLmdldEhvdXJMYWJlbChob3VyLmhvdXIsIGhvdXIudmFsdWUpO1xuICAgICAgY2VsbC5zZXRBdHRyKFwiYXJpYS1sYWJlbFwiLCBsYWJlbCk7XG4gICAgICBjZWxsLnNldEF0dHIoXCJ0aXRsZVwiLCBsYWJlbCk7XG4gICAgICBjZWxsLnN0eWxlLmJhY2tncm91bmRDb2xvciA9IHRoaXMuZ2V0Q2VsbENvbG9yKGhvdXIudmFsdWUsIG1heFZhbHVlKTtcbiAgICB9KTtcbiAgfVxuXG4gIHJlbmRlclllYXJHcmlkKFxuICAgIGNvbnRhaW5lcjogSFRNTEVsZW1lbnQsXG4gICAgbW9udGhzOiBBcnJheTx7IG1vbnRoOiBudW1iZXI7IGxhYmVsOiBzdHJpbmc7IHZhbHVlOiBudW1iZXIgfT4sXG4gICAgbWF4VmFsdWU6IG51bWJlclxuICApIHtcbiAgICBjb25zdCBzZWN0aW9uID0gY29udGFpbmVyLmNyZWF0ZURpdih7IGNsczogXCJhY3Rpdml0eS1oZWF0bWFwLXNlY3Rpb25cIiB9KTtcbiAgICBjb25zdCBncmlkV3JhcCA9IHNlY3Rpb24uY3JlYXRlRGl2KHsgY2xzOiBcImFjdGl2aXR5LWhlYXRtYXAtZ3JpZC13cmFwXCIgfSk7XG4gICAgY29uc3Qgc3RhY2sgPSBncmlkV3JhcC5jcmVhdGVEaXYoeyBjbHM6IFwiYWN0aXZpdHktaGVhdG1hcC1zZWN0aW9uXCIgfSk7XG4gICAgY29uc3QgbGVnZW5kID0gc3RhY2suY3JlYXRlRGl2KHsgY2xzOiBcImFjdGl2aXR5LWhlYXRtYXAteWVhci1sZWdlbmRcIiB9KTtcbiAgICBbXCJKXCIsIFwiRlwiLCBcIk1cIiwgXCJBXCJdLmZvckVhY2goKG1vbnRoKSA9PiB7XG4gICAgICBsZWdlbmQuY3JlYXRlRGl2KHsgY2xzOiBcImFjdGl2aXR5LWhlYXRtYXAtbGVnZW5kLWNlbGxcIiwgdGV4dDogbW9udGggfSk7XG4gICAgfSk7XG4gICAgY29uc3QgZ3JpZCA9IHN0YWNrLmNyZWF0ZURpdih7IGNsczogXCJhY3Rpdml0eS1oZWF0bWFwLXllYXItZ3JpZFwiIH0pO1xuXG4gICAgbW9udGhzLmZvckVhY2goKG1vbnRoKSA9PiB7XG4gICAgICBjb25zdCBjZWxsID0gZ3JpZC5jcmVhdGVEaXYoeyBjbHM6IFwiYWN0aXZpdHktaGVhdG1hcC1tb250aFwiIH0pO1xuICAgICAgY29uc3QgbGFiZWwgPSBgJHttb250aC5sYWJlbH06ICR7dGhpcy5wbHVnaW4uZm9ybWF0TnVtYmVyKG1vbnRoLnZhbHVlKX1gO1xuICAgICAgY2VsbC5zZXRBdHRyKFwiYXJpYS1sYWJlbFwiLCBsYWJlbCk7XG4gICAgICBjZWxsLnNldEF0dHIoXCJ0aXRsZVwiLCBsYWJlbCk7XG4gICAgICBjZWxsLnN0eWxlLmJhY2tncm91bmRDb2xvciA9IHRoaXMuZ2V0Q2VsbENvbG9yKG1vbnRoLnZhbHVlLCBtYXhWYWx1ZSk7XG4gICAgfSk7XG4gIH1cblxuICByZW5kZXJTdW1tYXJ5KFxuICAgIGNvbnRhaW5lcjogSFRNTEVsZW1lbnQsXG4gICAgdG90YWw6IG51bWJlcixcbiAgICBhY3RpdmVDb3VudDogbnVtYmVyLFxuICAgIG1heFZhbHVlOiBudW1iZXIsXG4gICAgYWN0aXZlTGFiZWw6IHN0cmluZ1xuICApIHtcbiAgICBjb25zdCBzdW1tYXJ5ID0gY29udGFpbmVyLmNyZWF0ZURpdih7IGNsczogXCJhY3Rpdml0eS1oZWF0bWFwLXN1bW1hcnlcIiB9KTtcbiAgICBzdW1tYXJ5LmNyZWF0ZVNwYW4oe1xuICAgICAgdGV4dDogXCJUb3RhbCBcIixcbiAgICB9KS5jcmVhdGVFbChcInN0cm9uZ1wiLCB7IHRleHQ6IHRoaXMucGx1Z2luLmZvcm1hdE51bWJlcih0b3RhbCkgfSk7XG4gICAgc3VtbWFyeS5jcmVhdGVTcGFuKHtcbiAgICAgIHRleHQ6IGAke2FjdGl2ZUxhYmVsfSBgLFxuICAgIH0pLmNyZWF0ZUVsKFwic3Ryb25nXCIsIHsgdGV4dDogdGhpcy5wbHVnaW4uZm9ybWF0TnVtYmVyKGFjdGl2ZUNvdW50KSB9KTtcbiAgICBzdW1tYXJ5LmNyZWF0ZVNwYW4oe1xuICAgICAgdGV4dDogXCJCZXN0IFwiLFxuICAgIH0pLmNyZWF0ZUVsKFwic3Ryb25nXCIsIHsgdGV4dDogdGhpcy5wbHVnaW4uZm9ybWF0TnVtYmVyKG1heFZhbHVlKSB9KTtcbiAgfVxuXG4gIGdldE1vbnRoRGF5c1RvUmVuZGVyKHZhbHVlc0J5RGF0ZTogUmVjb3JkPHN0cmluZywgbnVtYmVyPiwgdmlzaWJsZURhdGU6IERhdGUpIHtcbiAgICBjb25zdCBkYXlzOiBBcnJheTx7XG4gICAgICBkYXRlOiBEYXRlO1xuICAgICAgZGF0ZUtleTogc3RyaW5nO1xuICAgICAgdmFsdWU6IG51bWJlcjtcbiAgICAgIGluTW9udGg6IGJvb2xlYW47XG4gICAgfT4gPSBbXTtcbiAgICBjb25zdCBtb250aCA9IHZpc2libGVEYXRlLmdldE1vbnRoKCk7XG4gICAgY29uc3QgZmlyc3RPZk1vbnRoID0gbmV3IERhdGUodmlzaWJsZURhdGUuZ2V0RnVsbFllYXIoKSwgbW9udGgsIDEpO1xuICAgIGNvbnN0IGxhc3RPZk1vbnRoID0gbmV3IERhdGUodmlzaWJsZURhdGUuZ2V0RnVsbFllYXIoKSwgbW9udGggKyAxLCAwKTtcblxuICAgIGNvbnN0IGZpcnN0RGF0ZSA9IG5ldyBEYXRlKGZpcnN0T2ZNb250aCk7XG4gICAgY29uc3QgZmlyc3RXZWVrZGF5ID0gKGZpcnN0T2ZNb250aC5nZXREYXkoKSArIDYpICUgNztcbiAgICBmaXJzdERhdGUuc2V0RGF0ZShmaXJzdE9mTW9udGguZ2V0RGF0ZSgpIC0gZmlyc3RXZWVrZGF5KTtcbiAgICBjb25zdCBsYXN0RGF0ZSA9IG5ldyBEYXRlKGxhc3RPZk1vbnRoKTtcbiAgICBjb25zdCBsYXN0V2Vla2RheSA9IChsYXN0T2ZNb250aC5nZXREYXkoKSArIDYpICUgNztcbiAgICBsYXN0RGF0ZS5zZXREYXRlKGxhc3RPZk1vbnRoLmdldERhdGUoKSArICg2IC0gbGFzdFdlZWtkYXkpKTtcblxuICAgIGZvciAoXG4gICAgICBjb25zdCBkYXRlID0gbmV3IERhdGUoZmlyc3REYXRlKTtcbiAgICAgIGRhdGUgPD0gbGFzdERhdGU7XG4gICAgICBkYXRlLnNldERhdGUoZGF0ZS5nZXREYXRlKCkgKyAxKVxuICAgICkge1xuICAgICAgY29uc3QgY3VycmVudCA9IG5ldyBEYXRlKGRhdGUpO1xuICAgICAgY29uc3QgZGF0ZUtleSA9IHRoaXMucGx1Z2luLmZvcm1hdERhdGUoZGF0ZSk7XG4gICAgICBkYXlzLnB1c2goe1xuICAgICAgICBkYXRlOiBjdXJyZW50LFxuICAgICAgICBkYXRlS2V5LFxuICAgICAgICB2YWx1ZTogdmFsdWVzQnlEYXRlW2RhdGVLZXldID8/IDAsXG4gICAgICAgIGluTW9udGg6IGN1cnJlbnQuZ2V0TW9udGgoKSA9PT0gbW9udGgsXG4gICAgICB9KTtcbiAgICB9XG5cbiAgICByZXR1cm4gZGF5cztcbiAgfVxuXG4gIGdldEhvdXJzVG9SZW5kZXIodmFsdWVzQnlIb3VyOiBSZWNvcmQ8c3RyaW5nLCBudW1iZXI+KSB7XG4gICAgY29uc3QgaG91cnM6IEFycmF5PHsgaG91cjogc3RyaW5nOyB2YWx1ZTogbnVtYmVyIH0+ID0gW107XG4gICAgZm9yIChsZXQgaG91ciA9IDA7IGhvdXIgPCAyNDsgaG91cisrKSB7XG4gICAgICBjb25zdCBob3VyS2V5ID0gU3RyaW5nKGhvdXIpLnBhZFN0YXJ0KDIsIFwiMFwiKTtcbiAgICAgIGhvdXJzLnB1c2goe1xuICAgICAgICBob3VyOiBob3VyS2V5LFxuICAgICAgICB2YWx1ZTogdmFsdWVzQnlIb3VyW2hvdXJLZXldID8/IDAsXG4gICAgICB9KTtcbiAgICB9XG5cbiAgICByZXR1cm4gaG91cnM7XG4gIH1cblxuICBnZXRZZWFyTW9udGhzVG9SZW5kZXIodmFsdWVzQnlEYXRlOiBSZWNvcmQ8c3RyaW5nLCBudW1iZXI+LCB2aXNpYmxlRGF0ZTogRGF0ZSkge1xuICAgIGNvbnN0IHllYXIgPSB2aXNpYmxlRGF0ZS5nZXRGdWxsWWVhcigpO1xuICAgIGNvbnN0IG1vbnRoczogQXJyYXk8eyBtb250aDogbnVtYmVyOyBsYWJlbDogc3RyaW5nOyB2YWx1ZTogbnVtYmVyIH0+ID0gW107XG5cbiAgICBmb3IgKGxldCBtb250aCA9IDA7IG1vbnRoIDwgMTI7IG1vbnRoKyspIHtcbiAgICAgIGxldCB2YWx1ZSA9IDA7XG4gICAgICBmb3IgKGNvbnN0IFtkYXRlS2V5LCBkYXRlVmFsdWVdIG9mIE9iamVjdC5lbnRyaWVzKHZhbHVlc0J5RGF0ZSkpIHtcbiAgICAgICAgY29uc3QgW2VudHJ5WWVhciwgZW50cnlNb250aF0gPSBkYXRlS2V5LnNwbGl0KFwiLVwiKS5tYXAoTnVtYmVyKTtcbiAgICAgICAgaWYgKGVudHJ5WWVhciA9PT0geWVhciAmJiBlbnRyeU1vbnRoID09PSBtb250aCArIDEpIHtcbiAgICAgICAgICB2YWx1ZSArPSBkYXRlVmFsdWU7XG4gICAgICAgIH1cbiAgICAgIH1cblxuICAgICAgY29uc3QgbGFiZWwgPSBuZXcgRGF0ZSh5ZWFyLCBtb250aCwgMSkudG9Mb2NhbGVEYXRlU3RyaW5nKHVuZGVmaW5lZCwge1xuICAgICAgICBtb250aDogXCJzaG9ydFwiLFxuICAgICAgfSk7XG4gICAgICBtb250aHMucHVzaCh7IG1vbnRoLCBsYWJlbCwgdmFsdWUgfSk7XG4gICAgfVxuXG4gICAgcmV0dXJuIG1vbnRocztcbiAgfVxuXG4gIGZvcm1hdFZpc2libGVEYXRlKCk6IHN0cmluZyB7XG4gICAgaWYgKHRoaXMudmlld01vZGUgPT09IFwieWVhclwiKSB7XG4gICAgICByZXR1cm4gU3RyaW5nKHRoaXMudmlzaWJsZURhdGUuZ2V0RnVsbFllYXIoKSk7XG4gICAgfVxuXG4gICAgaWYgKHRoaXMudmlld01vZGUgPT09IFwibW9udGhcIikge1xuICAgICAgcmV0dXJuIHRoaXMudmlzaWJsZURhdGUudG9Mb2NhbGVEYXRlU3RyaW5nKHVuZGVmaW5lZCwge1xuICAgICAgICBtb250aDogXCJsb25nXCIsXG4gICAgICAgIHllYXI6IFwibnVtZXJpY1wiLFxuICAgICAgfSk7XG4gICAgfVxuXG4gICAgcmV0dXJuIHRoaXMudmlzaWJsZURhdGUudG9Mb2NhbGVEYXRlU3RyaW5nKHVuZGVmaW5lZCwge1xuICAgICAgbW9udGg6IFwic2hvcnRcIixcbiAgICAgIGRheTogXCJudW1lcmljXCIsXG4gICAgICB5ZWFyOiBcIm51bWVyaWNcIixcbiAgICB9KTtcbiAgfVxuXG4gIGZvcm1hdFZpc2libGVXZWVrZGF5KCk6IHN0cmluZyB7XG4gICAgaWYgKHRoaXMudmlld01vZGUgPT09IFwieWVhclwiKSByZXR1cm4gXCJZZWFyXCI7XG4gICAgaWYgKHRoaXMudmlld01vZGUgPT09IFwibW9udGhcIikgcmV0dXJuIFwiTW9udGhcIjtcblxuICAgIHJldHVybiB0aGlzLnZpc2libGVEYXRlLnRvTG9jYWxlRGF0ZVN0cmluZyh1bmRlZmluZWQsIHtcbiAgICAgIHdlZWtkYXk6IFwibG9uZ1wiLFxuICAgIH0pO1xuICB9XG5cbiAgZ2V0Q2VsbExhYmVsKGRhdGVLZXk6IHN0cmluZywgdmFsdWU6IG51bWJlcik6IHN0cmluZyB7XG4gICAgY29uc3QgbWV0cmljID1cbiAgICAgIHRoaXMucGx1Z2luLnNldHRpbmdzLm1ldHJpYyA9PT0gXCJ3b3Jkc1dyaXR0ZW5cIiA/IFwid29yZHNcIiA6IFwiZmlsZSBlZGl0c1wiO1xuICAgIHJldHVybiBgJHtkYXRlS2V5fTogJHt0aGlzLnBsdWdpbi5mb3JtYXROdW1iZXIodmFsdWUpfSAke21ldHJpY31gO1xuICB9XG5cbiAgZ2V0SG91ckxhYmVsKGhvdXI6IHN0cmluZywgdmFsdWU6IG51bWJlcik6IHN0cmluZyB7XG4gICAgY29uc3QgbWV0cmljID1cbiAgICAgIHRoaXMucGx1Z2luLnNldHRpbmdzLm1ldHJpYyA9PT0gXCJ3b3Jkc1dyaXR0ZW5cIiA/IFwid29yZHNcIiA6IFwiZmlsZSBlZGl0c1wiO1xuICAgIHJldHVybiBgJHtob3VyfTowMDogJHt0aGlzLnBsdWdpbi5mb3JtYXROdW1iZXIodmFsdWUpfSAke21ldHJpY31gO1xuICB9XG5cbiAgZ2V0Q2VsbENvbG9yKHZhbHVlOiBudW1iZXIsIG1heFZhbHVlOiBudW1iZXIpOiBzdHJpbmcge1xuICAgIGlmICh2YWx1ZSA8PSAwIHx8IG1heFZhbHVlIDw9IDApIHJldHVybiB0aGlzLnBsdWdpbi5zZXR0aW5ncy5jb2xvck5vbmU7XG5cbiAgICBjb25zdCBpbnRlbnNpdHkgPSBNYXRoLm1heCgwLjE1LCB2YWx1ZSAvIG1heFZhbHVlKTtcbiAgICByZXR1cm4gdGhpcy5taXhDb2xvcnMoXG4gICAgICB0aGlzLnBsdWdpbi5zZXR0aW5ncy5jb2xvckxvdyxcbiAgICAgIHRoaXMucGx1Z2luLnNldHRpbmdzLmNvbG9ySGlnaCxcbiAgICAgIGludGVuc2l0eVxuICAgICk7XG4gIH1cblxuICBtaXhDb2xvcnMobG93OiBzdHJpbmcsIGhpZ2g6IHN0cmluZywgYW1vdW50OiBudW1iZXIpOiBzdHJpbmcge1xuICAgIGNvbnN0IGZyb20gPSB0aGlzLmhleFRvUmdiKGxvdyk7XG4gICAgY29uc3QgdG8gPSB0aGlzLmhleFRvUmdiKGhpZ2gpO1xuICAgIGlmICghZnJvbSB8fCAhdG8pIHJldHVybiBoaWdoO1xuXG4gICAgY29uc3QgY2xhbXBlZCA9IE1hdGgubWF4KDAsIE1hdGgubWluKDEsIGFtb3VudCkpO1xuICAgIGNvbnN0IHJlZCA9IE1hdGgucm91bmQoZnJvbS5yZWQgKyAodG8ucmVkIC0gZnJvbS5yZWQpICogY2xhbXBlZCk7XG4gICAgY29uc3QgZ3JlZW4gPSBNYXRoLnJvdW5kKGZyb20uZ3JlZW4gKyAodG8uZ3JlZW4gLSBmcm9tLmdyZWVuKSAqIGNsYW1wZWQpO1xuICAgIGNvbnN0IGJsdWUgPSBNYXRoLnJvdW5kKGZyb20uYmx1ZSArICh0by5ibHVlIC0gZnJvbS5ibHVlKSAqIGNsYW1wZWQpO1xuICAgIHJldHVybiBgcmdiKCR7cmVkfSwgJHtncmVlbn0sICR7Ymx1ZX0pYDtcbiAgfVxuXG4gIGhleFRvUmdiKHZhbHVlOiBzdHJpbmcpIHtcbiAgICBjb25zdCBub3JtYWxpemVkID0gdmFsdWUudHJpbSgpLnJlcGxhY2UoL14jLywgXCJcIik7XG4gICAgaWYgKCEvXlswLTlhLWZBLUZdezZ9JC8udGVzdChub3JtYWxpemVkKSkgcmV0dXJuIG51bGw7XG5cbiAgICByZXR1cm4ge1xuICAgICAgcmVkOiBwYXJzZUludChub3JtYWxpemVkLnNsaWNlKDAsIDIpLCAxNiksXG4gICAgICBncmVlbjogcGFyc2VJbnQobm9ybWFsaXplZC5zbGljZSgyLCA0KSwgMTYpLFxuICAgICAgYmx1ZTogcGFyc2VJbnQobm9ybWFsaXplZC5zbGljZSg0LCA2KSwgMTYpLFxuICAgIH07XG4gIH1cbn1cblxuY2xhc3MgQWN0aXZpdHlIZWF0bWFwU2V0dGluZ1RhYiBleHRlbmRzIFBsdWdpblNldHRpbmdUYWIge1xuICBwbHVnaW46IEFjdGl2aXR5SGVhdG1hcFBsdWdpbjtcblxuICBjb25zdHJ1Y3RvcihhcHA6IEFwcCwgcGx1Z2luOiBBY3Rpdml0eUhlYXRtYXBQbHVnaW4pIHtcbiAgICBzdXBlcihhcHAsIHBsdWdpbik7XG4gICAgdGhpcy5wbHVnaW4gPSBwbHVnaW47XG4gIH1cblxuICBhZGRDb2xvclNldHRpbmcoXG4gICAgY29udGFpbmVyRWw6IEhUTUxFbGVtZW50LFxuICAgIG5hbWU6IHN0cmluZyxcbiAgICBwbGFjZWhvbGRlcjogc3RyaW5nLFxuICAgIGdldFZhbHVlOiAoKSA9PiBzdHJpbmcsXG4gICAgc2V0VmFsdWU6ICh2YWx1ZTogc3RyaW5nKSA9PiB2b2lkXG4gICkge1xuICAgIGxldCB0ZXh0SW5wdXQ6IHsgc2V0VmFsdWUodmFsdWU6IHN0cmluZyk6IHVua25vd24gfSB8IG51bGwgPSBudWxsO1xuXG4gICAgbmV3IFNldHRpbmcoY29udGFpbmVyRWwpXG4gICAgICAuc2V0TmFtZShuYW1lKVxuICAgICAgLmFkZFRleHQoKHRleHQpID0+IHtcbiAgICAgICAgdGV4dElucHV0ID0gdGV4dDtcbiAgICAgICAgdGV4dFxuICAgICAgICAgIC5zZXRQbGFjZWhvbGRlcihwbGFjZWhvbGRlcilcbiAgICAgICAgICAuc2V0VmFsdWUoZ2V0VmFsdWUoKSlcbiAgICAgICAgICAub25DaGFuZ2UoYXN5bmMgKHZhbHVlKSA9PiB7XG4gICAgICAgICAgICBjb25zdCBuZXh0VmFsdWUgPSB2YWx1ZS50cmltKCkgfHwgcGxhY2Vob2xkZXI7XG4gICAgICAgICAgICBzZXRWYWx1ZShuZXh0VmFsdWUpO1xuICAgICAgICAgICAgYXdhaXQgdGhpcy5wbHVnaW4uc2F2ZVNldHRpbmdzKCk7XG4gICAgICAgICAgfSk7XG4gICAgICB9KVxuICAgICAgLmFkZENvbG9yUGlja2VyKChwaWNrZXIpID0+XG4gICAgICAgIHBpY2tlci5zZXRWYWx1ZShnZXRWYWx1ZSgpKS5vbkNoYW5nZShhc3luYyAodmFsdWUpID0+IHtcbiAgICAgICAgICBzZXRWYWx1ZSh2YWx1ZSk7XG4gICAgICAgICAgdGV4dElucHV0Py5zZXRWYWx1ZSh2YWx1ZSk7XG4gICAgICAgICAgYXdhaXQgdGhpcy5wbHVnaW4uc2F2ZVNldHRpbmdzKCk7XG4gICAgICAgIH0pXG4gICAgICApO1xuICB9XG5cbiAgZGlzcGxheSgpIHtcbiAgICBjb25zdCB7IGNvbnRhaW5lckVsIH0gPSB0aGlzO1xuICAgIGNvbnRhaW5lckVsLmVtcHR5KCk7XG4gICAgY29udGFpbmVyRWwuY3JlYXRlRWwoXCJoMlwiLCB7IHRleHQ6IFwiSGVhdG1hcCBTZXR0aW5nc1wiIH0pO1xuXG4gICAgbmV3IFNldHRpbmcoY29udGFpbmVyRWwpXG4gICAgICAuc2V0TmFtZShcIkRlZmF1bHQgTWV0cmljXCIpXG4gICAgICAuc2V0RGVzYyhcIkNob29zZSB3aGljaCBhY3Rpdml0eSB2YWx1ZSB0aGUgaGVhdG1hcCBvcGVucyB3aXRoLlwiKVxuICAgICAgLmFkZERyb3Bkb3duKChkcm9wZG93bikgPT5cbiAgICAgICAgZHJvcGRvd25cbiAgICAgICAgICAuYWRkT3B0aW9ucyh7XG4gICAgICAgICAgICBmaWxlRWRpdHM6IFwiRmlsZXMgZWRpdGVkXCIsXG4gICAgICAgICAgICB3b3Jkc1dyaXR0ZW46IFwiV29yZHMgd3JpdHRlblwiLFxuICAgICAgICAgIH0pXG4gICAgICAgICAgLnNldFZhbHVlKHRoaXMucGx1Z2luLnNldHRpbmdzLm1ldHJpYylcbiAgICAgICAgICAub25DaGFuZ2UoYXN5bmMgKHZhbHVlKSA9PiB7XG4gICAgICAgICAgICB0aGlzLnBsdWdpbi5zZXR0aW5ncy5tZXRyaWMgPSB2YWx1ZSBhcyBIZWF0bWFwTWV0cmljO1xuICAgICAgICAgICAgYXdhaXQgdGhpcy5wbHVnaW4uc2F2ZVNldHRpbmdzKCk7XG4gICAgICAgICAgfSlcbiAgICAgICk7XG5cbiAgICBuZXcgU2V0dGluZyhjb250YWluZXJFbClcbiAgICAgIC5zZXROYW1lKFwiRGF5cyBUbyBTaG93XCIpXG4gICAgICAuc2V0RGVzYyhcIkhvdyBtYW55IHJlY2VudCBkYXlzIHNob3VsZCBiZSB2aXNpYmxlIGluIHRoZSBoZWF0bWFwLlwiKVxuICAgICAgLmFkZFRleHQoKHRleHQpID0+XG4gICAgICAgIHRleHRcbiAgICAgICAgICAuc2V0UGxhY2Vob2xkZXIoXCIzNjVcIilcbiAgICAgICAgICAuc2V0VmFsdWUoU3RyaW5nKHRoaXMucGx1Z2luLnNldHRpbmdzLmRheXNUb1Nob3cpKVxuICAgICAgICAgIC5vbkNoYW5nZShhc3luYyAodmFsdWUpID0+IHtcbiAgICAgICAgICAgIGNvbnN0IHBhcnNlZCA9IE51bWJlci5wYXJzZUludCh2YWx1ZSwgMTApO1xuICAgICAgICAgICAgdGhpcy5wbHVnaW4uc2V0dGluZ3MuZGF5c1RvU2hvdyA9IE51bWJlci5pc0Zpbml0ZShwYXJzZWQpXG4gICAgICAgICAgICAgID8gTWF0aC5tYXgoNywgTWF0aC5taW4oNzMwLCBwYXJzZWQpKVxuICAgICAgICAgICAgICA6IERFRkFVTFRfU0VUVElOR1MuZGF5c1RvU2hvdztcbiAgICAgICAgICAgIGF3YWl0IHRoaXMucGx1Z2luLnNhdmVTZXR0aW5ncygpO1xuICAgICAgICAgIH0pXG4gICAgICApO1xuXG4gICAgbmV3IFNldHRpbmcoY29udGFpbmVyRWwpXG4gICAgICAuc2V0TmFtZShcIldvcmRzQ291bnQgUGx1Z2luIElEXCIpXG4gICAgICAuc2V0RGVzYyhcIlVzZWQgdG8gZmluZCBXb3Jkc0NvdW50J3MgZGF0YWJhc2UuanNvbiB3aGVuIG5vIHBhdGggb3ZlcnJpZGUgaXMgc2V0LlwiKVxuICAgICAgLmFkZFRleHQoKHRleHQpID0+XG4gICAgICAgIHRleHRcbiAgICAgICAgICAuc2V0VmFsdWUodGhpcy5wbHVnaW4uc2V0dGluZ3Mud29yZHNDb3VudFBsdWdpbklkKVxuICAgICAgICAgIC5vbkNoYW5nZShhc3luYyAodmFsdWUpID0+IHtcbiAgICAgICAgICAgIHRoaXMucGx1Z2luLnNldHRpbmdzLndvcmRzQ291bnRQbHVnaW5JZCA9XG4gICAgICAgICAgICAgIHZhbHVlLnRyaW0oKSB8fCBERUZBVUxUX1NFVFRJTkdTLndvcmRzQ291bnRQbHVnaW5JZDtcbiAgICAgICAgICAgIGF3YWl0IHRoaXMucGx1Z2luLnNhdmVTZXR0aW5ncygpO1xuICAgICAgICAgIH0pXG4gICAgICApO1xuXG4gICAgbmV3IFNldHRpbmcoY29udGFpbmVyRWwpXG4gICAgICAuc2V0TmFtZShcIldvcmRzQ291bnQgRGF0YWJhc2UgUGF0aFwiKVxuICAgICAgLnNldERlc2MoXCJPcHRpb25hbCB2YXVsdC1yZWxhdGl2ZSBwYXRoLCBzdWNoIGFzIC5vYnNpZGlhbi9wbHVnaW5zL1dvcmRzQ291bnQuYS5vc3MvZGF0YWJhc2UuanNvbi5cIilcbiAgICAgIC5hZGRUZXh0KCh0ZXh0KSA9PlxuICAgICAgICB0ZXh0XG4gICAgICAgICAgLnNldFBsYWNlaG9sZGVyKFwiQXV0by1kZXRlY3QgZnJvbSBwbHVnaW4gSURcIilcbiAgICAgICAgICAuc2V0VmFsdWUodGhpcy5wbHVnaW4uc2V0dGluZ3Mud29yZHNDb3VudERhdGFiYXNlUGF0aClcbiAgICAgICAgICAub25DaGFuZ2UoYXN5bmMgKHZhbHVlKSA9PiB7XG4gICAgICAgICAgICB0aGlzLnBsdWdpbi5zZXR0aW5ncy53b3Jkc0NvdW50RGF0YWJhc2VQYXRoID0gdmFsdWUudHJpbSgpO1xuICAgICAgICAgICAgYXdhaXQgdGhpcy5wbHVnaW4uc2F2ZVNldHRpbmdzKCk7XG4gICAgICAgICAgfSlcbiAgICAgICk7XG5cbiAgICB0aGlzLmFkZENvbG9yU2V0dGluZyhcbiAgICAgIGNvbnRhaW5lckVsLFxuICAgICAgXCJObyBBY3Rpdml0eSBDb2xvclwiLFxuICAgICAgREVGQVVMVF9TRVRUSU5HUy5jb2xvck5vbmUsXG4gICAgICAoKSA9PiB0aGlzLnBsdWdpbi5zZXR0aW5ncy5jb2xvck5vbmUsXG4gICAgICAodmFsdWUpID0+ICh0aGlzLnBsdWdpbi5zZXR0aW5ncy5jb2xvck5vbmUgPSB2YWx1ZSlcbiAgICApO1xuXG4gICAgdGhpcy5hZGRDb2xvclNldHRpbmcoXG4gICAgICBjb250YWluZXJFbCxcbiAgICAgIFwiTG93IEFjdGl2aXR5IENvbG9yXCIsXG4gICAgICBERUZBVUxUX1NFVFRJTkdTLmNvbG9yTG93LFxuICAgICAgKCkgPT4gdGhpcy5wbHVnaW4uc2V0dGluZ3MuY29sb3JMb3csXG4gICAgICAodmFsdWUpID0+ICh0aGlzLnBsdWdpbi5zZXR0aW5ncy5jb2xvckxvdyA9IHZhbHVlKVxuICAgICk7XG5cbiAgICB0aGlzLmFkZENvbG9yU2V0dGluZyhcbiAgICAgIGNvbnRhaW5lckVsLFxuICAgICAgXCJIaWdoIEFjdGl2aXR5IENvbG9yXCIsXG4gICAgICBERUZBVUxUX1NFVFRJTkdTLmNvbG9ySGlnaCxcbiAgICAgICgpID0+IHRoaXMucGx1Z2luLnNldHRpbmdzLmNvbG9ySGlnaCxcbiAgICAgICh2YWx1ZSkgPT4gKHRoaXMucGx1Z2luLnNldHRpbmdzLmNvbG9ySGlnaCA9IHZhbHVlKVxuICAgICk7XG4gIH1cbn1cbiJdLAogICJtYXBwaW5ncyI6ICI7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7O0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLHNCQVNPO0FBa0NQLElBQU0sNkJBQTZCO0FBQ25DLElBQU0seUJBQXlCO0FBRS9CLElBQU0sbUJBQTRDO0FBQUEsRUFDaEQsUUFBUTtBQUFBLEVBQ1IsWUFBWTtBQUFBLEVBQ1osb0JBQW9CO0FBQUEsRUFDcEIsd0JBQXdCO0FBQUEsRUFDeEIsV0FBVztBQUFBLEVBQ1gsVUFBVTtBQUFBLEVBQ1YsV0FBVztBQUNiO0FBRUEsSUFBcUIsd0JBQXJCLGNBQW1ELHVCQUFPO0FBQUEsRUFBMUQ7QUFBQTtBQUVFLDRCQUFxQyxDQUFDO0FBQUE7QUFBQSxFQUV0QyxNQUFNLFNBQVM7QUFDYixTQUFLLGFBQWE7QUFDbEIsVUFBTSxLQUFLLGFBQWE7QUFDeEIsVUFBTSxLQUFLLHFCQUFxQjtBQUVoQyxTQUFLO0FBQUEsTUFDSDtBQUFBLE1BQ0EsQ0FBQyxTQUFTLElBQUksb0JBQW9CLE1BQU0sSUFBSTtBQUFBLElBQzlDO0FBRUEsU0FBSyxXQUFXO0FBQUEsTUFDZCxJQUFJO0FBQUEsTUFDSixNQUFNO0FBQUEsTUFDTixVQUFVLE1BQU0sS0FBSyxhQUFhO0FBQUEsSUFDcEMsQ0FBQztBQUVELFNBQUs7QUFBQSxNQUNILEtBQUssSUFBSSxNQUFNLEdBQUcsVUFBVSxPQUFPLFNBQVM7QUFDMUMsWUFBSSxnQkFBZ0IseUJBQVMsS0FBSyxjQUFjLE1BQU07QUFDcEQsZ0JBQU0sS0FBSyxlQUFlO0FBQUEsUUFDNUI7QUFBQSxNQUNGLENBQUM7QUFBQSxJQUNIO0FBRUEsU0FBSyxjQUFjLElBQUksMEJBQTBCLEtBQUssS0FBSyxJQUFJLENBQUM7QUFFaEUsU0FBSyxJQUFJLFVBQVUsY0FBYyxNQUFNO0FBQ3JDLFdBQUssWUFBWTtBQUFBLElBQ25CLENBQUM7QUFBQSxFQUNIO0FBQUEsRUFFQSxXQUFXO0FBQ1QsVUFBTSxVQUFVLFNBQVMsZUFBZSx5QkFBeUI7QUFDakUsYUFBUyxPQUFPO0FBQUEsRUFDbEI7QUFBQSxFQUVBLGVBQWU7QUFDYixVQUFNLFVBQVUsU0FBUyxjQUFjLE9BQU87QUFDOUMsWUFBUSxLQUFLO0FBQ2IsWUFBUSxjQUFjO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtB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
