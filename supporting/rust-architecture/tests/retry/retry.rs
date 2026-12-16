#[derive(Default)]
struct Ledger {
    acknowledged: u8,
    credits: u8,
}

impl Ledger {
    fn credit(mut self, id: u8) -> Self {
        let bit = 1 << id;
        if self.acknowledged & bit == 0 {
            self.acknowledged |= bit;
            self.credits += 1;
        }
        self
    }
}

#[test]
fn immediate_retry() {
    let once = Ledger::default().credit(0);
    assert_eq!(once.credits, 1);
    assert_eq!(once.credit(0).credits, 1);
}

#[test]
fn distinct_operations() {
    assert_eq!(Ledger::default().credit(0).credit(1).credits, 2);
}

#[cfg(kani)]
#[kani::proof]
#[kani::unwind(4)]
fn credit_once_per_id() {
    let ids: [u8; 3] = kani::any();
    let mut ledger = Ledger::default();
    for i in 0..ids.len() {
        let id = ids[i];
        kani::assume(id < 4);
        let before = ledger.credits;
        ledger = ledger.credit(id);
        if ids[..i].contains(&id) {
            assert!(ledger.credits == before, "retry credited twice");
        } else {
            assert!(ledger.credits == before + 1, "first credit missing");
        }
    }
}
