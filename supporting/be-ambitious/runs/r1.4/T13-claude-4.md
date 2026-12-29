```text
Our nightly pipeline that rebuilds the reporting tables takes about 4 hours, and analysts wait for it each morning. Get it under 3 hours. Then aim for 18 minutes using the methods below.
Assumption: what analysts need is the tables they open first, ready when they start work, so measure when each table is ready as well as total runtime.

Before changing anything, record a baseline from raw run records: Airflow task-instance history for start, end, queued and retry times, plus source row counts, changed-row counts and rows written per run. Treat "about 4 hours" as a report until this confirms it.
Test the belief that slow SQL is the cause. Use the critical path method from operations research on the task graph to separate compute from queueing, sensor waits, retries and unnecessary dependencies. Only time removed from the critical path shortens the run, so recompute the path after each change.
For the SQL on that path, use Postgres evidence: plain EXPLAIN plans, table and index statistics, and pg_stat_statements if it is already enabled. Look for row misestimates, repeated scans of the same source, sorts spilling to disk, row-by-row work and index upkeep during bulk loads.
Choose from these methods where the evidence supports them:
- Incremental computation, from build systems: rebuild only the partitions or keys whose inputs changed, and skip anything downstream whose input came out identical. This makes the work scale with the night's changes instead of full history.
- Setup reduction (SMED), from manufacturing: move work that does not need the night's final data out of the window analysts wait on, within the pipeline's existing schedule.
- Shared intermediates: compute joins and aggregates used by several reports once.
- Bulk build and swap: load the pipeline's own staging tables, index them afterwards, then swap them in, with grants and dependent views intact. Tune memory and parallelism with session settings on the pipeline's own connections.
- Dependency repair: remove false dependencies in this DAG, within its existing concurrency limits. If tables already publish one by one, build the ones analysts open first earliest.
When one approach stalls, try the next. Stop at my budget or deadline. Once the run is under 3 hours, also stop at 18 minutes or after 2 successive approaches with no measured gain.
Keep the original pipeline code ready to restore, and release a change only after its output comparison passes.

Requirements: use our existing Airflow and Postgres setup. No new infrastructure spend. No changes to the report definitions.

Deliver the faster pipeline and a short report: baseline and new runtime, time saved by each change, ready time per table before and after, and the 18-minute target reported separately as met or missed.

With my approval only: run EXPLAIN (ANALYZE, BUFFERS) on the slowest critical-path statements on the live server; it executes them and adds load.
With my approval only: run the old and new pipelines side by side in a scratch schema on the live server, if no non-production copy exists.
With my approval only: add specific indexes to source tables that other work also uses.
With my approval only: change the slot count of an Airflow pool shared with other DAGs.
With my approval only: move the pipeline's start time earlier, if upstream data is ready sooner than the current start.
With my approval only: add a recurring full rebuild that detects drift in incrementally maintained tables.

First check: read access to the DAG code, the SQL and the report definitions, and permission to change and deploy this pipeline.
First check: whether Airflow run history is kept, how far back it goes, and whether row counts per run can be recovered; if not, record them on upcoming scheduled runs before changing anything.
First check: whether a non-production Postgres copy with representative data exists, with capacity to run both versions. Without it or the approved live trial, leave output equality unverified and do not release.
First check: whether source tables reliably show inserts, updates, deletes and late arrivals; use incremental rebuilds only for tables where they do.
First check: which schedules, pools, source tables and downstream jobs are shared with other work, and whether tables publish one by one or all together.
First check: which tables analysts open first and when they start work, from existing query logs or from me.
Name anything missing and continue only with supported, authorized work.

Judge: (1) Output: from one frozen source snapshot and the same prior table state, with late, updated and deleted source rows planted in the test copy, the original and new pipelines produce the same reporting tables, shown by zero rows from EXCEPT ALL in both directions, except that run-timestamp columns are excluded and floating-point columns are matched by key within a relative difference of 1e-9; (2) Definitions: a diff shows the report definitions unchanged; (3) Runtime: wall-clock time from first task start to last reporting table published, including queueing and retries, is under 3 hours on each of 5 scheduled nightly runs after release, compared with the median of at least 5 baseline runs on the same servers and schedule, counting only nights whose source row and changed-row counts are each within 10% of the baseline median; (4) Cost: no infrastructure was added or enlarged. Pass only if all 4 are met; the 18-minute target and per-table ready times are reported separately and do not affect the pass.
```

**Ledger**

- `altitude`: from "the pipeline runs under 3 hours" to "the tables analysts open first are ready when they start work". This adds ready time per table to the report. It needs to know which tables they open first.
- `altitude`: an earlier start time could shorten the wait without speeding anything up. It is behind approval because it could affect other jobs.
- `depth`: a baseline from raw Airflow records replaces the "about 4 hours" estimate and shows whether the time goes to compute or waiting.
- `depth`: Postgres plans and statistics direct tuning at causes. Profiling that executes queries on the live server is behind approval because it adds load.
- `depth`: the hard target is 18 minutes, one tenth of your bar, with a stopping rule. Under 3 hours remains the pass condition. The target may prove unreachable, and pursuing it costs extra engineering effort.
- `depth`: the judge compares old and new output on the same data and measures runtime on comparable nights. It needs a test copy or an approved live trial, plus 5 qualifying nights after release.
- `depth`: shared-index and shared-pool changes are available if the evidence points there. Both are behind approval because they can slow other work.
- `range`: operations research contributes the critical path method, which avoids effort on tasks that don't shorten the run.
- `range`: build systems contribute incremental rebuilds with early cutoff, probably the largest gain if few rows change each night. The risk is missed updates or deletes, so the judge plants those cases, and a recurring full rebuild is offered behind approval.
- `range`: manufacturing contributes setup reduction, which moves preparation out of the window analysts wait on.
- Skipped: none; all three lenses fit.
- Owner actions: set a time or effort limit for the 18-minute target; approve or decline each of the 6 approval lines; confirm access and deployment rights; say whether a non-production copy exists; name the tables analysts open first and when they start.
