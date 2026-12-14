# WordsWritten reads WordsCount by session start and local days

WordsCount.a.oss refactored how it groups Effort into intervals (WordsCount ADR-0001, merged 2026-12-14). Its `database.json` top-level keys are now only a storage index: new writes use local-day keys, legacy buckets remain UTC-keyed, and the source of truth for grouping is each session's `start` timestamp grouped by local calendar day. This plugin's `wordsWritten` metric must stay compatible with that format and must not trust the top-level keys for grouping.

## Decision

1. **Never use the top-level `database.json` keys as the source of truth for day grouping.** Iterate every bucket, validate each session, and group by the local day of `session.start`.
2. **Day attribution follows WordsCount ADR-0001**: a session that crosses midnight counts in the local day where it **started**.
3. **Legacy UTC-keyed buckets must keep rendering**: sessions in them still carry a `start`, so the same grouping rule handles old and new data uniformly.
4. **A session without a parseable `start` is skipped**, not silently attributed to a bucket key.

## Considered Options

- Keep summing per top-level key: rejected — it mixes legacy UTC keys with new local keys, so the same local day's words can split across two keys and totals drift.
- Trust keys and re-key legacy data on read: rejected — this plugin is a read-only consumer; it must not rewrite another plugin's database.

## Consequences

The wordsWritten pipeline mirrors WordsCount's semantics rather than its storage layout. If WordsCount changes the session schema again, the adapter in this plugin — not the rendering code — is the place to update.
