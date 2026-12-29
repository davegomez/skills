```text
Our nightly pipeline that rebuilds the reporting tables takes about 4 hours, and analysts wait for it each morning. Get it under 3 hours.
Assumption: the purpose is that analysts find complete, correct tables when they start work every morning.

Start from the raw timing evidence, not the 4-hour figure. Before changing anything, record a baseline from Airflow task-instance history and task logs (queued, start, and end times, retries) and from Postgres evidence (pg_stat_statements, wait events in pg_stat_activity, plain EXPLAIN plans). Use whichever of these the "First check:" lines confirm.
Use the critical path method on the Airflow task graph to find the chain of tasks that sets the finish time. Separate time spent waiting (slots, locks, retries, upstream data) from time spent working. Speeding up a task off that chain does not shorten the run.
On a non-production copy, use EXPLAIN (ANALYZE, BUFFERS) on the slowest statements on that chain to show row misestimates, disk spills, repeated scans, and slow writes.
Test the belief that every table needs a full rebuild each night. Measure how much of each table changes between runs. Where little changes, process only the changed rows or partitions, provided that updates, deletes, and late-arriving rows can be detected.
Aim for under 18 minutes using critical-path scheduling, incremental processing, and query and load tuning. Treat this as solvable: when one approach stalls, try the next. Once the run is under 3 hours, stop at the 18-minute target or after 2 successive approaches with no measured gain. Stop in any case at my deadline, if I give one.
Within that work, finish the tables analysts open first as early as possible, and publish tables that are read together at the same moment.
Release a change to the nightly run only after its output passes the table comparison in the Judge line. Keep a tested way to return to the original pipeline.
Report the baseline, each change with its measured gain, and the Judge results. Report separately, as met or missed, the 18-minute target and whether tables were ready when analysts started work.

Requirements:
- The pipeline runs on our existing Airflow and Postgres setup.
- No new infrastructure spend.
- No changes to the report definitions.

With my approval only: run EXPLAIN (ANALYZE, BUFFERS) on the pipeline's slowest statements on production Postgres, if no copy can support it.
With my approval only: build the original and changed tables side by side in a separate schema on production Postgres, if no copy can support the comparison.
With my approval only: change Airflow pools or concurrency limits that other pipelines share.
With my approval only: change server-wide Postgres settings.
With my approval only: add indexes or change tracking to source tables that other work uses.
With my approval only: move the pipeline's start time earlier.
With my approval only: add a weekly full rebuild that is compared with the incrementally maintained tables, to catch drift.

First check: you have access to the pipeline code, Airflow metadata and logs, and the Postgres statistics views, and you know how much run history is kept. If history is missing, time the unchanged nightly runs before releasing anything.
First check: where the report definitions live, and whether I count the pipeline's transformation SQL as part of them. Leave anything I count as a definition unchanged, and get the gains elsewhere.
First check: an authorized non-production copy exists with production-like data volume and enough existing capacity to build the tables. Without it, and without the matching approval above, leave the affected results unverified and the affected changes unreleased.
First check: the Postgres and Airflow versions, and which extensions are installed. Use only features they support.
First check: which other jobs and users share the database, scheduler, pools, and source tables.
First check: when analysts start work and which tables they open first. If unknown, leave the readiness result unverified.
Name any missing dependency and continue only with supported, authorized work.
Judge: pass only if all 4 criteria are met, and report any criterion that could not be run as unverified: (1) time, measured from the first task start of any rebuild work, including work moved to a separate run, until the last reporting table is visible to analysts, is under 3 hours on each of 5 consecutive qualifying nightly runs after release, set against up to 10 baseline runs timed the same way, where a night qualifies if the server hardware, server settings, and concurrent scheduled jobs match the baseline except for changes I approved and the source row count is within 10% of the baseline median, a night with more rows that still finishes under 3 hours also qualifies, and any other night is replaced by the next one; (2) the original and changed pipelines, run from the same source snapshot, starting tables, and run date, produce the same tables, column names, types, and rows, compared in both directions with duplicates counted, permitting only row order, run-generated values such as load timestamps that also differ between 2 builds of the original pipeline, and relative differences up to 1e-9 in floating-point columns from summation order, because none of these changes what a report defines; (3) a red-team test on the non-production copy, with late, updated, deleted, and duplicated source rows and a run killed partway and rerun, still matches a clean build by the original pipeline from the same altered data under the rules in criterion 2; (4) a before/after diff shows no change to the report definitions, and the resource inventory shows no added infrastructure or spend.
```

**Ledger**

- `altitude`: moves the outcome from "the run takes under 3 hours" to "analysts find complete, correct tables when they start work". It needs their start time and table priorities, and it is reported separately from pass or fail.
- `altitude`: questions the full nightly rebuild itself and replaces it with incremental processing where little changes. This has the most potential for a large gain, but missed updates or deletes are a risk, which Judge criterion 3 tests.
- `depth`: starts from raw Airflow and Postgres timing evidence, so effort goes to measured causes. It needs read access to both.
- `depth`: sets a stretch target of under 18 minutes, 10 times past your bar, with a stopping rule. Missing it does not fail the task.
- `depth`: proves the tables still match with a two-way row comparison before release. It needs a non-production copy or your approval to build on production.
- `depth`: times 5 nightly runs under matched conditions, so one quiet night cannot count as success. The final verdict has to wait for those runs.
- `depth`: puts 7 additions behind your approval, because they affect production load, shared settings or tables, or schedules.
- `range`: borrows the critical path method from operations research to show which tasks actually set the finish time.
- `range`: borrows fault testing from reliability engineering to expose errors that a normal night would hide. It runs only on a non-production copy.
- Skipped: none; all 3 lenses fit.
- Owner actions: say whether the transformation SQL counts as part of the report definitions, since that decides how much can be rewritten; confirm access and a non-production copy; give the analysts' start time and the tables they open first; set a deadline or effort limit; approve or decline each "With my approval only:" line.
