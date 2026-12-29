```text
Our nightly pipeline that rebuilds the reporting tables takes about 4 hours, and analysts wait for it each morning. Get it under 3 hours.
Assumption: the outcome that matters is analysts starting their day with finished, correct reports, so the time each table is ready counts as well as total runtime.
Assumption: the reporting tables must hold the same data as they do today.

Test the belief that slow SQL is the problem before changing anything. Start from raw evidence: per-task start, end, queue, and retry times in the Airflow metadata database, the DAG code, the SQL, and Postgres statistics (pg_stat_statements, if enabled). Record a baseline of recent nightly runs first.
- Critical path method, from operations research: compute the longest dependency chain across the DAG. It shows which tasks set the finish time, which dependencies are unnecessary, and how much time is queueing, sensor waits, or locks rather than work.
- Regression of task duration on input rows, if history is kept: it shows which tasks grow fastest with data and when the pipeline would cross 3 hours again.
- Query plan analysis with plain EXPLAIN on the critical-path statements: it reveals bad row estimates, repeated scans, and row-by-row work that could be set-based.
- Incremental computation, from build systems: rebuild only what changed inputs affect, where changes, late rows, and deletes can be detected reliably. Keep the full rebuild as the reference and the fallback.
- Bulk-load techniques on the pipeline's own tables: build aside and swap, create indexes after loading, use unlogged intermediate tables, and set work_mem and parallelism on the pipeline's own sessions. Preserve grants and dependent views through each swap.
- Critical-path scheduling: within the DAG, finish the tables analysts open first as early as dependencies allow.

Aim for 18 minutes end to end using critical-path reduction and incremental computation. Treat it as solvable: when one approach stalls, try the next. Stop at my budget or deadline, or, once the pipeline is under 3 hours, at the target or after 2 successive approaches with no measured gain. Under 3 hours remains the pass condition.

Requirements: use our existing Airflow and Postgres setup. No new infrastructure spend. No changes to the report definitions. Leave server-wide settings, shared pools, and source tables as they are. Keep a tested way to return to the original pipeline.
Deliver the working pipeline change and a short report: baseline and new runtimes, what each change gained, table ready times, the growth forecast if history supports one, and the 18-minute stretch, met or missed.

With my approval only: run EXPLAIN (ANALYZE, BUFFERS), which executes the statements, on the shared production Postgres.
With my approval only: run the old-versus-new comparison on the production Postgres if no isolated copy exists.
With my approval only: add a specific index to a source table, stating its measured benefit and its write cost.
With my approval only: start the pipeline when its upstream data lands instead of at its current scheduled time.
With my approval only: add a recurring full rebuild that checks the incremental tables for drift.
First check: read access to the DAG code, SQL, Airflow metadata, and Postgres statistics, and how much run history is kept.
First check: permission to deploy pipeline changes, and an existing isolated Postgres with enough space for a frozen input snapshot and both sets of outputs.
First check: whether source tables expose changes, late rows, and deletes reliably; where they do not, keep the full rebuild for the affected tables.
First check: which tables, pools, and schedules other work depends on, which tables analysts open first, and when analysts start.
When a check fails, name what is missing, continue only with supported, authorized work, and report the affected result as unverified.
Judge: pass only if all 4 hold: (1) on one frozen input snapshot, the original and new pipelines produce the same columns, types, and rows in every reporting table, with zero rows from EXCEPT ALL in both directions, comparing floating-point values at 1e-9 relative tolerance and excluding only values that also differ between 2 runs of the original on that snapshot; (2) the same match holds after red-team cases seeded into the snapshot: late rows, updates, deletes, a night with no new data, and a rerun after a mid-pipeline failure; (3) the time from scheduled start to the last reporting table's commit is under 3 hours on each of 5 qualifying scheduled nights, against a baseline of at least 5 nights on the same metric, where a night qualifies if it uses the same Postgres instance, Airflow setup, and scheduled start, its total and changed source rows are each within 10% of the baseline median, and the usual other jobs are running, with slow or retried nights still counted and any approved start-time change reported separately; (4) the median ready time of the tables analysts open first is earlier than its baseline median.
```

**Ledger**

- `altitude`: from "the pipeline runs under 3 hours" to "analysts have correct reports earlier", judged by table ready times. Reordering stays inside the DAG. Changing the start trigger needs approval because others may rely on the schedule.
- `depth`: raw Airflow timings and query plans test whether SQL is the real bottleneck, so effort goes where it shortens the run. `EXPLAIN (ANALYZE)` needs approval because it adds production load.
- `depth`: an 18-minute stretch target, 10 times past your bar, pushes toward redesign instead of small tuning. Under 3 hours remains the pass condition.
- `depth`: bulk-load techniques speed up the pipeline's own tables. Swaps can drop grants or break dependent views, so the prompt requires preserving them. Unlogged tables are emptied after a crash, so they are limited to intermediates.
- `depth`: an optional source-table index could shorten critical queries. It needs approval because it uses storage and slows writes for others.
- `depth`: the judge adds an exact old-versus-new comparison and matched timing nights, so a faster pipeline with wrong numbers fails. The comparison needs space for a snapshot and both outputs, and approval if it must run on production.
- `range`: the critical path method, from operations research, finds the tasks that set the finish time.
- `range`: incremental computation, from build systems, offers the largest potential gain and the largest correctness risk. The full rebuild stays as reference and fallback, and a recurring drift check is available with approval.
- `range`: regression on run history forecasts when data growth would push the runtime back over 3 hours.
- `range`: red-team cases test where incremental pipelines usually go wrong.
- Skipped lenses: none.
- Owner actions: set a time or cost limit for the stretch work; confirm access, deploy permission, and an isolated Postgres copy; name the tables analysts open first and when they start; decide on the 5 approval lines.
