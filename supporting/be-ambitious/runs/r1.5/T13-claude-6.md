```text
Our nightly pipeline that rebuilds the reporting tables takes about 4 hours, and analysts wait for it each morning. Get it under 3 hours.
Assumption: the outcome that matters is that analysts have correct tables when they start work, not only a shorter run.

Aim for 18 minutes or less, from first task start to last reporting table committed, using critical-path analysis and incremental rebuilds. Treat it as solvable: when one approach stalls, try the next. Once runs are under 3 hours, stop at the target or after 2 successive approaches with no measured gain.

Start from raw evidence, not the 4-hour figure:
- Critical path method (project scheduling), on Airflow's per-task queue, start, end and retry records joined to the DAG's dependencies: shows which tasks set the total time, and the shortest run possible with unlimited parallelism. If that floor is above the target, reordering cannot reach it and the work itself must shrink.
- Value-stream mapping (lean manufacturing), on the same records: splits each night into useful work, queueing, lock waits, retries, and rebuilding rows that did not change.
- pg_stat_statements and EXPLAIN plans for critical-path statements, with EXPLAIN (ANALYZE, BUFFERS) on an authorized non-production copy: show whether time goes to scans, sorts spilling to disk, bad row estimates, or row-by-row work.
- Incremental rebuilds, where source changes can be detected reliably: process only the data that changed. Keep a full rebuild path for recovery.
- Constraint scheduling (operations research, for example OR-Tools CP-SAT): finds the task order that finishes soonest within the slots the pipeline already has.

Publish each table as soon as it is correct, ordering the pipeline's own tasks so the tables analysts open first finish first. Swap tables that one report reads together in a single transaction, so no report mixes two nights' data.

Record the baseline before changing anything. Release a change to the nightly run only after it passes the judge's equality check.

Requirements:
- Use our existing Airflow and Postgres setup.
- No new infrastructure spend.
- No changes to the report definitions.
- Tune only this pipeline's own tasks, sessions and tables unless a line below is approved.

With my approval only: run EXPLAIN (ANALYZE, BUFFERS) on the live server for named critical-path statements, since it executes them.
With my approval only: run the judge's old-versus-new comparison build on the live server, in a separate schema, if no suitable copy exists.
With my approval only: run the judge's fault tests on the live server, in a separate schema, if no suitable copy exists.
With my approval only: change the slots or concurrency of a shared Airflow pool.
With my approval only: change named server-wide Postgres settings.
With my approval only: add named indexes to source tables that other work uses.
With my approval only: start the nightly run earlier.
With my approval only: add a recurring nightly check that rebuilds one rotating slice from scratch and compares it with the incremental result (cycle counting, from inventory control), to catch slow drift.

First check: read access to the DAG code, table-building SQL, Airflow task history and Postgres statistics, and how many nights of history are kept.
First check: where the report definitions live, and whether the table-building SQL counts as part of them. If it does, leave that SQL unchanged and work on scheduling, session settings, and the pipeline's own indexes and storage.
First check: whether an authorized non-production copy exists with production-like data volume.
First check: whether source tables expose inserts, updates, deletes and late-arriving rows reliably. Fully rebuild any table whose sources do not.
First check: which pools, connections, tables and schedules other work shares.
First check: when analysts start, which tables they open first, and which tables each report reads together.
First check: which columns hold load metadata or floating-point values, and whether any report uses them.
If a check fails, name what is missing, continue only with supported, authorized work, and mark the affected result unverified.

Judge: pass only if all 4 hold: (1) speed: elapsed time from first task start to last reporting table committed, retries included, is under 3 hours on each of 5 qualifying scheduled nights after release, reported beside the same metric for 5 baseline nights on the same weekdays, where both sides use the same server, have no concurrent backfill or maintenance, and differ in configuration only by the released changes, and a qualifying night has total source rows and rows changed since the prior run each at least 95% of the matching baseline night, with any non-qualifying night replaced by the next matching weekday; (2) equality: old and new pipelines built from the same frozen input show zero differing rows in either direction for every reporting table, permitting only physical row order, load-metadata columns no report uses, and floating-point differences from summation order that leave every reported value unchanged, because none of these alters a report; (3) red team: the equality check still passes after injected late-arriving rows, updates, deletes, and a mid-run failure followed by a rerun; (4) constraints: a before/after diff shows no change to the report definitions, and an inventory shows no added paid infrastructure; separately report, met or missed and without affecting the pass, the 18-minute target and whether each table was ready by the analysts' start time.
```

**Ledger**

- `altitude`: moves the outcome from "the run takes under 3 hours" to "analysts have correct tables when they start", by publishing the tables they need first. This needs analyst start times and report usage, and it only reorders the pipeline's own tasks.
- `depth`: sets a stretch target of 18 minutes, one order of magnitude past your 3-hour bar, with a stop rule. The risk is more engineering effort, and missing it does not fail the task.
- `depth`: starts from Airflow task records and Postgres plans, so effort goes to the tasks that set the total time. This needs read access, and executing statements on the live server needs approval.
- `depth`: adds incremental rebuilds, which cut the work itself. The risk is missed changes, so tables without reliable change detection still get full rebuilds.
- `depth`: adds a judge with matched nights and row-level equality, so a faster run cannot pass with wrong data or a lighter load. It needs 5 qualifying nights after release, plus a copy or approval for a live comparison build.
- `range`: project scheduling and operations research show the shortest possible run and the best order within existing slots.
- `range`: lean manufacturing separates useful work from waiting and needless rebuilding.
- `range`: red-team fault tests expose late data, deletes and failed reruns, where incremental pipelines tend to break. Live use needs approval.
- `range`: cycle counting from inventory control catches slow drift. It adds a small recurring load and needs approval.
- `depth`: puts shared pools, server-wide settings, source-table indexes and an earlier start behind approval, because each can affect other work.
- Skipped lenses: none; all three fit.
- Owner actions:
  - Set a time limit for the work.
  - Say whether the table-building SQL counts as a report definition; this decides how much can change.
  - Confirm access and whether a non-production copy exists.
  - Provide analysts' start time and first-needed tables.
  - Approve or decline each "With my approval only:" line.
