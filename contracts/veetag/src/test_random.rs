//! Thousands of random moves by random people in random order. Whatever happens,
//! no money may appear, vanish or get stuck.

use super::{
    test::{keys, World},
    *,
};
use proptest::prelude::*;
use soroban_sdk::testutils::{Address as _, Ledger as _};
extern crate std;

#[derive(Clone, Debug)]
enum Move {
    AddReward(i128),
    Found(usize),
    DropClaim,
    Pay(usize),
    TakeBack,
    Wait(u64),
}

fn any_move() -> impl Strategy<Value = Move> {
    prop_oneof![
        (-5i128..60).prop_map(Move::AddReward),
        (0usize..3).prop_map(Move::Found),
        Just(Move::DropClaim),
        (0usize..3).prop_map(Move::Pay),
        Just(Move::TakeBack),
        (0..CLAIM_WINDOW * 3 / 2).prop_map(Move::Wait),
    ]
}

proptest! {
    #![proptest_config(ProptestConfig { cases: 128, failure_persistence: None, ..Default::default() })]

    #[test]
    fn money_is_never_lost_made_or_stuck(moves in prop::collection::vec(any_move(), 1..40)) {
        let w = World::tagged();
        w.env.cost_estimate().budget().reset_unlimited();
        let finders = [w.finder.clone(), Address::generate(&w.env), Address::generate(&w.env)];

        for step in moves {
            let before = w.state();
            let now = w.env.ledger().timestamp();
            let protected = before.finder.is_some() && now < before.claim_ends;
            let owner_had = w.money.balance(&w.owner);

            match step.clone() {
                Move::AddReward(n) => { let _ = w.app.try_add_reward(&w.tag, &n); }
                Move::Found(i) => {
                    let _ = w.app.try_found(&w.tag, &finders[i], &keys(&w.env, &w.finder_chat), &Bytes::new(&w.env), &w.proof("found", &finders[i]));
                }
                Move::DropClaim => { let _ = w.app.try_drop_claim(&w.tag); }
                Move::Pay(i) => { let _ = w.app.try_pay(&w.tag, &finders[i]); }
                Move::TakeBack => { let _ = w.app.try_take_back(&w.tag); }
                Move::Wait(s) => w.wait(s),
            }

            // The contract holds exactly what the tag says it holds.
            prop_assert_eq!(w.held(), w.state().reward);
            // Every unit is with someone.
            let with_finders: i128 = finders.iter().map(|f| w.money.balance(f)).sum();
            prop_assert_eq!(w.money.balance(&w.owner) + with_finders + w.held(), 100);
            // An open claim keeps the reward out of the owner's hands.
            if protected {
                prop_assert!(w.money.balance(&w.owner) <= owner_had, "{:?}", step);
            }
        }

        // From any position the owner gets what is left within one claim window.
        let left = w.held();
        if left > 0 {
            let had = w.money.balance(&w.owner);
            if let TakeBack::WaitUntil(until) = w.app.take_back(&w.tag) {
                prop_assert!(until <= w.env.ledger().timestamp() + CLAIM_WINDOW);
                w.env.ledger().set_timestamp(until);
                for f in &finders {
                    prop_assert!(w.app.try_found(&w.tag, f, &keys(&w.env, &w.finder_chat), &Bytes::new(&w.env), &w.proof("found", f)).is_err());
                }
                prop_assert_eq!(w.app.take_back(&w.tag), TakeBack::Done(left));
            }
            prop_assert_eq!(w.money.balance(&w.owner), had + left);
        }
    }
}
