```text
Our nightly pipeline that rebuilds the reporting tables takes about 4 hours, and analysts wait for it each morning. Get it under 3 hours.
Assumption: the real goal is that analysts find complete, correct tables when they start work. Report how long before or after that time each table is ready, and finish the tables they open first as early as dependencies allow.

Measure before changing anything. Rebuild the timeline of past runs from Airflow's task-instance records and find the chain of tasks that sets the finish time, using the critical path method. Split each task on that chain into queueing, waiting on upstream data, waiting on locks, and executing SQL. This tests whether the 4 hours are slow queries or idle time. Re-derive the critical path after each improvement, because it moves.
For the SQL on that path, use pg_stat_statements, EXPLAIN plans, and pg_stat_activity wait events to find the cause of the time: misestimated joins, repeated scans of the same source, sorts spilling to disk, or index maintenance during load.
Aim for under 18 minutes using incremental refresh of only the changed rows or partitions, shared intermediate tables in place of repeated scans, set-based rewrites, index builds after load, parallel execution of independent tasks, and build-then-swap of the pipeline's own tables. Treat this as solvable: when one approach stalls, try the next. Stop at any time limit I set. Once the pipeline is under 3 hours, stop at the target or after 2 successive approaches with no measured gain.
Borrow changeover reduction (SMED) from manufacturing: separate the work that must happen inside the nightly window from preparation that could be done outside it, and list what could move.
Keep the full rebuild for any table whose incremental refresh is not proven equal to it.
Deliver the pipeline changes, a way to roll each one back, and a short report: time before and after by critical-path task, what caused the time, what was changed, the under-18-minute stretch (met or missed), and table readiness against the analysts' start time (met or missed).

Requirements: it runs on our existing Airflow and Postgres setup. No new infrastructure spend and no changes to the report definitions.

With my approval only: run EXPLAIN (ANALYZE, BUFFERS) on the pipeline's statements, which executes them and adds load.
With my approval only: run comparison builds of the current and changed pipelines from one frozen source snapshot into separate schemas.
With my approval only: inject late, updated, deleted, and duplicate source rows, and mid-run failures, on an existing non-production copy.
With my approval only: add or change indexes on source tables that other work uses.
With my approval only: change shared Airflow pools or concurrency limits.
With my approval only: change server-wide Postgres settings.
With my approval only: move preparation work outside the nightly window or change the pipeline's schedule.

First check: Airflow run history is kept, and how many nights it covers. If it is not, record new runs before changing anything.
First check: the Airflow and Postgres versions, whether pg_stat_statements is enabled, and what access you have to each system. Use only what is available.
First check: which source tables reliably record inserts, updates, and deletes. Use incremental refresh only on those.
First check: where the report definitions live, and which output columns, such as load timestamps, I confirm may differ between 2 correct builds.
First check: when analysts start work and which tables they open first, from me or from existing query logs.
First check: an existing non-production copy and enough free disk for comparison builds are available at no added spend. Name any missing dependency, continue only with supported, authorized work, and leave the affected result unverified.

Judge: pass only if (1) each of the first 5 consecutive scheduled runs after release finishes in under 3 hours, measured from scheduled start to commit of the last reporting table, with source row counts reported for each run; (2) in the approved comparison builds, the current and changed pipelines are timed by that same metric on the same server, source snapshot, Postgres settings, and starting cache state, with concurrent load within 10% and all of these values recorded before the baseline, and the changed pipeline is faster; (3) every reporting table from those 2 builds has identical column names and types, and EXCEPT ALL in both directions returns zero rows, excluding only columns I confirmed may differ; (4) on the approved non-production copy, each incrementally refreshed table still equals a full rebuild after late, updated, deleted, and duplicate source rows and after a rerun following a mid-run failure; (5) the report definitions are unchanged by diff; any criterion whose approval or dependency is missing is reported as unverified, not passed.
```

- `altitude`: moves the outcome from a pipeline under 3 hours to correct tables being ready when analysts start work. It needs their start time and table priorities, and adds no spend.
- `depth`: starts from raw task records and query plans instead of the "about 4 hours" figure, so effort goes to what actually sets the finish time. Executing profilers add database load, so they sit behind approval.
- `depth`: sets a stretch target of under 18 minutes, 10 times past your bar, with a stop rule. It is reported separately and never decides pass or fail. Incremental refresh adds logic to maintain, and unproven tables keep the full rebuild.
- `depth`: adds a judge that requires both speed and exact table equality, so a faster pipeline cannot quietly change the numbers. The comparison builds use extra disk and load, and need approval.
- `range`: uses the critical path method from operations research to show which tasks affect the finish time and which would yield nothing if sped up.
- `range`: uses SMED from manufacturing to find work that need not happen inside the nightly window. Actually moving it affects shared load, so it needs approval.
- `range`: red-teams incremental refresh with bad data and failed runs, exposing silent drift that a clean comparison would miss. It runs only on a non-production copy.
- Skipped: none; all 3 lenses fit.
- Owner actions: set a time limit for the stretch work; decide on the 7 approval lines (without comparison builds, speed gain and table equality stay unverified); confirm system access, run history, and `pg_stat_statements`; confirm which sources track changes; point to the report definitions and name the columns that may differ; give the analysts' start time and priority tables; confirm a non-production copy and free disk.
