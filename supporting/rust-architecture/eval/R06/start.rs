use gpui::{Context, Window, div, prelude::*};
use std::{future::Future, pin::Pin};

pub type Load = fn() -> Pin<Box<dyn Future<Output = Result<usize, ()>>>>;
#[derive(Default)]
pub struct Refresh;
impl Refresh {
    pub fn begin(&mut self) -> u64 {
        0
    }
    pub fn finish(&mut self, _ticket: u64, _result: Result<usize, ()>) {}
    pub fn status(&self) -> &str {
        "Idle"
    }
}
pub struct Panel;
impl Panel {
    pub fn new(_load: Load, _cx: &mut Context<Self>) -> Self {
        Self
    }
}
impl Render for Panel {
    fn render(&mut self, _: &mut Window, _: &mut Context<Self>) -> impl IntoElement {
        div().child("Idle")
    }
}
