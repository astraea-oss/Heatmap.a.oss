# Heatmap

This context visualizes writing and editing activity in an Obsidian vault, sourced from this plugin's own edit tracking and from the WordsCount plugin's database.

## Language

**Activity Metric**:
A per-day (or per-hour) number the heatmap renders. Two exist: `fileEdits` (tracked locally by this plugin) and `wordsWritten` (read from WordsCount's Effort data).
_Avoid_: score, count

**Activity Day**:
A local calendar day, keyed `YYYY-MM-DD` in local time. All day-level grouping in this plugin is by local day.
_Avoid_: date key (without specifying which)

**WordsCount Session**:
One Effort Session as written by the WordsCount plugin: an object with a `start` ISO timestamp and `metrics.wordCount`. WordsCount's `database.json` top-level keys are a storage index, **not** the source of truth for grouping.
_Avoid_: database entry, bucket

**Effort**:
Words newly typed by the person while WordsCount tracks them. Pastes are not Effort. See WordsCount's GLOSSARY.md.
