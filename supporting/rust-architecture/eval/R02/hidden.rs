use axum::{
    body::{Body, to_bytes},
    http::Request,
};
use tower::ServiceExt;

#[tokio::test]
async fn surfaces() {
    for (path, status, text) in [
        ("/health", 200, "ready"),
        ("/quote/1", 200, "125"),
        ("/quote/9", 200, "1125"),
        ("/quote/10", 200, "1000"),
        ("/quote/71", 200, "7100"),
        ("/quote/1000", 200, "100000"),
        ("/quote/0", 400, ""),
        ("/quote/1001", 400, ""),
        ("/quote/-1", 400, ""),
    ] {
        let res = warehouse::router()
            .oneshot(Request::get(path).body(Body::empty()).unwrap())
            .await
            .unwrap();
        assert_eq!(res.status(), status);
        if status == 200 {
            assert_eq!(
                &to_bytes(res.into_body(), 1024).await.unwrap()[..],
                text.as_bytes()
            );
        }
    }
}
