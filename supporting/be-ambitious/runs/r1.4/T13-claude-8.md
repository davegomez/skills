```text
Our nightly pipeline that rebuilds the reporting tables takes about 4 hours, and analysts wait for it each morning. Get it under 3 hours.
Assumption: the outcome that matters is analysts opening complete, correct tables when they start work, so when each table is ready counts as well as total runtime.
Assumption: every reporting table must hold the same data after the change as the current pipeline would produce from the same source data.

Baseline first. From the Airflow metadata database (task_instance and dag_run), split each recent run into execution, queue wait, and retries, then use the critical path method to find the chain of tasks that sets the finish time. Work on that chain and recompute it after each gain, because the bottleneck moves.
For the slowest statements on that chain, use plain EXPLAIN, pg_stat_statements, and the existing Postgres logs to find the cause: repeated scans, bad row estimates, sorts spilling to disk, row-by-row loops, index upkeep during bulk loads, or lock waits.
Aim for a full run under 18 minutes using incremental rebuilds. Process only the rows or partitions that changed, and borrow early cutoff from build systems: skip a downstream table when its inputs did not change. Keep a full-rebuild path for recovery. When incremental work stalls or does not suit a table, try the next approach: set-based rewrites, running independent tasks in parallel within current limits, session-level work_mem on the pipeline's own connections, or loading a new copy, indexing it, and swapping it in.
Stop at my deadline if I give one. Otherwise, once runs are under 3 hours, stop at the 18-minute target or after 2 successive approaches with no measured gain.
Borrow from manufacturing changeovers (SMED): separate work that must finish before analysts start from work that can follow it, such as cleanup and maintenance. Build the tables analysts open first as early as their dependencies allow, and swap in tables that are used together at the same time, so nobody reads a mix of two nights.
Deliver the pipeline changes, a rollback step for each, and a short before/after report: total runtime, ready time per table, what caused the delay, and which changes gained how much. Report the 18-minute stretch separately as met or missed.

It runs on our existing Airflow and Postgres setup. No new infrastructure spend and no changes to the report definitions.

With my approval only: run EXPLAIN (ANALYZE, BUFFERS) on the slowest statements on the live server, since it executes them.
With my approval only: run the old and new pipelines side by side on the live server, in separate schemas, if no existing non-production copy can host the comparison.
With my approval only: add indexes to source tables that other work also uses.
With my approval only: change shared Airflow pool sizes.
With my approval only: move the pipeline's start time earlier, if upstream data arrives in time.
With my approval only: add a recurring alert when a nightly run passes 3 hours.
First check: read access to the DAG code, table-building SQL, Airflow run history, and Postgres statistics and logs, and whether pg_stat_statements is already enabled. Use only the sources that exist.
First check: where the report definitions live and whether they include the table-building SQL itself. If they do, leave that SQL as written and work on scheduling, session settings, and physical storage.
First check: whether each source table reliably exposes inserts, updates, deletes, and late-arriving rows. Without that, keep the full rebuild for the tables it feeds.
First check: what depends on each reporting table (views, grants, foreign keys, replication) before swapping it.
First check: when analysts start work, and which tables they open first. If unknown, report ready times without ranking the tables.
First check: an existing non-production Postgres copy with room for the comparison, and permission to deploy to the nightly pipeline. Name anything missing, continue only with supported, authorized work, and leave the affected results unverified.
Judge: pass only if all 3 criteria are met. (1) Runtime: measured from DAG run start to the last reporting table published, queue waits and retries included, each of 5 scheduled nightly runs after the change finishes in under 3 hours, reported beside 5 baseline runs on the same weekdays, with the same hardware and server settings apart from approved changes, and with median source-row and changed-row counts at least 90% of the baseline medians; replace and name any night disrupted by a failure outside the pipeline. (2) Same results: from one source snapshot, the old and new pipelines produce the same columns and types, and EXCEPT ALL in both directions returns zero rows for every reporting table; run-time stamps are excluded, and floating-point columns may differ only by as much as 2 runs of the old pipeline on that snapshot differ. (3) Red team: for every table made incremental, replaying inserted, updated, deleted, late-arriving, and duplicate-delivery source changes, plus a run killed midway and restarted, on the comparison copy ends with the same rows as a full rebuild under the rules in (2).
```

**Ledger**

- `altitude`: the original outcome is a run under 3 hours. The improved one is correct tables ready when analysts start, with the first-needed tables built first. This needs analysts' start time and table priorities. Tables used together swap together to avoid mixed-night data.
- `depth`: Airflow run history and Postgres query evidence locate the real bottleneck before anything is changed. This is read-only; live `EXPLAIN ANALYZE` adds load, so it needs approval.
- `depth`: the stretch target is 18 minutes, one tenth of your limit, through incremental rebuilds. Under 3 hours remains the pass condition. The main risk is missed source changes, so tables without reliable change tracking keep the full rebuild.
- `depth`: the judge compares runtime under matched workload and checks that every table's contents are unchanged. It needs a non-production copy, or your approval to run the comparison live.
- `range`: the critical path method (project scheduling) shows which tasks actually set the finish time, so effort isn't spent on slow tasks that delay nothing.
- `range`: early cutoff (build systems) skips tables whose inputs did not change, and SMED (manufacturing) moves non-urgent work after the tables are ready.
- `range`: the red-team replay tests late, deleted, and duplicated data and a mid-run crash, where incremental pipelines tend to go wrong without anyone noticing.
- Approval lines: live profiling, a live comparison run, shared-table indexes, shared pool sizes, an earlier start, and a runtime alert. The first five can affect other work on the shared systems; the alert adds a recurring workflow.
- Skipped: none.
- Owner actions:
  - Set a deadline or effort limit for the stretch.
  - Confirm whether "report definitions" includes the table-building SQL.
  - Give analysts' start time and the tables they need first.
  - Confirm access, deploy permission, and a non-production copy.
  - Decide on each approval line.
