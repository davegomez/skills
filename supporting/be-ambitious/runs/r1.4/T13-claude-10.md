```text
Our nightly pipeline that rebuilds the reporting tables takes about 4 hours, and analysts wait for it each morning. Get it under 3 hours. It runs on our existing Airflow and Postgres setup.
Assumption: what matters most to analysts is when the tables they open first are ready, so bring those forward as well as shortening the total run.

Start from raw evidence. Before changing anything, record a baseline from Airflow's task-level run history: start, queue time, duration, and retries for each task, plus the time each reporting table became ready.
Apply the critical path method from project scheduling to the task graph and those timings. It shows which tasks set the total runtime, which have slack, and where time goes to waiting instead of work. Spend effort only on the critical path, and recompute it after each gain, because the path moves.
For the queries on the critical path, use EXPLAIN plans, and pg_stat_statements if it is enabled, to find repeated scans, poor row estimates, sorts spilling to disk, and work done more than once across tables.
Aim for 18 minutes total using incremental builds that process only changed source rows, shared intermediate tables in place of repeated joins, set-based rewrites, index builds after bulk loads, session-level memory and parallelism settings on the pipeline's own connections, and removal of false dependencies between tasks. When one approach stalls, try the next. Stop at my time limit if I gave one. Otherwise, once the run is under 3 hours, stop at 18 minutes or after 2 successive approaches with no measured gain. Under 3 hours remains the pass condition.
Within the pipeline's own task graph, order the work so the tables analysts open first finish first. Publish tables that are used together at the same time, so no report mixes 2 nights of data.
Borrow reconciliation from financial audit: compare old and new outputs row by row, because matching totals can hide offsetting errors. A rewritten query or incremental build joins the nightly run only after its output passes that comparison. Until then, limit live changes to task ordering, dependencies, and session settings.

Requirements: stay on the existing Airflow and Postgres setup. No new infrastructure spend. No changes to the report definitions.
Deliver the working pipeline change, the before and after timings by task and by table, and a rollback step for each change.

With my approval only: run EXPLAIN (ANALYZE, BUFFERS) on the critical-path queries against the live Postgres server, at a time I choose, since it executes the statements.
With my approval only: run the old and new builds side by side on the existing Postgres server, from one frozen copy of the inputs into separate scratch tables, at a time I choose.
With my approval only: add indexes to source tables that other work also uses.
With my approval only: change shared Airflow pool sizes or concurrency limits.
With my approval only: add a weekly full rebuild that checks the incremental tables for drift.

First check: Airflow run history is kept, and covers at least 5 comparable nights.
First check: you have access to the pipeline code, the query text, and the Postgres plans, and permission to deploy changes to this pipeline.
First check: the source tables reliably record inserts, updates, and deletes. Where they do not, keep the full rebuild for the affected tables.
First check: there is evidence of which tables analysts open first and when, such as query logs or BI usage. If not, ask me for the list.
First check: the existing server has enough free disk for a frozen input copy and scratch tables.
First check: which other jobs use the same Postgres server, Airflow pools, and reporting tables, so that the changes do not slow or break them.
Name anything missing, continue only with supported, authorized work, and leave the affected results unverified.

Judge: compare 5 baseline nights with 5 nights after the final change, measuring runtime from the first task's start to the last reporting table being ready, queue time and retries included, with nights matched on weekday, start time, server hardware and server-wide settings, other scheduled jobs, and source table sizes and daily changed rows each within 10%; pass only if all 5 later nights are under 3 hours, the median ready time of the tables analysts open first is earlier than baseline, every report definition is unchanged, and, for every table whose build logic changed, old and new builds from the same frozen inputs match row for row in both directions with duplicates counted (EXCEPT ALL), ignoring only run-generated values such as load timestamps listed before the comparison and allowing a floating-point tolerance fixed before the comparison, including after late, updated, and deleted source rows are seeded into the frozen copy and after a rerun following a mid-run failure; report the 18-minute target separately as met or missed, and mark any criterion that could not be run as unverified.
```

- `altitude`: from a total runtime under 3 hours to the tables analysts open first also being ready earlier. It needs evidence of which tables those are, and touches only the pipeline's own task order.
- `depth`: a baseline from task-level run history and query plans replaces the "about 4 hours" summary, so effort goes where the time is actually spent. It needs read access to run history and plans.
- `depth`: a hard target of 18 minutes, one order of magnitude past your bar, pushes the work from tuning toward incremental builds. The risk is more complex logic that can drift from a full rebuild. Your pass condition stays at under 3 hours.
- `depth`: a judge with matched nights stops a quiet night or smaller data volume from passing as a speedup. It takes 5 nights of runs after the final change.
- `depth`: `EXPLAIN (ANALYZE, BUFFERS)` shows actual time and I/O per plan step. It adds load to the live server, so it waits for approval.
- `depth`: source-table indexes and larger shared pools could unlock further gains, but can slow writes or crowd out other jobs. Each waits for approval.
- `range`: the critical path method, from project scheduling, finds the few tasks that set the total runtime and avoids tuning ones that do not matter.
- `range`: row-by-row reconciliation, from financial audit, plus red-team cases (late, updated, and deleted rows, and a mid-run failure) catches a faster pipeline that produces wrong numbers. It needs the side-by-side run, which uses existing disk and server capacity and waits for approval.
- `range`: a weekly full rebuild would catch slow drift in the incremental tables. It is a new recurring job, so it waits for approval.
- Skipped: none; all 3 lenses fit.
- Owner actions: set a time limit for the work, since none was given; approve or decline each of the 5 gated lines; confirm access to run history, code, and plans; name the tables analysts open first if usage logs do not show it. Without the side-by-side run, rewritten queries and incremental builds stay out of the nightly run, which may put the 18-minute target out of reach.
