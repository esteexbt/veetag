use super::*;
use ed25519_dalek::{Signer, SigningKey};
use soroban_sdk::{
    bytesn,
    testutils::{Address as _, Events as _, Ledger as _, MockAuth, MockAuthInvoke},
    token::StellarAssetClient,
    IntoVal,
};
extern crate std;

pub struct World {
    pub env: Env,
    pub app: VeetagClient<'static>,
    pub money: TokenClient<'static>,
    pub owner: Address,
    pub finder: Address,
    pub secret: SigningKey,
    pub tag: BytesN<32>,
    /// What each side writes notes with.
    pub owner_chat: SigningKey,
    pub finder_chat: SigningKey,
}

/// What a side publishes. The contract never uses the second key.
pub fn keys(env: &Env, key: &SigningKey) -> ChatKeys {
    ChatKeys {
        sign: public(env, key),
        seal: BytesN::from_array(env, &[5; 32]),
    }
}

pub fn public(env: &Env, key: &SigningKey) -> BytesN<32> {
    BytesN::from_array(env, &key.verifying_key().to_bytes())
}

impl World {
    /// A deployed contract, an owner with 100 and a finder with nothing.
    pub fn new() -> Self {
        let env = Env::default();
        env.mock_all_auths();
        env.ledger().set_timestamp(1_000_000);
        let issuer = Address::generate(&env);
        let asset = env.register_stellar_asset_contract_v2(issuer).address();
        let app = VeetagClient::new(&env, &env.register(Veetag, (asset.clone(),)));
        let (owner, finder) = (Address::generate(&env), Address::generate(&env));
        StellarAssetClient::new(&env, &asset).mint(&owner, &100);
        let secret = SigningKey::from_bytes(&[7; 32]);
        World {
            tag: public(&env, &secret),
            owner_chat: SigningKey::from_bytes(&[21; 32]),
            finder_chat: SigningKey::from_bytes(&[22; 32]),
            money: TokenClient::new(&env, &asset),
            env,
            app,
            owner,
            finder,
            secret,
        }
    }

    pub fn tagged() -> Self {
        let w = Self::new();
        w.app.register(
            &w.owner,
            &w.tag,
            &Bytes::new(&w.env),
            &keys(&w.env, &w.owner_chat),
            &w.proof("register", &w.owner),
        );
        w
    }

    pub fn proof(&self, action: &str, who: &Address) -> BytesN<64> {
        let message = (
            Symbol::new(&self.env, action),
            self.app.address.clone(),
            who.clone(),
        )
            .to_xdr(&self.env);
        let bytes: std::vec::Vec<u8> = message.iter().collect();
        BytesN::from_array(&self.env, &self.secret.sign(&bytes).to_bytes())
    }

    pub fn scan(&self, who: &Address) -> u64 {
        self.app.found(
            &self.tag,
            who,
            &keys(&self.env, &self.finder_chat),
            &Bytes::new(&self.env),
            &self.proof("found", who),
        )
    }

    /// The latest chat about the tag.
    pub fn chat(&self) -> Chat {
        self.app.chat(&self.tag, &self.state().claims).unwrap()
    }

    /// A note's signature, by any key.
    pub fn sign_note(&self, key: &SigningKey, claim: u32, number: u64, body: &Bytes) -> BytesN<64> {
        let message = (
            Symbol::new(&self.env, "note"),
            self.app.address.clone(),
            self.tag.clone(),
            claim,
            number,
            body.clone(),
        )
            .to_xdr(&self.env);
        let bytes: std::vec::Vec<u8> = message.iter().collect();
        BytesN::from_array(&self.env, &key.sign(&bytes).to_bytes())
    }

    /// Write a note the way the app does.
    pub fn say(&self, from_owner: bool, number: u64, body: &Bytes) -> Result<(), Error> {
        let key = if from_owner {
            &self.owner_chat
        } else {
            &self.finder_chat
        };
        let claim = self.app.get(&self.tag).map_or(0, |state| state.claims);
        let proof = self.sign_note(key, claim, number, body);
        self.app
            .try_leave_note(&self.tag, &from_owner, &number, body, &proof)
            .map(|done| done.unwrap())
            .map_err(|refused| refused.unwrap())
    }

    pub fn wait(&self, seconds: u64) {
        let now = self.env.ledger().timestamp();
        self.env.ledger().set_timestamp(now + seconds);
    }

    pub fn state(&self) -> Tag {
        self.app.get(&self.tag).unwrap()
    }

    pub fn held(&self) -> i128 {
        self.money.balance(&self.app.address)
    }
}

// The four promises on the front page.

#[test]
fn making_a_tag_costs_nothing() {
    let w = World::tagged();
    assert_eq!(w.money.balance(&w.owner), 100);
    assert_eq!(w.state().reward, 0);
    assert_eq!(w.app.tags_of(&w.owner), vec![&w.env, w.tag.clone()]);
}

#[test]
fn returned_item_pays_the_finder_everything() {
    let w = World::tagged();
    w.app.add_reward(&w.tag, &40);
    w.scan(&w.finder);
    assert_eq!(w.app.pay(&w.tag, &w.finder), 40);
    assert_eq!(w.money.balance(&w.finder), 40);
    assert_eq!(w.money.balance(&w.owner), 60);
    assert_eq!(w.held(), 0);
    assert_eq!(w.state().returns, 1);
    assert_eq!(w.state().finder, None);
}

#[test]
fn never_found_means_all_the_money_back() {
    let w = World::tagged();
    w.app.add_reward(&w.tag, &40);
    assert_eq!(w.app.take_back(&w.tag), TakeBack::Done(40));
    assert_eq!(w.money.balance(&w.owner), 100);
    assert_eq!(w.held(), 0);
}

#[test]
fn owner_cannot_take_the_money_while_a_finder_is_on_the_way() {
    let w = World::tagged();
    w.app.add_reward(&w.tag, &40);
    let until = w.scan(&w.finder);
    assert_eq!(w.app.take_back(&w.tag), TakeBack::WaitUntil(until));
    w.wait(CLAIM_WINDOW - 1);
    assert_eq!(w.app.take_back(&w.tag), TakeBack::WaitUntil(until));
    assert_eq!(w.held(), 40);
    // The finder still gets paid, even after the owner asked for it back.
    w.app.pay(&w.tag, &w.finder);
    assert_eq!(w.money.balance(&w.finder), 40);
}

// Claims.

#[test]
fn abandoned_claim_ends_after_three_days() {
    let w = World::tagged();
    w.app.add_reward(&w.tag, &40);
    w.scan(&w.finder);
    w.wait(CLAIM_WINDOW);
    assert_eq!(w.app.take_back(&w.tag), TakeBack::Done(40));
    assert_eq!(w.money.balance(&w.owner), 100);
}

#[test]
fn a_chain_of_fake_finders_cannot_hold_the_money() {
    let w = World::tagged();
    w.app.add_reward(&w.tag, &40);
    w.scan(&w.finder);
    w.app.take_back(&w.tag);
    w.wait(CLAIM_WINDOW);
    let next = Address::generate(&w.env);
    assert_eq!(
        w.app.try_found(
            &w.tag,
            &next,
            &keys(&w.env, &w.finder_chat),
            &Bytes::new(&w.env),
            &w.proof("found", &next)
        ),
        Err(Ok(Error::RewardClosing))
    );
    assert_eq!(w.app.take_back(&w.tag), TakeBack::Done(40));
}

#[test]
fn only_one_finder_at_a_time() {
    let w = World::tagged();
    w.scan(&w.finder);
    let other = Address::generate(&w.env);
    assert_eq!(
        w.app.try_found(
            &w.tag,
            &other,
            &keys(&w.env, &w.finder_chat),
            &Bytes::new(&w.env),
            &w.proof("found", &other)
        ),
        Err(Ok(Error::ClaimOpen))
    );
    w.wait(CLAIM_WINDOW);
    w.scan(&other);
    assert_eq!(w.state().finder, Some(other));
}

#[test]
fn found_before_the_owner_noticed() {
    let w = World::tagged();
    let first = w.scan(&w.finder);
    w.wait(CLAIM_WINDOW - 60);
    w.app.add_reward(&w.tag, &40);
    let now = w.env.ledger().timestamp();
    assert_eq!(w.state().claim_ends, now + CLAIM_WINDOW);
    assert!(now + CLAIM_WINDOW > first);
    w.app.pay(&w.tag, &w.finder);
    assert_eq!(w.money.balance(&w.finder), 40);
}

#[test]
fn adding_a_reward_does_not_revive_an_old_claim() {
    let w = World::tagged();
    w.scan(&w.finder);
    w.wait(CLAIM_WINDOW);
    w.app.add_reward(&w.tag, &40);
    let other = Address::generate(&w.env);
    w.scan(&other);
    assert_eq!(w.state().finder, Some(other));
}

#[test]
fn a_late_finder_can_still_be_paid() {
    let w = World::tagged();
    w.app.add_reward(&w.tag, &40);
    w.scan(&w.finder);
    w.wait(CLAIM_WINDOW * 2);
    w.app.pay(&w.tag, &w.finder);
    assert_eq!(w.money.balance(&w.finder), 40);
}

#[test]
fn finder_can_give_up() {
    let w = World::tagged();
    w.app.add_reward(&w.tag, &40);
    w.scan(&w.finder);
    w.app.drop_claim(&w.tag);
    assert_eq!(w.app.take_back(&w.tag), TakeBack::Done(40));
    assert_eq!(w.app.try_drop_claim(&w.tag), Err(Ok(Error::NoClaim)));
}

#[test]
fn adding_more_reopens_a_closing_reward() {
    let w = World::tagged();
    w.app.add_reward(&w.tag, &40);
    w.scan(&w.finder);
    w.app.take_back(&w.tag);
    assert!(w.state().closing);
    assert_eq!(w.app.add_reward(&w.tag, &10), 50);
    assert!(!w.state().closing);
}

// Cheating.

#[test]
fn pay_names_the_finder_so_it_cannot_go_to_someone_else() {
    let w = World::tagged();
    w.app.add_reward(&w.tag, &40);
    w.scan(&w.finder);
    let stranger = Address::generate(&w.env);
    assert_eq!(
        w.app.try_pay(&w.tag, &stranger),
        Err(Ok(Error::WrongFinder))
    );
    assert_eq!(w.held(), 40);
    assert_eq!(w.state().finder, Some(w.finder.clone()));
}

#[test]
fn cannot_be_paid_twice() {
    let w = World::tagged();
    w.app.add_reward(&w.tag, &40);
    w.scan(&w.finder);
    w.app.pay(&w.tag, &w.finder);
    assert_eq!(w.app.try_pay(&w.tag, &w.finder), Err(Ok(Error::NoClaim)));
    assert_eq!(w.app.try_take_back(&w.tag), Err(Ok(Error::NoReward)));
}

#[test]
fn paying_with_no_reward_keeps_the_claim() {
    let w = World::tagged();
    w.scan(&w.finder);
    assert_eq!(w.app.try_pay(&w.tag, &w.finder), Err(Ok(Error::NoReward)));
    assert!(w.state().finder.is_some());
}

#[test]
fn owner_cannot_claim_their_own_reward() {
    let w = World::tagged();
    assert_eq!(
        w.app.try_found(
            &w.tag,
            &w.owner,
            &keys(&w.env, &w.finder_chat),
            &Bytes::new(&w.env),
            &w.proof("found", &w.owner)
        ),
        Err(Ok(Error::OwnerCannotClaim))
    );
}

#[test]
fn a_claim_needs_the_sticker() {
    let w = World::tagged();
    let forged = BytesN::from_array(&w.env, &[1; 64]);
    assert!(w
        .app
        .try_found(
            &w.tag,
            &w.finder,
            &keys(&w.env, &w.finder_chat),
            &Bytes::new(&w.env),
            &forged
        )
        .is_err());
}

/// The app signs in JavaScript and the contract checks in Rust. `live/tag.test.js`
/// has the same values, so if the two ever disagree one of the tests fails.
#[test]
fn accepts_a_sticker_signed_by_the_app() {
    let env = Env::default();
    let contract = Address::from_str(
        &env,
        "CAAQCAIBAEAQCAIBAEAQCAIBAEAQCAIBAEAQCAIBAEAQCAIBAEAQC526",
    );
    let person = Address::from_str(
        &env,
        "GABAEAQCAIBAEAQCAIBAEAQCAIBAEAQCAIBAEAQCAIBAEAQCAIBAEJXA",
    );
    let message = (symbol_short!("found"), contract, person).to_xdr(&env);
    let tag = bytesn!(
        &env,
        0xea4a6c63e29c520abef5507b132ec5f9954776aebebe7b92421eea691446d22c
    );
    let proof = bytesn!(
        &env,
        0x945ef21c60c8440a6eaf6c6d075434abe87f74c7d5b5be9d0fea688cf63b189607ccab85388e3b24f9be179b09bed071e8c618676635ac8b37c32ed0165ef005
    );
    env.crypto().ed25519_verify(&tag, &message, &proof);
}

#[test]
fn a_proof_is_useless_to_anyone_else_or_for_anything_else() {
    let w = World::tagged();
    let thief = Address::generate(&w.env);
    let seen = w.proof("found", &w.finder);
    assert!(w
        .app
        .try_found(
            &w.tag,
            &thief,
            &keys(&w.env, &w.finder_chat),
            &Bytes::new(&w.env),
            &seen
        )
        .is_err());
    let wrong_action = w.proof("register", &thief);
    assert!(w
        .app
        .try_found(
            &w.tag,
            &thief,
            &keys(&w.env, &w.finder_chat),
            &Bytes::new(&w.env),
            &wrong_action
        )
        .is_err());
}

#[test]
fn nobody_can_register_a_tag_twice_or_without_the_sticker() {
    let w = World::new();
    let forged = BytesN::from_array(&w.env, &[1; 64]);
    assert!(w
        .app
        .try_register(
            &w.finder,
            &w.tag,
            &Bytes::new(&w.env),
            &keys(&w.env, &w.owner_chat),
            &forged
        )
        .is_err());
    let proof = w.proof("register", &w.owner);
    let chat = keys(&w.env, &w.owner_chat);
    w.app
        .register(&w.owner, &w.tag, &Bytes::new(&w.env), &chat, &proof);
    assert_eq!(
        w.app.try_register(
            &w.finder,
            &w.tag,
            &Bytes::new(&w.env),
            &chat,
            &w.proof("register", &w.finder)
        ),
        Err(Ok(Error::TagExists))
    );
}

/// Every call that moves money or changes a claim, signed by the wrong person.
#[test]
fn strangers_cannot_do_anything() {
    let w = World::tagged();
    w.app.add_reward(&w.tag, &40);
    w.scan(&w.finder);
    let stranger = Address::generate(&w.env);
    let try_as_stranger = |name: &'static str, args: Vec<soroban_sdk::Val>| {
        w.env.mock_auths(&[MockAuth {
            address: &stranger,
            invoke: &MockAuthInvoke {
                contract: &w.app.address,
                fn_name: name,
                args,
                sub_invokes: &[],
            },
        }]);
    };
    let (tag, finder) = (w.tag.clone(), w.finder.clone());

    try_as_stranger("pay", (tag.clone(), finder.clone()).into_val(&w.env));
    assert!(w.app.try_pay(&tag, &finder).is_err());
    try_as_stranger("take_back", (tag.clone(),).into_val(&w.env));
    assert!(w.app.try_take_back(&tag).is_err());
    try_as_stranger("drop_claim", (tag.clone(),).into_val(&w.env));
    assert!(w.app.try_drop_claim(&tag).is_err());
    try_as_stranger("retire", (tag.clone(),).into_val(&w.env));
    assert!(w.app.try_retire(&tag).is_err());
    try_as_stranger("add_reward", (tag.clone(), 5i128).into_val(&w.env));
    assert!(w.app.try_add_reward(&tag, &5).is_err());

    assert_eq!(w.held(), 40);
    assert_eq!(w.state().finder, Some(w.finder.clone()));
}

/// An empty tag has nothing else protecting it, so check the signature alone.
#[test]
fn strangers_cannot_delete_an_empty_tag() {
    let w = World::tagged();
    let stranger = Address::generate(&w.env);
    w.env.mock_auths(&[MockAuth {
        address: &stranger,
        invoke: &MockAuthInvoke {
            contract: &w.app.address,
            fn_name: "retire",
            args: (w.tag.clone(),).into_val(&w.env),
            sub_invokes: &[],
        },
    }]);
    assert!(w.app.try_retire(&w.tag).is_err());
    assert!(w.app.get(&w.tag).is_some());
}

/// The finder is a real person too, but still cannot pay themselves.
#[test]
fn the_finder_cannot_pay_themselves() {
    let w = World::tagged();
    w.app.add_reward(&w.tag, &40);
    w.scan(&w.finder);
    w.env.mock_auths(&[MockAuth {
        address: &w.finder,
        invoke: &MockAuthInvoke {
            contract: &w.app.address,
            fn_name: "pay",
            args: (w.tag.clone(), w.finder.clone()).into_val(&w.env),
            sub_invokes: &[],
        },
    }]);
    assert!(w.app.try_pay(&w.tag, &w.finder).is_err());
    assert_eq!(w.money.balance(&w.finder), 0);
}

// Amounts, notes and housekeeping.

#[test]
fn rejects_bad_amounts() {
    let w = World::tagged();
    assert_eq!(w.app.try_add_reward(&w.tag, &0), Err(Ok(Error::BadAmount)));
    assert_eq!(w.app.try_add_reward(&w.tag, &-5), Err(Ok(Error::BadAmount)));
    // More than the owner has: nothing changes.
    assert!(w.app.try_add_reward(&w.tag, &101).is_err());
    assert_eq!(w.state().reward, 0);
}

#[test]
fn notes_are_for_the_owner_and_the_finder_only() {
    let w = World::tagged();
    let body = Bytes::from_slice(&w.env, b"sealed");
    assert_eq!(w.say(true, 1, &body), Err(Error::NoClaim));
    w.scan(&w.finder);
    assert_eq!(w.say(false, 1, &body), Ok(()));
    assert_eq!(w.say(true, 1, &body), Ok(()));
    // A stranger's key, or the other side's key, signs for nobody.
    let stranger = SigningKey::from_bytes(&[23; 32]);
    for (key, from_owner) in [
        (&stranger, false),
        (&stranger, true),
        (&w.finder_chat, true),
    ] {
        let proof = w.sign_note(key, 1, 2, &body);
        assert!(w
            .app
            .try_leave_note(&w.tag, &from_owner, &2, &body, &proof)
            .is_err());
    }
    let notes = w.chat().notes;
    assert_eq!(notes.len(), 2);
    assert!(!notes.get_unchecked(0).from_owner);
    assert!(notes.get_unchecked(1).from_owner);
}

#[test]
fn writing_a_note_never_asks_for_the_passkey() {
    let w = World::tagged();
    w.scan(&w.finder);
    w.env.set_auths(&[]); // From here nobody signs with their wallet.
    let body = Bytes::from_slice(&w.env, b"sealed");
    assert_eq!(w.say(true, 1, &body), Ok(()));
    assert_eq!(w.say(false, 1, &body), Ok(()));
    // And without the wallet, nothing else moves.
    assert!(w.app.try_add_reward(&w.tag, &1).is_err());
    assert!(w.app.try_pay(&w.tag, &w.finder).is_err());
    assert!(w.app.try_take_back(&w.tag).is_err());
    assert!(w.app.try_drop_claim(&w.tag).is_err());
    let new = keys(&w.env, &w.owner_chat);
    assert!(w.app.try_change_keys(&w.tag, &new).is_err());
}

#[test]
fn a_note_cannot_be_repeated_or_changed() {
    let w = World::tagged();
    w.scan(&w.finder);
    let (body, other) = (
        Bytes::from_slice(&w.env, b"I am at the shop"),
        Bytes::from_slice(&w.env, b"I am at the park"),
    );
    let proof = w.sign_note(&w.finder_chat, 1, 5, &body);
    w.app.leave_note(&w.tag, &false, &5, &body, &proof);
    assert_eq!(
        w.app.try_leave_note(&w.tag, &false, &5, &body, &proof),
        Err(Ok(Error::OldNote))
    );
    assert!(w
        .app
        .try_leave_note(&w.tag, &false, &6, &body, &proof)
        .is_err());
    let proof = w.sign_note(&w.finder_chat, 1, 6, &body);
    assert!(w
        .app
        .try_leave_note(&w.tag, &false, &6, &other, &proof)
        .is_err());
    // The same finder claims again, with the same key. Their old note stays old.
    w.app.drop_claim(&w.tag);
    w.scan(&w.finder);
    assert!(w
        .app
        .try_leave_note(&w.tag, &false, &6, &body, &proof)
        .is_err());
    assert_eq!(w.chat().notes.len(), 0);
    assert_eq!(w.say(false, 1, &body), Ok(()));
}

#[test]
fn a_finder_with_a_new_phone_can_carry_on_and_the_old_key_stops() {
    let mut w = World::tagged();
    let body = Bytes::from_slice(&w.env, b"sealed");
    w.scan(&w.finder);
    assert_eq!(w.say(false, 1, &body), Ok(()));
    let old = w.finder_chat.clone();
    w.finder_chat = SigningKey::from_bytes(&[24; 32]);
    w.app.change_keys(&w.tag, &keys(&w.env, &w.finder_chat));
    assert_eq!(w.chat().notes.len(), 0);
    assert_eq!(w.say(false, 1, &body), Ok(()));
    let proof = w.sign_note(&old, 1, 2, &body);
    assert!(w
        .app
        .try_leave_note(&w.tag, &false, &2, &body, &proof)
        .is_err());
    assert_eq!(w.chat().notes.len(), 1);
}

#[test]
fn both_sides_keep_the_chat_after_the_handover() {
    let w = World::tagged();
    let body = Bytes::from_slice(&w.env, b"sealed");
    w.app.add_reward(&w.tag, &40);
    w.scan(&w.finder);
    assert_eq!(w.say(false, 1, &body), Ok(()));
    assert_eq!(w.say(true, 1, &body), Ok(()));
    w.app.pay(&w.tag, &w.finder);
    // Finished, so nothing new can be added. What was said is still there.
    assert_eq!(w.say(true, 2, &body), Err(Error::NoClaim));
    let chat = w.app.chat(&w.tag, &1).unwrap();
    assert_eq!((chat.notes.len(), chat.paid), (2, 40));
    assert_eq!(chat.finder, w.finder);
    // The finder can list it from any phone.
    let find = Find {
        tag: w.tag.clone(),
        claim: 1,
    };
    assert_eq!(w.app.finds_of(&w.finder), vec![&w.env, find]);
    // Another finder starts a chat of their own.
    w.scan(&Address::generate(&w.env));
    assert_eq!(w.app.chat(&w.tag, &2).unwrap().notes.len(), 0);
    assert_eq!(w.app.chat(&w.tag, &1).unwrap().notes.len(), 2);
}

#[test]
fn old_chats_do_not_pile_up_and_go_with_the_tag() {
    let w = World::tagged();
    w.env.cost_estimate().budget().reset_unlimited();
    for _ in 0..=MAX_FINDS {
        w.scan(&w.finder);
        w.app.drop_claim(&w.tag);
    }
    assert_eq!(w.app.finds_of(&w.finder).len(), MAX_FINDS);
    let last = w.state().claims;
    let kept = |claim: u32| w.app.chat(&w.tag, &claim).is_some();
    assert!(!kept(last - MAX_CHATS) && kept(last - MAX_CHATS + 1) && kept(last));
    w.app.retire(&w.tag);
    assert!((1..=last).all(|claim| !kept(claim)));
}

#[test]
fn accepts_a_note_signed_by_the_app() {
    // The app's own test (live/tag.test.js) makes this same signature.
    let env = Env::default();
    let contract = Address::from_string(&soroban_sdk::String::from_str(
        &env,
        "CAAQCAIBAEAQCAIBAEAQCAIBAEAQCAIBAEAQCAIBAEAQCAIBAEAQC526",
    ));
    let key = SigningKey::from_bytes(&[22; 32]);
    let message = (
        symbol_short!("note"),
        contract,
        public(&env, &SigningKey::from_bytes(&[7; 32])),
        3u32,
        1_766_500_000_000u64,
        Bytes::from_slice(&env, b"sealed"),
    )
        .to_xdr(&env);
    let bytes: std::vec::Vec<u8> = message.iter().collect();
    let hex: std::string::String = key
        .sign(&bytes)
        .to_bytes()
        .iter()
        .map(|b| std::format!("{b:02x}"))
        .collect();
    assert_eq!(hex, "b9fecb04dd016b4f5dc8c3a42142a90d156fa1819f95457984090708a2716985d7d9c6770544decacc1c27f71a33e57a2f9e424783b9a7dc42af1567d96c7601");
}

#[test]
fn a_finder_can_leave_a_note_with_the_claim() {
    let w = World::tagged();
    let note = Bytes::from_slice(&w.env, b"sealed");
    let proof = w.proof("found", &w.finder);
    w.app.found(
        &w.tag,
        &w.finder,
        &keys(&w.env, &w.finder_chat),
        &note,
        &proof,
    );
    let notes = w.chat().notes;
    assert_eq!(notes.len(), 1);
    assert_eq!(notes.get_unchecked(0).body, note);
    assert!(!notes.get_unchecked(0).from_owner);
}

#[test]
fn a_note_that_is_too_long_stops_the_claim() {
    let w = World::tagged();
    let long = Bytes::from_slice(&w.env, &[0; MAX_NOTE_BYTES as usize + 1]);
    let proof = w.proof("found", &w.finder);
    assert_eq!(
        w.app.try_found(
            &w.tag,
            &w.finder,
            &keys(&w.env, &w.finder_chat),
            &long,
            &proof
        ),
        Err(Ok(Error::BadNote))
    );
    assert_eq!(w.state().finder, None);
}

#[test]
fn the_private_label_is_kept_and_has_a_limit() {
    let w = World::new();
    let proof = w.proof("register", &w.owner);
    let long = Bytes::from_slice(&w.env, &[0; MAX_LABEL_BYTES as usize + 1]);
    assert_eq!(
        w.app.try_register(
            &w.owner,
            &w.tag,
            &long,
            &keys(&w.env, &w.owner_chat),
            &proof
        ),
        Err(Ok(Error::BadLabel))
    );
    let label = Bytes::from_slice(&w.env, b"sealed");
    w.app.register(
        &w.owner,
        &w.tag,
        &label,
        &keys(&w.env, &w.owner_chat),
        &proof,
    );
    w.app.add_reward(&w.tag, &40);
    w.scan(&w.finder);
    w.app.pay(&w.tag, &w.finder);
    assert_eq!(w.state().label, label);
}

#[test]
fn notes_have_limits_and_do_not_reach_the_next_finder() {
    let w = World::tagged();
    w.scan(&w.finder);
    let long = Bytes::from_slice(&w.env, &[0; MAX_NOTE_BYTES as usize + 1]);
    assert_eq!(w.say(false, 1, &long), Err(Error::BadNote));
    assert_eq!(w.say(false, 1, &Bytes::new(&w.env)), Err(Error::BadNote));
    for i in 0..=MAX_NOTES as u8 {
        let body = Bytes::from_slice(&w.env, &[i + 1]);
        assert_eq!(w.say(false, i as u64 + 1, &body), Ok(()));
    }
    let notes = w.chat().notes;
    assert_eq!(notes.len(), MAX_NOTES);
    assert_eq!(notes.get_unchecked(0).body.get_unchecked(0), 2);
    w.wait(CLAIM_WINDOW);
    w.scan(&Address::generate(&w.env));
    assert_eq!(w.chat().notes.len(), 0);
}

#[test]
fn retire_only_when_nothing_is_at_stake() {
    let w = World::tagged();
    w.app.add_reward(&w.tag, &40);
    assert_eq!(w.app.try_retire(&w.tag), Err(Ok(Error::RewardLocked)));
    w.app.take_back(&w.tag);
    w.scan(&w.finder);
    assert_eq!(w.app.try_retire(&w.tag), Err(Ok(Error::ClaimOpen)));
    w.app.drop_claim(&w.tag);
    w.app.retire(&w.tag);
    assert_eq!(w.app.get(&w.tag), None);
    assert_eq!(w.app.tags_of(&w.owner).len(), 0);
}

#[test]
fn unknown_tag() {
    let w = World::new();
    assert_eq!(w.app.get(&w.tag), None);
    assert_eq!(
        w.app.try_add_reward(&w.tag, &5),
        Err(Ok(Error::TagNotFound))
    );
}

#[test]
fn one_person_cannot_hold_endless_tags() {
    let mut w = World::new();
    w.env.cost_estimate().budget().reset_unlimited();
    for i in 0..=MAX_TAGS {
        let mut seed = [9; 32];
        seed[0] = i as u8;
        w.secret = SigningKey::from_bytes(&seed);
        w.tag = BytesN::from_array(&w.env, &w.secret.verifying_key().to_bytes());
        let result = w.app.try_register(
            &w.owner,
            &w.tag,
            &Bytes::new(&w.env),
            &keys(&w.env, &w.owner_chat),
            &w.proof("register", &w.owner),
        );
        if i < MAX_TAGS {
            assert_eq!(result, Ok(Ok(())));
        } else {
            assert_eq!(result, Err(Ok(Error::TooManyTags)));
        }
    }
}

#[test]
fn paying_leaves_a_public_record() {
    let w = World::tagged();
    w.app.add_reward(&w.tag, &40);
    w.scan(&w.finder);
    w.app.pay(&w.tag, &w.finder);
    let events = w.env.events().all().filter_by_contract(&w.app.address);
    assert_eq!(events.events().len(), 1);
}
