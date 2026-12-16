use app_core::{self as app, Defaults};
use axum::{Router, routing::get};
use std::io;
use tokio::{net::TcpListener, signal};

fn routes() -> Router {
    let router = Router::new()
        .route("/health/live", get(|| async { "ok" }))
        .route("/health/ready", get(|| async { "ok" }));
    // rust-architecture: routes
    router
}

#[tokio::main]
async fn main() -> io::Result<()> {
    let listener = TcpListener::bind("127.0.0.1:3000").await?;
    axum::serve(listener, routes())
        .with_graceful_shutdown(shutdown())
        .await
}

async fn shutdown() {
    #[cfg(unix)]
    if let Ok(mut term) = signal::unix::signal(signal::unix::SignalKind::terminate()) {
        tokio::select! {
            _ = signal::ctrl_c() => {}
            _ = term.recv() => {}
        }
        return;
    }
    let _ = signal::ctrl_c().await;
}

#[cfg(test)]
mod tests {
    use super::routes;
    use axum::{
        body::{Body, to_bytes},
        http::{Request, StatusCode},
    };
    use tower::ServiceExt;

    #[tokio::test]
    async fn registered_routes() -> Result<(), Box<dyn std::error::Error>> {
        for (path, expected) in [
            ("/health/live", "ok"),
            ("/health/ready", "ok"),
            // rust-architecture: route tests
        ] {
            let request = Request::builder().uri(path).body(Body::empty())?;
            let response = routes().oneshot(request).await?;
            assert_eq!(response.status(), StatusCode::OK);
            assert_eq!(to_bytes(response.into_body(), 128).await?, expected);
        }
        Ok(())
    }
}
