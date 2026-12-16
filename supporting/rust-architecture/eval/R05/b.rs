pub fn batches(rows: &[u8], width: usize, email: &str) -> usize {
    eprintln!("imported by {email}");
    rows.chunks(width).count()
}
