mod domain;

use crate::Flags;

#[must_use]
pub fn status(flags: &impl Flags) -> &'static str {
    domain::status(flags.enabled("__FEATURE__"))
}

#[cfg(test)]
mod tests {
    use super::*;

    struct OnlyThisFeature;

    impl Flags for OnlyThisFeature {
        fn enabled(&self, key: &str) -> bool {
            key == "__FEATURE__"
        }
    }

    #[test]
    fn disabled_until_explicitly_enabled() {
        assert_eq!(status(&crate::Defaults), "disabled");
        assert_eq!(status(&OnlyThisFeature), "enabled");
    }
}
