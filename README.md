<p><a href="https://myveetag.vercel.app"><img src="docs/veetag.png" alt="Lost things come back when there's a reward. Three Veetag screens: a bag's tag, the $10 reward waiting for whoever finds it, and the finder's phone saying Paid."></a></p>

# Veetag

**A free tag for anything you own. Lose it, lock a reward, and pay only when it's back in your hands.**

<p><a href="https://myveetag.vercel.app"><img src="docs/open.svg" height="52" alt="Open Veetag"></a></p>

You leave your bag on a bus. Someone kind picks it up and wants to return it. They have no idea whose it is, and "handsome reward" on a poster has let people down before.

It happens more than you'd think. In a single year, London's buses and trains recorded 294,824 lost things. [Only 15.6% went back to their owners](https://deptford.org/beyond/umbrellas).

Veetag is one sticker that fixes both halves. It tells the finder who to talk to, and shows them a reward that is really there.

<p><img src="docs/story.webp" alt="The whole story on two phones. Ada tags her bag, loses it and locks a $10 reward. Bola finds it, scans the tag and says where he is. They meet, Ada checks her bag and pays, and Bola's phone says Paid."></p>

That is the real app. You can be Bola right now: the tag in the first picture belongs to a lost backpack with $10 of test money waiting on it. Scan it.

## How it works

1. **Tag it.** Name your item, print the sticker, stick it on. This costs nothing.
2. **Lose it?** Lock a reward. Anyone who scans the sticker can see it's there.
3. **Someone finds it.** They scan, tap "I found it" and tell you where they are. There is nothing to install.
4. **Meet.** You see your bag, you tap Pay, their phone says Paid, they hand it over.

There's no password, no seed phrase and no fee. Your fingerprint, face or screen lock is the wallet.

<p><img src="docs/tags.webp" alt="A white Veetag sticker that says Found this? Scan me, next to four phone lock screens in blue, orange, purple and green with the same code on them."></p>

A phone or a laptop can wear its tag on the lock screen, in a wallpaper you'd want anyway. The sticker in this picture is that same lost backpack.

## Or make it your own picture

<p><img src="docs/picture.webp" alt="Three stickers showing a cat, a cup of coffee and a rocket at night, and a phone whose lock screen wears the cat. Each says Found this? Scan me at myveetag.vercel.app. There is no QR code on any of them."></p>

There is no QR code in this one. The picture is the tag. Use your face, your cat, your team's badge or a drawing, and Veetag hides the tag inside it.

All of these are one lost travel bag, with another $10 of test money on it. Open [myveetag.vercel.app/scan](https://myveetag.vercel.app/scan) on your phone and point it at any of them. You don't need an account.

A phone's own camera app can't see the hidden tag, only Veetag's scanner can, so the sticker says where to go. If you'd like any camera to work, keep the plain code. It's what every tag starts with.

## Who it's for

People who carry their life around with them: students, commuters, travellers, anyone with a bag, keys, a laptop or a power bank. And the honest stranger who finds it, who today has no way to reach you and no reason to believe you'll pay.

## Where the money can go

<p><img src="docs/reward.webp" alt="A $10 reward is locked in a contract on Stellar that Veetag can't touch. If the item comes back, the owner checks it, taps Pay, and all of it goes to the finder. If it doesn't, all of it goes back to the owner, within 3 days if a finder has already claimed it."></p>

There is no third way out. We can't move the money, and neither can anyone else.

- **The finder is safe to make the trip.** Once they say they found it, the owner can't take the reward back for three days.
- **The owner is safe too.** Only they can release the money, and only to the finder they're meeting. A false claim ends after three days, and can't be repeated once the owner has asked for the money back.

## A private chat that lasts

You agree where to meet inside Veetag, so nobody has to share a phone number.

- **Only you two can read it.** Messages are end-to-end encrypted on your phones. Veetag, Stellar and anyone else who scans the sticker see scrambled bytes.
- **One fingerprint, then just type.** Your phone gets a separate key for each chat. It can write messages and nothing else, so you're never asked for your passkey to say "on my way".
- **It's still there afterwards.** Look back at the day your bag came home, on every phone your passkey reaches.

## Check it yourself

Veetag runs on Stellar's test network, with pretend dollars. Every line here can be confirmed in a minute.

| What we say | Where to see it |
|---|---|
| It's live | [myveetag.vercel.app](https://myveetag.vercel.app) |
| The rules are a real contract | [`CBH4XR5N…B7KYNH`](https://stellar.expert/explorer/testnet/contract/CBH4XR5NQC4KZTHBXQW7ZIPNYQR7GPLTIC4EY27G7BROSPHBKCB7KYNH) |
| Making a tag is free | [Ada tags her bag](https://stellar.expert/explorer/testnet/tx/c6b0c1a2c649e35ed1de55883051e0bb86a794aa909413c8b8e5eba5dc365df6) |
| The reward is locked before anyone looks | [She locks $10](https://stellar.expert/explorer/testnet/tx/9c6d55d2369e284348db184e4315de64425e5e4232f470b8135b5c05e02162d4) |
| Finding it needs the sticker | [Bola scans it and says "I found it"](https://stellar.expert/explorer/testnet/tx/6557df99a7782d48827365303a2d6d6ae95b76ff84940109ab92efa66f36f1cd) |
| Writing a message never touches the wallet | [Ada writes back](https://stellar.expert/explorer/testnet/tx/86f01a9e160f6f4cdc00ba54d199fc6b182bb5f78d0de96b21954687864bee36) |
| The owner can't back out while he's coming | [She tries, and has to wait](https://stellar.expert/explorer/testnet/tx/0063fcfed9ae2aa1bca17d1f268e5c4c05a10da709643895848d82807c65da5f) |
| The finder gets all of it | [Bola is paid $10](https://stellar.expert/explorer/testnet/tx/df09ddf31e4f08892bc5bc6fcc7dcad722e301282a0bd9668c5859ed8bdf94c7) |
| Never found, all of it comes back | [Money back](https://stellar.expert/explorer/testnet/tx/130d841706766f274e3ee8ba5846f758c345a9ca28960a3592bbc0d2acbec777) |

A script played both people in those transactions. You can run it too, with two brand new people.

## How to run

You need [Node](https://nodejs.org) 22.18 or newer. There are no keys, accounts or settings to fill in.

```
git clone https://github.com/esteexbt/veetag
cd veetag
npm install
npm run dev
```

Open `http://localhost:5173`. It talks to the live test network, so tags you make are real there.

**Replay the whole story.** This makes two new people, runs every step in the table above, checks every balance and links to each transaction. It takes about a minute.

```
cd live
npm install
npm run live
```

**Run the tests**, from the main folder. The contract needs [Rust](https://rustup.rs).

```
cargo test
npm --prefix app test
```

The 43 contract tests include the cheating attempts. One of them plays random moves by an owner and three finders, up to 40 at a time over 128 games, and checks after each one that no money appeared, vanished or got stuck. The app's tests cover the promises about private chats.

## What's finished, and what isn't

| Part | Status |
|---|---|
| Reward contract | Working and tested. Not audited. |
| [Web app](https://myveetag.vercel.app), stickers, wallpapers, chat | Live on the test network |
| Passkey wallets | Working. The [wallet kit](https://github.com/stellar/smart-account-kit) they use isn't audited either. |
| Real money | Not yet. Audits and backup passkeys come first. |

And some things Veetag can't do:

- **It won't stop a thief.** It gives an honest person a reason and a way to return something.
- **It can't see who is holding the item.** A finder who hands it over before seeing Paid is relying on the owner's word.
- **A photo of a sticker can open a false claim.** That can delay the owner's refund by up to three days. It can never move the money.
- **It can't reset your passkey.** Your phone's password manager can move it to a new phone. If it's gone for good, so is the account, because a back door for you would be a back door for us.
- **Stellar can see that two people wrote to each other, and when.** It can't see what they said.

## How it compares

Paying a reward for a lost item isn't new. [Recover](https://www.recover.app/) put rewards behind QR codes on Ethereum, Tr3zor runs a lost-and-found network with bounties, and DokiFinder holds rewards for listed items. Veetag starts on the item itself: no listing to match, nothing to pay until something is lost, and rules that protect the finder's trip as well as the owner's money.

## How it's built

| Call | Who signs | What it does |
|---|---|---|
| `register` | Owner | Puts a new tag in their name |
| `add_reward` | Owner | Locks a reward, or adds to it |
| `found` | Finder | Opens a three-day claim and a chat, using the sticker's key |
| `leave_note` | Either side's chat key | Leaves an encrypted message |
| `pay` | Owner | Sends the whole reward to the named finder |
| `take_back` | Owner | Returns the reward, or stops new claims until this one ends |
| `drop_claim` | Finder | Gives up the claim |
| `change_keys` | Finder | Carries on a chat from a new phone |
| `retire` | Owner | Deletes an empty tag and its chats |

There is no admin, no fee and no way to upgrade the contract. The code is in [`contracts/veetag/src/lib.rs`](contracts/veetag/src/lib.rs).

**How a chat is locked.** Each side publishes an X25519 key through the contract, signed by their own wallet. Each phone combines its secret with the other's public key, HKDF-SHA-256 turns the result into one key for that chat, and AES-256-GCM locks every message with it. The secrets follow from each person's passkey, so a chat opens on their other phones. If a passkey can't share a secret, the chat stays on the phone that made it.

Two things to know. Keeping old chats readable means someone who got into your passkey could read them too. And as with any web app, you're trusting the code the site sends you, which is why it's all here: [`app/src/chain/seal.ts`](app/src/chain/seal.ts).

**How a picture hides a tag.** The picture gets slightly lighter and darker in 4,096 small squares, spread so that a thumb or a scratch can't remove any one part of the message. An error-correcting code repairs what a bad photo loses. Before you can print it, the app takes three bad photos of its own work, one far away, one in a dim room and one out of focus, and turns the strength up until all three read. It all happens on your phone, and the picture never leaves it. The code and the reader are ours, written from scratch: [`app/src/picture/hidden.ts`](app/src/picture/hidden.ts).

We tried it on 37 pictures, from photos to cartoons to a blank white square, each in 11 kinds of simulated photo: dark, blurred, tilted, far away, badly printed and so on. 740 of 740 were read, and none as the wrong tag. The one it struggles with is a thumb covering a whole edge, which it reads about half the time (35 of 74). These are simulations. We haven't measured it across many real printers and phones yet.

**How the app stays quick.** Stellar confirms every five seconds, and the app doesn't make people sit through it. It writes out what is being signed on the phone, takes one fingerprint, and moves on. Signed actions go out in order behind the page, and if one fails, the screen goes back to how it was and says so. "Paid" is the exception: it only ever shows once the payment is final.

**What the fee service can do.** [`app/api/send.ts`](app/api/send.ts) pays network fees, so nobody needs to hold XLM. It only sends Veetag's own actions, each already signed, and it can't change them.

**The pretend dollars** come from a second small contract, [`test-dollars`](contracts/test-dollars/src/lib.rs), which gives anyone $50 a day. The account that issued them is locked, so we can't print any for ourselves.

Working on the code, or pointing an AI agent at it? Start with [AGENTS.md](AGENTS.md).

## Licence

[MIT](LICENSE). Made for Stellar Hacks: Full Orbit, starting 22 December 2026. Design by Estee.
