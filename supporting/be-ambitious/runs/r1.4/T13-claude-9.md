```text
Our nightly pipeline that rebuilds the reporting tables takes about 4 hours, and analysts wait for it each morning. Get it under 3 hours. It runs on our existing Airflow and Postgres setup.
Assumption: the real goal is that the tables are ready when analysts start work, every morning and not only on a typical night.

Before changing anything, record the baseline: wall-clock time from the scheduled start to the last reporting table being ready, per night, with input row counts and, where obtainable, changed-row counts. Use Airflow run history if it is kept.

Aim for 18 minutes using incremental rebuilds on a shortened critical path. Under 3 hours remains the pass condition. When one approach stalls, try the next. Stop at my time or cost limit or, once under 3 hours is met, at 18 minutes or after 2 successive approaches with no measured gain.

Methods to draw on, chosen by what the evidence shows:
- Critical path method (project scheduling) on Airflow task start, end, queue, and retry times: shows which tasks set the finish time, and which dependencies in this pipeline are unnecessary and can be removed.
- Late-night analysis: compare the slowest nights with typical ones to separate late source data, queueing, retries, and lock waits from slow SQL.
- Postgres evidence: pg_stat_statements if it is enabled, sampled pg_stat_activity wait events, pg_locks, and plain EXPLAIN show whether the critical queries are limited by I/O, memory, locks, or bad row estimates.
- Incremental builds (software build systems): rebuild only the tables or partitions whose inputs changed, and compute repeated intermediates once. Keep the full rebuild as the fallback. Use this only where inserts, updates, deletes, and late-arriving rows can all be detected.
- Bulk-build techniques on the pipeline's own tables and sessions: set-based SQL in place of row loops, build-then-swap, indexes created after load, ANALYZE on fresh intermediates, and session-level work_mem and maintenance_work_mem sized to available memory.

Switch a nightly table to its new build only after that build passes the equivalence criterion in the judge.

Requirements: no new infrastructure spend. No changes to the report definitions. Stay on the existing Airflow and Postgres setup.
Deliver the pipeline changes, a rollback path for each, and a short report: baseline and new times, the gain from each change, the 18-minute target met or missed, and ready time against analysts' start time met or missed.

With my approval only: run EXPLAIN (ANALYZE, BUFFERS) on the critical-path queries on the live database, which executes them and adds load.
With my approval only: run the old and new builds side by side on the live database outside the nightly window, if no suitable non-production copy exists.
With my approval only: raise shared Airflow pool or concurrency limits, if queueing is shown to be on the critical path.
With my approval only: precompute the parts that do not depend on the night's final data in a new scheduled run before the nightly window (the SMED method from manufacturing changeovers).

First check: access to the pipeline code, Airflow run history and how far back it goes, and Postgres statistics views. If history is missing, record 5 nightly runs before making changes.
First check: whether Airflow and Postgres are shared with other workloads, and how much CPU, memory, I/O, and disk headroom exists, including space for second copies of tables being swapped.
First check: which grants, views, foreign keys, or replicas depend on the reporting tables, so that a swap preserves them.
First check: whether each source has a reliable change signal, including for deletes and late-arriving rows. Without one, keep that table on a full rebuild.
First check: whether an existing non-production copy can run both builds from the same input snapshot.
First check: when analysts start work and when source data lands. Without the start time, report ready times only.
When a check fails, name the gap, continue only with supported, authorized work, and leave the affected result unverified.

Judge: pass only if (1) speed: 5 consecutive scheduled nightly runs each take under 3 hours from scheduled start to last reporting table ready; (2) before/after: the median of those runs is compared with the baseline median on that same metric, using only nights with the same hardware, server settings, and concurrent scheduled jobs, total input rows within 5%, and changed rows within 10% where known, with excluded nights listed and the size of the gain marked unverified if fewer than 3 nights match on either side; (3) equivalence: from one identical input snapshot, the old and new builds of every changed reporting table match in schema and in rows, duplicates included, in both directions (EXCEPT ALL), except that build timestamps and generated surrogate keys are excluded and listed, and floating-point columns may differ by a relative 1e-9; (4) red team: equivalence still holds after replaying inserts, updates, deletes, late-arriving rows, and a mid-run failure followed by a retry; and (5) a diff shows the report definitions unchanged and no new infrastructure spend was added.
```

**Ledger**

- `altitude`: the outcome moves from "the pipeline runs under 3 hours" to "the tables are ready when analysts start, every morning". This adds late-night analysis and a ready-time result, and needs the analysts' start time.
- `depth`: work starts from a recorded baseline, Airflow task timings, and Postgres wait and plan evidence, so effort goes to the tasks that set the finish time. The ungated evidence is read-only.
- `depth`: adds a hard target of 18 minutes, one order of magnitude past your bar, with a stopping rule. It may not be reachable. Under 3 hours remains the pass condition.
- `depth`: adds bulk-build techniques limited to the pipeline's own tables and sessions. Swapping tables temporarily needs extra disk space and must preserve grants and dependent views.
- `depth`: adds a judge that tests speed under matched conditions and proves the new tables match the old ones. It takes 5 nightly runs, plus a place to run both builds.
- `range`: the critical path method, from project scheduling, finds the tasks and dependencies where a speedup shortens the whole run.
- `range`: incremental builds, from software build systems, skip unchanged work. The main risk is silently missing deletes or late rows, so the full rebuild stays as a fallback and the red-team replay tests for it.
- `range`: SMED, from manufacturing, moves preparation out of the nightly window. It adds a scheduled run and daytime load, so it needs approval.
- Approval-gated: live query profiling and side-by-side builds add database load, and higher Airflow limits can affect other pipelines.
- Skipped lenses: none.
- Owner actions: set a time or cost limit for the work; give the analysts' start time; confirm access to the pipeline code, run history, and database statistics; say whether a non-production copy exists; decide on the 4 approval lines.
