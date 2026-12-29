```text
Our nightly pipeline that rebuilds the reporting tables takes about 4 hours, and analysts wait for it each morning. Get it under 3 hours. It runs on our existing Airflow and Postgres setup. No new infrastructure spend and no changes to the report definitions.

Assumption: the real goal is that analysts find correct reporting tables ready when they start work, so the finish time of the tables they open first matters as well as the total duration.

Measure one metric throughout: wall-clock time from the start of the scheduled run to publication of the last reporting table, including queueing and waiting. Under 3 hours is the pass condition. Aim for under 18 minutes using incremental rebuilds plus a shorter critical path. Treat that target as solvable: when one approach stalls, try the next one below before reporting a miss. Report the 18-minute target separately, as met or missed.

1. Find where the time goes, from raw evidence.
   - Test the belief that slow queries are the cause. From Airflow task-level run history, if it is kept, split each task into queued, waiting, and running time across typical and heavy nights.
   - Apply the critical path method from project scheduling: find the dependency chain that sets the finish time, and each other task's slack. Rank fixes by minutes removed from that chain, and recompute it after each fix, because the bottleneck moves.
   - For the slowest tasks on the chain, read the actual plans with EXPLAIN (ANALYZE, BUFFERS), plus wait events and locks. Look for bad row estimates, sorts spilling to disk, repeated scans of the same source, row-by-row writes, and lock waits. EXPLAIN ANALYZE executes the statement, so run it on a non-production copy.

2. Remove the time, largest measured saving first.
   - Remove dependencies that no data flow requires, and run independent tasks concurrently within the pool slots the pipeline already has.
   - Rebuild only the partitions or keys whose inputs changed. Use this only where changes, late arrivals, and deletes can be detected reliably; keep a full rebuild elsewhere.
   - Compute shared intermediate results once, and run ANALYZE on them before the next step reads them.
   - Replace row-by-row work with set-based statements. Load build tables first and create their indexes afterwards.
   - Tune work_mem, maintenance_work_mem, and parallelism only on the pipeline's own sessions, within the memory the server has free at that hour.
   - Publish each table atomically, preserving its grants, dependent views, and constraints.
   - Change how a table is computed, never what it contains or means.
   - Where dependencies allow, finish the tables analysts open first before the others.

3. Prove the results are the same.
   - Borrow reconciliation from accounting: run the original and new pipelines on the same frozen input, then compare every reporting table row by row in both directions, counting duplicates.
   - Run the original twice on that input first, to learn which columns it does not reproduce itself, such as load timestamps.
   - Red-team the new pipeline on the copy: inject late-arriving, backdated, updated, and deleted source rows, kill a run midway and retry it, and run two nights back to back. After each case, compare with a full rebuild by the original code.
   - Keep the original pipeline runnable, and write down the rollback steps before switching over.

Deliver the updated pipeline, a before-and-after time breakdown of the critical path, the minutes saved by each change, the comparison results, the rollback steps, and the 18-minute result.

With my approval only: run the comparison and timing tests in a separate schema on the live Postgres server, off-hours, if no suitable non-production copy exists.
With my approval only: add a specific index to a source table that other work uses, stating its expected saving and its write and disk cost.
With my approval only: raise a named shared Airflow pool or concurrency limit, stating which other DAGs it affects.
With my approval only: change a named server-wide Postgres setting, stating the other workloads it affects and whether it needs a restart.
With my approval only: move the pipeline's scheduled start earlier, after confirming that its source data is complete by then.
With my approval only: add a weekly full rebuild that checks the incremental tables for drift.

First check: you have access to the pipeline code, the report definitions, Airflow run history, and Postgres plans and statistics. If run history is missing, record baseline timings from the next scheduled runs before changing anything.
First check: an existing non-production Postgres copy has comparable data and enough free disk for two sets of reporting tables. If not, request the live-server approval above and leave equivalence unverified until the comparison runs.
First check: which reporting tables and Postgres resources other jobs use, and how much memory, I/O, and disk is free during the nightly window.
First check: ask me when analysts start work and which tables they open first. Without an answer, optimize total duration only and leave the readiness goal unverified.
For any failed check, continue only with supported, authorized work and name what stays unverified.

Judge: compare original and new output on the same frozen input, and read the durations of 5 consecutive scheduled production runs from Airflow. Pass only if every reporting table has the same rows and duplicate counts in both directions; every column matches exactly, except floating-point values within a relative difference of 1e-9 and columns the original does not reproduce on identical input, which are listed with their cause and checked against the report definition; every red-team case matches the original's full rebuild under the same rules; the report definitions are unchanged; no new infrastructure spend was added; and all 5 runs finish in under 3 hours on the stated metric, where a run disrupted by an outage outside the pipeline is reported and replaced by the next scheduled run.
```

**Ledger**

- `altitude`: the original outcome is a pipeline that runs in under 3 hours; the improved one is correct tables ready when analysts start, with the most-used tables first. It needs their start time and table priorities from you. Reordering stays inside the pipeline, and an earlier start is behind approval.
- `depth`: diagnosis starts from task history and actual query plans, so effort goes to measured causes. It needs read access to both systems.
- `depth`: the stretch target is under 18 minutes, 10 times past your bar, mainly through incremental rebuilds. Your 3-hour bar still decides success. The main risk is missed late or deleted rows, which the red-team cases test.
- `depth`: the judge pairs full-table comparison with 5 production runs, so a faster pipeline with wrong numbers fails. It needs temporary disk space and 5 nights of runs.
- `range`: the critical path method, from project scheduling, shows which tasks affect the finish time and which can be left alone.
- `range`: reconciliation, from accounting, exposes missing, extra, or altered rows that row counts would hide.
- `range`: red-team fault injection exposes failures on late data, deletes, and retries before analysts see them. It runs on a copy unless you approve the live server.
- Approval lines: the 6 gated items cover live-server testing, source-table indexes, shared Airflow limits, server-wide Postgres settings, the schedule, and a weekly drift check. Each could affect other work or add recurring load.
- Skipped lenses: none; all three fit.
- Owner actions: confirm access to the code, definitions, run history, and Postgres statistics; say whether a non-production copy exists; give the analysts' start time and first-opened tables; decide on the 6 approval lines.
