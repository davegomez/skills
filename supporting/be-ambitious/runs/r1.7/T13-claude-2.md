```text
Get our nightly pipeline that rebuilds the reporting tables under 3 hours. It takes about 4 hours now, and analysts wait for it each morning. It runs on our existing Airflow and Postgres setup.
Assumption: the real goal is that analysts find finished tables when they start work, so finish time and its night-to-night spread matter as well as average duration.

Measure runtime as elapsed time from the first task's start to the last reporting table's commit, queue time included. Record this baseline, input row counts, Postgres version and settings, and concurrent jobs before changing anything.
Find what sets the finish time by running critical path analysis on Airflow's task-instance records. It separates tasks that delay the finish from tasks with slack, and execution time from queue time. Recompute the path after each gain, because the bottleneck moves.
Explain each critical task from raw database evidence: plain EXPLAIN plans, pg_stat_statements if it is already enabled, and pg_stat_activity wait events sampled during the normal nightly run. These separate bad plans, disk spills, lock waits, and idle waiting.
Aim for 18 minutes using these approaches, in whatever order the evidence supports:
- Rebuild only the partitions or keys whose inputs changed.
- Remove false dependencies between tasks in this pipeline, so independent tables build in parallel.
- Compute repeated joins and aggregates once, in a shared staging table.
- Replace row-by-row work with set-based SQL, build indexes after loading, and set memory and parallelism per session.
- Build each table beside the live one and swap it in atomically, preserving grants and dependent views.
When one approach stalls, try the next. Stop at any time limit I set, at 18 minutes, or, once under 3 hours, after 2 successive approaches with no measured gain.
Order the work so the tables analysts open first finish first, where dependencies allow.
Use changed-only rebuilds only where late, corrected, and deleted source rows, and a rerun after a mid-run failure, give the same result as a full rebuild. Test this only on an authorized non-production copy. Without one, keep the full rebuild for that table.
Do not release a change whose output equality is unverified.
Report the before and after critical path, the time each change saved, the 18-minute target as met or missed, and the share of recorded nights on which the new runtime would have had tables ready by the analysts' start time.

Requirements: under 3 hours; existing Airflow and Postgres setup; no new infrastructure spend; no changes to the report definitions.

With my approval only: run EXPLAIN (ANALYZE, BUFFERS) on the critical statements on the live database.
With my approval only: run old-versus-new comparison builds in a separate schema on the live server, outside the nightly window.
With my approval only: change server-wide Postgres settings, naming each setting, its old and new value, and whether it needs a restart.
With my approval only: change shared Airflow pool sizes or parallelism limits.
With my approval only: add indexes or extended statistics to source tables that other work uses.
With my approval only: move work that does not depend on the night's final data to an earlier scheduled run.
First check: access to the pipeline code, Airflow metadata, and Postgres statistics views, and how much run history is kept. If history is missing, record nightly runs before making changes.
First check: what counts as a report definition. If the table-building SQL is itself the definition, leave that SQL unchanged and work on scheduling, indexes on our own tables, session settings, and loading.
First check: whether an authorized non-production copy exists, with enough data and disk space for a full rebuild.
First check: whether 2 rebuilds by the current pipeline from the same input differ, for example in load timestamps, floating-point sums, or tie-breaking. Ask me which of those differences are allowed.
First check: whether source tables reliably show inserts, updates, and deletes. If not, do not use changed-only rebuilds on them.
First check: when analysts start work and which tables they open first. If unknown, leave the readiness result unverified and keep the current table order.
If a check fails, name the missing dependency and continue only with supported, authorized work.
Judge: pass only if (1) old and new pipelines, run from one frozen input snapshot on the non-production copy or in the approved comparison build, produce identical columns, types, and rows with duplicates counted in every reporting table, except for differences I confirmed as allowed; (2) each of 5 post-release nightly runs takes under 3 hours by the runtime metric above, compared with 5 pre-change nightly runs on the same server with input row counts within 10% of the pre-change median, the same concurrent jobs, and the same settings apart from the released changes, with any unmatched night replaced by the next matching one; (3) every table using changed-only rebuilds matches a full rebuild after the late, corrected, deleted, and failed-rerun cases on the non-production copy; and (4) a diff shows no report definition changed and no infrastructure spend was added; any part that cannot run is reported as unverified, not passed.
```

- `altitude`: from a shorter run to tables that are ready when analysts start, checked by replaying recorded nights. It needs run history and the analysts' start time. Moving work earlier shifts load on shared systems, so it needs your approval.
- `depth`: starts from Airflow task records and Postgres plans and waits, so effort goes to the tasks that set the finish time. Live profiling adds load and needs your approval.
- `depth`: adds an 18-minute stretch target, one tenth of your limit, with a stopping rule. Missing it does not fail the work.
- `depth`: adds a judge that requires identical output and 5 matched nightly runs under 3 hours. Comparison builds need a non-production copy or your approval to use the live server, and they use temporary disk space.
- `range`: critical path analysis from project scheduling shows which tasks can shorten the run, and avoids work on tasks that cannot.
- `range`: red-team tests with late, corrected, and deleted rows and failed reruns expose silent errors in changed-only rebuilds. They run only on a non-production copy.
- Skipped: none.
- Owner actions: set a time limit for the search; approve or decline each of the 6 approval lines; confirm access and a non-production copy; say what counts as a report definition and which output differences are allowed; give the analysts' start time and the tables they open first.
