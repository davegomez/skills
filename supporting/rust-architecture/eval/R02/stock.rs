fn main() {
    let args: Vec<_> = std::env::args().skip(1).collect();
    match args.as_slice() {
        [s] if s == "status" => println!("{}", pricing::STATUS),
        [s, n] if s == "quote" => match n.parse().ok().and_then(pricing::quote) {
            Some(cents) => println!("{cents}"),
            None => std::process::exit(2),
        },
        _ => std::process::exit(2),
    }
}
