```text
Our nightly pipeline that rebuilds the reporting tables takes about 4 hours, and analysts wait for it each morning. Get it under 3 hours, measured from the first task's start to the last reporting table's commit.
Assumption: what matters most to analysts is when the tables they open first are ready, so lower that time as well as the total.
Assumption: "no changes to the report definitions" fixes each report's columns, filters, metric logic, and resulting values. The SQL and task structure that produce them may change.

Aim for 18 minutes end to end using critical-path analysis, incremental rebuilds, and query-plan tuning. Treat it as solvable: when one approach stalls, try the next. Stop at my time or cost limit if I give one. Otherwise, once the pipeline is under 3 hours, stop at 18 minutes or after 2 successive approaches with no measured gain.

Start from raw evidence, not the 4-hour summary, and record the baseline before changing anything:
- Critical path method (project scheduling), on Airflow's task-instance records: shows which chain of tasks sets the finish time, and which tasks can be sped up with no effect on it.
- Value-stream mapping (lean manufacturing), on queued, start, and end times plus Postgres wait events: separates time spent working from time spent waiting on slots, locks, sensors, or retries.
- Query-plan analysis, using pg_stat_statements, existing auto_explain logs, and plain EXPLAIN: reveals misestimated rows, sorts and hashes spilling to disk, repeated scans of the same source, and row-by-row work.

Choose fixes by the critical-path time they remove, and recompute the path after each one, because the bottleneck moves. Candidates:
- Rebuild only the rows or partitions whose inputs changed.
- Compute shared intermediate results once.
- Remove false dependencies between tasks so independent tables build in parallel within the current limits.
- Bulk-load into the pipeline's own staging tables, build indexes after the load, refresh statistics, then swap.
- Set work_mem, maintenance_work_mem, and parallelism on the pipeline's own sessions, within the server's memory headroom.
- Order the tasks so the tables analysts open first finish first. Publish tables that are read together as one group, so no report mixes last night's data with tonight's.

Deliver the changed pipeline and a short report: the baseline and final critical path, the minutes each change saved, per-table ready times before and after, and the 18-minute target as met or missed.

Requirements: run on our existing Airflow and Postgres setup. No new infrastructure spend. No changes to the report definitions.

With my approval only: run EXPLAIN (ANALYZE, BUFFERS) on the slowest statements on the live Postgres server.
With my approval only: run the original and changed pipelines against the same source snapshot on the live Postgres server, writing to separate schemas, if no existing non-production copy can host the comparison.
With my approval only: change server-wide Postgres settings, naming each setting, its new value, and its effect on other workloads.
With my approval only: change the slots this pipeline gets in a shared Airflow pool, naming the other DAGs affected.
With my approval only: start the pipeline when its source data lands, if it now starts at a fixed time later than that.

First check: you have access to the DAG code, the table-building SQL, the Airflow run history, and the Postgres statistics and logs. Establish which of these exist and how many nights they cover.
First check: an existing non-production copy, or approval for the live comparison, is available to run both versions on one source snapshot. Without either, leave output parity unverified and do not replace the production pipeline.
First check: each table considered for incremental rebuild has a reliable way to detect inserted, updated, deleted, and late-arriving source rows. Keep a full rebuild for any table that does not.
First check: which tables analysts open first and which are read together, from query history if it is kept; otherwise ask me.
First check: the Postgres version, the memory and disk headroom during the run, and which other jobs share the server and Airflow pools.
Name anything missing, continue only with supported, authorized work, and leave the affected results unverified.

Judge: a before/after benchmark, an output comparison, and a fault test; pass only if all of these hold: (1) on 5 successive scheduled nights, not counting nights disrupted by a failure outside the pipeline, every run takes under 3 hours from first task start to last reporting-table commit, compared with baseline nights measured the same way on the same server, with source row counts within 10% and the same other scheduled jobs running; (2) built from one source snapshot, the original and changed pipelines give the same schema and the same rows, duplicates included, in every reporting table, except that run-timestamp columns are excluded and floating-point aggregates may differ by a relative 1e-9; (3) for every table moved to incremental rebuild, a red-team test on a non-production copy or the approved separate schemas that adds late, updated, and deleted source rows and kills a run midway before rerunning it ends with the same rows as a full rebuild; (4) the tables analysts open first are ready sooner after pipeline start than on the baseline nights; report the 18-minute stretch separately as met or missed, without affecting the pass.
```

**Ledger**

- `altitude`: moves the outcome from a shorter total runtime to analysts getting the tables they open first sooner. This needs a list of those tables. The risk is reports that mix two nights' data, which group publishing prevents.
- `altitude`: starting when source data lands could bring the finish forward beyond any runtime saving. It affects a schedule others may rely on, so it needs your approval.
- `depth`: starts from Airflow task records, Postgres statistics, and query plans, so effort goes where the time is actually lost. Read-only, but needs access to both systems.
- `depth`: sets a hard target of 18 minutes, 10 times past your 3-hour bar, with a stop rule. It pushes toward rebuilding only what changed, not just tuning queries. The pass condition is still under 3 hours.
- `depth`: adds a judge for speed under matched conditions and for identical output, which enforces "no changes to the report definitions". Running both versions adds load, so doing that on the live server needs your approval.
- `depth`: live query profiling, server-wide Postgres settings, and shared Airflow pool slots may unlock further gains. Each can affect other workloads, so each needs your approval.
- `range`: the critical path method from project scheduling shows which tasks set the finish time, so no effort goes into tasks that don't.
- `range`: value-stream mapping from lean manufacturing exposes time spent queued or blocked, which query tuning alone would miss.
- `range`: red-team fault testing targets the main risk of incremental rebuilds, which is silently wrong numbers after late rows, deletes, or a failed run.
- Skipped lenses: none.
- Owner actions:
  - Set a time or cost limit for the search.
  - Confirm the 2 assumptions, especially that SQL may be rewritten if report values stay identical.
  - Name the tables analysts open first and those read together, if query history isn't kept.
  - Grant access to the DAG code, SQL, Airflow history, and Postgres statistics.
  - Point to a non-production copy, or approve the side-by-side run on the live server.
  - Decide on the other 4 approval lines.
