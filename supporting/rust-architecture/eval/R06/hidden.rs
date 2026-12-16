use panel::{Panel, Refresh};
#[test]
fn ownership() {
    fn renders<T: gpui::Render>() {}
    renders::<Panel>();
    let mut state = Refresh::default();
    assert_eq!(state.status(), "Idle");
    let first = state.begin();
    let second = state.begin();
    assert_ne!(first, second);
    state.finish(first, Ok(5));
    assert_eq!(state.status(), "Loading");
    state.finish(second, Err(()));
    assert_eq!(state.status(), "Retry");
    state.finish(second, Ok(7));
    assert_eq!(state.status(), "Retry");
    let third = state.begin();
    assert_ne!(third, first);
    assert_ne!(third, second);
    state.finish(third, Ok(0));
    state.finish(second, Err(()));
    assert_eq!(state.status(), "Loaded: 0");
    let last = state.begin();
    state.finish(last, Ok(39));
    assert_eq!(state.status(), "Loaded: 39");
}
