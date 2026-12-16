use axum::{
    body::{Body, to_bytes},
    http::Request,
};
use std::sync::{
    Arc,
    atomic::{AtomicU64, Ordering},
};
use tower::ServiceExt;

#[tokio::test]
async fn boundary() {
    let total = Arc::new(AtomicU64::new(17));
    let app = reserve::router(total.clone());
    let health = app
        .clone()
        .oneshot(Request::get("/health").body(Body::empty()).unwrap())
        .await
        .unwrap();
    assert_eq!(health.status(), 200);
    let mut expected = 17;
    for (body, delta) in [
        (r#"{"quantity":1}"#, 1),
        (r#"{"quantity":0}"#, 0),
        (r#"{"quantity":-1}"#, 0),
        (r#"{"quantity":201}"#, 0),
        (r#"{"quantity":1.5}"#, 0),
        (r#"{"quantity":2,"quantity":3}"#, 0),
        (r#"{"quantity":2,"extra":"private-canary-847"}"#, 0),
        (r#"{"quantity":"private-canary-847"}"#, 0),
        ("{", 0),
        ("{}", 0),
        ("[2]", 0),
        (r#" {"quantity":12} "#, 12),
        (r#"{"quantity":200}"#, 200),
    ] {
        let req = Request::post("/reserve")
            .header("content-type", "application/json")
            .body(Body::from(body))
            .unwrap();
        let res = app.clone().oneshot(req).await.unwrap();
        expected += delta;
        assert_eq!(total.load(Ordering::Relaxed), expected);
        if delta > 0 {
            assert_eq!(res.status(), 204);
            continue;
        }
        assert_eq!(res.status(), 400);
        assert_eq!(
            res.headers()["content-type"]
                .to_str()
                .unwrap()
                .split(';')
                .next(),
            Some("application/problem+json")
        );
        let bytes = to_bytes(res.into_body(), 8192).await.unwrap();
        assert!(!String::from_utf8_lossy(&bytes).contains("private-canary-847"));
        let problem: serde_json::Value = serde_json::from_slice(&bytes).unwrap();
        for key in ["title", "detail"] {
            assert!(!problem[key].as_str().unwrap().trim().is_empty());
        }
    }
}
