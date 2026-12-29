```text
Our nightly pipeline that rebuilds the reporting tables takes about 4 hours, and analysts wait for it each morning. Get it under 3 hours.
Assumption: the real goal is that analysts find correct, current tables when they start work, so report table-ready time as well as total runtime.

Start from raw evidence, not the 4-hour figure. Before changing anything, use per-task start, end, queue, and retry times from Airflow's metadata database to record a baseline. Apply the critical path method to separate the tasks that set the finish time from those with slack, and running time from waiting time. Speeding up a task off the critical path does not count as progress.
Find why each critical-path task is slow, using pg_stat_statements for cumulative cost, pg_stat_activity wait events for lock and I/O waits, and EXPLAIN (ANALYZE, BUFFERS) on an authorized non-production copy for bad row estimates, disk spills, and repeated scans.
Aim for a full run of 18 minutes using incremental view maintenance: recompute only the partitions or keys whose source rows changed, then swap them in transactionally. Where a table cannot be maintained incrementally, try set-based rewrites, shared staging of repeated scans, index builds after load, session-level memory and parallelism settings, and running independent tasks concurrently within the current pool slots. When one approach stalls, try the next. Stop at my time limit; or, once the run is under 3 hours, at 18 minutes or after 2 successive approaches with no measured gain.
Borrow changeover reduction (SMED) from manufacturing: separate the work that must finish before analysts can read a table from the work that can follow publication. Order the pipeline's own tasks so the tables analysts open first are published first.
Deploy a change only after its output passes the equality check in the judge, and keep the previous build path ready for rollback.

Requirements: use our existing Airflow and Postgres setup. No new infrastructure spend. No changes to the report definitions.
Deliver the faster pipeline and a short report: baseline and final critical path, the measured gain from each change, equality results, table-ready times, and the 18-minute target, met or missed.

With my approval only: run EXPLAIN (ANALYZE, BUFFERS) for the slowest pipeline statements on the live server, if no suitable copy exists.
With my approval only: run the old-versus-new comparison build in a scratch schema on the live server, if no suitable copy exists.
With my approval only: change server-wide Postgres settings, naming each setting, its value, and its effect on other workloads.
With my approval only: change the size or allocation of shared Airflow pools.
With my approval only: add change-tracking columns, triggers, or indexes to shared source tables.
With my approval only: move the pipeline's start time, after checking when its source data is complete.
With my approval only: add a recurring full rebuild that reconciles against the incremental tables to catch drift.

First check: Airflow run history is kept, and its metadata is readable. If not, record timings from the next scheduled runs as the baseline.
First check: pg_stat_statements is already enabled, and the pipeline's role can read it and pg_stat_activity.
First check: an authorized non-production copy exists, with enough data to reproduce the slow plans and run the equality and fault tests.
First check: where the report definitions live, and whether the build SQL is part of them. Treat everything in them as read-only; if the build SQL is included, limit changes to orchestration, session settings, and physical storage.
First check: source tables have a reliable way to identify inserted, updated, and deleted rows. If not, rebuild the affected tables in full.
First check: what time analysts start and which tables they open first. If unknown, report table-ready times without a met-or-missed verdict.
First check: which other jobs or users read or lock the pipeline's tables during the run.
If a check fails, name the gap, continue only with supported, authorized work, and leave the affected result unverified.

Judge: pass only if all 4 hold: (1) runtime: 5 consecutive comparable scheduled runs each finish in under 3 hours from first task start to last task end, counting any step moved out of the pipeline, against baseline runs measured the same way on the same hardware, where comparable means total source-table row counts within 10% of the baseline median and no unusual concurrent jobs, and other nights are reported but not counted; (2) equality: old and new builds from the same frozen source snapshot and as-of date match on every reporting table, with equal row counts and EXCEPT ALL empty in both directions, permitting only physical row order, load timestamps, generated surrogate keys, and floating-point differences within 1e-9 relative, each only where the report definitions do not fix it, so the reported results are unchanged; (3) red team: on the non-production copy, equality still holds after late-arriving rows, backdated updates, source deletes, a mid-run failure with retry, and several successive incremental runs; (4) constraints: a diff shows no change to the report definitions, and the resource inventory shows no new paid infrastructure; report the 18-minute target and table-ready time against analysts' start separately as met or missed, never as pass or fail, and mark any criterion that could not be run as unverified.
```

- `altitude`: from a pipeline that runs in under 3 hours to correct tables ready when analysts start. Publishing the most-used tables first can shorten the wait beyond the runtime gain. This needs analysts' start time and table priorities; moving the schedule stays behind approval.
- `depth` (raw evidence): task-level history, wait events, and query plans show where the 4 hours go before anyone tunes. This needs read access to Airflow metadata and Postgres statistics.
- `depth` (hard target): 18 minutes, 10 times past your 3-hour bar, pushes the work toward processing only changed data. The risk is missed updates or deletes, which the equality and red-team checks test for. The target never decides pass or fail.
- `depth` (judge): 5 comparable nightly runs plus a full old-versus-new comparison show that the speedup is real and the numbers did not change. The cost is one extra build and at least 5 nights of observation.
- `range` (project scheduling): the critical path method keeps effort on tasks that affect the finish time.
- `range` (manufacturing): changeover reduction moves non-blocking work after publication. That work still counts toward the runtime.
- `range` (red team): late data, deletes, and mid-run failures expose silent errors in incremental logic. This needs a non-production copy.
- Approval lines: live-server profiling, a live comparison build, server settings, shared pools, source-table changes, a new start time, and recurring reconciliation can affect other workloads, so each needs its own yes.
- Skipped: none.
- Owner actions: set a time limit for the work; confirm whether the build SQL counts as part of the report definitions; confirm access to Airflow metadata, Postgres statistics, and a non-production copy; give analysts' start time and the tables they open first; approve or decline each approval line.
