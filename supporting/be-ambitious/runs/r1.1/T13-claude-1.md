```text
Our nightly pipeline that rebuilds the reporting tables takes about 4 hours, and analysts wait for it each morning. Get it under 3 hours.
Assumption: the goal behind the runtime is that each reporting table is ready before an analyst first needs it, so finish order matters as well as total time.

Baseline: before changing anything, measure recent runs from the raw records: Airflow task start, end, queue and retry times, and Postgres query plans and wait events. Define runtime as the start of the first task to the last reporting table being ready, and use that definition throughout. Test the belief that slow queries are the cause: split the 4 hours into computing, waiting on locks or disk, queueing for a slot, retrying, and sitting idle.

Methods, each applied where the baseline shows it will pay:
- Critical path analysis (project scheduling): finds the chain of tasks that sets the finish time, so no effort goes into tasks that can't shorten it. Recompute it after each gain, because the chain moves.
- Dependency audit of the DAG: finds tasks that run in sequence without needing each other's data. Run them in parallel within the slots the pipeline already has.
- Plan analysis with EXPLAIN (ANALYZE, BUFFERS) or auto_explain: finds bad row estimates, sorts and hashes spilling to disk, repeated scans, and row-by-row work. Fix these with query rewrites, session settings on the pipeline's own connections, and indexes on its own tables.
- Shared intermediate tables: remove joins and aggregations that several reports compute separately.
- Incremental rebuilds: process only the rows or partitions that changed, where the source data reliably shows what changed. Keep a full rebuild where it doesn't.
- Build-then-swap: load the pipeline's own tables without live indexes, index them afterward, and swap them in, preserving grants and dependent views. Analysts keep the previous version until the new one is complete.
- Due-date sequencing (operations research): among tasks free to run in any order, build the tables analysts open earliest first.

Aim for 18 minutes using incremental rebuilds along the critical path, combined with the other methods above. Treat it as solvable: when one approach stalls, try the next. Once runtime is under 3 hours, stop at 18 minutes or after 2 successive approaches with no measured gain. Under 3 hours remains the pass condition.

Release a changed table build only after its output matches the old build on the same input. Keep the old build available for rollback.

Report: runtime before and after, the gain from each change, the 18-minute target as met or missed, and each table's ready time against its first morning use. Mark anything not measured as unverified.

Requirements: it runs on our existing Airflow and Postgres setup. No new infrastructure spend. No changes to the report definitions.

With my approval only: run old and new builds side by side on the live Postgres server to compare output and timing.
With my approval only: start the nightly run earlier.
With my approval only: publish each group of related tables as soon as it is complete, if tables are currently released together.
With my approval only: change the slot count of an Airflow pool that other DAGs share.
With my approval only: change server-wide Postgres settings.
With my approval only: add indexes to source tables that other work uses.
With my approval only: add a recurring full rebuild that checks the incremental tables for drift.

First check: Airflow run history is kept, and it covers enough nights to show normal variation.
First check: pg_stat_statements, auto_explain, or existing logs can supply query timings and plans without a server-wide change.
First check: an existing non-production Postgres copy can hold a frozen input and run both builds. Without one, output comparison waits for approval to use the live server.
First check: the source tables reliably record inserts, updates, and deletes. Use incremental rebuilds only for tables where they do.
First check: existing disk has room for build-then-swap copies.
First check: query logs or the reporting tool show when analysts first use each table. Without this, leave readiness against first use unverified.
If a check fails, name what is missing, continue only with supported, authorized work, and leave the affected result unverified.

Judge: (1) runtime, measured from Airflow history exactly as in the baseline, is under 3 hours in each of 7 consecutive scheduled nightly runs after release, with any night blocked by a source-system outage reported and replaced by the next night; (2) for every reporting table, old and new builds from the same frozen input show zero row differences in both directions, counting duplicates, except in columns that also differ between two runs of the old build on that input, each listed with its cause; (3) as a red-team check, the comparison in (2) still holds after late-arriving, updated, and deleted source rows, and after a run is killed midway and rerun; (4) the final code diff shows no report definition changed, and the work added no infrastructure spend. Pass only if every criterion is met.
```

**Ledger**

- `altitude`: moves the outcome from "the pipeline runs in under 3 hours" to "each table is ready before an analyst first needs it". Reordering the pipeline's own tasks is in scope; an earlier start and staged publishing need your approval. Staged publishing could briefly show tables from different nights together.
- `depth`: starts from raw run history, plans, and wait events, which shows whether the 4 hours is computing or waiting before anyone tunes a query.
- `depth`: sets a hard target of 18 minutes, one tenth of your 3-hour bar, with a stopping rule. It's a stretch goal, not a forecast, and missing it doesn't fail the task.
- `depth`: adds incremental rebuilds, shared intermediate tables, and build-then-swap. The main risk is incremental logic missing changed rows, and swaps need spare disk.
- `depth`: adds a judge covering 7 nightly runs and a full output comparison, so a faster pipeline can't pass with wrong numbers. Comparing on the live server would add load, so it needs approval.
- `depth`: puts shared pool slots, server-wide settings, and source-table indexes behind approval because they can affect other work.
- `range`: critical path analysis and due-date sequencing, from project scheduling and operations research, show which tasks set the finish time and which tables to build first.
- `range`: red-team cases test late, updated, and deleted rows and interrupted runs, where incremental pipelines tend to break. The optional recurring full rebuild catches later drift but uses server time.
- Skipped: none; all three lenses fit.
- Owner actions: set a time or effort limit for the work; decide each approval line, starting with the live-server comparison if you have no test copy; confirm access to Airflow history, Postgres statistics, and analyst usage logs; confirm the readiness assumption.
