```text
Our nightly pipeline that rebuilds the reporting tables takes about 4 hours, and analysts wait for it each morning. Get it under 3 hours.
Assumption: the 3-hour bar exists so that analysts find their reports ready when they start work. Report the analysts' remaining wait each morning, with zero as the goal, met or missed.

Record the baseline before changing anything. Start from raw run evidence: Airflow's queued, start, and end times for each task, and Postgres's statement statistics, logs, and plain EXPLAIN plans.
Use the critical path method from project scheduling to find the chain of tasks that sets the finish time. Speeding up a task off that chain gains nothing until the chain moves.
Use value-stream mapping from manufacturing to split each task on that chain into working time and waiting time (queue slots, locks, upstream data). Waiting needs a different fix from slow SQL.
Test the belief that every table needs a full rebuild: compare the rows that change each night with the rows rewritten.
Aim for 18 minutes from start to finish using critical-path reduction: remove false dependencies between tasks, rebuild only changed partitions or rows, compute shared intermediate results once, load the pipeline's own tables before building their indexes, and tune memory and parallelism on the pipeline's own sessions. When one approach stalls, try the next. Stop at my budget or deadline, or, once runs are under 3 hours, at the target or after 2 successive approaches with no measured gain. Report the 18-minute target separately, met or missed.
Within the pipeline's own tasks, finish the tables behind the reports analysts open first, and mark a report ready only when every table it reads is complete for that night.

Requirements:
- It runs on our existing Airflow and Postgres setup.
- No new infrastructure spend.
- No changes to the report definitions.

With my approval only: start the pipeline earlier, if its upstream data is complete by then.
With my approval only: raise the Airflow pool or concurrency limits that the pipeline shares with other jobs.
With my approval only: add indexes to source tables that other work also uses.
With my approval only: run EXPLAIN (ANALYZE, BUFFERS), which executes the statements, on the production database.
With my approval only: run the old-versus-new comparison build in a separate production schema, if no suitable non-production copy exists.

First check: Airflow run history and Postgres statement statistics or logs are kept and readable. If they are not, record the baseline from the next scheduled runs.
First check: which files or objects hold the report definitions. Treat them as read-only.
First check: an authorized non-production copy exists that can run both builds from one frozen input snapshot. Without it or the approved production comparison, output equality stays unverified.
First check: for incremental rebuilds, the source data reliably shows inserted, updated, and deleted rows. Keep the full rebuild for any table where it does not.
First check: when analysts start work and which reports they open first, from existing usage records or from me. Without this, leave the analysts' wait unverified.
First check: you have permission to change and deploy the pipeline's code. Without it, deliver the changes for me to deploy and leave the production timing unverified.
Judge: (1) Time: measure from the pipeline's first task start to the last reporting table being available, counting any pipeline work moved to another time; before the baseline, record input row count, hardware, Postgres settings, Airflow slots, and concurrent jobs; the baseline is the median of 5 scheduled production runs before the change, and the result is the first 5 counted scheduled production runs after it, where a run counts if its input row count is within 10% of the baseline median and the other recorded conditions match, except for changes I approved, which are permitted because they add no spend and leave definitions alone; (2) Output: the old and new builds run from the same frozen snapshot, and for every reporting table EXCEPT ALL returns zero rows in both directions, except that load-time columns no report reads may differ, and floating-point values may differ by a relative 1e-9 because summation order changes the last digits without changing the reported figure; (3) Red team: on the non-production copy, every table switched to incremental rebuild matches a full rebuild, under the same comparison rule, after late, updated, deleted, and duplicate source rows and after a rerun of a half-finished night; (4) Constraints: a diff shows the report definitions unchanged, and the pipeline still runs on the existing Airflow and Postgres with no added infrastructure. Pass only if all 5 counted runs finish in under 3 hours and checks 2, 3, and 4 all pass; any check that could not run leaves its result unverified.
```

- `altitude`: the original outcome is a run under 3 hours; the improved one is analysts not waiting. The most-used reports finish first, and the remaining wait is reported. This reorders only the pipeline's own tasks; an earlier start needs your approval.
- `depth`: raw Airflow and Postgres timings replace the "about 4 hours" summary, so work goes to the tasks that set the finish time. This only reads existing records.
- `depth`: a stretch target of 18 minutes, one tenth of your bar, pushes past tuning towards rebuilding only what changed. It never decides pass or fail. Incremental logic adds code to maintain and can miss changed rows, which the red-team check tests.
- `depth`: the judge measures 5 comparable production runs and compares old and new tables row by row, so speed cannot come from changed numbers. The comparison needs a non-production copy, or your approval to put extra load and storage on production.
- `depth`: production query profiling, shared concurrency limits, and shared-table indexes could unlock further gains. Each waits for your approval because it can slow other jobs, and indexes also use disk space.
- `range`: the critical path method shows which tasks matter, and value-stream mapping separates slow work from waiting.
- `range`: red-teaming the incremental tables with late, deleted, and duplicate rows exposes silent data errors before analysts see them.
- Skipped: none; all 3 lenses fit.
- Owner actions: set a time or effort limit for the work; decide on the 5 approval lines; confirm where the report definitions live, whether a non-production copy exists, who can deploy pipeline changes, and when analysts start and which reports they open first.
