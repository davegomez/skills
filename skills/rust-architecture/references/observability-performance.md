# Observability and performance

Instrument with `tracing`, export with OpenTelemetry, redact PII at the source, and measure before you optimize.

- Use `tracing` with `tracing-subscriber`. Use JSON output for servers and human output for CLIs.
- Export traces with `tracing-opentelemetry` and `opentelemetry`.
- `#[instrument]` records arguments by default. At trust boundaries use `#[tracing::instrument(skip_all, fields(request_id = %request_id))]` with a service-generated ID. Review `Debug`, error chains and return fields for private data.

**Warning:** Keep all `opentelemetry*` crates on the same minor version. Upgrade all `opentelemetry*` crates and `tracing-opentelemetry` together in 1 pull request.

- Profile CPU with `cargo flamegraph`. Inspect async tasks with `tokio-console` in development builds only, because it needs `tokio_unstable`.
