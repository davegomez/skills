```text
Our nightly pipeline that rebuilds the reporting tables takes about 4 hours, and analysts wait for it each morning. Get it under 3 hours.
Assumption: the goal behind the runtime is that analysts have complete, correct reports when they start work. Report when each reporting table was ready against that start time, met or missed, separately from the 3-hour result.
Start from raw run evidence, before changing anything: Airflow task-instance records (start, end, queued time, retries), Postgres logs, and pg_stat_statements if it is enabled. Use them to test whether the 4 hours is mostly query work, or partly queueing, lock waits, retries, and idle gaps between tasks.
Use the critical path method from operations research on the task graph to find the chain of tasks that sets the finish time. Work on that chain and recompute it after each gain, because speeding up a task off the chain saves nothing.
For the statements on that chain, use plain EXPLAIN and table statistics to find repeated scans, bad row estimates, disk-spilling sorts, and row-by-row work. Consider session-level work_mem and parallelism on the pipeline's own connections, ANALYZE after large loads, building indexes after loading, shared intermediate results, and UNLOGGED tables for intermediates that can be rebuilt after a crash.
Aim for 18 minutes using incremental rebuilds that process only the data changed since the last run, with build-then-swap for the pipeline's own tables. When one approach stalls, try the next. Stop at my time limit or, once the run is under 3 hours, at 18 minutes or after 2 successive approaches with no measured gain. Report 18 minutes as met or missed.
Borrow quick-changeover analysis (SMED) from manufacturing: separate the work that must happen after the night's source data lands from the work that could be done before it, and list what each piece would remove from the wait.
Requirements: run on our existing Airflow and Postgres setup. No new infrastructure spend. No changes to the report definitions.
Finish with the working pipeline change and a short report: the baseline critical path, the measured gain from each change, and the results of the judge.
With my approval only: run EXPLAIN (ANALYZE, BUFFERS) on the production server, which executes the statements.
With my approval only: build the old and new versions side by side in a separate schema on the production server, outside the nightly window, for the judge's table comparison if no non-production copy exists.
With my approval only: enable pg_stat_statements if it is off, which can require a Postgres restart.
With my approval only: change server-wide Postgres settings.
With my approval only: change shared Airflow pool sizes or concurrency limits.
With my approval only: add indexes to source tables that other work uses.
With my approval only: move preparation work to an earlier scheduled time.
First check: access to the pipeline code, Airflow metadata, and Postgres logs, and how many nights of run history are kept. If there is no usable history, record 5 nightly runs before changing anything.
First check: whether "report definitions" covers only the reports' output (columns, grain, filters, metric logic) or also the SQL text. Until I confirm that rewriting SQL with identical output is allowed, leave the SQL text of the reports as it is.
First check: whether the source tables reliably show inserts, updates, and deletes. Use incremental rebuilds only for tables where they do.
First check: which output columns differ between 2 runs of the current code on the same data, such as load timestamps, generated keys, or floating-point sums. Ask me to confirm which differences the reports allow.
First check: when analysts start work, which reports they open first, and whether they may see some tables refreshed before others. Without a yes on the last point, publish all tables together.
First check: whether an authorized non-production copy exists on hardware we already have. Without one, leave the fault tests unverified.
First check: which other jobs share the Postgres server and Airflow workers during the nightly window.
Name any missing dependency, continue only with supported, authorized work, and mark the affected result unverified.
Judge: (1) Runtime, measured from the start of the pipeline run to the commit of the last reporting table, compares 5 scheduled runs before the change with 5 after it, matched by weekday, on the same Postgres server and Airflow workers, with the same scheduled start and concurrent jobs, the same settings apart from the pipeline's own and approved changes, and source row counts within 5% of the paired run; record the start time, concurrent jobs, settings, and row counts before the baseline, and list and replace any night that does not match. (2) Old and new versions built from the same source snapshot, on the non-production copy or the approved side-by-side build, have identical columns, types, constraints, and grants, and EXCEPT ALL returns zero rows in both directions for every reporting table, except for differences I confirmed in the first checks. (3) On the non-production copy, a red-team test applies late-arriving rows, updates, deletes, a backfill, and a task killed and retried mid-run across several consecutive runs, and the new tables still equal a full rebuild by the old code under the same comparison. Pass only if all 5 after-change runs finish in under 3 hours and checks 2 and 3 pass; any check that could not run leaves its result unverified, not passed.
```

- `altitude`: from a shorter pipeline run to complete, correct reports ready when analysts start work. The start time is an assumption, reported separately, and does not affect the 3-hour pass.
- `depth`: raw Airflow and Postgres evidence tests whether query work is really what takes 4 hours, before anyone tunes it. The executing profiler, `pg_stat_statements`, server settings, and source-table indexes can affect other work, so each waits for your approval.
- `depth`: a hard target of 18 minutes, 10 times past your 3-hour bar, pushes toward processing only changed data. The risk is missed changes, which judge checks 2 and 3 are there to catch.
- `depth`: the judge pairs matched nightly runs with an exact table comparison, so a faster pipeline that changes a number fails. It takes 5 matched nights after the change, and the comparison needs a non-production copy or your approval to use production.
- `range`: the critical path method, from operations research, shows which tasks set the finish time. Raising shared Airflow limits is behind approval.
- `range`: quick-changeover analysis, from manufacturing, finds work that could leave the window analysts wait on. Moving it earlier changes the schedule, so it is behind approval.
- `range`: red-team fault tests expose incremental-load errors that a clean run hides. They run only on a non-production copy.
- Skipped: none, all 3 lenses fit.
- Owner actions: set a time limit for the work; approve or decline each of the 7 approval lines; confirm access and run history, what "report definitions" covers, how source changes are tracked, the allowed output differences, analyst start time and refresh rules, the non-production copy, and the jobs that share the nightly window.
