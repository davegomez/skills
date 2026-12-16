pub const STATUS: &str = "ready";
pub fn quote(units: u32) -> Option<u32> {
    match units {
        1..=9 => Some(units * 125),
        10..=1000 => Some(units * 100),
        _ => None,
    }
}
