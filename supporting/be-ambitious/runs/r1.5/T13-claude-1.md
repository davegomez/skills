```text
Our nightly pipeline that rebuilds the reporting tables takes about 4 hours, and analysts wait for it each morning. Get it under 3 hours.

Assumption: the goal behind the runtime is that analysts find correct, current tables ready when they start work.

Start from the raw run evidence. Use Airflow task-instance records (queued, start, end, retries) to separate time spent working from time spent waiting. Use pg_stat_statements, existing auto_explain logs, and wait events sampled from pg_stat_activity to show whether each slow step is limited by CPU, disk, locks, WAL, or a bad plan. Record the baseline before changing anything.

Find the chain of tasks that sets the finish time with the critical path method from project scheduling. Speeding up a task off that chain gains nothing, so recompute the chain after each change. Within the pipeline's existing slots, remove dependencies that no data flow requires, and put the tables analysts open first at the front.

Aim for 18 minutes, one tenth of the 3-hour bar, using incremental rebuilds that process only changed source data. Borrow two methods:
- Early cutoff, from build systems: fingerprint each step's inputs and skip everything downstream of a step whose output did not change.
- SMED, from factory changeovers: move work that does not need the night's final data out of the critical window, and keep only the final build and swap inside it.

Where incremental work does not fit, consider set-based rewrites of row-by-row steps, partition-level rebuilds, indexes built after loading, UNLOGGED staging tables, session-level work_mem and maintenance_work_mem, and build-then-swap that preserves grants and dependent views. When one approach stalls, try the next. Stop at the owner's budget or deadline. Once the pipeline is under 3 hours, also stop at 18 minutes or after 2 successive approaches with no measured gain.

Requirements:
- Run on our existing Airflow and Postgres setup.
- No new infrastructure spend.
- No changes to the report definitions.

With my approval only: run the old and new pipelines on the production server to compare their outputs, if no suitable non-production copy exists.
With my approval only: run EXPLAIN (ANALYZE, BUFFERS) on the slowest statements on the production server; it executes them.
With my approval only: raise the slot count of an Airflow pool that other DAGs share.
With my approval only: raise max_wal_size server-wide, if the evidence shows checkpoints are slowing the load.
With my approval only: add an index to a source table that other work uses, so changed rows can be found quickly.
With my approval only: move the pipeline's scheduled start earlier, if its upstream data is complete by then.

First check: where the report definitions live. If the build SQL is itself the definition, leave it as written and work on scheduling, skipping unchanged steps, indexes, storage, and session settings.
First check: Airflow run history is kept, and for how many nights. If it is not, time the unmodified pipeline over its next scheduled nights as the baseline.
First check: pg_stat_statements and auto_explain are already enabled and readable. If not, use the evidence that is available and name the gap.
First check: an authorized non-production copy exists that can hold a source snapshot and run both pipelines.
First check: source tables expose inserts, updates, and deletes reliably enough for incremental work. If a source does not, keep a full rebuild for the tables that depend on it.
First check: existing disk space can hold build-then-swap copies.
First check: when analysts start work and which tables they open first. If unknown, leave the ready-by-start result unverified.
Name any missing dependency, continue only with supported, authorized work, and leave the affected result unverified.

Judge: pass only if all 4 criteria are met, and any criterion that could not be run is unverified, not passed. (1) Runtime: wall-clock time from the start of the pipeline's first task to the commit of its last reporting table is under 3 hours on each of 5 consecutive matching scheduled production nights, reported beside 5 baseline nights on the same weekdays; a night matches when total source rows and that night's changed source rows are each at least 90% of the baseline median (larger is allowed because it only makes the bar harder), on the same server, with the same other scheduled jobs running and the same server settings apart from changes approved above; a night that does not match is reported and replaced by the next. (2) Same results: the old and new pipelines, run from one source snapshot with the same run date, give every reporting table the same columns, types, grants, and rows, with EXCEPT ALL empty in both directions; the only permitted differences are physical row order, load timestamps, generated surrogate IDs whose joins still resolve to the same rows, and floating-point aggregates within a relative 1e-9, none of which changes what a report means. (3) Red team, on the non-production copy only: after late-arriving, updated, deleted, and duplicated source rows, and after a task killed midway and retried, the new pipeline's tables equal a full rebuild by the old pipeline under the comparison in (2). (4) Limits: the report definitions show an empty diff, and no server, storage, or paid service was added. Report separately, met or missed, without affecting the pass: the 18-minute target, and whether the tables analysts open first were ready by their start time on each of the 5 nights.
```

**Ledger**

- `altitude`: moves the outcome from "the pipeline runs in under 3 hours" to "the tables analysts need are ready when they start". It needs their start time and most-used tables, and is reported separately from the pass.
- `depth`: diagnoses from Airflow task records and Postgres statement and wait data, so effort goes to measured causes. It needs read access to both; profiling that executes statements on production is behind approval.
- `depth`: adds an 18-minute stretch target through incremental rebuilds, with a stop rule. The main risk is missed source changes, which the red-team criterion tests.
- `depth`: adds a judge that matches nights on workload and compares full table contents, so a light night or a silently changed number cannot pass. It needs a non-production copy or your approval to run on production.
- `range`: the critical path method (project scheduling) shows which tasks actually set the finish time.
- `range`: early cutoff (build systems) and SMED (manufacturing) skip unchanged work and move preparation out of the critical window.
- `range`: red-team data faults and a mid-run failure expose errors that a clean comparison would miss.
- `depth`: puts 6 options with shared effects behind separate approvals: production comparison, production profiling, a shared Airflow pool, `max_wal_size`, a source-table index, and an earlier start. Each could affect other users of those systems.
- Skipped: none; all 3 lenses fit.
- Owner actions: set a time limit for the work; confirm whether the build SQL counts as a report definition; confirm the non-production copy and access to Airflow and Postgres run data; give the analysts' start time and most-used tables; decide on each approval line.
