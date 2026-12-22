# Working on Veetag

A lost-item tag with a reward locked on Stellar. The README explains the product.

## Run it

```
cargo test
```

Rust stable is the only requirement. To build the file Stellar runs:

```
rustup target add wasm32v1-none
cargo build --release --target wasm32v1-none
```

## Where things are

- `contracts/veetag/src/lib.rs`: every rule about the money
- `contracts/veetag/src/types.rs`: stored data, limits, errors and events
- `contracts/veetag/src/test.rs`: one test per rule, including cheating attempts
- `contracts/veetag/src/test_random.rs`: random games that check no money is lost

## Rules that must stay true

1. The contract holds exactly the sum of all tag rewards.
2. While a claim is open, the owner cannot take the reward back.
3. After the owner asks for it back, they wait at most one claim window.
4. Only the owner can pay, and only the finder named in the claim.
5. No admin, no fee, no upgrade.

If you change a rule, change its test first. Before finishing, run `cargo fmt`, `cargo clippy --all-targets -- -D warnings` and `cargo test`.

## Not true yet

The contract is not deployed or audited, and the web app has not been built. Don't describe either as done.
