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

Run the web app. On your own computer it makes throwaway accounts to pay the fees. Hosted, it needs `SPONSOR_SEED`: 32 or more random characters, never committed.

```
npm install && npm run dev
```

Before finishing work on the app, run `npm test` and `npm run build` in `app`. The tests need Node 22.18 or newer.

Behind a proxy, set `NODE_USE_ENV_PROXY=1` for the `live` scripts.

## Where things are

- `contracts/veetag/src/lib.rs`: every rule about the money
- `contracts/veetag/src/types.rs`: stored data, limits, errors and events
- `contracts/veetag/src/test.rs`: one test per rule, including cheating attempts
- `contracts/veetag/src/test_random.rs`: random games that check no money is lost
- `contracts/doorbell`: where to send each side's notifications, locked. It never touches money
- `contracts/test-dollars`: free pretend dollars, test network only
- `app/src/chain/wallet.ts`: passkeys, signing, and the line that signed actions wait in
- `app/src/chain/tags.ts`: every contract call the app makes
- `app/src/chain/seal.ts`: locks names and messages. `app/test/chat.test.js` checks who can read them
- `app/src/picture/hidden.ts`: hides a tag in a picture and reads it back. `app/test/picture.test.js` tests it
- `app/src/picture/pictures.ts`: opens what people choose, and keeps their pictures on their phone
- `app/src/ring/bell.ts`: turns notifications on and off on this phone. `lock.ts` locks one for another phone
- `app/public/sw.js`: shows notifications when the app is closed, and nothing else
- `app/api/ring.ts`: carries locked notifications to push services. `app/test/ring.test.js` tests it
- `app/src/safe.ts`: keeps chats on the phone, locked, so they open at once
- `app/src/screens/Legal.tsx`: the privacy policy and the terms. Change them in the same commit as anything they describe
- `app/src/state.ts`: pages, what is kept on the phone, and changes shown before Stellar confirms
- `app/src/ui/liquid.ts`: the glass. One WebGL surface draws every page
- `app/api/send.ts`: pays fees, only for Veetag's own signed actions
- `live/deploy.js`: puts the contracts on the test network. `npm run deploy -- veetag` replaces only Veetag, and `-- doorbell` only the doorbell. Copy `live/testnet.json` to `app/src/chain/testnet.json` afterwards
- `live/testnet.json`: the live addresses and the hash of the deployed code
- `live/story.js`: the full story, start to finish
- `live/tag.js`: what a sticker signs. `tag.test.js` and `test.rs` share the same values

## Rules that must stay true

1. The contract holds exactly the sum of all tag rewards.
2. While a claim is open, the owner cannot take the reward back.
3. After the owner asks for it back, they wait at most one claim window.
4. Only the owner can pay, and only the finder named in the claim.
5. No admin, no fee, no upgrade.
6. The app says Paid only after the payment is final on Stellar.
7. A chat key can write notes and nothing else. It never reaches the money.
8. Only the owner and that claim's finder can read a chat. Its words are only ever saved on the phone locked, by `app/src/safe.ts`.
9. The app writes what is signed. It never signs something a server suggested.

10. A picture that was printed keeps working. Nothing marked KEEP in `hidden.ts` may change, nor `secretOf` in `seal.ts`.
11. People's pictures never leave their phone.
12. A notification never says Paid. It sends people to the app, which asks Stellar.

If you change a rule, change its test first. Before finishing, run `cargo fmt`, `cargo clippy --all-targets -- -D warnings`, `cargo test`, and `npm test` in `live`.

## Not true yet

The contract is not audited and is not on the main network. The web app at myveetag.vercel.app runs on the test network only. Don't describe either as ready for real money.
