```text
Our nightly pipeline that rebuilds the reporting tables takes about 4 hours, and analysts wait for it each morning. Get it under 3 hours.
Assumption: the real goal is that analysts find finished, correct tables when they start work, so ready time matters as well as duration.
Assumption: "takes about 4 hours" means wall-clock time from the start of the DAG run to the commit of the last reporting table, retries and waits included.

Start from raw run evidence, and freeze the baseline before changing anything: per-task start, end, queued time and tries from Airflow's metadata database, plus per-statement cost from the Postgres logs and pg_stat_statements if they are available. The 4-hour figure is a user report until this baseline confirms it.
Use the critical path method on the task graph to find the chain that sets the finish time. Split that chain into queueing, upstream waits, retries, lock waits and SQL execution. Work only on what shortens it, and recompute it after each change, because the bottleneck moves.
For the statements on that chain, use captured query plans to find row misestimates, sorts and hashes spilling to disk, repeated scans of the same source, and index maintenance during bulk loads. Fix them in the pipeline's own SQL, session settings, tables and task dependencies.
Borrow quick-changeover analysis (SMED) from manufacturing: separate the work that must happen inside the nightly window from work on closed periods that has not changed since the last run. Rebuild only what changed wherever the result provably equals a full rebuild.
Aim for under 18 minutes using incremental rebuilds, critical-path parallelism and plan repair. When one approach stalls, try the next. Stop at my budget or deadline, or, once the run is under 3 hours, at the 18-minute target or after 2 successive approaches with no measured gain. Under 3 hours remains the pass condition; report the stretch separately as met or missed.
Order the pipeline's own tasks so that the tables analysts open first finish first, if I supply that list. Report each table's ready time against the time analysts start work.
Red-team any incremental logic with fault injection: late-arriving rows, updates and deletes in closed periods, and a task killed midway and retried.

Requirements: the pipeline stays on our existing Airflow and Postgres setup. No new infrastructure spend. No changes to the report definitions.

With my approval only: run the old and new pipelines, the fault injection and EXPLAIN (ANALYZE, BUFFERS) on the live Postgres server, in a window I choose, if no separate copy exists.
With my approval only: change server-wide Postgres settings, naming each setting and its effect on other workloads.
With my approval only: change shared Airflow pools, queues or parallelism limits.
With my approval only: add indexes, triggers or change-tracking columns to source tables that others use.
With my approval only: change the pipeline's start time, or trigger it when upstream data is ready.
With my approval only: publish each table as soon as it is ready, if tables are currently released together.

First check: read access to the DAG code, the pipeline SQL, Airflow run history and Postgres logs or statistics, and how many nights of history are kept.
First check: whether pg_stat_statements and auto_explain are already enabled, and which settings the pipeline's own role can change.
First check: the Airflow and Postgres versions, and which pools, tables and servers other work shares.
First check: whether source tables reliably expose inserts, updates and deletes. Where they do not, keep the full rebuild for the tables that depend on them.
First check: whether an existing non-production copy with representative data and enough free capacity can run both versions of the pipeline.
First check: the time analysts start work and the tables they open first.
First check: permission and the normal release route for deploying changes to this pipeline.
When a check fails, continue only with supported, authorized work and leave the affected result unverified.

Judge: pass only if all of these hold: (1) duration, measured before and after as wall-clock time from DAG run start to last reporting-table commit with retries and waits included, is under 3 hours on each of 5 consecutive scheduled nights after release, on the same hardware and with nightly input row counts reported and no smaller than the lowest baseline night, where a night disrupted by a logged outage outside the pipeline is reported and replaced by the next night; (2) old and new pipelines run on one frozen input snapshot with the same run date produce identical schemas and identical rows in every reporting table, compared in both directions with duplicates counted, except that columns shown to differ between two runs of the old pipeline on that snapshot are listed and compared by a stated rule such as a rounding tolerance; (3) after each injected fault, the new pipeline's tables match a full rebuild by the old pipeline on the same final inputs under the same comparison; (4) a diff shows no change to report definitions, and an inventory shows no new paid infrastructure; report the 18-minute stretch as met or missed and table ready times against analysts' start time, and mark any criterion that could not be run as unverified, not passed.
```

**Ledger**

- `altitude`: the original outcome is a run under 3 hours; the improved one is correct tables ready when analysts start work, measured by ready time per table. Changing the start time or publishing tables early needs your approval, since either can affect other jobs or show analysts tables from different dates.
- `depth`: a baseline from raw Airflow and Postgres records replaces the "about 4 hours" estimate. It needs read access to both.
- `depth`: query-plan evidence directs fixes to the statements that set the finish time. Running statements to profile them on the live server is behind approval because it adds load.
- `depth`: the hard target is under 18 minutes, 10 times past your bar, with a stop rule. It may be missed without failing the task, but it adds engineering effort.
- `depth`: the judge compares old and new output row by row on the same inputs, so a faster run cannot pass with wrong numbers. It needs an existing copy of the data or an approved window on the live server.
- `range`: the critical path method, from project scheduling, avoids speeding up tasks that do not affect the finish time.
- `range`: quick-changeover analysis, from manufacturing, finds work that need not be repeated every night. The risk is missed changes in old data, so tables without reliable change tracking keep the full rebuild.
- `range`: fault injection, from reliability engineering, tests the main risk of incremental rebuilds: tables that are wrong without any error.
- **Skipped lenses:** none.
- **Owner actions:**
  - Set a time or effort limit for the 18-minute stretch.
  - Confirm how you measure the 4 hours.
  - Give the time analysts start and the tables they open first.
  - Grant read access to the run history, logs and code.
  - Say whether a non-production copy exists.
  - Decide each of the six approval lines.
