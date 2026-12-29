```text
Get our nightly pipeline that rebuilds the reporting tables under 3 hours. It takes about 4 hours now, and analysts wait for it each morning.
Assumption: the goal behind the runtime is that analysts find complete, correct tables when they start work, so when the tables are ready matters as well as how long the run takes.

Baseline first. Before changing anything, measure wall-clock time from the start of the first task to the last reporting table being ready, over recent scheduled runs. Report the median and the worst night. Treat "about 4 hours" as a report until this confirms it. Use the same metric for every later comparison.

Find where the time goes, from raw records rather than the DAG's layout:
- Critical path analysis (operations research) on Airflow task-instance records: which chain of tasks sets the finish time, and which tasks have slack, so speeding them up gains nothing.
- Value-stream mapping (lean manufacturing) on the same records: split elapsed time into working, queued, waiting on upstream data, and retrying. This tests the belief that slow SQL is the problem.
- pg_stat_statements and plain EXPLAIN on the critical-path queries: which statements dominate, and where scans, sorts, or joins process far more rows than they need.

Aim for under 18 minutes using incremental processing: rebuild only the rows or partitions whose source data changed, in place of full rebuilds. Support it with these methods where the evidence points to them:
- Set-based rewrites, and shared intermediate results computed once.
- Running independent tasks in parallel within the pipeline's current Airflow slots.
- Session-level work_mem, maintenance_work_mem, and parallel-worker settings on the pipeline's own connections.
- Unlogged staging tables for rebuildable intermediates, bulk load before index build, and build-then-swap for the pipeline's own tables.
- Quick-changeover analysis (SMED, manufacturing): identify work inside the nightly window that analysts' tables do not depend on, and move it after those tables are ready within the same run.

Treat the target as solvable. Work on the current critical path, re-measure after each change because the path moves, and when one approach stalls, try the next. Stop at any budget or deadline I give; or, once runs are under 3 hours, at the 18-minute target or after 2 successive approaches with no measured gain. Under 3 hours is the pass condition; 18 minutes is a stretch.

Requirements:
- The nightly run finishes in under 3 hours.
- It runs on our existing Airflow and Postgres setup.
- No new infrastructure spend.
- No changes to the report definitions.

Deliver the pipeline changes, plus a short report: baseline, where the time went, each change with its measured gain, final runtime, and the stretch result.

With my approval only: run the old and new pipelines side by side on production Postgres, writing the new output to a separate schema, to compare results.
With my approval only: run EXPLAIN (ANALYZE, BUFFERS) on the critical-path queries in production, which executes them.
With my approval only: add indexes to source tables that other work reads or writes.
With my approval only: change server-wide Postgres settings.
With my approval only: change shared Airflow pool sizes or concurrency limits.
With my approval only: change the pipeline's start time or trigger so tables are ready before analysts start.
With my approval only: add a recurring full rebuild that reconciles the incremental tables and catches drift.

First check: Airflow run and task-instance history is kept and readable, and how many nights it covers.
First check: pg_stat_statements is enabled and readable; if not, use task timings, existing logs, and plain EXPLAIN.
First check: an existing non-production copy of the database is available for comparing old and new output; if not, the comparison waits for the side-by-side approval.
First check: for each source table, there is a reliable way to detect inserts, updates, deletes, and late-arriving rows; where there is none, keep the full rebuild for the tables that depend on it and speed that up instead.
First check: Postgres has free disk for staging and swap copies without buying storage.
First check: which views, grants, and jobs depend on the reporting tables, so a swap keeps them working.
First check: when analysts start work, and which tables they open first.
If a check fails, name what is missing, continue only with supported and authorized work, and leave the affected result unverified.

Judge: pass only if (1) Airflow records show 5 consecutive scheduled production runs each under 3 hours on the baseline metric, where a night delayed by a cause outside the pipeline is reported with evidence and replaced by the next night; (2) old and new pipelines run on the same source snapshot give identical rows in both directions for every reporting table (EXCEPT ALL returns zero rows each way), except run-generated columns such as load timestamps, which are listed and excluded, and floating-point columns, which match within a relative tolerance of 1e-9; (3) for each table made incremental, that comparison also holds after a red-team set of source changes covering an insert, an update, a delete, a late-arriving row, and a rerun of the same night; and (4) a diff shows no change to report definitions, and the run uses the existing Airflow and Postgres with no added spend; report the 18-minute stretch separately as met or missed with the median and worst of the same 5 runs, and mark any criterion that could not be run as unverified.
```

**Ledger**

- `altitude`: moves the outcome from "the run takes under 3 hours" to "analysts find correct tables when they start work". Changing the start time or trigger affects others, so it needs your approval.
- `depth`: starts from raw Airflow and Postgres records, with a measured baseline. This shows whether the 4 hours is slow SQL, queueing, or waiting, before anyone tunes the wrong thing.
- `depth`: adds a stretch target of 18 minutes, 10 times past your bar, with a stopping rule. Your 3-hour bar remains the pass condition. The main risk is that incremental logic misses changed rows.
- `depth`: adds a judge that checks production runtimes and row-level equality. It needs a non-production copy or your approval for a side-by-side run, which adds load to production.
- `depth`: puts production query profiling, source-table indexes, server settings, shared Airflow limits, and a recurring full rebuild behind separate approvals, because each can affect other work.
- `range`: critical path analysis from operations research shows which tasks actually set the finish time.
- `range`: value-stream mapping and quick-changeover analysis from manufacturing expose idle time and work that can run after the analysts' tables are ready.
- `range`: a red-team set of source changes tests the cases where incremental pipelines usually go wrong without anyone noticing.
- Skipped lenses: none.
- Owner actions: set a time or cost limit for the stretch work; confirm access to Airflow history, Postgres statistics, and any non-production copy; say when analysts start and which tables they need first; approve or decline each approval line, starting with the side-by-side run if no copy exists.
