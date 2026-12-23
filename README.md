# Veetag

**Tag it for free. Pay only when it comes back.**

You leave your bag on a bus. Someone kind picks it up and wants to return it. They have no idea whose it is, and "handsome reward" on a poster has let people down before.

Veetag is a sticker for the things you'd hate to lose. The finder scans it, sees a reward that is really there, and gets paid the moment they hand your bag back.

## How it works

1. **Tag it.** Name your item, print the sticker, stick it on. This costs nothing.
2. **Lose it?** Lock a reward. Anyone who scans the sticker can see it's there.
3. **Someone finds it.** They scan, tap "I found it" and leave you a note.
4. **Meet.** You see your bag, you tap Pay, their phone says Paid, they hand it over.

Nobody finds it? Take all your money back.

## Why both sides can trust it

The reward sits in a contract on Stellar. We can't touch it, and neither can anyone else.

| | |
|---|---|
| **For the finder** | Once you say you found it, the owner can't take the reward back for three days. Keep hold of the item until your phone says Paid. |
| **For the owner** | Only you can release the money, and only to the finder you're meeting. A false claim ends after three days and can't be repeated once you've asked for your money back. |

## What Veetag can't do

- **It won't stop a thief.** It gives an honest person a reason and a way to return something.
- **It can't see who is holding the item.** A finder who hands it over before seeing Paid is relying on the owner's word.
- **A photo of a sticker can open a false claim.** That can delay the owner's refund by up to three days. It can never move the money.

## See it happen

The reward contract is live on Stellar's test network, using pretend dollars. This is one full story, and every step is public:

| What happened | Proof |
|---|---|
| Ada tags her bag, for free | [Tag](https://stellar.expert/explorer/testnet/tx/c1561ac5bfb57ac63fec120816ebec2a273a48460f8f31f8492fc56f4c96e0f1) |
| She loses it and locks $10 | [Reward](https://stellar.expert/explorer/testnet/tx/ecc6d550db2e4cd6cccdcc8bd58cdbae049f4c58419ea49e2ca41306a1211ba0) |
| Bola scans it and says "I found it" | [Found](https://stellar.expert/explorer/testnet/tx/3f5a825517997074b59f764e0371defceb45757c2b0fa0fe268338d3b959984d) |
| Ada tries to take the money back too early and has to wait | [Not yet](https://stellar.expert/explorer/testnet/tx/edc1882062f18a8c5d115af79c56f6e67db9f02543f6a67761620cd0d5092006) |
| They meet and Bola is paid $10 | [Paid](https://stellar.expert/explorer/testnet/tx/d2724f7943cc570c6dab102a5f30fbc3475f69bfbd141f7a45179259c88657e5) |
| Lost again, never found, all the money returns | [Money back](https://stellar.expert/explorer/testnet/tx/e3aaaac7bb406ea8c76840b2feb7dde94a6edd3953eaabe8323d89ec4f2a5dba) |

A script played both people here. [See the contract](https://stellar.expert/explorer/testnet/contract/CBG6U6QFLHS5CV24N4SA7YAAPHLEWYQ22X6ON4FJQ65W4EICN3XZTGY4).

## Where it stands

| Part | Status |
|---|---|
| Reward contract | Working, with 34 tests. Not audited. |
| Stellar's test network | Live |
| Web app and stickers | Working on the test network. Not hosted yet. |

## How it compares

Paying a reward for a lost item isn't new. [Recover](https://www.recover.app/) put rewards behind QR codes on Ethereum, Tr3zor runs a lost-and-found network with bounties, and DokiFinder holds rewards for listed items. Veetag starts on the item itself: no listing to match, nothing to pay until something is lost, and rules that protect the finder's trip as well as the owner's money.

## For developers

**Play the whole story yourself.** You need [Node](https://nodejs.org) 22.12 or newer. This creates two new people on the test network, runs every step, checks every balance and links to each transaction:

```
cd live
npm install
npm run live
```

**Run the tests.** You need [Rust](https://rustup.rs):

```
cargo test
```

One test plays random moves by an owner and three finders, up to 40 at a time over 128 games. After every move it checks that no money appeared, vanished or got stuck.

| Call | Who signs | What it does |
|---|---|---|
| `register` | Owner | Puts a new tag in their name |
| `add_reward` | Owner | Locks a reward, or adds to it |
| `found` | Finder | Opens a three-day claim, using the sticker's key |
| `leave_note` | Owner or finder | Leaves an encrypted note |
| `pay` | Owner | Sends the whole reward to the named finder |
| `take_back` | Owner | Returns the reward, or stops new claims until this one ends |
| `drop_claim` | Finder | Gives up the claim |
| `retire` | Owner | Deletes an empty tag |

There is no admin, no fee and no way to upgrade the contract. The code is in [`contracts/veetag/src/lib.rs`](contracts/veetag/src/lib.rs).

The pretend dollars come from a second small contract, [`test-dollars`](contracts/test-dollars/src/lib.rs), which gives anyone $50 a day. The account that issued them is locked, so we can't print any for ourselves.

## Licence

[MIT](LICENSE). Design by Estee.
