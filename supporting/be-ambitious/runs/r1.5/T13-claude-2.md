```text
Get our nightly pipeline that rebuilds the reporting tables from about 4 hours to under 3 hours, so analysts stop waiting for it each morning.
Assumption: the real goal is that correct, fresh reporting tables are ready before analysts start work, every morning.

Before changing anything, record the baseline from the rawest timing evidence available: per-task start, end, queue, and retry times in the Airflow metadata database, plus any Postgres statistics already collected. Treat "about 4 hours" as a report until this confirms it.

Use the critical path method on the task graph to separate work that sets the finish time from work that only looks slow. Split the critical path into running, queued, retrying, and waiting on upstream data, and recompute it after each change, because the bottleneck moves.

On the critical path, use Postgres query plans to find where the time goes: repeated scans, bad row estimates, sorts and hashes spilling to disk, and index upkeep during bulk loads. Use plain EXPLAIN on the live system, and EXPLAIN (ANALYZE, BUFFERS) on an authorized non-production copy.

Question the full rebuild itself. Use incremental view maintenance to find the tables where processing only changed source rows gives the same result as a rebuild. Keep the full rebuild runnable as the fallback. If table usage is known, arrange the pipeline's own dependencies so the tables analysts open first finish first.

Aim for 18 minutes end to end using incremental maintenance, critical-path parallelism within current limits, and plan-level tuning. Treat it as solvable: when one approach stalls, try the next. Stop at my budget or deadline, or, once the pipeline is under 3 hours, at the target or after 2 successive approaches with no measured gain.

Requirements:
- Run on our existing Airflow and Postgres setup.
- No new infrastructure spend.
- No changes to the report definitions.
- Limit ungated changes to the pipeline's own tasks, connections, session settings, and tables.

Finish with a short report: the baseline and new critical paths, the measured gain from each change, how to roll each one back, and what limits the runtime now. Report separately, met or missed, the 18-minute target and whether the tables were ready before analysts started work.

With my approval only: run EXPLAIN (ANALYZE, BUFFERS) on the pipeline's slowest statements on the live Postgres server.
With my approval only: build the old and new outputs side by side in a separate schema on the live Postgres server, if no suitable copy exists.
With my approval only: add or change indexes on source tables that other work uses.
With my approval only: change server-wide Postgres settings.
With my approval only: change shared Airflow pools or concurrency limits.
With my approval only: move the pipeline's scheduled start time.
With my approval only: add a recurring full rebuild that reconciles the incremental tables and reports any drift.

First check: read access to the pipeline code, Airflow run history, and Postgres plans and statistics, and how far back the history goes.
First check: where the report definitions live, and whether any pipeline SQL counts as part of them. If it does, leave that SQL unchanged and work on scheduling, loading, and storage around it.
First check: whether an authorized non-production copy exists with enough data to support plan analysis, output comparison, and fault tests.
First check: whether each source table reliably exposes inserts, updates, and deletes. Where it does not, keep the full rebuild for the tables that depend on it.
First check: what else reads the pipeline's tables or shares its Postgres server and Airflow workers, including any replicas.
First check: when analysts start work, and whether usage records show which tables they open first.
If a check fails, name the missing dependency, continue only with supported, authorized work, and leave the affected result unverified.

Judge: pass only if all 4 hold: (1) runtime, measured from the first task's start to the last reporting table's commit, retries and queueing included, is under 3 hours on each of 5 scheduled production nights after release, reported beside the 5 most recent successful scheduled nights before the first change, on the same hardware with only this work's changes (approved ones included) between the two sides, each new night paired with a baseline night of the same weekday whose total source rows are within 10%, and any night outside that range reported and replaced by the next qualifying night; (2) old and new pipelines, run on the same source snapshot with the same run date on the copy or in the approved side-by-side build, produce reporting tables with identical columns, types, grants, and rows, duplicates counted, permitting only physical row order, run-generated load timestamps or surrogate keys, and floating-point aggregates within a relative 1e-9, none of which changes what a report defines; (3) for every table made incremental, a red-team replay on the copy with late, updated, and deleted source rows, a repeated run, and a task killed and retried matches a full rebuild under the same comparison; (4) a diff shows the report definitions unchanged and the final configuration adds no paid resource; any part that cannot be run leaves its result unverified.
```

**Ledger**

- `altitude`: moves the outcome from "the pipeline runs under 3 hours" to "correct tables are ready before analysts start work". It is reported separately and never decides pass or fail. It needs the analysts' start time, and moving the schedule is behind approval.
- `altitude`: moves the approach from a faster full rebuild to processing only changed rows where that gives the same result. This has the largest potential gain and the largest correctness risk, so the full rebuild stays as a fallback.
- `depth`: starts from raw Airflow task timings and Postgres plans, so tuning goes to measured causes. It needs read access, and running profiled statements on the live server is behind approval.
- `depth`: sets an 18-minute stretch target, 10 times past your 3-hour bar, with a stopping rule. It may add engineering effort after the 3-hour bar is met.
- `depth`: adds a judge that checks matched production nights and row-level output equality, so a faster pipeline with wrong numbers fails. It needs a non-production copy or an approved side-by-side build.
- `range`: borrows the critical path method from project scheduling, which shows which tasks actually set the finish time.
- `range`: borrows red-team fault testing, which exposes incremental errors that a clean run hides, such as missed deletes and double-counted retries. It runs only on a copy, and without one those results stay unverified.
- `depth`: puts changes to source-table indexes, server settings, shared pools, and the schedule behind separate approvals, because each can affect other work. The optional recurring full rebuild catches drift but adds regular load.
- Skipped lenses: none.
- Owner actions: set a time or effort limit for the work, confirm where the report definitions live, give the analysts' start time, confirm access and whether a non-production copy exists, and decide each approval line.
