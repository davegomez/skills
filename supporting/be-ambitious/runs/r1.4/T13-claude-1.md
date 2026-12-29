```text
Our nightly pipeline that rebuilds the reporting tables takes about 4 hours, and analysts wait for it each morning. Get it under 3 hours. It runs on our existing Airflow and Postgres setup.
Assumption: the 4 hours runs from the start of the first pipeline task to the finish of the last reporting table.
Assumption: the deeper goal is that analysts find correct, finished tables when they start work, with the tables they open first ready earliest.

Before changing anything, record a baseline from raw run history: each task's queue, start and end times, retries, and rows processed, plus each reporting table's ready time. Treat "about 4 hours" as a user report until this confirms it.

Aim for 18 minutes end to end using incremental processing: recompute only the rows or partitions affected by changed source data, and handle late arrivals, updates and deletes. Keep a full rebuild path for backfills and recovery, and report how long it takes. If incremental processing stalls or does not suit a table, try the next approach below. Stop at my budget or deadline, or, once the run is under 3 hours, at 18 minutes or after 2 successive approaches with no measured gain. Under 3 hours remains the pass condition.

Methods to draw on; choose by what the evidence shows:
- Critical path method on the Airflow task history: shows which tasks set the finish time, how much is waiting rather than computing, and which dependencies between tasks are not real. Speeding up a task off the critical path gains nothing. Recompute the path after each gain.
- Query plan analysis with plain EXPLAIN, pg_stat_statements, and pg_stat_activity wait events: separates bad row estimates, disk-spilling sorts, lock waits and row-by-row work, which need different fixes.
- Lineage analysis across the pipeline SQL: finds joins and aggregations computed more than once that can be built once and reused.
- Bulk-load practice on the pipeline's own tables and connections: set-based writes, indexes built after loading, ANALYZE before dependent queries, unlogged staging tables with logged final tables, and session-level work_mem, maintenance_work_mem and parallelism sized to the memory available.
- Quick changeover (SMED) from manufacturing: build and index the new table while the old one still serves, leaving only a short swap. Preserve grants and dependent views.
- Priority scheduling from operations research: within current Airflow limits, finish the tables analysts open first before the rest.

Switch the nightly run to the new path only after its output passes the comparison in the judge, and keep the original path ready for rollback.

Requirements:
- Under 3 hours, on our existing Airflow and Postgres setup.
- No new infrastructure spend.
- No changes to the report definitions.

Deliver the pipeline changes and a short report: baseline and final critical path, measured gain per change, full-rebuild time, rollback steps, and the 18-minute target as met or missed.

With my approval only: run EXPLAIN (ANALYZE, BUFFERS) on the slowest critical-path statements on the production server, since it executes them.
With my approval only: if no suitable non-production copy exists, run the old-versus-new comparison on the production server in a separate schema, outside the nightly window.
With my approval only: change shared Airflow pool sizes or parallelism limits.
With my approval only: change server-wide Postgres settings, such as max_wal_size.
With my approval only: add indexes to source tables that other jobs write to.
With my approval only: move the pipeline's start time earlier if its source data is ready sooner.
First check: you have access to the pipeline code, the Airflow run history and logs, and the Postgres catalog and statistics views, and permission to deploy pipeline changes. Find out how far back run history goes and whether pg_stat_statements is enabled.
First check: source tables expose changes reliably, including updates and deletes. Where they do not, keep a full rebuild for the affected tables.
First check: an existing non-production Postgres copy can hold a production-scale snapshot and run both versions.
First check: there is enough free disk to hold old and new tables side by side, and enough free memory for the session settings at the planned concurrency.
First check: I have supplied the list of tables analysts open first and the time they start work. Without it, skip the priority ordering and leave its result unverified.
First check: per-night source row totals and changed-row counts can be measured for the baseline. If any check fails, name what is missing, continue only with supported, authorized work, and leave the affected result unverified.
Judge: pass only if all of these hold: (1) correctness: from the same frozen source snapshot, the original and new pipelines produce the same column names, types and rows for every reporting table, with EXCEPT ALL returning zero rows in both directions, except that columns which differ between 2 runs of the original code on that snapshot (such as load timestamps, generated keys or order-sensitive floats) are compared by a rule written down before the comparison; (2) red team: the same comparison passes after injecting late-arriving rows, updates, deletes, a day with no changes, and a task killed mid-run then retried, using a full rebuild by the original code as the expected result; (3) speed: time from first task start to last reporting table finish is under 3 hours on each of 5 scheduled nights, reported against 5 baseline nights using the same metric, weekdays, server, server-wide settings (unless I approved a change, which is reported) and other scheduled jobs, with source row totals and changed-row counts each within 10% of the paired baseline night, where a night outside those limits is replaced by the next matching one; (4) readiness: if I supplied the list, the median ready time of the tables analysts open first is earlier than at baseline; (5) a diff shows the report definitions unchanged and no infrastructure spend was added.
```

**Ledger**

- `altitude`: from "the pipeline finishes in under 3 hours" to "the tables analysts open first are correct and ready earliest". This needs your priority list; the ordering stays within current Airflow limits.
- `depth`: a baseline from raw run history replaces the reported 4 hours, so the work targets measured causes and gains can be proved.
- `depth`: a stretch target of 18 minutes, one order of magnitude past your bar, pushes toward incremental processing. The risk is missed updates or deletes, which the red-team check covers; under 3 hours is still the pass condition.
- `depth`: query plans, wait events, lineage analysis and bulk-load practice match each fix to its cause. Session settings use more memory and side-by-side builds use more disk, so both are checked first.
- `depth`: the judge compares old and new output row by row on one snapshot, then times 5 matched nights. The comparison needs a non-production copy or your approval to run on production.
- `depth`: the new path goes live only after the comparison passes, with the original kept for rollback. This protects analysts from fast but wrong tables.
- `depth`: 6 approval lines cover production profiling, a production comparison run, Airflow limits, server-wide settings, source-table indexes and the start time. Each could affect other work, so none proceeds without you.
- `range`: critical path method (project scheduling) shows which tasks actually determine the finish time.
- `range`: quick changeover (manufacturing) keeps old tables available during the rebuild, leaving a brief lock at the swap.
- `range`: priority scheduling (operations research) gets the most-needed tables out first without more capacity.
- `range`: fault injection (red teaming) exposes incremental errors that an ordinary night would hide.
- Skipped lenses: none; all three add something to this task.
- Owner actions: set a time or cost limit for the stretch work; list the tables analysts open first and when they start; confirm access, deployment permission and whether a non-production copy exists; decide on each of the 6 approval lines.
