```text
Get our nightly pipeline that rebuilds the reporting tables, which takes about 4 hours while analysts wait for it each morning, under 3 hours.
Assumption: the outcome that matters is that analysts can open correct, current reports when their day starts, so when each report is ready matters as well as total runtime.

Start from raw evidence, not the 4-hour summary. Use Airflow task-instance history to rebuild the run as a timeline, and apply the critical path method to separate the tasks that set the finish time from those with slack. Include queue time, retries, and waits on upstream data. Use pg_stat_statements and plain EXPLAIN to find what makes the critical tasks slow. Record this baseline before changing anything, and recompute the critical path after each change, because the bottleneck moves.

Aim for under 18 minutes using incremental rebuilds: process only the rows or partitions that changed since the last run, then swap the finished tables into place. Treat this as solvable. When one approach stalls, try the next: removing false dependencies between tasks, set-based rewrites of row-by-row steps, computing shared intermediates once, bulk loading before index builds, or session-level memory settings on the pipeline's own connections. Under 3 hours remains the pass condition. Stop at the owner's budget or deadline or, once the run is under 3 hours, at 18 minutes or after 2 successive approaches with no measured gain. Report the 18-minute target separately, met or missed.

Within the pipeline, build the tables behind the reports analysts open first as early as dependencies allow. Publish tables that are read together in one step, so nobody sees a mix of two nights. Report when each report is ready, before and after.

Treat incremental logic as the main correctness risk. Use metamorphic testing: an incremental run and a full rebuild of the same input must produce the same tables. Try to break it with late-arriving rows, updates and deletes to old rows, a night with no new data, and a rerun after a failure partway through. Keep the full rebuild available as the fallback.

Requirements: run on the existing Airflow and Postgres setup. No new infrastructure spend. No changes to the report definitions.

With my approval only: profile the slowest statements on the live Postgres server with EXPLAIN (ANALYZE, BUFFERS), which executes them and adds load.
With my approval only: run the old and new builds against a frozen input copy in a separate schema on the live Postgres server, if no non-production copy exists.
With my approval only: raise the slots this pipeline uses in a shared Airflow pool.
With my approval only: add indexes to source tables that other work reads or writes.
First check: how much Airflow task history is kept, and whether pg_stat_statements is enabled and readable. If either is missing, collect timings from the next scheduled runs.
First check: whether source tables reliably show inserted, updated, and deleted rows. Where they do not, keep a full rebuild for the affected tables and speed it up instead.
First check: whether a non-production Postgres copy exists, with enough space for a frozen input and two sets of output tables.
First check: which pools, source tables, and reporting tables are shared with other work, and whether the reporting tables have dependent views or grants that a swap must preserve.
First check: when analysts start, and which reports they open first. If unknown, report readiness times without claiming that the wait is gone.
If a check fails, continue only with supported, authorized work and leave the affected result unverified.
Judge: pass only if (1) wall-clock time from the first task's start to the last reporting table's publication, waits and retries included, is under 3 hours on each of 5 scheduled nights, compared with baseline nights on the same metric, server, and worker allocation, with input row counts within 10% of the baseline median and any excluded night listed with its reason; (2) on the same frozen input, old and new builds match for every reporting table in schema and in rows, using EXCEPT ALL in both directions, ignoring only run-generated columns listed beforehand and allowing only a floating-point tolerance fixed beforehand; (3) incremental and full rebuilds match by the same comparison for late rows, old updates and deletes, a no-data night, and a rerun after partial failure; and (4) a diff shows report definitions unchanged and no infrastructure was added; report the 18-minute target and each report's readiness against analysts' start time separately, met, missed, or unverified.
```

**Ledger**

- `altitude`: moves the outcome from "the pipeline finishes in under 3 hours" to "analysts have correct reports when they start". It builds the first-opened reports earliest and measures readiness per report. Needs analysts' start time and report priorities.
- `depth`: starts from task history and query statistics, so effort goes to the steps that set the finish time. Needs read access to both.
- `depth`: sets a stretch target of under 18 minutes through incremental rebuilds, with a stop rule. Under 3 hours is still the bar. The cost is more complex pipeline logic, with the full rebuild kept as fallback.
- `depth`: proves the faster tables match the current ones row for row on the same input. Needs space for a frozen input and two sets of outputs.
- `depth`: puts live profiling, a live comparison run, shared pool slots, and shared-table indexes behind approval, because each can slow other work.
- `range`: borrows the critical path method from project scheduling, which shows which tasks can shorten the run and which would make no difference.
- `range`: borrows metamorphic testing from software testing, which exposes incremental builds that silently miss late, changed, or deleted rows.
- Skipped: none.
- Owner actions: set a time or effort limit for the stretch work; confirm the analyst-outcome assumption, start time, and first-opened reports; grant access to Airflow history and Postgres statistics; say whether a non-production copy exists; approve or decline each of the 4 gated lines.
