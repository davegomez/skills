pub fn fee(cents: u64, weekend: bool) -> Option<u64> {
    if cents == 0 {
        return None;
    }
    let base = if cents < 5000 { 350 } else { 0 };
    Some(base + if weekend { 125 } else { 0 })
}
