```text
Get our nightly pipeline that rebuilds the reporting tables under 3 hours. It takes about 4 hours now, and analysts wait for it each morning. It runs on our existing Airflow and Postgres setup.
Assumption: the larger goal is that analysts find complete, correct reports when they start work and stop waiting for the pipeline.

Find where the time goes, from raw records:
- Use the critical path method on Airflow task-instance records (queued, start, end, retries) to find the chain of tasks that sets the finish time. Separate running time from queueing, retries, and upstream waits. Speeding up a task off that chain gains nothing.
- For the tasks on that chain, use pg_stat_statements, pg_stat_activity wait events, Postgres logs, and plain EXPLAIN to tell apart slow plans, lock waits, disk and WAL volume, and index maintenance.
- Test the belief that every table needs a full rebuild each night: measure what share of source rows and output rows actually changes between runs.

Cut the time:
- Borrow from build systems: rebuild only the tables or partitions whose inputs changed, and skip the rest. Cover updates, deletes, and late-arriving rows as well as new rows.
- Borrow from factory changeovers (SMED): move work off the critical path, such as building and indexing a new table beside the old one, then swapping it in.
- Remove false dependencies between tasks, and run independent tasks in parallel within the current pool limits.
- Tune the pipeline's own queries, session settings, staging tables, and reporting tables.
- Order the work so the tables analysts open first finish first. Tables used together in a report must still publish together.
- Put a change into the nightly run only after it passes the equality check in the judge, and keep a tested way back to the current version.

Aim for 18 minutes from run start to the last reporting table's commit, using change-only rebuilds along the critical path. Treat this as solvable: when one approach stalls, try the next. Once runs are under 3 hours, stop at 18 minutes or after 2 successive approaches with no measured gain. Stop at any budget or deadline I give you.

Report: the baseline and new critical paths, the time each change saved, and the 18-minute target as met or missed. Report separately what time the first-opened tables are ready compared with when analysts start. Fit run time against input volume and estimate when growth would push the run past 3 hours again.

Requirements:
- Under 3 hours.
- Use the existing Airflow and Postgres setup.
- No new infrastructure spend.
- No changes to the report definitions.

With my approval only: run EXPLAIN (ANALYZE, BUFFERS) on the live server, which executes the statements it profiles.
With my approval only: build the original and changed versions side by side in a scratch schema on the live server for the equality check.
With my approval only: run the judge's fault cases in a scratch schema on the live server.
With my approval only: add indexes to source tables that other work also uses.
With my approval only: change the slot count of a shared Airflow pool.
With my approval only: change server-wide Postgres settings.
With my approval only: start the pipeline as soon as its upstream data lands, in place of its current schedule.
With my approval only: add a recurring full rebuild that checks the change-only tables for drift.

First check: Airflow run history is kept, and how far back. If not, record baseline nights before changing anything.
First check: which Postgres statistics and logs are enabled and readable. Use only those available.
First check: where the report definitions live, and whether the build SQL is part of them. If it is, leave that SQL as written and use scheduling, indexing, session settings, and table swaps.
First check: a non-production copy with production-like data exists and you are authorized to use it. If not, the profiling, equality, and fault checks need their approval lines above, or their results stay unverified.
First check: source tables carry a reliable signal for inserts, updates, and deletes. Where one does not, keep the full rebuild for the tables that depend on it.
First check: which pools, tables, schedules, and replicas are shared with other work.
First check: records exist of which tables analysts open first and when they start. If not, ask me for both.
First check: you have permission to deploy pipeline changes through our normal release process. If not, hand over the tested changes, and the nightly result stays unverified.
When a check fails, continue only with supported, authorized work and name what stays unverified.

Judge: pass only if all 5 hold: (1) runtime: measured from run start to the last reporting table's commit, with retries included and upstream waits counted the same way before and after, each of the first 5 scheduled nights after release that qualify finishes in under 3 hours, reported beside the median of at least 5 baseline nights, where a night qualifies if its total source rows and its changed source rows are each at least 90% of the baseline median and it ran on the same server with the same other scheduled jobs; (2) equality: from one frozen source snapshot and one pinned run date, on the authorized copy or the approved scratch schema, every reporting table built the new way matches the original full rebuild in columns, types, and rows with duplicates counted, permitting only load timestamps, generated surrogate IDs that no report shows, and floating-point differences within 1e-9 relative, none of which alters a report's meaning; (3) faults: in the same place, after each of an update to an old row, a hard delete, a late-arriving row, and a task killed mid-swap then retried, the new build still matches the original full rebuild under the rules in (2); (4) the report definitions show an empty diff; (5) no infrastructure was added or resized.
```

**Ledger**

- `altitude`: from "the run takes under 3 hours" to "the tables analysts open first are ready when they start". The benefit is less waiting, not just a shorter job. It needs usage records or your answer. Starting on data arrival changes a schedule, so it is behind approval.
- `depth`: critical-path analysis of raw Airflow and Postgres records aims the work at the tasks that set the finish time. It is read-only. Profiling that executes statements on the live server is behind approval because it adds load.
- `depth`: a test of whether a full nightly rebuild is needed at all. This could open the largest savings. The risk is missed updates or deletes, which the equality and fault checks cover.
- `depth`: an 18-minute stretch target, 10 times past your bar, with a stop rule. It never decides pass or fail. The cost is extra engineering effort after the 3-hour bar is met.
- `depth`: a judge that checks speed on comparable nights and proves the tables still match. It needs a non-production copy or approved scratch builds, which use live server capacity and disk.
- `range`: build systems contribute change-only rebuilds, and factory changeovers contribute build-beside-and-swap. Swapping temporarily needs disk space for a second copy of a table.
- `range`: capacity planning contributes a forecast of when data growth would push the run past 3 hours again.
- `range`: red-team fault cases expose silent data errors that a faster pipeline could introduce. Running them on the live server is behind approval.
- `depth`: optional shared changes (source-table indexes, a shared pool, server-wide settings) and a recurring drift check, each behind its own approval because it can affect other work or add nightly load.
- Skipped: none.
- Owner actions: set a time limit for the work; decide each approval line; confirm access to run history, Postgres statistics, and a non-production copy; say where the report definitions live and whether the build SQL counts as part of them; say when analysts start and which reports they open first; confirm permission to deploy.
