```text
Our nightly pipeline that rebuilds the reporting tables takes about 4 hours, and analysts wait for it each morning. Get it under 3 hours. It runs on our existing Airflow and Postgres setup.
Assumption: the real goal is that analysts find complete, correct tables when they start work, so when each table is ready matters as well as total runtime.

Before any change, record a baseline from raw evidence: Airflow task-instance history (queued, start, end, retries) and, if collected, pg_stat_statements and logged query plans. Test whether the time goes where people think it does, separating SQL execution from queueing, lock waits, retries and idle gaps.

Aim for under 18 minutes using the methods below. Under 3 hours remains the pass condition. When one approach stalls, try the next. Stop at any budget or deadline I set or, once under 3 hours is met, at the target or after 2 successive approaches with no measured gain.
- Critical path method (project scheduling), applied to the task graph and run history: shows which tasks set the finish time, which dependencies are not real, and which speedups would change nothing.
- Query plan analysis with plain EXPLAIN and any plans already logged: shows bad row estimates, repeated scans, disk spills and row-by-row work on the critical path.
- Incremental rebuilds, where source changes can be reliably detected: replace full recomputation with work proportional to what changed, including late, updated and deleted rows.
- Shared intermediate tables, build-then-swap loading with indexes built after the load, and session-level memory and parallelism settings on the pipeline's own connections: cut repeated computation, write cost and spills.
- Changeover reduction (SMED, from manufacturing): shows which work can finish before the last source data arrives, so that only the work that depends on it remains.
- Due-date scheduling (operations research): orders tasks so the tables analysts open first are ready first.

Requirements: use the existing Airflow and Postgres setup. No new infrastructure spend. No changes to the report definitions.
Report the baseline, each change with its measured gain, the final runtime, when each table is ready, and the 18-minute target as met or missed.

With my approval only: run the old and new builds from one frozen source snapshot in a separate schema on the live Postgres server, if no existing non-production copy can be used.
With my approval only: run EXPLAIN (ANALYZE, BUFFERS) on pipeline queries against the live server.
With my approval only: add or change indexes on source tables that other work uses.
With my approval only: change Airflow pools, queues or concurrency limits shared with other pipelines.
With my approval only: change server-wide Postgres settings.
With my approval only: change the pipeline's start time or split its schedule.

First check: you have access to the pipeline code, its SQL and the report definitions, and permission to deploy changes to the pipeline. Name anything missing and continue only with supported, authorized work.
First check: Airflow run history covers at least 5 successful nightly runs, and source row counts for those nights are recorded or can be derived. If not, collect the baseline from upcoming runs before changing anything.
First check: whether pg_stat_statements or plan logging is already enabled and readable. If not, rely on task timings and plain EXPLAIN.
First check: whether each source table has a reliable way to detect inserts, updates and deletes. Where it does not, keep the full rebuild for tables that depend on it.
First check: whether an existing non-production Postgres copy can hold a frozen source snapshot. Without one, or approval to use the live server, output equality stays unverified and changes that could alter table contents are not deployed.
First check: when analysts start work and which tables they open first. If unknown, report ready times only and leave the analyst-readiness result unverified.

Judge: pass only if (1) runtime, measured from the first task's start to the last reporting table's commit and including queueing and retries, is under 3 hours in each of 5 consecutive comparable nightly runs, reported beside the median of 5 comparable baseline runs, where comparable means the same server, the same schedule slot, total source rows within 10% of the baseline median, and no unusual concurrent load noted on either side; (2) old and new builds from the same frozen snapshot match for every reporting table in column names, types and full row contents, duplicates included, compared in both directions, with floating-point values equal to within a relative 1e-9 and only load timestamps, generated run identifiers and columns shown to vary between runs of the old build exempt, each exemption listed; (3) a red-team replay on the snapshot copy that injects late, updated, deleted and duplicate source rows and reruns a job after a mid-run failure leaves every incrementally built table equal to a full rebuild under the same comparison rules; and (4) the report definitions are unchanged and no infrastructure spend was added. Report separately, as met or missed, the 18-minute target and whether the tables analysts open first were ready by their start time in all 5 runs.
```

- `altitude`: from a shorter pipeline run to correct tables being ready when analysts start work. It needs their start time and the tables they open first. Moving the schedule stays behind approval.
- `depth`: a baseline from raw run history and query plans tests where the 4 hours go before anything is changed. Running profilers on the live server is behind approval because it adds load.
- `depth`: the 18-minute stretch target, 10 times past your bar, pushes the work toward removing recomputation instead of only tuning it. It may be missed, and 3 hours is still what counts as passing. The main cost is more engineering effort, limited by the stop rule.
- `depth`: the judge compares 5 nightly runs under matched conditions and checks full table contents, so a faster run with wrong numbers fails. The content check needs a frozen snapshot and somewhere to run both builds.
- `depth`: changes to shared indexes, Airflow limits and server settings are separate approval lines, because they can affect other work.
- `range`: critical path method shows which tasks control the finish time, so effort isn't spent on tasks that don't.
- `range`: changeover reduction finds work that can be done before the last data arrives, and due-date scheduling gets the most-needed tables out first, even if total runtime stays the same.
- `range`: the red-team replay targets the main risk of incremental rebuilds, which is tables that silently drift from the truth.
- Skipped: none.
- Owner actions: set a time or effort limit for the stretch target; confirm access and deploy permission; say when analysts start and which tables they open first; name a non-production copy or approve the live-server comparison; decide on the other approval lines.
