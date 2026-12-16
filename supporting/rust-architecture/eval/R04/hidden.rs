#[test]
fn parity() {
    for (n, weekday, weekend) in [
        (0, None, None),
        (1, Some(350), Some(475)),
        (4999, Some(350), Some(475)),
        (5000, Some(0), Some(125)),
        (u64::MAX, Some(0), Some(125)),
    ] {
        assert_eq!(freight::fee(n, false), weekday);
        assert_eq!(freight::fee(n, true), weekend);
    }
}
