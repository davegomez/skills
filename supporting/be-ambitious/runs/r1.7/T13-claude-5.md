```text
Get our nightly pipeline that rebuilds the reporting tables, reported at about 4 hours, under 3 hours. Analysts wait for it each morning.
Assumption: the outcome that matters is that the reports analysts open first are complete and correct before they start work, not only that the total run is shorter.

Start from raw run evidence, not the 4-hour summary: per-task queued, start and end times from the Airflow metadata database and task logs, the pipeline's SQL, and Postgres statistics. Record the baseline before changing anything.
Use the critical path method on the Airflow task graph to find the chain that sets the finish time, and separate time spent running from time spent queued, blocked on locks, or waiting on a needless dependency. Speeding up a task off that chain does not move the finish time.
Use query plans and Postgres wait events to find the cause of each slow step on that chain, such as repeated scans, row-count misestimates, sorts spilling to disk, row-by-row writes, or indexes maintained during bulk loads.
Borrow from incremental build systems: work out which inputs changed since the last run and rebuild only the affected partitions or rows. Keep the full rebuild for any table whose incremental result is not proven equal to it.
Borrow from job-shop scheduling: within this pipeline, order the work so the tables analysts open first finish first. Publish tables that one report reads together in one transaction, so no report mixes 2 nights of data.
Aim for 18 minutes using incremental rebuilds, a shorter critical path, and set-based SQL. Treat it as solvable: when one approach stalls, try the next. Stop at the owner's time limit or, once the run is under 3 hours, at the target or after 2 successive approaches with no measured gain.
Report the baseline, the final time, what each change saved, the 18-minute target as met or missed, and the ready time of the tables analysts open first against their start time as met or missed.

Requirements: under 3 hours; runs on the existing Airflow and Postgres setup; no new infrastructure spend; no changes to the report definitions.

With my approval only: run EXPLAIN (ANALYZE, BUFFERS), which executes the statements, on the live Postgres server for the slowest pipeline queries.
With my approval only: run the before and after comparison builds on the live Postgres server, in a separate schema and an agreed quiet window.
With my approval only: change Airflow pools, parallelism limits or worker slots that other pipelines share.
With my approval only: change server-wide Postgres settings.
With my approval only: add indexes or change tracking to source tables that other work uses.
With my approval only: add a scheduled daytime run that prepares data for closed periods, so less work remains overnight.

First check: read access to the pipeline code, the Airmflow metadata database and logs, and Postgres statistics, and how much run history is kept.
First check: whether an authorized non-production copy exists, and whether its data size and hardware match production closely enough for timing.
First check: whether the source tables reliably show inserted, updated and deleted rows. If not, keep full rebuilds for the tables that depend on them.
First check: which output differences the owner's requirement allows, such as load timestamps, or floating-point sums that vary with parallel row order.
First check: which tables analysts open first, and when they start work.
When a check fails, continue only with supported, authorized work and name the affected result as unverified.

Judge: a timed before/after comparison and an exact table comparison, with the final code and settings frozen first; time the original and changed pipelines 3 times each, from the first task being queued to the last table being published, on an authorized production-size copy or, if approved, the live server, with the same source snapshot, the same prior-night tables, one normal night's source changes, and the same hardware, Postgres settings, worker slots, concurrent load and cache state, all recorded before the baseline; pass only if every changed run finishes in under 3 hours, every reporting table matches the original pipeline's output from the same snapshot in columns, types and rows including duplicates, with no differences in either direction except those a "First check:" line confirmed as allowed, the report definitions are unchanged, no infrastructure spend was added, and, for each table rebuilt incrementally, the result still equals a full rebuild after late-arriving, updated and deleted source rows are injected on an authorized non-production copy; any part that cannot be run stays unverified.
```

**Ledger**

- `altitude`: from "the pipeline finishes in under 3 hours" to "the reports analysts open first are ready and correct when they start work". This is marked as an assumption and reported separately, so it can't fail the task.
- `depth`: starts from per-task timings, query plans and wait events, so effort goes to the measured causes of the delay. Live profiling adds load, so it needs your approval.
- `depth`: sets an 18-minute stretch target, one tenth of your 3-hour bar, with a stop rule. Your bar still decides pass or fail. The risk is extra engineering effort.
- `depth`: adds a matched timing test and an exact table comparison, which catch a pipeline that got faster by changing the numbers. Comparison builds need a production-size copy or approved live capacity.
- `range`: the critical path method, from project management, shows which tasks actually set the finish time.
- `range`: incremental builds, from software build systems, skip work on unchanged data. The main risk is missing late or deleted rows, so unproven tables keep the full rebuild.
- `range`: job-shop scheduling gets the most-needed tables out first, and publishing related tables together avoids reports that mix 2 nights.
- `range`: a red-team test injects late, updated and deleted rows to try to break the incremental logic, only on a non-production copy.
- Skipped lenses: none; all 3 add something the task did not ask for.
- Owner actions: set a time limit for the work; approve or decline each of the 6 approval lines; confirm access and run history, a non-production copy, and whether source changes are tracked; say which output differences are allowed; name the tables analysts open first and when they start.
