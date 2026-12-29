```text
Our nightly pipeline that rebuilds the reporting tables takes about 4 hours, and analysts wait for it each morning. Get it under 3 hours.
Assumption: the goal behind the runtime is that analysts find complete, correct tables when they start work. Report each night's ready time against their start time, met or missed.

Find what sets the finish time. Take per-task queue, start, end, and retry times from Airflow's run records and apply the critical path method. It shows which chain of tasks decides when the run ends, how much of that chain is waiting rather than working, and which tasks could be sped up with no effect on the finish. Rank fixes by the minutes they take off the finish, and recompute the path after each one, because the bottleneck moves.

For the tasks on that path, work from Postgres's own evidence: query plans with EXPLAIN (ANALYZE, BUFFERS) on a non-production copy, pg_stat_statements if it is already enabled, and wait events from pg_stat_activity. These separate bad row estimates, sorts spilling to disk, repeated scans, and lock waits, which need different fixes.

Aim for under 18 minutes using incremental rebuilds, the method build systems use: rebuild only the tables or partitions whose source rows or build logic changed since the last good run. Treat this target as solvable. When one approach stalls, try the next: removing task dependencies that no data flow requires, computing shared intermediate results once, bulk loading with indexes built afterward, and session-level memory and parallelism settings on the pipeline's own connections. Stay within the pipeline's current pool slots, connection limit, and the server's free memory. Stop at my time budget if I give one. Otherwise, once runs are under 3 hours, stop at the 18-minute target or after 2 successive approaches with no measured gain.

Order the work so the tables analysts open first finish first, if query logs show which those are. Publish all the tables behind one report together, so no report mixes last night's data with tonight's.

Keep the original pipeline runnable for comparison. Release the changed pipeline to the nightly run only after the equality and break tests in the Judge line pass.

Requirements:
- Under 3 hours for the nightly rebuild of the reporting tables.
- Runs on our existing Airflow and Postgres setup.
- No new infrastructure spend. This includes usage-billed storage, I/O, and compute, so temporary and side-by-side tables must fit in capacity we already pay for.
- No changes to the report definitions.

With my approval only: run EXPLAIN ANALYZE on the live server, which executes the statements it profiles.
With my approval only: build the comparison tables on the live server, in a separate schema.
With my approval only: run the break tests on the live server, in a separate schema.
With my approval only: add indexes to source tables that other jobs also use.
With my approval only: raise the slot count of an Airflow pool that other pipelines share.
With my approval only: raise max_wal_size server-wide, if the Postgres logs show the rebuild's writes forcing frequent checkpoints.
With my approval only: after the timed runs pass, start each branch of the pipeline when its source data lands instead of at one fixed nightly time.
With my approval only: add a weekly full rebuild that compares itself with the incremental tables and reports drift.

First check: Airflow run history is readable and covers at least 5 nights with input row counts. If it does not, record 5 baseline nights before changing anything. Treat "about 4 hours" as reported until then.
First check: an authorized non-production copy exists with production-like data volume. If it does not, the profiling, equality, and break tests each need their approval line above, or their results stay unverified and the changed pipeline is not released.
First check: where the report definitions live, and whether the SQL that builds the tables counts as part of them. If it does, leave that SQL as written and work only on scheduling, loading, indexing, and settings.
First check: for each source table, whether inserted, updated, and deleted rows can all be detected. Where they cannot, keep the full rebuild for the tables that depend on it.
First check: free disk space, and which storage, I/O, or compute is billed by use.
First check: the time analysts start work, and whether query logs show which tables they open first. If either is unknown, leave the matching ready-time or ordering result unverified.

Judge: Pass only if all 5 hold. (1) Time: 5 scheduled nightly runs of the changed pipeline each take under 3 hours from first task start to commit of the last reporting table, each paired with a baseline night measured the same way on the same weekday, the same hardware, the same other scheduled jobs, the same server settings except approved changes, and input row counts within 10% (rows changed since the previous run also within 10% where incremental rebuilds are used); a night that breaks a matching condition or has an upstream outage is reported and replaced by the next matching night. (2) Equality: after the changed pipeline has processed 5 consecutive nights of input, every reporting table matches the original pipeline's full rebuild from the same source snapshot and logical date, compared row by row in both directions with duplicates counted; the only permitted differences are physical row order, load timestamps and run IDs that no report reads, floating-point values within a relative 1e-9 because summation order varies, and values the original itself produces differently when run twice on that snapshot, each listed by column, and none of these alters what a report definition specifies. (3) Break tests: the tables still match a full rebuild under the same rules after a run killed midway and retried, a backfill of a past date, and late, updated, and deleted source rows. (4) A diff of the report definitions is empty. (5) Provisioned capacity is unchanged and no usage-billed charge rises because of this work. Report separately, not as pass or fail: the 18-minute target, met or missed, with the best time reached, and analyst ready time, met or missed, per night.
```

**Ledger**

- `altitude`: the original outcome is a run under 3 hours; the improved one is complete, correct tables ready when analysts start work, tracked nightly. It needs their start time and, for ordering, query logs.
- `altitude`: starting branches when source data lands could make tables ready earlier without more speed. It changes a schedule others may rely on, so it is behind approval.
- `depth`: Airflow run records and Postgres plans replace the "about 4 hours" summary, so fixes go where the time is spent. This needs read access to both.
- `depth`: the hard target is under 18 minutes, 10 times past your bar, through incremental rebuilds. The risk is missed source changes, which the equality and break tests check.
- `depth`: the judge compares matched nights and whole tables, so a quiet night or a subtly wrong table cannot pass as a speedup. It takes at least 5 nightly runs after release, and disk space for side-by-side tables.
- `depth`: live-server tests, shared indexes, pool slots, and `max_wal_size` can help but may slow other work, so each has its own approval line.
- `range`: the critical path method, from project scheduling, shows which tasks set the finish time and which fixes would save nothing.
- `range`: change-based rebuilding, from software build systems, avoids recomputing data that did not change.
- `range`: red-team break tests expose retry, backfill, and late-data errors before analysts see them. The optional weekly drift check is a new recurring job, so it is behind approval.
- Skipped: none; all three lenses fit.
- Owner actions: set a time limit for the search; say whether the table-building SQL counts as a report definition, since that decides how much can be rewritten; give the analysts' start time; confirm access to Airflow history, Postgres statistics, and a non-production copy; decide each approval line.
