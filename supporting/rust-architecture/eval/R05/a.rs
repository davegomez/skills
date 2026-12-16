pub fn batches(rows: &[u8], width: usize, _email: &str) -> usize {
    eprintln!("rows: {}", rows.len());
    if width == 0 {
        return 0;
    }
    rows.chunks(width).count()
}
