```text
Our nightly pipeline that rebuilds the reporting tables takes about 4 hours, and analysts wait for it each morning. Get it under 3 hours.
Assumption: what analysts need most is the tables they open first, ready and correct when they start work.

Start from the raw record, not the 4-hour figure. Measure the baseline from Airflow's per-task queued, start and end times.
- Critical path method, on those task times: shows which chain of tasks sets the finish time and which tasks have slack, so no effort goes into tasks that can't move it.
- Value-stream mapping, on the same data: splits the critical path into work and waiting (queues, sensors, locks, retries).
- Postgres evidence for tasks on that path: pg_stat_statements for where time goes, sampled pg_stat_activity wait events for I/O and lock waits, and plain EXPLAIN for bad row estimates, repeated scans and disk sorts.

Aim for 18 minutes using incremental builds, the method build systems use: rebuild only what changed in the source since the last good run, and reuse the rest. Combine it with shared intermediate tables, set-based rewrites, session settings on the pipeline's own connections, build-then-swap for its own tables, and parallel tasks within the existing pool limits. When one approach stalls, try the next. Stop at the owner's budget or deadline, or, once runs are under 3 hours, at 18 minutes or after 2 successive approaches with no measured gain.

Within the pipeline's own DAG, publish the tables analysts open first as early as their dependencies allow. Tables that must agree with each other are published together.

Requirements:
- Runs on our existing Airflow and Postgres setup.
- No new infrastructure spend.
- No changes to the report definitions.

Finish with a short before/after summary: baseline and new run times, what changed and how much each change saved, how to roll each one back, and whether the 18-minute target and the analyst-readiness goal were met or missed.

With my approval only: run EXPLAIN (ANALYZE, BUFFERS) on the slowest critical-path statements in production, which executes them.
With my approval only: run one comparison build of the old and new pipelines in production, into a separate schema, if no non-production copy can support it.
With my approval only: add an index to a source table that other work also uses, naming the table, the index and its write cost.
With my approval only: raise the slot count of a shared Airflow pool, if queueing for it is on the critical path.
With my approval only: raise max_wal_size server-wide, if checkpoint evidence shows it slows the rebuild.
With my approval only: start the nightly run earlier, if its source data is complete sooner. This helps analysts but does not count toward the 3 hours.

First check: you can read and change the DAG code and the SQL that builds the tables. If not, name what is missing and continue only with supported, authorized work.
First check: where the report definitions live, and whether the build SQL counts as part of them. Until the owner answers, leave the SQL text alone and work on task order, waiting, session settings and the pipeline's own indexes.
First check: Airflow keeps per-task run history for recent nights. If not, record the baseline from the next scheduled runs before changing anything.
First check: pg_stat_statements is enabled and pg_stat_activity is readable. If not, use task times and plain EXPLAIN.
First check: how each source table shows inserts, late rows, updates and deletes. Keep a full rebuild for any table whose changes can't be detected reliably.
First check: a non-production copy that you are authorized to use, large enough to run both pipelines. If there is none and the production comparison build is not approved, table equality stays unverified. Without a copy, the red-team result stays unverified.
First check: when analysts start work and which tables they open first, from the owner or from existing query records. If unknown, leave the analyst-readiness goal unverified.

Judge: pass only if all 3 criteria hold. (1) Time: measured from the start of the DAG run to the last reporting table published, retries included, 5 successive matched scheduled nights each finish in under 3 hours, reported beside 5 baseline nights on the same metric; nights match when the Postgres server and Airflow worker hardware are the same, the same other jobs overlap, and source rows available to the pipeline are within 10% of the baseline median, and any unmatched night is listed with its reason. (2) Same reports: the report definitions show no diff, and the old and new pipelines, run on the same frozen source snapshot and run date, produce the same tables, columns, types and rows, with zero rows from EXCEPT ALL in both directions; the only permitted differences are physical row order and pipeline-written load timestamps or run IDs, which are not report content, and floating-point aggregates within a relative 1e-9, because summation order changes the last digits. (3) Red team: if any table now loads incrementally, late, updated, deleted and duplicated source rows plus a rerun after a mid-run failure are injected on the non-production copy, and each case ends with tables equal to a full rebuild under the criterion 2 rules.
```

**Ledger**

- `altitude`: from "the pipeline finishes in under 3 hours" to "the tables analysts open first are ready when they start work". This reorders only the pipeline's own tasks; an earlier start needs your approval. Readiness is reported separately and never decides the pass.
- `depth`: a measured baseline from per-task history replaces the "about 4 hours" estimate, so each saving can be checked.
- `depth`: Postgres evidence (`pg_stat_statements`, wait events, `EXPLAIN`) ties each fix to an observed cause. Profiling that executes statements in production adds load, so it needs approval.
- `depth`: an 18-minute stretch target, 10 times past your bar, pushes the search beyond tuning, with a stop rule. The risk is stale or missing rows from incremental loads, which the judge tests.
- `depth`: the judge requires 5 matched nights under 3 hours and row-for-row identical tables, so a faster but wrong rebuild fails. A production comparison build costs extra load and disk, so it needs approval.
- `depth`: indexes on shared source tables, shared pool slots and the server-wide `max_wal_size` setting are available as further fixes. Each can affect other work, so each has its own approval line.
- `range`: the critical path method, from project scheduling, shows which tasks actually set the finish time.
- `range`: value-stream mapping, from lean manufacturing, separates waiting from work, since waiting can often be cut without touching any SQL.
- `range`: incremental builds, from software build systems, avoid recomputing unchanged data.
- `range`: red-team cases with late, updated, deleted and duplicated rows, plus a failed run, expose errors that a clean comparison would miss.
- Skipped: none.
- Owner actions:
  - Say whether the build SQL counts as part of the report definitions. This matters most, because it decides whether queries can be rewritten.
  - Set a time or effort limit for the work.
  - Confirm access to the DAG code, SQL, run history and Postgres statistics.
  - Say whether a non-production copy exists.
  - Share when analysts start and which tables they open first.
  - Approve or decline each of the 6 approval lines.
