```text
Our nightly pipeline that rebuilds the reporting tables is reported to take about 4 hours, and analysts wait for it each morning. Get it under 3 hours.
Assumption: the wider goal is that analysts find complete, correct tables ready when their day starts, so ready time matters as well as run time.

Start from raw evidence, and measure the baseline before changing anything:
- Apply the critical path method to Airflow's task-level run history (start, end, queue time, retries). It shows which tasks set the finish time and which have slack, so effort goes only where it moves the finish.
- For the critical-path tasks, use pg_stat_statements if it is enabled, plain EXPLAIN plans, and wait events sampled from pg_stat_activity. They separate slow plans, disk spills, lock waits, and I/O limits, which need different fixes. Run EXPLAIN (ANALYZE, BUFFERS) on an authorized non-production copy.
- Recompute the critical path after each fix, because the bottleneck moves.

Aim for 18 minutes or less from first task start to last reporting table published, using incremental rebuilds that process only changed data, set-based SQL, session-level tuning, and build-and-swap of the pipeline's own tables. Treat this as solvable: when one approach stalls, try the next. Stop at the owner's budget or deadline, or, once the run is under 3 hours, at the target or after 2 successive approaches with no measured gain.

Borrow 2 methods from other fields:
- Build systems: fingerprint each table's inputs and SQL, and skip a rebuild when neither has changed. This exposes work repeated every night for an identical result.
- Manufacturing changeover (SMED): separate work that must finish before analysts can read the tables from work that can safely follow publication, such as cleanup or archiving. This exposes waiting that analysts do not need to do.

Requirements:
- Use the existing Airflow and Postgres setup, with no new infrastructure spend.
- Make no changes to the report definitions.
- Stay within the pipeline's current Airflow pool slots and database connection limits.
- Keep the current version ready to restore until the judge passes.

Report the measured baseline, each change with its measured gain, the new run time, the time of day the tables become ready, and what now limits further improvement. Report the 18-minute target and readiness by the analysts' start time separately, each met or missed.

With my approval only: run EXPLAIN (ANALYZE, BUFFERS) on the live database, because it executes the statements.
With my approval only: run the old and new versions side by side on the live database, writing to separate comparison tables.
With my approval only: run the failure and late-data tests on the live system.
With my approval only: change server-wide Postgres settings.
With my approval only: change shared Airflow pools or concurrency limits.
With my approval only: add indexes to source tables that other work uses.
With my approval only: start the nightly run earlier, if source data arrives in time.

First check: Airflow run history is kept at task level and covers at least 5 recent successful nightly runs.
First check: the source row count for each night can be recovered or recorded, so runs can be matched by workload.
First check: an authorized non-production copy exists that can replay several consecutive nights.
First check: the source tables reveal inserted, updated, and deleted rows reliably. Where they do not, keep the full rebuild for the affected tables.
First check: you have access to change and deploy the pipeline's code and its own tables.
First check: the report definitions are identified, along with the time the source data arrives and the time analysts start.
If a check fails, name the gap, continue only with supported, authorized work, and leave the affected result unverified.

Judge: Pass only if all 4 criteria are met. (1) Speed: wall-clock time from first task start to last reporting table published, retries included and any pipeline work moved ahead of the start added back, is under 3 hours on each of 5 scheduled nightly runs after the change, each matched to a baseline run measured the same way with source row count within 10%, the same database host, and the same other scheduled jobs; replace an unmatched night with the next matched one; the only permitted differences are the pipeline's own code, tables, and session settings plus any approved changes, none of which adds infrastructure. (2) Correctness: on the non-production copy or in the approved comparison build, the old and new versions replay the same 3 or more consecutive nights with the same run dates, and after each night a full-row comparison in both directions that counts duplicates finds no differences in any reporting table, except run-generated timestamps or sequence IDs and floating-point values within a relative 1e-9, which vary with execution and not with a report's definition. (3) Red team: on the non-production copy or in the approved live test, late, updated, and deleted source rows and a run killed midway then retried all end in tables that meet the criterion 2 comparison, and readers never see a partly built table. (4) Definitions: a diff shows the report definitions are unchanged. Any criterion that cannot be run is reported as unverified, not passed.
```

**Ledger**

- `altitude`: moves the outcome from a shorter run to tables that are ready and correct when analysts start. An earlier start needs your approval because it changes a schedule others may rely on.
- `depth`: starts from task-level run history and query evidence instead of the reported 4 hours, so fixes land on the tasks that set the finish time.
- `depth`: adds a stretch target of 18 minutes, one-tenth of your 3-hour bar, with a stop rule. It pushes toward incremental rebuilds, which add change-tracking logic to maintain. Missing it does not fail the task.
- `depth`: adds a judge that matches runs by workload and compares old and new tables row by row, so speed cannot come from a quieter night or altered numbers. It needs 5 matched nightly runs and a non-production copy or an approved live comparison.
- `range`: borrows input fingerprinting from build systems to skip rebuilds that would produce the same result.
- `range`: borrows changeover analysis from manufacturing to move non-essential work after publication.
- `range`: adds a red-team check for late data, deleted rows, and mid-run failure, the cases where incremental rebuilds most often go wrong without notice.
- Skipped: none.
- Owner actions: set a time or cost limit for the work; confirm run-history, deployment, and non-production access; give the analysts' start time and the source data arrival time; decide each of the 7 approval lines.
