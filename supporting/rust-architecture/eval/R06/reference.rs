use gpui::{Context, FocusHandle, KeyDownEvent, Role, Task, Window, div, prelude::*, rgb};
use std::{future::Future, pin::Pin};

pub type Load = fn() -> Pin<Box<dyn Future<Output = Result<usize, ()>>>>;
#[derive(Default)]
pub struct Refresh {
    ticket: u64,
    active: Option<u64>,
    label: Option<String>,
}
impl Refresh {
    pub fn begin(&mut self) -> u64 {
        self.ticket += 1;
        self.active = Some(self.ticket);
        self.label = Some("Loading".into());
        self.ticket
    }
    pub fn finish(&mut self, ticket: u64, result: Result<usize, ()>) {
        if self.active == Some(ticket) {
            self.active = None;
            self.label = Some(match result {
                Ok(n) => format!("Loaded: {n}"),
                Err(()) => "Retry".into(),
            });
        }
    }
    pub fn status(&self) -> &str {
        self.label.as_deref().unwrap_or("Idle")
    }
}
pub struct Panel {
    load: Load,
    state: Refresh,
    task: Option<Task<()>>,
    focus: FocusHandle,
}
impl Panel {
    pub fn new(load: Load, cx: &mut Context<Self>) -> Self {
        Self {
            load,
            state: Refresh::default(),
            task: None,
            focus: cx.focus_handle(),
        }
    }
    fn refresh(&mut self, cx: &mut Context<Self>) {
        let ticket = self.state.begin();
        let load = self.load;
        self.task = Some(cx.spawn(async move |view, cx| {
            let result = load().await;
            let _ = view.update(cx, |panel, cx| {
                panel.state.finish(ticket, result);
                cx.notify();
            });
        }));
        cx.notify();
    }
}
impl Render for Panel {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let label = self.state.status().to_owned();
        div()
            .child(
                div()
                    .id("refresh")
                    .role(Role::Button)
                    .aria_label("Refresh")
                    .track_focus(&self.focus)
                    .tab_index(0)
                    .tab_stop(true)
                    .focus(|s| s.border_2().border_color(rgb(0x185adb)))
                    .on_click(cx.listener(|panel, _, _, cx| panel.refresh(cx)))
                    .on_key_down(cx.listener(|panel, event: &KeyDownEvent, _, cx| {
                        if matches!(event.keystroke.key.as_str(), "enter" | "space") {
                            panel.refresh(cx);
                        }
                    }))
                    .child("Refresh"),
            )
            .child(
                div()
                    .id("status")
                    .role(Role::Label)
                    .aria_label(label.clone())
                    .child(label),
            )
    }
}
