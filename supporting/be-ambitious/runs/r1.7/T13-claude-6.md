```text
Our nightly pipeline that rebuilds the reporting tables takes about 4 hours, and analysts wait for it each morning. Get it under 3 hours.
Assumption: the outcome that matters is that the tables analysts need are ready before they start work. Report readiness against their start time each night, met or missed.

Start from raw evidence, not the 4-hour figure. Use the Airflow task-instance history (queued, start, end, retries) to split each run into compute, queue wait, retries and waiting on upstream data. Record this baseline before changing anything.
Apply the critical path method from operations research to the task graph. It shows which tasks set the finish time, and which could be sped up with no effect on it.
Apply the theory of constraints from manufacturing: fix the longest item on the critical path, re-measure, and find the new constraint, because it moves after each fix.
Diagnose the critical tasks with pg_stat_statements, plain EXPLAIN, and wait events sampled from pg_stat_activity. These separate bad plans, disk spills, lock waits and I/O limits, which need different fixes.
Candidate fixes, chosen by that evidence: incremental rebuilds of only changed partitions or keys, false dependencies removed so tasks run in parallel, set-based SQL in place of row-by-row work, bulk load before index creation, extended statistics, session-level work_mem on the pipeline's own connections, and build-then-swap of its own tables.
Among tasks that can run in either order, build the tables analysts open first.
Aim for 18 minutes using incremental rebuilds along the critical path. Treat it as solvable: when one approach stalls, try the next. Stop at my time limit or, once runs are under 3 hours, at the target or after 2 successive approaches with no measured gain. Report the stretch separately, met or missed.

Requirements: it runs on our existing Airflow and Postgres setup. No new infrastructure spend. No changes to the report definitions.
Deliver the changed pipeline, a way to roll it back, and a short report: baseline breakdown, each change with its measured gain, and the results below.

With my approval only: run EXPLAIN (ANALYZE, BUFFERS) on the pipeline's build statements on the live server. It executes them.
With my approval only: run an old-versus-new comparison build in a scratch schema on the live server, outside the nightly window.
With my approval only: move steps whose inputs are final earlier in the day out of the nightly run, using SMED, the factory method of doing setup work before the line stops.
With my approval only: change shared Airflow pool sizes or parallelism limits.
With my approval only: change server-wide Postgres settings.
With my approval only: add indexes to source tables that other work uses.

First check: Airflow run history is kept, and how far back. If not, record baseline runs before making changes.
First check: pg_stat_statements is enabled and you have permission to read it and pg_stat_activity. If not, rely on Airflow timings and plain EXPLAIN.
First check: where the report definitions live, and whether the SQL that builds the tables counts as part of them. If it does, leave that SQL untouched and work on dependencies, session settings and the pipeline's own tables.
First check: how source tables record inserts, updates and deletes. Use incremental rebuilds only where every kind of change can be detected.
First check: which output differences I allow, such as load timestamps or floating-point rounding. Until I confirm one, none is allowed.
First check: an authorized non-production copy exists for comparison builds and fault tests. Without one, fault tests do not run and their result stays unverified.
First check: when analysts start, and which tables they open first. If unknown, leave the readiness goal unverified and skip that ordering.
When a check fails, continue only with supported, authorized work and name what stays unverified.
Judge: pass only if all 4 hold: (1) time from the start of the nightly run to the last reporting table being ready, counting the duration of any work moved out of the run, is under 3 hours on each of 5 consecutive matched scheduled runs, reported beside the median of up to 10 matched runs before the change, where matched means the same server hardware, the same other scheduled jobs, and source row counts within 10% of the baseline median, all recorded before the baseline, and an unmatched night is replaced by the next one; (2) old and new pipelines, built from the same source snapshot on the authorized copy or in the approved live comparison, give tables with identical columns and types and zero rows from EXCEPT ALL in both directions, apart from differences I confirmed; (3) a diff of the report definitions before and after is empty; (4) on the authorized non-production copy, after late rows, updated rows, deleted rows, a task killed mid-run and a rerun, the new pipeline's tables match a full rebuild by the same comparison; any criterion that cannot run is reported as unverified, not passed.
```

**Ledger**

- `altitude`: from "the run takes under 3 hours" to "the tables analysts need are ready before they start". It adds a nightly readiness report and builds their tables first, with no extra spend. It needs their start time and table priorities.
- `depth`: begins with Airflow and Postgres evidence, which tests whether the 4 hours is really compute or partly waiting. Read-only, at the cost of some diagnosis time up front.
- `depth`: sets an 18-minute stretch target, 10 times past your bar, with stop rules. It may prove unreachable, and missing it does not fail the task. The incremental rebuilds it relies on add logic to maintain and can miss changes, which criteria 2 and 4 test for.
- `depth`: adds a judge that requires 5 matched nights under 3 hours, exactly equal tables and unchanged definitions. This takes at least 5 nights after release, plus one comparison build.
- `range`: the critical path method (operations research) and theory of constraints (manufacturing) direct effort to tasks that move the finish time.
- `range`: SMED (factory changeovers) moves work out of the nightly window. It changes when load hits the server, so it needs approval, and the moved time still counts toward the 3 hours.
- `range`: fault injection (reliability engineering) checks for silently wrong tables after late data, deletes or a failed run. It runs only on a non-production copy.
- Skipped: none.
- Owner actions:
  - **Limit:** set a time limit for the work.
  - **Approvals:** decide on the 6 approval lines. The live comparison build matters most if you have no non-production copy, because without either one, table equality stays unverified.
  - **Access:** confirm Airflow history, Postgres statistics access and any non-production copy.
  - **Rules:** say whether the build SQL counts as a report definition, how source changes are recorded, and which output differences are acceptable.
  - **Analysts:** provide their start time and the tables they open first.
