```text
Our nightly pipeline that rebuilds the reporting tables takes about 4 hours, and analysts wait for it each morning. Get it under 3 hours. It runs on our existing Airflow and Postgres setup.

Assumption: the goal behind the 3 hours is that analysts find finished, correct reports when they start work, so the time each report becomes ready matters as well as the total.
Assumption: the pipeline must stay correct after retries and late-arriving data, so speed gained by risking wrong numbers does not count.

Before changing anything, record the baseline from raw run records: elapsed time from the start of the run to the end of its last task, the ready time of each report, and the source and changed row counts for each night.

Find where the time goes:
- Critical path method (project scheduling), on task start, end, and queue times in the Airflow metadata database. It shows which chain of tasks sets the total, and which slow tasks would save nothing if fixed.
- Theory of constraints (manufacturing), using Postgres wait events and lock data. It shows whether the chain is limited by CPU, disk, locks, or waiting for a slot. Recompute the critical path after each gain, because the constraint moves.
- Query plans from EXPLAIN, and pg_stat_statements if it is enabled. They show bad row estimates, repeated scans, sorts spilling to disk, and row-by-row work.

Aim for 18 minutes using incremental rebuilds: recompute only the rows or partitions whose source data changed, then swap the results in. When one approach stalls, try the next:
- set-based rewrites of row-by-row steps
- computing shared intermediate results once
- removing task dependencies that no data flow requires, within the pipeline's current slots
- loading before indexing on the pipeline's own tables
- memory and parallelism settings on the pipeline's own sessions
Order the work so the reports analysts open first finish first.

Stop at my deadline if I give one. Otherwise, once the pipeline is under 3 hours, stop at 18 minutes or after 2 successive approaches with no measured gain. Under 3 hours is the pass condition. Report the 18-minute target separately, met or missed.

Release a change to the nightly run only after its output matches the current pipeline's, and keep the current version ready to restore. If I decline the trial copy below, prepare the changes for my review without releasing them.

Requirements: stay on the existing Airflow and Postgres setup. No new infrastructure spend. No changes to the report definitions.

With my approval only: build a trial copy of the source and reporting tables from one frozen snapshot, on existing hardware and outside the nightly and analyst hours, to run old and new versions, EXPLAIN (ANALYZE, BUFFERS), and failure tests.
With my approval only: add indexes or change-tracking columns to source tables that other work uses.
With my approval only: change server-wide Postgres settings.
With my approval only: change shared Airflow pool sizes or task priorities.
With my approval only: publish each report group as soon as it is complete, if reports are now held until the whole run ends.
With my approval only: start the pipeline earlier, if its source data is ready earlier and the data cutoff stays the same.

First check: read access to the Airflow metadata database and to the pipeline code, and how many nights of run history are kept. If history or row counts are missing, record baseline nights before releasing a change.
First check: whether pg_stat_statements is enabled and which statistics views this role can read.
First check: whether source tables reliably show inserted, updated, and deleted rows. Where they do not, keep the full rebuild for the tables that depend on them.
First check: which views, grants, and foreign keys depend on the reporting tables, because swapping a table can break them.
First check: free disk space for table swaps and the trial copy.
First check: which reports analysts open first, and when they start work.
Name anything missing and continue only with supported, authorized work.

Judge: pass only if all 4 criteria are met: (1) time: compare at least 5 completed nightly runs after release with baseline runs on the same weekdays, using elapsed time from run start to last task end, where each pair has source and changed row counts within 10% of each other, the same hardware, the same server-wide settings apart from changes I approved, and no unusual competing load, and every run after release is under 3 hours; (2) output: on the frozen snapshot, every report table from the new pipeline equals the current pipeline's, with equal row counts and an empty EXCEPT ALL in both directions, except that floating-point values may differ by a relative 1e-9 and columns that differ between 2 runs of the current pipeline, such as load timestamps, are listed and compared on type and null count; (3) red team: on the trial copy, after late, updated, and deleted source rows, and after a task is killed mid-run and retried, the new pipeline's tables equal a full rebuild by the current pipeline under the same comparison rules; (4) readiness: the reports analysts open first are ready no later than on the matched baseline nights, with the minutes gained reported; any criterion that cannot be run is reported as unverified, not passed.
```

**Ledger**

- `altitude`: the original outcome is a run under 3 hours. The improved one is correct reports ready when analysts start work, with the most-needed reports first. Early publishing and an earlier start stay behind approval. Early publishing carries a risk: analysts could briefly see new and old tables side by side.
- `depth`: the work starts from raw run records, wait events, and query plans, so effort goes to the tasks that set the total time.
- `depth`: the hard target is 18 minutes, one tenth of your 3-hour bar, mainly through incremental rebuilds. It may prove unreachable, and your bar remains the pass condition. Incremental logic adds code to maintain and can miss late or deleted rows.
- `depth`: the judge compares matched nights and checks the output row by row. This needs a trial copy, which uses disk space and adds load to existing hardware.
- `depth`: changes to source tables, server-wide settings, and shared pools are allowed only with your approval, because they can affect other work.
- `range`: the critical path method from project scheduling and the theory of constraints from manufacturing show which fixes shorten the run and when the bottleneck moves.
- `range`: red-team tests with late data and killed tasks look for wrong numbers that a normal night would not reveal.
- Skipped lenses: none.
- Owner actions:
  - Decide on the trial copy first. Without it, changes are prepared but not released, and nothing can pass the judge.
  - Approve or decline the other 5 approval lines.
  - Set a deadline or effort limit, since the task gives none.
  - Say which reports analysts open first and when they start.
  - Confirm access to the pipeline code, the Airflow metadata database, and the Postgres statistics.
