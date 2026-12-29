```text
Our nightly pipeline that rebuilds the reporting tables takes about 4 hours, and analysts wait for it each morning. Get it under 3 hours. It runs on our existing Airflow and Postgres setup.

Assumption: the goal behind the runtime is that analysts find correct, complete tables ready when they start work, so also report when each reporting table becomes ready, before and after.

Runtime means wall-clock time from the start of the nightly run to the end of its last task. Reordering work or starting earlier does not count as a runtime gain.

Start from the raw run records, not the 4-hour figure. Record a baseline before changing anything: runtime, each table's ready time, and source row counts per night.

Methods:
- Critical path analysis on Airflow's task-instance history: shows which chain of tasks sets the finish time, and separates running time from queueing and sensor waits. Recompute it after each change, because the path moves.
- Wait-event sampling from pg_stat_activity, plus pg_stat_statements if it is enabled and plain EXPLAIN: shows whether the slow steps on that path are limited by CPU, I/O, locks, WAL, or poor plans.
- Incremental rebuilds, as build systems do them: recompute only the table partitions or keys whose inputs changed. Use this only where changed, late, and deleted source rows can be reliably detected; otherwise keep the full rebuild for that table.
- Changeover reduction (SMED, from manufacturing): separate the work analysts are waiting for from work they are not, such as housekeeping. Within the pipeline's own run, build the tables they need first.

Aim for a runtime of 18 minutes using these methods. Treat it as solvable: when one approach stalls, try the next. Under 3 hours remains the pass condition. Once that is met, stop at 18 minutes or after 2 successive approaches with no measured gain. Stop at my budget or deadline in any case. Report the 18-minute target separately, met or missed.

Requirements:
- Runtime under 3 hours.
- Existing Airflow and Postgres setup only.
- No new infrastructure spend.
- No changes to the report definitions. Every reporting table keeps its columns, types, grain, and contents.
- Put a step with changed SQL or load logic live only after its output matches the original's on the same source snapshot.

With my approval only: run EXPLAIN (ANALYZE, BUFFERS) on the slow statements on the live database, which executes them and adds load.
With my approval only: replay the original and changed pipelines on one source snapshot in a scratch schema on the live server, outside working hours, using existing disk space.
With my approval only: change Airflow pool sizes or concurrency limits that other DAGs share.
With my approval only: change server-wide Postgres settings.
With my approval only: add indexes to source tables that other work reads or writes.
With my approval only: move the pipeline's start time or shift part of its work to another time of day.

First check: Airflow run history is kept, how many nights it covers, and whether you can read it.
First check: you have access to the DAG code, the build SQL, and Postgres statistics views, and whether pg_stat_statements is enabled.
First check: a non-production copy with comparable data and hardware exists for replays. If not, replays need the approval above; without either, prepare changed SQL or load logic but do not put it live, and leave its equivalence and speed unverified.
First check: the source tables carry a reliable signal for changed, late, and deleted rows. Without one, do not use incremental rebuilds on the tables they feed.
First check: the time analysts start work and the tables they open first. Without these, report ready times but leave "ready when they start" unverified.

Judge: replay the original and changed pipelines on the same source snapshot (same row counts, hardware, Postgres and Airflow settings except approved changes, competing load, and starting cache state), then time 5 consecutive scheduled nights of the changed pipeline, reporting source row counts beside the baseline nights; pass only if (1) runtime, measured from run start to last task end, is under 3 hours in the replay and on all 5 nights, replacing and reporting any night disrupted by a failure outside the pipeline; (2) every reporting table matches the original's in both directions with duplicates counted (EXCEPT ALL returns zero rows each way), except columns that also differ between two runs of the original on that snapshot, such as load timestamps, which are listed and checked against a stated rule; and (3) the tables still match a full rebuild after red-team replays that inject late, corrected, and deleted source rows and a mid-run failure followed by a retry; report separately the 18-minute target and whether each table was ready by the analysts' start time, met or missed.
```

**Ledger**

- `altitude`: the outcome moves from "the pipeline runs under 3 hours" to "analysts find correct tables ready when they start". It adds per-table ready times and builds the tables they need first. It needs the analysts' start time and table list from you.
- `depth`: a baseline from raw Airflow history and Postgres wait events directs the work to the tasks that set the finish time. It needs read access; `EXPLAIN ANALYZE` adds live load, so it is behind approval.
- `depth`: the hard target is 18 minutes, 10 times past your bar, with a stopping rule. It may take more engineering time, but missing it does not fail the task.
- `depth`: the judge compares old and new tables row by row on one snapshot, which enforces "no changes to the report definitions". The replays need a non-production copy or your approval, plus spare disk space.
- `depth`: shared pools, server-wide settings, source-table indexes, and schedule changes are possible further gains. Each can affect other work, so each has its own approval line.
- `range`: build systems contribute incremental rebuilds, which skip unchanged data. The risk is missing late or deleted rows, so they depend on a reliable change signal.
- `range`: manufacturing contributes changeover reduction, which shows what analysts are not actually waiting for. Reordering does not count toward the runtime.
- `range`: red-team replays test the failures most likely to corrupt a faster pipeline without anyone noticing: late data, deletions, and retries.
- Skipped: none.
- Owner actions:
  - Set a time or cost limit for the work.
  - Decide on the six approval lines; the scratch-schema replay matters most if you have no non-production copy.
  - Confirm that rewriting the build SQL is allowed when the output is identical.
  - Provide the analysts' start time and the tables they open first.
  - Arrange access to Airflow history, DAG code, build SQL, and Postgres statistics.
