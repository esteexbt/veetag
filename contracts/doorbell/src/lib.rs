#![no_std]
//! Where to send a notification to each side of a Veetag chat. A bell is named by
//! that side's chat signing key, which the other side already has. What is written
//! on it is locked in the app first, so only they can read it. This contract never
//! touches money.

use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, symbol_short, xdr::ToXdr, Bytes, BytesN,
    Env, Vec,
};

/// Room for a few devices.
pub const MAX_BYTES: u32 = 2048;
/// About 60 days, in ledgers. The app hangs a bell again long before that.
const LIFE: u32 = 60 * 24 * 60 * 12;

#[contracttype]
#[derive(Clone)]
struct Bell {
    number: u64,
    address: Bytes,
}

/// Something to write on a bell. `proof` is the bell's own key over what is written and
/// its `number`, which must be higher than the last, so an old one can't be put back.
#[contracttype]
#[derive(Clone)]
pub struct Notice {
    pub bell: BytesN<32>,
    pub number: u64,
    pub address: Bytes,
    pub proof: BytesN<64>,
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    TooLong = 1,
    Old = 2,
}

#[contract]
pub struct Doorbell;

#[contractimpl]
impl Doorbell {
    /// Write on several bells at once, so a phone with many tags is ready in one step.
    /// All of them are written, or none. Anyone may deliver them. An empty `address`
    /// turns a bell off.
    pub fn hang(env: Env, notices: Vec<Notice>) -> Result<(), Error> {
        for notice in notices {
            Self::write(&env, notice)?;
        }
        env.storage().instance().extend_ttl(LIFE / 2, LIFE);
        Ok(())
    }

    /// What is written on a bell. Empty if it was never hung, or is off.
    pub fn read(env: Env, bell: BytesN<32>) -> Bytes {
        let kept: Option<Bell> = env.storage().temporary().get(&bell);
        kept.map_or(Bytes::new(&env), |bell| bell.address)
    }

    fn write(env: &Env, notice: Notice) -> Result<(), Error> {
        let Notice {
            bell,
            number,
            address,
            proof,
        } = notice;
        if address.len() > MAX_BYTES {
            return Err(Error::TooLong);
        }
        let last: Option<Bell> = env.storage().temporary().get(&bell);
        if last.is_some_and(|last| number <= last.number) {
            return Err(Error::Old);
        }
        let message = (
            symbol_short!("bell"),
            env.current_contract_address(),
            bell.clone(),
            number,
            address.clone(),
        )
            .to_xdr(env);
        env.crypto().ed25519_verify(&bell, &message, &proof);
        env.storage()
            .temporary()
            .set(&bell, &Bell { number, address });
        env.storage().temporary().extend_ttl(&bell, LIFE / 2, LIFE);
        Ok(())
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use ed25519_dalek::{Signer, SigningKey};
    use soroban_sdk::{bytes, vec};

    fn setup() -> (Env, DoorbellClient<'static>, SigningKey, BytesN<32>) {
        let env = Env::default();
        let app = DoorbellClient::new(&env, &env.register(Doorbell, ()));
        let key = SigningKey::from_bytes(&[7; 32]);
        let bell = BytesN::from_array(&env, &key.verifying_key().to_bytes());
        (env, app, key, bell)
    }

    fn sign(
        env: &Env,
        app: &DoorbellClient,
        key: &SigningKey,
        bell: &BytesN<32>,
        number: u64,
        address: &Bytes,
    ) -> BytesN<64> {
        let message = (
            symbol_short!("bell"),
            app.address.clone(),
            bell.clone(),
            number,
            address.clone(),
        )
            .to_xdr(env);
        let raw: std::vec::Vec<u8> = message.iter().collect();
        BytesN::from_array(env, &key.sign(&raw).to_bytes())
    }
    extern crate std;

    fn notice(bell: &BytesN<32>, number: u64, address: &Bytes, proof: &BytesN<64>) -> Notice {
        Notice {
            bell: bell.clone(),
            number,
            address: address.clone(),
            proof: proof.clone(),
        }
    }

    #[test]
    fn hang_change_and_turn_off() {
        let (env, app, key, bell) = setup();
        assert_eq!(app.read(&bell), Bytes::new(&env));
        for (number, address) in [
            (1, bytes!(&env, 0x0102)),
            (2, bytes!(&env, 0x03)),
            (3, Bytes::new(&env)),
        ] {
            let proof = sign(&env, &app, &key, &bell, number, &address);
            app.hang(&vec![&env, notice(&bell, number, &address, &proof)]);
            assert_eq!(app.read(&bell), address);
        }
    }

    #[test]
    fn an_old_one_cannot_be_put_back() {
        let (env, app, key, bell) = setup();
        let address = bytes!(&env, 0x01);
        let proof = sign(&env, &app, &key, &bell, 5, &address);
        app.hang(&vec![&env, notice(&bell, 5, &address, &proof)]);
        assert_eq!(
            app.try_hang(&vec![&env, notice(&bell, 5, &address, &proof)]),
            Err(Ok(Error::Old))
        );
    }

    #[test]
    fn nobody_else_can_write_on_it() {
        let (env, app, _, bell) = setup();
        let address = bytes!(&env, 0x01);
        let stranger = SigningKey::from_bytes(&[8; 32]);
        let proof = sign(&env, &app, &stranger, &bell, 1, &address);
        assert!(app
            .try_hang(&vec![&env, notice(&bell, 1, &address, &proof)])
            .is_err());
        assert_eq!(app.read(&bell), Bytes::new(&env));
    }

    #[test]
    fn a_signature_covers_exactly_what_is_written() {
        let (env, app, key, bell) = setup();
        let proof = sign(&env, &app, &key, &bell, 1, &bytes!(&env, 0x01));
        assert!(app
            .try_hang(&vec![&env, notice(&bell, 1, &bytes!(&env, 0x02), &proof)])
            .is_err());
        assert!(app
            .try_hang(&vec![&env, notice(&bell, 2, &bytes!(&env, 0x01), &proof)])
            .is_err());
    }

    #[test]
    fn many_at_once_or_none() {
        let (env, app, _, _) = setup();
        let address = bytes!(&env, 0x01);
        let ring = |seed: u8, number: u64| {
            let key = SigningKey::from_bytes(&[seed; 32]);
            let bell = BytesN::from_array(&env, &key.verifying_key().to_bytes());
            let proof = sign(&env, &app, &key, &bell, number, &address);
            notice(&bell, number, &address, &proof)
        };
        let all = vec![&env, ring(1, 1), ring(2, 1), ring(3, 1)];
        app.hang(&all);
        for one in all {
            assert_eq!(app.read(&one.bell), address);
        }
        // One of these is old, so the new one isn't written either.
        let fresh = ring(4, 1);
        assert_eq!(
            app.try_hang(&vec![&env, fresh.clone(), ring(1, 1)]),
            Err(Ok(Error::Old))
        );
        assert_eq!(app.read(&fresh.bell), Bytes::new(&env));
    }

    #[test]
    fn it_cannot_be_used_to_store_a_lot() {
        let (env, app, key, bell) = setup();
        let address = Bytes::from_slice(&env, &[0; MAX_BYTES as usize + 1]);
        let proof = sign(&env, &app, &key, &bell, 1, &address);
        assert_eq!(
            app.try_hang(&vec![&env, notice(&bell, 1, &address, &proof)]),
            Err(Ok(Error::TooLong))
        );
    }
}
