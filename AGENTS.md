# Working on Veetag

A lost-item tag. Whoever finds the item scans it and chats with the owner, who can also lock a reward on Stellar. The README explains the product.

## Run it

Play the whole story on Stellar's test network (Node 22.18 or newer). It exits with an error if any balance is wrong:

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

Before finishing work on the app, run these in `app`. The tests need Node 22.18 or newer.

```
npm run format
npm run check
npm test
npm run build
```

Behind a proxy, set `NODE_USE_ENV_PROXY=1` for the `live` scripts.

## How the code is written

- Names are plain words, the ones the app uses. A comment says why, not what.
- A page changes at once and passes `behind` a way to undo it. It never waits for Stellar with the person watching, except to say Paid.
- Errors people can cause get words in `problems.ts`, and a test.
- `!` is used where something is known to be there, like a canvas once its page is up. The linter allows it for that.

## Where things are

- `contracts/veetag/src/lib.rs`: every rule about the money
- `contracts/veetag/src/types.rs`: stored data, limits, errors and events
- `contracts/veetag/src/test.rs`: one test per rule, including cheating attempts
- `contracts/veetag/src/test_random.rs`: random games that check no money is lost
- `contracts/doorbell`: where to send each side's notifications, locked. It never touches money
- `contracts/test-dollars`: free pretend dollars, test network only

The app, in `app/src`. Each file has one job, said in its first lines.

- `App.tsx`: which page is open. `nav.ts` moves between them
- `screens/`: one file for each page
- `ui/`: what pages are made of. `liquid.ts` and `useGlass.ts` are the glass: one WebGL surface draws every page
- `styles/`: in the order `index.css` lists them, which decides which rule wins
- `things.ts`: this person's tags, money and finds, as the pages use them
- `live.ts`: keeps what's on screen fresh, and undoes a change if Stellar says no. `kept.ts` is what it remembers, `safe.ts` is where chats are kept, locked
- `said.ts`: the mark that turns an owner's message into "it is back with me"
- `post.ts`: messages on their way. Each goes to the other phone and to Stellar at the same moment, and waits here until it is final. `unread.ts` counts the new ones
- `newest.ts`: moves an app left open to the newest version when someone comes back to it
- `problems.ts`: what people are told when something goes wrong. A contract's error is a number that means different things in different contracts, so `errors.ts` keeps which action it came from
- `link.ts`: what is written in a sticker's code
- `feel.ts`: the small buzzes, on phones that allow it

What talks to Stellar, in `app/src/chain`. Pages only ever import `index.ts`, and it loads after the first page is up.

- `tags.ts`, `chats.ts`, `bells.ts`, `money.ts`: every contract call the app makes. `history.ts` reads what happened to someone's money
- `sticker.ts`, `note.ts`: reading a tag or a chat, and proving you hold the sticker. `api/try.ts` uses these too, so they never touch a passkey
- `act.ts`: writes out what is signed and gets the signature. `line.ts` sends signed things in order
- `wallet.ts`: signing in. `passkey.ts` is the only file that asks for a fingerprint or keeps what comes back
- `seal.ts` and `keys.ts`: lock names and messages. `test/chat.test.js` checks who can read them

Everything else in `app`:

- `src/picture/hide.ts` hides a tag in a picture and `read.ts` finds it again. `snap.ts` takes the pretend photos each one is tried in
- `src/ring/bell.ts`: turns notifications on and off on this phone. `lock.ts` locks one for another phone
- `public/sw.js`: shows notifications when the app is closed, and nothing else
- `api/send.ts`: pays fees, only for Veetag's own signed actions. `api/ring.ts` carries locked notifications. `api/try.ts` is the owner in the practice story at `/try`, and signs only with accounts of its own. `api/purse.ts` waits for a payment to land and tells whoever got it. `api/_guard.ts` is what they all check first, and `api/_push.ts` hands a notification to Google or Apple
- `src/screens/Legal.tsx`: the privacy policy and the terms. Change them in the same commit as anything they describe

The scripts in `live`:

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
10. A picture that was printed keeps working. Nothing marked KEEP in `app/src/picture` may change, nor `secretOf` in `seal.ts`.
11. People's pictures never leave their phone.
12. A notification shows an amount only if our server saw the payment on Stellar and signed it for that phone. Never let one phone tell another it has been paid.
13. A blank sticker's secret is made on the page that prints it, and is never sent or saved.

If you change a rule, change its test first. Before finishing, run `cargo fmt`, `cargo clippy --all-targets -- -D warnings`, `cargo test`, and `npm test` in `live`.

## Not true yet

The contract is not audited and is not on the main network. The web app at myveetag.vercel.app runs on the test network only. Don't describe either as ready for real money.
