```text
Our nightly pipeline that rebuilds the reporting tables takes about 4 hours, and analysts wait for it each morning. Get it under 3 hours. It runs on our existing Airflow and Postgres setup.

Assumption: the underlying need is that analysts find complete tables when they start work, so also report each table's ready time against that start time.

Measure run time as wall-clock time from the start of the nightly DAG run to the commit of the last reporting table. Record the baseline before changing anything.

Methods:
- Critical path method, from project scheduling: use Airflow's raw task-instance records (queued, start and end times, retries) to find the chain of tasks and waits that sets the finish time. Separate running time from queueing, sensor waits, retries and lock waits. Work on that chain first and recompute it after each change, since shortening tasks off the chain saves nothing.
- Query-plan analysis: run EXPLAIN (ANALYZE, BUFFERS, SETTINGS) on a non-production copy for the slowest statements on the chain. Look for row misestimates, sorts and hashes spilling to disk, repeated scans of the same source, and per-row index maintenance. Use pg_stat_statements history if it is already enabled.
- Incremental computation, from build systems: rebuild only the partitions or keys whose inputs changed, and skip downstream work when an intermediate result is identical. Challenge the belief that every table needs a full rebuild each night by measuring how much of each table actually changes between runs.
- Set-based rebuild and swap on the pipeline's own tables: shared intermediate tables computed once, bulk loads with indexes built afterwards, session-level memory and parallelism settings on the pipeline's own connections, and independent tasks run concurrently within the existing pool limits.

Aim for 18 minutes using incremental computation along the critical path. When one approach stalls, try the next. Stop at my budget or deadline, or, once the run is under 3 hours, at the target or after 2 successive approaches with no measured gain. Report the target separately as met or missed.

Requirements:
- The nightly rebuild finishes in under 3 hours.
- Use the existing Airflow and Postgres setup.
- No new infrastructure spend.
- No changes to the report definitions.

With my approval only: run EXPLAIN ANALYZE on the production server if no non-production copy can support it.
With my approval only: run the old-versus-new comparison builds in a separate schema on the production server if no non-production copy can support them.
With my approval only: add indexes to source tables that other work also uses.
With my approval only: add change tracking to source tables that lack a reliable marker for changed and deleted rows.
With my approval only: change server-wide Postgres settings.
With my approval only: change the size of shared Airflow pools.
With my approval only: move the pipeline's scheduled start time.
With my approval only: add a weekly full rebuild that is compared with the incremental tables to catch drift.

First check: the DAG code, the table-building SQL and the Airflow task-instance history are readable, and how many nights of history are kept.
First check: a non-production copy exists with production-like data volume and settings, and you are authorized to use it.
First check: source tables carry a reliable marker for inserted, updated and deleted rows. Use incremental rebuilds only for tables where changes can be detected completely.
First check: which tables, pools and connections belong only to this pipeline, and which are shared.
First check: the time analysts start work and the tables they open first.
If a check fails, name what is missing, continue only with supported, authorized work, and leave the affected result unverified.

Judge: (1) run time, using the metric above, is recorded for 5 scheduled production nights before release and the first 5 matched scheduled nights after it, where matched means the same server, worker slots and settings apart from changes I approved, source row counts within 10% of the baseline median, and average active sessions from outside the pipeline within 20% of the baseline median over the same clock window, and all 5 later runs finish in under 3 hours; (2) on one frozen source snapshot, the old and new code produce the same rows in every reporting table, compared in both directions with duplicates counted, permitting differences only in run timestamps, sequence-generated keys whose relationships still match, and floating-point aggregates within a relative 1e-9 caused by summation order, none of which changes a report definition; (3) on a non-production copy, or in the approved comparison schema, the new code still matches a full rebuild by the old code after a red-team set of late-arriving rows, backdated updates, deletions, and a run killed midway and restarted; pass only if all three hold, anything not run is reported as unverified, and the 18-minute target and the ready time against analysts' start are reported separately as met or missed without affecting the pass.
```

**Ledger**

- `altitude`: from "under 3 hours" to tables that are ready when analysts start work, measured per table. This needs the analysts' start time. Moving the schedule stays behind approval.
- `depth`: starts from raw task-instance records and measured query plans, so effort goes to what sets the finish time. Statements are profiled on a non-production copy unless you approve production.
- `depth`: sets an 18-minute target, one tenth of your 3-hour bar, with a stopping rule. It is a stretch and never decides pass or fail. The main cost is engineering effort and more complex pipeline code.
- `depth`: adds a judge with matched before-and-after nights and a full row comparison, so a faster run cannot hide changed numbers. It takes 5 baseline nights and 5 matched nights after release.
- `range`: the critical path method, from project scheduling, shows which tasks and waits actually delay the finish.
- `range`: incremental computation, from build systems, avoids recomputing unchanged data. Its risk is missed changes, so it is limited to tables where changes can be fully detected.
- `range`: red-team data cases test where incremental rebuilds usually fail: late rows, backdated edits, deletions and interrupted runs.
- Approval-only options: production profiling and comparison builds add load. Source indexes and change tracking add write overhead and storage. Server settings, pool sizes and the start time can affect other jobs. The weekly rebuild adds a recurring job.
- Skipped: none, all three lenses fit.
- Owner actions: set a time or effort limit for the work; confirm access to the DAG code, SQL, run history and a non-production copy; give the analysts' start time and the tables they need first; say which tables and pools are shared; decide on each approval line.
