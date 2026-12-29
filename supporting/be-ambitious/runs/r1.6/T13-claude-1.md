```text
Our nightly pipeline that rebuilds the reporting tables takes about 4 hours, and analysts wait for it each morning. Get it under 3 hours.
Assumption: the goal behind the runtime is that analysts find complete, current tables when they start work. For each night, report when the last reporting table was ready against the analysts' start time, met or missed, separately from the 3-hour result.

Start from raw evidence, not the 4-hour summary:
- Critical path method (operations research), on the DAG's dependencies and the Airflow metadata database's queued, start, and end times per task instance: shows which chain of tasks sets the finish time, how much slack the others have, and how much of the 4 hours is waiting rather than working. Spend effort on that chain, and recompute it after each gain because it moves.
- Query profiling with pg_stat_statements and EXPLAIN (ANALYZE, BUFFERS), run on a non-production copy: shows whether each slow step is limited by scans, bad row estimates, sorts spilling to disk, index maintenance, or row-by-row work.
- Run-to-run variation analysis (statistical process control) on the nightly durations: separates a pipeline that is always slow from one with occasional bad nights, which need different fixes.

Aim for 18 minutes using incremental processing: recompute only the rows or partitions whose source data changed, then swap the finished tables in. Treat it as solvable. When one approach stalls, try the next: set-based rewrites of row-by-row steps, computing shared intermediate results once, bulk loads with indexes built afterward, memory and parallelism settings on the pipeline's own sessions, and running independent tasks side by side within the existing Airflow limits.
Use changeover reduction (SMED, from manufacturing): move housekeeping that no reporting table depends on to after the tables are published, so analysts do not wait for it. It still counts toward the pipeline's runtime.
Stop at the time limit I set. Once the pipeline is under 3 hours, also stop at 18 minutes or after 2 successive approaches with no measured gain. Report the 18-minute target as met or missed.

Requirements:
- It runs on our existing Airflow and Postgres setup.
- No new infrastructure spend.
- No changes to the report definitions.
- Release a change to the nightly run only after it passes the table-equality check in the Judge line, and keep the previous version ready to restore.

With my approval only: run EXPLAIN (ANALYZE, BUFFERS) on the production database, if no suitable copy exists.
With my approval only: run the old-versus-new comparison build on the production server in a separate schema, if no suitable copy exists.
With my approval only: add indexes to source tables that other work uses.
With my approval only: change shared Airflow pool sizes or concurrency limits.
With my approval only: change server-wide Postgres settings.
With my approval only: start the pipeline, or the parts whose inputs are ready early, at an earlier time. Count that work in the runtime.
With my approval only: add a recurring full rebuild that compares itself with the incremental tables and reports drift.

First check: Airflow run history is kept, and for how many nights. If it is missing, record scheduled runs as the baseline before releasing any change.
First check: pg_stat_statements is already enabled and readable. If not, work from task timings, task logs, and plans taken on the copy.
First check: an authorized non-production copy exists with production-like data volume and Postgres version. Without one, the profiling and comparison builds wait for approval, and results that depend on them stay unverified.
First check: each source table has a reliable way to detect inserted, updated, deleted, and late-arriving rows. Where it does not, keep the full rebuild for the tables that depend on it and speed that up instead.
First check: which tables, pools, and connections belong only to this pipeline. Treat everything else as shared.
First check: the time analysts start work and need the tables. If unknown, report ready times only.
Name anything missing, and continue only with supported, authorized work.

Judge: pass only if every criterion is met: (1) runtime, measured from Airflow metadata as first task start to last task end including housekeeping and any work moved earlier, is under 3 hours on each of 5 consecutive comparable scheduled production runs, reported beside the baseline median and slowest run by the same metric, where comparable means the same server hardware, source row volume within 10% of the baseline median, and the same other scheduled jobs running, with the Postgres version, server settings, Airflow limits, row volumes, and concurrent jobs recorded before the baseline, any approved change to them listed as part of the improvement, and any excluded night named with its reason; (2) on the copy, or in the approved production schema, the old and new pipelines run from the same source snapshot give the same rows in every reporting table, checked by row counts and EXCEPT ALL in both directions returning 0 rows, permitting only differences in row order, in load-time or run-ID columns that no report reads, and in floating-point columns up to a relative 1e-9 when rows are matched by key, since none of these changes what a report defines; (3) that same equality holds after a red-team sequence of at least 3 successive runs containing late, updated, and deleted source rows, and a run killed midway leaves the previous tables readable and the next run correct; (4) a diff shows no report definition changed; (5) the change adds no server, larger instance, storage tier, or paid service.
```

**Ledger**

- `altitude`: the original outcome is a run under 3 hours; the improved one is tables that are ready when analysts start work. Ready time is reported separately and does not affect pass or fail. Starting earlier changes a schedule, so it needs your approval.
- `depth`: task timings and query plans replace the 4-hour summary, so effort goes to the steps that set the finish time. Profiling runs on a copy; using production needs your approval.
- `depth`: an 18-minute stretch target, 10 times past your bar, pushes the work from tuning toward incremental processing. The main risk is missed source changes, which criterion 3 tests.
- `depth`: the judge checks 5 production runs, matching table contents, unchanged report definitions, and no added spend. This takes at least 5 nights after release and needs room on the copy for both builds.
- `depth`: changes go live only after the table-equality check, with the previous version ready to restore. This lowers the risk of analysts seeing wrong numbers.
- `depth`: optional source-table indexes, Airflow limits, and server settings could speed the run further. Each can affect other work, so each needs your approval.
- `depth`: an optional recurring full rebuild would catch slow drift in incremental tables. It adds database load and a new recurring job, so it needs your approval.
- `range`: the critical path method shows which tasks can shorten the run and which cannot.
- `range`: statistical process control separates constant slowness from occasional bad nights.
- `range`: SMED moves housekeeping out of the analysts' way, while the full runtime still counts it.
- `range`: a red-team sequence tests late, updated, and deleted rows and a mid-run failure, where incremental pipelines tend to break.
- Skipped lenses: none.
- Owner actions: set a time limit for the work; confirm access to Airflow history, query statistics, and a production-like copy; say when analysts need the tables; identify what is shared with other work; decide on the 7 approval lines.
