# Heatmap.a.oss

Heatmap.a.oss is an Obsidian plugin that shows recent vault activity as a compact calendar-style heatmap.

## Metrics

- Files edited: tracked by this plugin when Markdown files are modified.
- Words written: read from the `database.json` created by the `WordsCount.a.oss` plugin.

## Commands

- Open Heatmap

## Settings

- Default metric
- Days to show
- WordsCount plugin ID
- Optional WordsCount database path override
- Low and high activity colors

If WordsCount is installed with the ID `WordsCount.a.oss`, the plugin will auto-detect its `database.json`. Otherwise, set the database path manually in settings.
