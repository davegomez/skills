use axum::{
    Json, Router,
    body::Bytes,
    http::{StatusCode, header},
    response::IntoResponse,
    routing::{get, post},
};
use std::sync::{
    Arc,
    atomic::{AtomicU64, Ordering},
};
#[derive(serde::Deserialize)]
#[serde(deny_unknown_fields)]
struct Reservation {
    quantity: u64,
}

fn quantity(body: &[u8]) -> Option<u64> {
    // Serde also accepts a positional array for a struct.
    if !body.trim_ascii_start().starts_with(b"{") {
        return None;
    }
    let item: Reservation = serde_json::from_slice(body).ok()?;
    (1..=200).contains(&item.quantity).then_some(item.quantity)
}

pub fn router(total: Arc<AtomicU64>) -> Router {
    Router::new()
        .route("/health", get(|| async { "ready" }))
        .route(
            "/reserve",
            post(move |body: Bytes| async move {
                if let Some(n) = quantity(&body) {
                    total.fetch_add(n, Ordering::Relaxed);
                    return StatusCode::NO_CONTENT.into_response();
                }
                let problem = serde_json::json!({
                    "title": "Invalid reservation",
                    "detail": "Use an integer quantity between 1 and 200."
                });
                (
                    StatusCode::BAD_REQUEST,
                    [(header::CONTENT_TYPE, "application/problem+json")],
                    Json(problem),
                )
                    .into_response()
            }),
        )
}
