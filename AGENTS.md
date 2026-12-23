# Working on Veetag

A lost-item tag with a reward locked on Stellar. The README explains the product.

## Run it

Play the whole story on Stellar's test network (Node 22.12 or newer). It exits with an error if any balance is wrong:

```
cd live && npm install && npm run live
```

Run every contract test (Rust, version pinned in `rust-toolchain.toml`):

```
cargo test
```

Build what Stellar runs, using Stellar CLI 30.0.1:

```
stellar contract build --locked --optimize=false
```

Behind a proxy, set `NODE_USE_ENV_PROXY=1` for the `live` scripts.

## Where things are

- `contracts/veetag/src/lib.rs`: every rule about the money
- `contracts/veetag/src/types.rs`: stored data, limits, errors and events
- `contracts/veetag/src/test.rs`: one test per rule, including cheating attempts
- `contracts/veetag/src/test_random.rs`: random games that check no money is lost
- `contracts/test-dollars`: free pretend dollars, test network only
- `live/testnet.json`: the live addresses and the hash of the deployed code
- `live/story.js`: the full story, start to finish
- `live/tag.js`: what a sticker signs. `tag.test.js` and `test.rs` share the same values

## Rules that must stay true

1. The contract holds exactly the sum of all tag rewards.
2. While a claim is open, the owner cannot take the reward back.
3. After the owner asks for it back, they wait at most one claim window.
4. Only the owner can pay, and only the finder named in the claim.
5. No admin, no fee, no upgrade.

If you change a rule, change its test first. Before finishing, run `cargo fmt`, `cargo clippy --all-targets -- -D warnings`, `cargo test`, and `npm test` in `live`.

## Not true yet

The contract is not audited and is not on the main network. The web app in `app/` works on the test network only. Don't describe either as ready for real money.
