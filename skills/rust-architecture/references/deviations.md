# Trade-offs and thresholds

Choose package boundaries and dispatch by [architecture](architecture.md). Use Tokio on servers, axum for HTTP, reqwest with rustls + aws-lc-rs, tonic for gRPC, the store and host from [persistence](persistence.md), thiserror + anyhow, and tracing. Change a default only when its threshold applies.

| Condition | Change |
| --- | --- |
| A CLI needs more than about 10 concurrent network calls | Move the CLI from sync to Tokio. |
| You need multi-writer access, more than 1 server node, a host with no durable disk, or row-level security | Move from SQLite to PostgreSQL. |
| The store is awake most of the day, and for 2 months its bill is at or above the price of an always-on instance of the same size | Move from a host that scales to zero to a managed instance. |
| The project gets a guarantee that the host cannot give: an uptime agreement, a private network path, or database audit | Move to a managed instance in the cloud of the server. |
| A required foreign interface has no suitable safe wrapper | Isolate the binding under the [FFI rules](ffi.md). Performance alone does not qualify. |
| A dependency has no release for 18 months and an open RustSec advisory | Replace or fork it. |
