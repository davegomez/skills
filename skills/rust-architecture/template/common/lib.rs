pub trait Flags {
    fn enabled(&self, key: &str) -> bool;
}

pub struct Defaults;

impl Flags for Defaults {
    fn enabled(&self, _key: &str) -> bool {
        false
    }
}

// rust-architecture: modules
