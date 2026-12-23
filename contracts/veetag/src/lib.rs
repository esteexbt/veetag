#![no_std]
//! Veetag: a tag on your things, and a reward a finder can trust.
//!
//! A tag is an ed25519 key pair. The public key names the tag here. The secret
//! is inside the printed QR code, so signing with it shows someone has seen the
//! sticker. Making a tag costs nothing; the owner adds a reward only when the
//! item is lost.
//!
//! The rules for the money:
//! 1. Only the owner can pay a finder, and only the finder named in the claim.
//! 2. While a claim is open the owner cannot take the reward back.
//! 3. A claim lasts three days. Once the owner asks for the reward back no new
//!    claim can start, so nobody can hold the money for longer than that.
//! 4. There is no admin, no fee and no upgrade. Nobody else can move a reward.

mod types;

#[cfg(test)]
mod test;
#[cfg(test)]
mod test_random;

use soroban_sdk::{
    contract, contractimpl, symbol_short, token::TokenClient, vec, xdr::ToXdr, Address, Bytes,
    BytesN, Env, Symbol, Vec,
};

pub use types::*;

#[contract]
pub struct Veetag;

#[contractimpl]
impl Veetag {
    /// `token` is the only asset rewards can be paid in. It cannot be changed.
    pub fn __constructor(env: Env, token: Address) {
        env.storage().instance().set(&DataKey::Token, &token);
    }

    /// Put a new tag in the owner's name. `proof` is the tag key's signature,
    /// so nobody can register a sticker they have not seen.
    pub fn register(
        env: Env,
        owner: Address,
        tag: BytesN<32>,
        label: Bytes,
        proof: BytesN<64>,
    ) -> Result<(), Error> {
        owner.require_auth();
        if label.len() > MAX_LABEL_BYTES {
            return Err(Error::BadLabel);
        }
        let key = DataKey::Tag(tag.clone());
        if env.storage().persistent().has(&key) {
            return Err(Error::TagExists);
        }
        check_proof(&env, &tag, symbol_short!("register"), &owner, &proof);

        let mut tags = Self::tags_of(env.clone(), owner.clone());
        if tags.len() >= MAX_TAGS {
            return Err(Error::TooManyTags);
        }
        tags.push_back(tag.clone());
        save(&env, &DataKey::TagsOf(owner.clone()), &tags);
        save(
            &env,
            &key,
            &Tag {
                owner: owner.clone(),
                label,
                reward: 0,
                finder: None,
                claim_ends: 0,
                closing: false,
                returns: 0,
            },
        );
        Registered { tag, owner }.publish(&env);
        Ok(())
    }

    /// Lock a reward, or add to it. Returns the new total.
    ///
    /// If someone is already holding the item, their three days start again, so
    /// a finder who came before the reward gets the full time to hand it over.
    pub fn add_reward(env: Env, tag: BytesN<32>, amount: i128) -> Result<i128, Error> {
        let mut state = load(&env, &tag)?;
        state.owner.require_auth();
        if amount <= 0 {
            return Err(Error::BadAmount);
        }
        state.reward = state.reward.checked_add(amount).ok_or(Error::BadAmount)?;
        state.closing = false;
        if claim_is_open(&env, &state) {
            state.claim_ends = env.ledger().timestamp() + CLAIM_WINDOW;
        }
        save(&env, &DataKey::Tag(tag.clone()), &state);
        token(&env).transfer(&state.owner, env.current_contract_address(), &amount);
        RewardAdded {
            tag,
            added: amount,
            total: state.reward,
        }
        .publish(&env);
        Ok(state.reward)
    }

    /// Say "I found it". Works before there is a reward, so an owner who has
    /// not noticed yet can still be told. `note` is the first note, or empty.
    /// Returns when the claim ends.
    pub fn found(
        env: Env,
        tag: BytesN<32>,
        finder: Address,
        note: Bytes,
        proof: BytesN<64>,
    ) -> Result<u64, Error> {
        finder.require_auth();
        let mut state = load(&env, &tag)?;
        if finder == state.owner {
            return Err(Error::OwnerCannotClaim);
        }
        if claim_is_open(&env, &state) {
            return Err(Error::ClaimOpen);
        }
        if state.closing {
            return Err(Error::RewardClosing);
        }
        check_proof(&env, &tag, symbol_short!("found"), &finder, &proof);

        let claim_ends = env.ledger().timestamp() + CLAIM_WINDOW;
        state.finder = Some(finder.clone());
        state.claim_ends = claim_ends;
        save(&env, &DataKey::Tag(tag.clone()), &state);
        clear_notes(&env, &tag);
        if !note.is_empty() {
            add_note(&env, &tag, false, note)?;
        }
        Found {
            tag,
            finder,
            claim_ends,
        }
        .publish(&env);
        Ok(claim_ends)
    }

    /// The finder gives up their claim.
    pub fn drop_claim(env: Env, tag: BytesN<32>) -> Result<(), Error> {
        let mut state = load(&env, &tag)?;
        let finder = state.finder.take().ok_or(Error::NoClaim)?;
        finder.require_auth();
        save(&env, &DataKey::Tag(tag.clone()), &state);
        clear_notes(&env, &tag);
        ClaimDropped { tag, finder }.publish(&env);
        Ok(())
    }

    /// The handover. The owner has the item in front of them and pays the whole
    /// reward to the finder they name. A finder whose claim has run out can
    /// still be paid.
    pub fn pay(env: Env, tag: BytesN<32>, finder: Address) -> Result<i128, Error> {
        let mut state = load(&env, &tag)?;
        state.owner.require_auth();
        if state.finder.take().ok_or(Error::NoClaim)? != finder {
            return Err(Error::WrongFinder);
        }
        if state.reward == 0 {
            return Err(Error::NoReward);
        }
        let amount = state.reward;
        state.reward = 0;
        state.closing = false;
        state.returns += 1;
        save(&env, &DataKey::Tag(tag.clone()), &state);
        clear_notes(&env, &tag);
        token(&env).transfer(&env.current_contract_address(), &finder, &amount);
        Paid {
            tag,
            finder,
            amount,
        }
        .publish(&env);
        Ok(amount)
    }

    /// Ask for the reward back. With no open claim it returns at once.
    /// Otherwise new claims stop, and the owner asks again when this one ends.
    pub fn take_back(env: Env, tag: BytesN<32>) -> Result<TakeBack, Error> {
        let mut state = load(&env, &tag)?;
        state.owner.require_auth();
        if state.reward == 0 {
            return Err(Error::NoReward);
        }
        let key = DataKey::Tag(tag.clone());
        if claim_is_open(&env, &state) {
            state.closing = true;
            save(&env, &key, &state);
            Closing {
                tag,
                until: state.claim_ends,
            }
            .publish(&env);
            return Ok(TakeBack::WaitUntil(state.claim_ends));
        }
        let amount = state.reward;
        state.reward = 0;
        state.closing = false;
        state.finder = None;
        save(&env, &key, &state);
        clear_notes(&env, &tag);
        token(&env).transfer(&env.current_contract_address(), &state.owner, &amount);
        TakenBack { tag, amount }.publish(&env);
        Ok(TakeBack::Done(amount))
    }

    /// Leave a note for the other side. Only the owner and the current finder
    /// can write. The app encrypts notes before they get here.
    pub fn leave_note(
        env: Env,
        tag: BytesN<32>,
        author: Address,
        body: Bytes,
    ) -> Result<(), Error> {
        author.require_auth();
        let state = load(&env, &tag)?;
        let finder = state.finder.ok_or(Error::NoClaim)?;
        let from_owner = author == state.owner;
        if !from_owner && author != finder {
            return Err(Error::WrongFinder);
        }
        add_note(&env, &tag, from_owner, body)
    }

    /// Delete a tag the owner no longer uses. Not while it holds a reward or
    /// someone has an open claim.
    pub fn retire(env: Env, tag: BytesN<32>) -> Result<(), Error> {
        let state = load(&env, &tag)?;
        state.owner.require_auth();
        if state.reward > 0 {
            return Err(Error::RewardLocked);
        }
        if claim_is_open(&env, &state) {
            return Err(Error::ClaimOpen);
        }
        let mut tags = Self::tags_of(env.clone(), state.owner.clone());
        if let Some(i) = tags.first_index_of(&tag) {
            tags.remove(i);
        }
        save(&env, &DataKey::TagsOf(state.owner), &tags);
        env.storage()
            .persistent()
            .remove(&DataKey::Tag(tag.clone()));
        clear_notes(&env, &tag);
        Ok(())
    }

    /// Everything the page behind a scan needs. `None` if it is not registered.
    pub fn get(env: Env, tag: BytesN<32>) -> Option<Tag> {
        env.storage().persistent().get(&DataKey::Tag(tag))
    }

    pub fn notes(env: Env, tag: BytesN<32>) -> Vec<Note> {
        env.storage()
            .persistent()
            .get(&DataKey::Notes(tag))
            .unwrap_or(vec![&env])
    }

    /// The owner's tags, so a new phone can list them after signing in.
    pub fn tags_of(env: Env, owner: Address) -> Vec<BytesN<32>> {
        env.storage()
            .persistent()
            .get(&DataKey::TagsOf(owner))
            .unwrap_or(vec![&env])
    }

    pub fn token(env: Env) -> Address {
        env.storage().instance().get(&DataKey::Token).unwrap()
    }
}

fn token(env: &Env) -> TokenClient<'_> {
    TokenClient::new(env, &Veetag::token(env.clone()))
}

fn load(env: &Env, tag: &BytesN<32>) -> Result<Tag, Error> {
    Veetag::get(env.clone(), tag.clone()).ok_or(Error::TagNotFound)
}

/// Save, and keep the entry and the contract alive for as long as the network allows.
fn save<V>(env: &Env, key: &DataKey, value: &V)
where
    V: soroban_sdk::IntoVal<Env, soroban_sdk::Val>,
{
    let life = env.storage().max_ttl();
    let store = env.storage().persistent();
    store.set(key, value);
    store.extend_ttl(key, life / 2, life);
    env.storage().instance().extend_ttl(life / 2, life);
}

fn add_note(env: &Env, tag: &BytesN<32>, from_owner: bool, body: Bytes) -> Result<(), Error> {
    if body.is_empty() || body.len() > MAX_NOTE_BYTES {
        return Err(Error::BadNote);
    }
    let mut notes = Veetag::notes(env.clone(), tag.clone());
    if notes.len() >= MAX_NOTES {
        notes.pop_front();
    }
    notes.push_back(Note {
        from_owner,
        at: env.ledger().timestamp(),
        body,
    });
    save(env, &DataKey::Notes(tag.clone()), &notes);
    NoteLeft {
        tag: tag.clone(),
        from_owner,
    }
    .publish(env);
    Ok(())
}

fn clear_notes(env: &Env, tag: &BytesN<32>) {
    env.storage()
        .persistent()
        .remove(&DataKey::Notes(tag.clone()));
}

fn claim_is_open(env: &Env, state: &Tag) -> bool {
    state.finder.is_some() && env.ledger().timestamp() < state.claim_ends
}

/// The tag key must have signed (action, this contract, this person), so a
/// proof cannot be reused by someone else, on another contract or for another
/// action. Panics if the signature is wrong.
fn check_proof(env: &Env, tag: &BytesN<32>, action: Symbol, who: &Address, proof: &BytesN<64>) {
    let message = (action, env.current_contract_address(), who.clone()).to_xdr(env);
    env.crypto().ed25519_verify(tag, &message, proof);
}
