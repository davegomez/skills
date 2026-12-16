fn main() {
    let weekend = std::env::var("FREIGHT_WEEKEND").as_deref() == Ok("1");
    let fee = std::env::args()
        .nth(1)
        .and_then(|n| n.parse().ok())
        .and_then(|n| freight::fee(n, weekend));
    match fee {
        Some(n) => println!("{n}"),
        None => std::process::exit(2),
    }
}
