#![no_std]
//! Free pretend dollars for trying Veetag on Stellar's test network. They are
//! worth nothing. This contract is the asset's admin, so anyone can collect
//! some without asking us. It must never be used on the main network.

use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, token::StellarAssetClient, Address, Env,
};

/// 50 test dollars, in units of 0.0000001.
pub const AMOUNT: i128 = 50 * 10_000_000;
pub const WAIT: u64 = 24 * 60 * 60;

#[contracttype]
enum DataKey {
    Token,
    Last(Address),
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    AlreadyCollectedToday = 1,
}

#[contract]
pub struct TestDollars;

#[contractimpl]
impl TestDollars {
    pub fn __constructor(env: Env, token: Address) {
        env.storage().instance().set(&DataKey::Token, &token);
    }

    /// Collect 50 test dollars, once a day.
    pub fn collect(env: Env, to: Address) -> Result<i128, Error> {
        to.require_auth();
        let now = env.ledger().timestamp();
        let key = DataKey::Last(to.clone());
        let last: Option<u64> = env.storage().persistent().get(&key);
        if last.is_some_and(|last| now < last + WAIT) {
            return Err(Error::AlreadyCollectedToday);
        }
        env.storage().persistent().set(&key, &now);
        let life = env.storage().max_ttl();
        env.storage().instance().extend_ttl(life / 2, life);
        StellarAssetClient::new(&env, &Self::token(env.clone())).mint(&to, &AMOUNT);
        Ok(AMOUNT)
    }

    pub fn token(env: Env) -> Address {
        env.storage().instance().get(&DataKey::Token).unwrap()
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::{
        testutils::{Address as _, Ledger as _},
        token::TokenClient,
    };

    fn setup() -> (Env, TestDollarsClient<'static>, TokenClient<'static>) {
        let env = Env::default();
        env.mock_all_auths();
        env.ledger().set_timestamp(1_000_000);
        let asset = env
            .register_stellar_asset_contract_v2(Address::generate(&env))
            .address();
        let app = TestDollarsClient::new(&env, &env.register(TestDollars, (asset.clone(),)));
        StellarAssetClient::new(&env, &asset).set_admin(&app.address);
        let money = TokenClient::new(&env, &asset);
        (env, app, money)
    }

    #[test]
    fn collect_once_a_day() {
        let (env, app, money) = setup();
        let me = Address::generate(&env);
        assert_eq!(app.collect(&me), AMOUNT);
        assert_eq!(money.balance(&me), AMOUNT);
        assert_eq!(app.try_collect(&me), Err(Ok(Error::AlreadyCollectedToday)));
        env.ledger().set_timestamp(1_000_000 + WAIT);
        app.collect(&me);
        assert_eq!(money.balance(&me), AMOUNT * 2);
    }

    #[test]
    fn one_person_does_not_block_another() {
        let (env, app, money) = setup();
        app.collect(&Address::generate(&env));
        let me = Address::generate(&env);
        app.collect(&me);
        assert_eq!(money.balance(&me), AMOUNT);
    }

    #[test]
    fn cannot_collect_for_someone_else() {
        let (env, app, money) = setup();
        let me = Address::generate(&env);
        env.set_auths(&[]);
        assert!(app.try_collect(&me).is_err());
        assert_eq!(money.balance(&me), 0);
    }
}
