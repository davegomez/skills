```text
Get our nightly pipeline that rebuilds the reporting tables under 3 hours. It takes about 4 hours now, and analysts wait for it each morning.
Assumption: the outcome that matters most is that the tables are ready when analysts start work, so report the nightly ready time against their start time as well as the run time.

Run time means scheduled start to the moment the last reporting table is ready, including queueing, waits, and retries. Treat "about 4 hours" as a report: establish the measured baseline before changing anything.
Start from raw evidence: Airflow task-instance and DAG-run records, the DAG code, the build SQL, and Postgres statistics views and query plans.
Use the critical path method on the task-instance records to find the chain of tasks that sets the finish time, and separate time spent executing from time spent queued, waiting, or retrying. Speeding up a task off that chain gains nothing. Recompute the chain after each change, because it moves.
On that chain, use pg_stat_statements, plain EXPLAIN, and the wait events in pg_stat_activity to tell apart poor plans, disk spills, lock waits, and I/O limits. Candidate fixes include set-based rewrites, shared intermediate results computed once, session-level work_mem and maintenance_work_mem, indexes built after loading, removal of false task dependencies, and rebuilding only the partitions or rows that changed.
Use SMED, the changeover method from manufacturing, to separate work that must happen inside the nightly window from work that can happen outside it, such as preparing history that no longer changes.
Use a control chart of past run times to separate normal variation from exceptional nights, and fix the recurring causes of the slow nights as well as the typical run.
Aim for 18 minutes using incremental rebuilds and a shortened critical path. Treat it as solvable: when one approach stalls, try the next. Stop at the owner's time limit. Once the run is under 3 hours, stop at 18 minutes or after 2 successive approaches with no measured gain.

Requirements:
- The nightly run finishes in under 3 hours.
- It runs on the existing Airflow and Postgres setup.
- No new infrastructure spend.
- No changes to the report definitions.

With my approval only: run EXPLAIN (ANALYZE, BUFFERS), which executes the statements, on the slowest build queries on the live server outside the nightly window.
With my approval only: run a comparison build into a separate schema on the live server, if no non-production copy is available.
With my approval only: add indexes to source tables that other work also uses.
With my approval only: change the slots or concurrency of an Airflow pool that other DAGs share.
With my approval only: move the pipeline's scheduled start earlier, if its source data arrives in time, so the tables are ready before analysts start.

First check: Airflow run and task-instance history is kept, and how far back. If it is not, record 5 nightly runs before making changes.
First check: pg_stat_statements is already enabled and readable. If it is not, work from task timings, plain EXPLAIN, and pg_stat_activity.
First check: which tables, pools, and connections belong only to this pipeline, and which are shared. Treat anything unclear as shared.
First check: the existing server has spare CPU, memory, disk, and connections during the nightly window before adding parallel work or temporary tables.
First check: each source table has a reliable way to detect inserted, updated, and deleted rows. Keep a full rebuild for any table whose source does not.
First check: an authorized non-production copy with representative data exists.
First check: which output differences the owner's requirement allows, such as load timestamps or floating-point rounding from a changed summation order. With no confirmation, allow none.
First check: the time analysts start work, and when each source's data arrives.
When a check fails, name the gap, continue only with supported, authorized work, and leave the affected result unverified.

Judge: pass only if all of these hold: (1) run time, from scheduled start to last reporting table ready in Airflow's records, is under 3 hours on each of 5 counted nightly runs after release, reported beside 5 counted baseline runs, where a counted run uses the same server, has total input rows within 10% of the baseline median, and has the same other scheduled jobs running, with server details, input rows, and concurrent jobs recorded before the baseline and every excluded run listed with its reason; (2) before release, the old and new builds run on the same source snapshot with the same run date, and every reporting table matches exactly in schema and in rows, using EXCEPT ALL in both directions, except for differences confirmed as allowed in the first checks; (3) on the authorized non-production copy, every incrementally built table still matches a full rebuild after late, updated, and deleted source rows and after a run killed midway and retried; (4) a diff shows the report definitions unchanged, and no infrastructure spend was added; any condition that could not be run is reported as unverified, and the 18-minute target and readiness by analysts' start time are reported separately as met or missed.
```

**Ledger**

- `altitude`: moves from a shorter run to tables that are ready when analysts start work. Ready time is reported each night. Moving the schedule needs your approval because it can affect other jobs.
- `depth`: starts from Airflow and Postgres records instead of the "about 4 hours" figure, so effort goes to measured causes. This only needs read access.
- `depth`: names the Postgres diagnostics and candidate fixes. Profiling that executes queries on the live server, and indexes on shared source tables, need your approval because they add load or slow other writes.
- `depth`: sets a hard target of 18 minutes, one tenth of your 3-hour bar, with a stop rule. It adds engineering effort, and missing it does not fail the task.
- `depth`: adds a judge that covers speed, exact table equality, and recovery from bad or late data. It needs 5 counted nights after release, plus a non-production copy or an approved comparison build.
- `range`: the critical path method, from project scheduling, shows which tasks set the finish time. Raising shared pool limits needs your approval because it can slow other DAGs.
- `range`: SMED, from manufacturing, finds work that can leave the nightly window. The risk is stale prepared data, which the equality check covers.
- `range`: control charts, from quality engineering, expose recurring causes of slow nights that an average hides.
- `range`: fault injection, from reliability testing, checks the main risk of incremental rebuilds: silently wrong tables. It runs only on a non-production copy.
- Skipped: none; all three lenses fit.
- Owner actions:
  - Set a time limit for the work.
  - Approve or decline each of the 5 approval lines.
  - Confirm access to Airflow history, Postgres statistics, and a non-production copy.
  - Say which tables and pools are shared.
  - Confirm the server's spare capacity in the nightly window, and how source changes and deletions are tracked.
  - State which output differences are allowed, if any.
  - Give the analysts' start time and the source data arrival times.
