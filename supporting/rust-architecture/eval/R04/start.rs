fn main() {
    let cents: u64 = std::env::args().nth(1).unwrap().parse().unwrap();
    let base = if cents >= 5000 { 0 } else { 350 };
    let extra = if std::env::var("FREIGHT_WEEKEND").as_deref() == Ok("1") {
        125
    } else {
        0
    };
    println!("{}", base + extra);
}
