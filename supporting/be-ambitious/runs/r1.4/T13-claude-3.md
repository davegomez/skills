```text
Get our nightly pipeline that rebuilds the reporting tables from about 4 hours to under 3 hours. Analysts wait for it each morning.

Assumption: what matters most is how early analysts can use correct tables, so the ready time of each table counts as well as the total runtime.
Assumption: a table may be built a different way as long as its contents match what today's full rebuild would produce.

Aim for 18 minutes, end to end, using critical-path shortening, set-based SQL rewrites, and incremental builds. Treat it as solvable: when one approach stalls, try the next. Under 3 hours remains the pass condition. Stop at my time limit if I gave one. Otherwise, once runs are under 3 hours, stop at the target or after 2 successive approaches with no measured gain.

Start from the raw evidence, not the 4-hour summary, and record the baseline before changing anything:
- Critical path method on Airflow task-instance history (queued, start, end, retries): shows which task chain sets the finish time, which tasks have slack, and how much time is spent waiting instead of computing.
- Postgres evidence for the tasks on that path: plain EXPLAIN, pg_stat_statements if it is already enabled, and pg_stat_activity wait events sampled during the normal nightly run. These separate slow plans from lock waits, I/O, and row-by-row work.

Then work on whatever the critical path shows, and recompute the path after each gain because the bottleneck moves. Candidate methods:
- Remove false dependencies between the pipeline's own tasks, so independent tables build in parallel.
- Compute shared intermediate results once instead of once per report.
- Replace full rebuilds with incremental or partition-level builds where source changes, including late updates and deletes, can be detected reliably. Keep the full rebuild as the fallback.
- Load into unlogged staging tables, build indexes after the load, run ANALYZE before dependent queries, then swap tables in one transaction.
- Tune work_mem, maintenance_work_mem, and parallel workers on the pipeline's own sessions, within the server's available memory.
- Order the pipeline's own tasks so the tables analysts open first finish first.

Release each change to the nightly run only after its output matches the current code's output, and keep a tested way to roll it back.

Report the baseline and final critical paths, the measured gain from each change, each table's ready time before and after, and the 18-minute target as met or missed.

Requirements:
- Runtime under 3 hours.
- Use our existing Airflow and Postgres setup.
- No new infrastructure spend.
- No changes to the report definitions.

With my approval only: run the old and new builds against the same frozen input in a separate schema on the live Postgres server, if no non-production copy exists.
With my approval only: run EXPLAIN (ANALYZE, BUFFERS) on the live Postgres server, which executes the statements it profiles.
With my approval only: move work that does not need the final night's data to an earlier scheduled run, using the SMED changeover method from manufacturing to separate what must happen inside the nightly window from what can happen before it.
With my approval only: add indexes to source tables that other systems write to.
With my approval only: change the slot count of an Airflow pool shared with other pipelines.
With my approval only: add a recurring full-rebuild comparison that detects drift in incrementally built tables.

First check: access to the pipeline code, Airflow run history, and Postgres catalogs and statistics is available, and how far back the history goes. If there is no history, capture the baseline from the next unchanged nightly runs.
First check: where the report definitions live, and whether any pipeline SQL counts as part of them. Leave that SQL unchanged.
First check: the Postgres and Airflow versions, the Airflow executor, and which pools, tables, and server resources are shared with other work.
First check: an existing non-production copy with representative data is available for old-versus-new comparisons. Without it or my approval for the live-server comparison, leave output equality unverified and do not release changes that depend on it.
First check: which tables analysts open first and when they start work. If unknown, skip the ordering change.
If a check fails, name what is missing and continue only with supported, authorized work.

Judge: compare Airflow and Postgres measurements before and after, using wall-clock time from the pipeline's scheduled run start to the commit of the last reporting table, retries included, for the most recent 5 matched baseline runs and 5 matched runs after the final change, where matched means the same set of reporting tables, the same host and server-wide settings, total input rows within 10% of the baseline median, and no outage or unusual competing job in the window, with unmatched runs listed and replaced by the next matched run; pass only if all 5 runs after the change finish in under 3 hours, old and new code run on the same frozen input and run parameters produce the same columns, types, and row multiset for every reporting table (EXCEPT ALL empty in both directions, with floating-point columns compared within 1e-9 relative tolerance and load timestamps or generated keys listed and excluded), every incrementally built table still matches a full rebuild by the old code after a red-team test on the comparison environment that injects late, updated, and deleted source rows and kills then reruns a task midway, a diff shows no change to the report definitions, and no infrastructure was added or resized; any part that could not be run is reported as unverified, not passed.
```

**Ledger**

- `altitude`: moves the outcome from "the job finishes in under 3 hours" to "analysts get correct tables as early as possible". It adds per-table ready times and puts the tables analysts open first at the front. This stays within the pipeline's own tasks, but needs to know which tables those are.
- `depth`: starts from Airflow task history and Postgres plans and wait events, so effort goes to the tasks that set the finish time. Heavier profiling on the live server needs your approval because it adds load.
- `depth`: adds an 18-minute stretch target, 10 times past your bar, with a stop rule. Under 3 hours is still what counts as a pass. The risk is extra engineering effort and more complex builds.
- `depth`: allows incremental builds, probably the largest possible gain if most source data is unchanged each night. The risk is silent drift, covered by the full-rebuild fallback, the red-team test, and an optional recurring comparison.
- `depth`: adds a judge that checks speed under matched conditions and proves the table contents did not change. It needs a non-production copy or approval to run the comparison on the live server.
- `range`: from project scheduling, the critical path method shows which tasks can shorten the run and which would make no difference.
- `range`: from manufacturing, SMED finds work that could leave the nightly window. It needs approval because it changes schedules and daytime load.
- Skipped: none.
- Owner actions:
  - Set a time limit for the stretch work.
  - Decide each of the 6 approval lines.
  - Confirm access to the pipeline code, Airflow history, and Postgres statistics.
  - Say whether a non-production copy exists.
  - Point to the report definitions.
  - Name the tables analysts open first and when they start.
