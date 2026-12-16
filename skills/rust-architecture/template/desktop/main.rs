use app_core::{self as app, Defaults};
use gpui::{App, Context, Role, Window, WindowOptions, div, prelude::*};

struct Dashboard;

fn row(key: &'static str, status: &str) -> impl IntoElement {
    let label = format!("{key}: {status}");
    div()
        .id(key)
        .role(Role::Label)
        .aria_label(label.clone())
        .child(label)
}

impl Render for Dashboard {
    fn render(&mut self, _: &mut Window, _: &mut Context<Self>) -> impl IntoElement {
        let dashboard = div()
            .id("dashboard")
            .role(Role::Document)
            .aria_label("__PROJECT__")
            .size_full()
            .p_4();
        let statuses = [
            // rust-architecture: rows
        ];
        dashboard.children(statuses.into_iter().map(|(key, status)| row(key, status)))
    }
}

fn main() -> std::io::Result<()> {
    let _runtime = tokio::runtime::Runtime::new()?;
    gpui_platform::application().run(|cx: &mut App| {
        cx.on_window_closed(|cx, _| {
            if cx.windows().is_empty() {
                cx.quit();
            }
        })
        .detach();
        if cx
            .open_window(WindowOptions::default(), |_, cx| cx.new(|_| Dashboard))
            .is_err()
        {
            eprintln!("Could not open the main window");
            cx.quit();
        }
    });
    Ok(())
}
