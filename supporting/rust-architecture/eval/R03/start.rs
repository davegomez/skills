use axum::{
    Router,
    routing::{get, post},
};
use std::sync::{
    Arc,
    atomic::{AtomicU64, Ordering},
};
pub fn router(total: Arc<AtomicU64>) -> Router {
    Router::new()
        .route("/health", get(|| async { "ready" }))
        .route(
            "/reserve",
            post(move |body: String| async move {
                eprintln!("{body}");
                total.fetch_add(1, Ordering::Relaxed);
            }),
        )
}
