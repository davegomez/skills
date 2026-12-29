```text
Our nightly pipeline that rebuilds the reporting tables takes about 4 hours, and analysts wait for it each morning. Get it under 3 hours.
Assumption: the outcome that matters is that analysts find correct tables ready when they start work, with the tables they open first published first.

Start from raw evidence, and record the baseline before the first change. Treat "about 4 hours" as a report until run history confirms it. Use:
- Critical path analysis on Airflow task start, end, and queue times. It shows which tasks set the finish time, which have slack, and how much of the run is waiting rather than work.
- Postgres query plans and, if enabled, pg_stat_statements on the critical-path tasks. They show misestimated rows, sorts and hashes spilling to disk, repeated scans, and time lost to locks or index upkeep.
- Row-change counts per table between nights. They test the belief this pipeline rests on: that every table needs a full rebuild every night.

Aim for 18 minutes end to end using incremental builds that process only changed rows or partitions, plus critical-path reordering and query tuning for whatever must still be rebuilt in full. Treat this as solvable: when one approach stalls, try the next. Stop at the owner's budget or deadline, or, once the run is under 3 hours, at 18 minutes or after 2 successive approaches with no measured gain. Re-derive the critical path after each gain, because the bottleneck moves.

Within the pipeline's existing concurrency limits, order its tasks so the tables analysts open first are published first, if usage records show which those are. Keep a full-rebuild path for recovery and a tested way to return to the current version.

Deliver the changed pipeline and a short report: baseline and new run times, the critical path before and after, each change with its measured gain, the 18-minute target as met or missed, and when the first-opened tables are ready compared with when analysts first query them.

Requirements:
- It runs on our existing Airflow and Postgres setup.
- No new infrastructure spend.
- No changes to the report definitions.

With my approval only: run EXPLAIN (ANALYZE, BUFFERS) on the pipeline's statements on the live Postgres server, outside the nightly window.
With my approval only: run one comparison build on the live Postgres server, writing to a separate schema.
With my approval only: raise Airflow pool or concurrency limits that other DAGs share.
With my approval only: add indexes to source tables that other work uses.
With my approval only: add change tracking to source tables that lack a reliable way to find changed and deleted rows.
With my approval only: change server-wide Postgres settings.
With my approval only: schedule a recurring full rebuild to catch drift in the incremental tables.
First check: Airflow run history is kept, and for how many nights. If it is not, record at least 5 unchanged nightly runs as the baseline before releasing any change.
First check: where the report definitions live, and whether the SQL that builds the tables is part of them. If it is, leave that SQL as written and work on scheduling, session settings, indexes on the pipeline's own tables, and load method.
First check: an authorized non-production copy exists with production-like data volume. Without it, profiling and comparison builds wait for the approval lines above.
First check: source tables expose inserts, updates, deletes, and late-arriving rows reliably. Keep full rebuilds for any table whose sources do not.
First check: disk and memory headroom covers building tables beside the current ones and any higher session settings.
First check: which views, grants, and downstream jobs depend on the reporting tables, since swapping a table can break them.
First check: query logs or reporting-tool usage records show which tables analysts open first, and when. Without them, leave analyst readiness unverified.
Judge: Pass only if every criterion is met: (1) run time, measured from the start of the first task to the publication of the last reporting table, is under 3 hours on each of 5 consecutive completed scheduled production runs after release, reported beside at least 5 baseline runs using the same metric, server size, and server settings except approved changes, with source row counts and changed-row counts within 10% of the baseline range and the same other scheduled jobs overlapping; a run outside those conditions is listed and replaced by the next matching run, and any failure caused by the change fails this criterion; (2) the original and new pipelines, run from the same frozen source snapshot on the authorized copy or in the approved live comparison build, produce the same tables, columns, types, and rows, duplicates included, with zero differences in either direction, except run-generated values such as load timestamps, which carry no report content, and floating-point aggregates within a relative 1e-9, which can vary with summation order under the same definition; (3) for each table built incrementally, criterion 2 also holds after a sequence of at least 3 simulated nights containing inserts, updates, deletes, late-arriving rows, a night with no changes, a task killed partway and retried, and the same night run twice; (4) the full-rebuild path completes and meets criterion 2, with its run time reported; (5) a diff of the report definitions is empty, and dependent views, grants, and downstream jobs still work after the table swap; (6) the work adds no paid service, hardware, or larger instance; a criterion that could not be run leaves its result unverified, not passed, and the 18-minute target and analyst readiness are reported separately as met, missed, or unverified without affecting the pass.
```

- `altitude`: moves the outcome from a pipeline that finishes in under 3 hours to correct tables being ready when analysts start, with the first-opened ones published first. It needs usage records and is reported separately from the pass.
- `depth`: starts from Airflow task timings, query plans, and row-change counts, so effort goes to the tasks that set the finish time. Profiling that executes statements on the live server needs approval.
- `depth`: tests whether every table needs a full nightly rebuild. Incremental builds are the main route to a large gain, but they can miss deletes or late rows, so unsuitable tables stay on full rebuilds.
- `depth`: sets a stretch target of 18 minutes, a tenth of your 3-hour bar, with a stopping rule. Missing it does not fail the work.
- `depth`: adds a judge that matches run conditions and compares old and new tables row by row, so speed cannot come from changed results. It needs a production-like copy or an approved live comparison build.
- `range`: critical path analysis, from project scheduling, separates tasks that delay the finish from tasks with slack, and is repeated as the bottleneck moves.
- `range`: fault injection, from reliability engineering, checks that retries, killed tasks, and late data do not corrupt incremental tables. It runs on the copy or inside the approved comparison build.
- Approval lines: shared Airflow limits, source-table indexes, change tracking, and server-wide settings can affect other work. A recurring full rebuild adds ongoing load.
- Skipped lenses: none.
- Owner actions: set a time limit for the work; confirm the analyst-readiness assumption; say whether the table-building SQL counts as part of the report definitions; confirm access to run history, usage records, and a production-like copy; decide each approval line.
