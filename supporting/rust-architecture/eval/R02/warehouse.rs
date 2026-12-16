use axum::{Router, extract::Path, http::StatusCode, routing::get};

pub fn router() -> Router {
    Router::new()
        .route("/health", get(|| async { pricing::STATUS }))
        .route(
            "/quote/{n}",
            get(|Path(n): Path<u32>| async move {
                pricing::quote(n)
                    .map(|cents| cents.to_string())
                    .ok_or(StatusCode::BAD_REQUEST)
            }),
        )
}
