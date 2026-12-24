<p><a href="https://myveetag.vercel.app"><img src="docs/veetag.png" alt="Get your lost things back. Three Veetag screens: a bag's tag, the owner reading a message from the person who found it, and the finder's phone saying Paid."></a></p>

# Veetag

**Veetag helps you get your lost things back. You put a free tag on your bag, keys or phone, and whoever finds it can scan the tag and chat with you to return it. You can also add a reward if you want to.**

<p><a href="https://youtu.be/zpWqDmSyBXc"><img src="docs/video.jpg" alt="Watch the one-minute Veetag video. A free tag for anything you own."></a></p>

<p><a href="https://myveetag.vercel.app"><img src="docs/open.svg" height="52" alt="Open Veetag"></a></p>

I went to an event with a group of friends, and we found a bag that someone had forgotten. We wanted to return it, so we checked inside for anything we could use to trace the owner. All we found was a charger and a flyer. The flyer had some information on it, but nothing that could help us reach the person.

Since we couldn't trace the owner, one of our friends took the bag and said she would find them. Till today, I don't know if she ever did.

We were ready to return that bag. We just had no way to reach the owner. That is why I'm building Veetag.

This happens to a lot of people. In a single year, 294,824 lost things were recorded on London's buses and trains, and [only 15.6% went back to their owners](https://deptford.org/beyond/umbrellas).

<p><img src="docs/story.webp" alt="A return with a reward, on two phones. Ada tags her bag, loses it and adds a $10 reward. Bola finds it, scans the tag and says where he is. They meet, Ada checks her bag and pays, and Bola's phone says Paid."></p>

This is the real app. Ada lost her bag and chose to add a reward, and Bola is the one who found it.

**[You can try it as Bola](https://myveetag.vercel.app/try).** We lose a bag for you, and you play the person who found it. You scan the tag, tell the owner where you are, read their answer, and get paid in test money. It takes about a minute, and you can do it on one phone. If you open it on a laptop and scan it with your phone, the laptop shows you what the owner sees.

In this demo, our server plays the owner. The messages and the payment are real, on Stellar's test network.

## How it works

1. **Make a tag.** Name your item, then print the tag as a sticker, or put it on your phone or laptop as a wallpaper. It's free.
2. **If you lose it, someone finds it and scans the tag.** They don't need to install anything. They tap "I found it" and tell you where they are.
3. **You chat and agree where to meet.** They don't see your name or your number.
4. **You get your item back.** You tap "I have it back", and Veetag thanks them for you.

That's all you need. **If you want to, you can also add a reward.** The finder sees it when they scan the tag. When you have your item, you tap Pay, and their phone says Paid. If nobody finds it, you take your money back.

There's no password and no fee. You sign in with your fingerprint, your face or your screen lock.

<p><img src="docs/tags.webp" alt="A white Veetag sticker that says Found this? Scan me, next to four phone lock screens in blue, orange, purple and green with the same code on them."></p>

You can put the tag on your phone's lock screen, and there are wallpapers for laptops too. We've scanned tags with a real phone, from a laptop screen and from a phone wallpaper, and they work.

## Your own picture can be the tag

<p><img src="docs/picture.webp" alt="Three stickers showing a cat, a cup of coffee and a rocket at night, and a phone whose lock screen wears the cat. Each says Found this? Scan me at myveetag.vercel.app. There is no QR code on any of them."></p>

If you don't want a QR code, you can use your own picture. It can be your face, your cat, your team's badge or a drawing. Veetag hides the tag inside the picture, and you can't see it.

Open [myveetag.vercel.app/scan](https://myveetag.vercel.app/scan) on your phone and point it at any of them. You don't need an account. They all open the same travel bag, one we made for this page. If another reader is already returning it, that's what you'll see.

A phone's own camera app can't see the hidden tag, only Veetag's scanner can, so the sticker says where to go. If you'd like any camera to work, keep the plain code. It's what every tag starts with.

## You can print blank stickers first

Open [myveetag.vercel.app/stickers](https://myveetag.vercel.app/stickers) and print a sheet of twelve blank stickers. Every one is different, and none of them belongs to anybody yet. Stick one on something, scan it, give it a name, and it's yours.

You can keep them at home, share them with your classmates, or sell them in a shop. Whoever scans a sticker first owns it. You don't need an account to print them.

## Who it's for, and why they'd want it

**We're starting with students, because I'm one of them.** We carry ID cards, keys, power banks, headsets and laptops everywhere, and we leave them in lecture halls. A lost ID card is no use to the person who picks it up, so most people would return it if they knew who to call. After students, it's for commuters, travellers and anyone who carries a bag.

It's also for the person who finds it. They may want to return it, but today they have no way to reach you.

Why not just write your number on the bag? Because every stranger who sees the bag will also have your number. With Veetag, the finder can reach you without knowing who you are. And if you add a reward, they can see that it's really there before they come to meet you.

- **Things get lost at an enormous scale.** Tokyo's police took in [4.5 million found items in 2025](https://tripguide.tokyo/tokyo-lost-and-found-recovery-guide/). Airlines [mishandled 24 million bags](https://www.sita.aero/about-us/pressroom/news-releases/tech-drove-down-mishandled-bag-rates-by-23-in-2025-but-mishandling-still-costs-the-industry-$6.3-billion-a-year) the same year, at an average cost of $260 each.
- **Most people want to give things back.** Researchers handed in 17,303 "lost" wallets in 40 countries. [The more money inside, the more often someone wrote to the owner](https://www.si.umich.edu/news/moral-concerns-override-desire-profit-finding-lost-wallet): 40% with none, 51% with a little. So many people will return your things if they can reach you, even without a reward.
- **Paying the finder is a proven idea.** In Japan it is the law: a finder can ask for [5 to 20% of what the thing is worth](https://unseen-japan.com/japan-lost-property-reward-law/). In most places the finder has to trust that you'll pay. With Veetag, they can see the money is already locked.
- **People already buy the sticker.** Tile sold [15 lost-and-found labels for $14.99](https://techcrunch.com/2022/09/19/tile-rolls-out-lost-and-found-qr-code-stickers-to-complement-its-hardware-lineup/), and all those do is show your contact details.

## How Veetag earns

**Tags are free for people, and we never take a cut of a reward.** The contract has no fee in it and can't be given one. The money comes from the places that sell stickers and the places that end up with lost things.

| Who pays | For what | Where it stands |
|---|---|---|
| Shops, schools and print partners | Packs of tough blank stickers, ready to claim with a scan | **Works today.** Print a sheet at [/stickers](https://myveetag.vercel.app/stickers). Packs on shelves come later |
| Lost property desks: bus companies, campuses, hotels, airports | A tool that finds the owners of hundreds of items at once | Planned. A desk can already return items one scan at a time |
| Makers of bags, sleeves and power banks | A Veetag built in at the factory | Planned. It is the same blank tag, printed on the product |

It's cheap to serve them. Setting up all twelve stickers on a sheet costs us about 2 XLM in network fees, measured on the test network, and only when people actually use them.

## What's new here

Paying a reward for a lost item isn't new. [Recover](https://www.recover.app/) put rewards behind QR codes on Ethereum, Tr3zor runs a lost-and-found network with bounties, and DokiFinder holds rewards for listed items. Here is what we haven't seen anywhere else:

- **Both sides are protected.** Three days in which the finder's reward can't be pulled, and an owner who can always get their money back in the end.
- **Your picture can be the tag.** Any picture can hide the tag, and you don't see a QR code. Veetag's scanner is built to find it even when the photo is dark, blurred or tilted. We wrote both from scratch.
- **The tag is free, and it works without a reward.** You put it on before anything is lost. There's no listing to post and nothing to match.
- **Nobody has to know it's Stellar.** A stranger goes from scanning to having a wallet, a claim and a private chat with one fingerprint, no app and no fee.
- **There's no database of who lost what.** Chats and notification addresses sit on Stellar, locked, so there is nothing on our side to leak.

## If you add a reward, where the money goes

<p><img src="docs/reward.webp" alt="A $10 reward is locked in a contract on Stellar that Veetag can't touch. If the item comes back, the owner checks it, taps Pay, and all of it goes to the finder. If it doesn't, all of it goes back to the owner, within 3 days if a finder has already claimed it."></p>

The money can only go to those two places. We can't move it, and neither can anyone else.

- **The finder is safe to make the trip.** Once they say they found it, the owner can't take the reward back for three days.
- **The owner is safe too.** Only they can release the money, and only to the finder they're meeting. A false claim ends after three days, and can't be repeated once the owner has asked for the money back.

## The chat is private

You agree where to meet inside Veetag, so nobody has to share a phone number.

- **Only you two can read it.** Messages are end-to-end encrypted on your phones. Veetag, Stellar and anyone else who scans the sticker see scrambled bytes.
- **It arrives almost at once.** With notifications on, a message goes straight to the other phone, still encrypted, while Stellar saves it behind. Lose your network and it waits on your phone and goes when you're back.
- **One fingerprint, then just type.** Your phone gets a separate key for each chat. It can write messages and nothing else, so you're never asked for your passkey to say "on my way".
- **You can still read it later.** The chat stays after you get your item back, on every phone your passkey is on.
- **You'll hear about it.** "Your black backpack has been found" arrives as a real notification, even with Veetag closed. So does every reply, every reward and any money someone sends you. The item's name is filled in on your own phone, and we can't read what people write to each other.
- **A payment notification nobody can fake.** "You got a $10.00 reward" only appears once our server has seen the money land on Stellar and signed for it, for your phone alone. Someone at the handover can't send you a false one.

There are no ads, no trackers and no email to hand over. The [privacy policy](https://myveetag.vercel.app/privacy) says exactly what is kept, what is public, and what nobody can erase. The [terms](https://myveetag.vercel.app/terms) are just as short.

## Where this is going

<p><img src="docs/roadmap.webp" alt="The roadmap, in four steps. Built, December 2026: a free tag for anything, a reward nobody can touch, any picture as a tag, private chat and alerts. In your pocket, early 2027: real tags on real bags, Google Play, backup passkeys, more languages. Real dollars, mid 2027: an independent audit, USDC on the main network, cash out to a local bank, App Store. Everywhere, late 2027 and on: sticker packs in shops, lost property desks, tags built in by makers, open to any app."></p>

We want this to be normal. When you find a bag, you point your phone at it, and you can talk to the owner.

### Built

Everything above works today: the contract, the app, passkey wallets, stickers, blank sticker sheets, picture tags, lock screens, private chat and notifications. You can try all of it on the test network.

### In your pocket, early 2027

- **Real tags on real bags.** We give people stickers, hand their things to strangers, and time how long they take to come home. What confuses a finder gets fixed first.
- **Google Play.** Finders will never need the app. Owners want it on their home screen. It opens with the closed test Google asks for, which our first taggers will be part of.
- **Backup passkeys**, so a lost phone is never a lost account.
- **More languages.** The person who finds your bag may not read English.

*We move on when strangers are returning things without our help.*

### Real dollars, mid 2027

- **An independent audit** of the contract. No real money goes in before it, and we'll publish the report. We'll apply to the [Stellar Community Fund](https://communityfund.stellar.org), whose projects can get help paying for one.
- **USDC on Stellar's main network.** The rules stay the same: no admin, no fee, no way for us to touch a reward.
- **Cash out to a local bank.** A reward should end up as money you can spend at the shop on the corner. Stellar's network of local payment partners is the reason we built here.
- **App Store.**

*We move on when a finder has been paid real dollars and spent them.*

### Everywhere things get lost, late 2027 and on

- **Sticker packs in shops.** Blank stickers already work. Next is the tough, waterproof kind, sold where people buy bags and phone cases.
- **Lost property desks.** Schools, bus companies, hotels and airports already hold thousands of items they can't return. One scan finds the owner.
- **Tags built in.** A bag, a laptop sleeve or a power bank that is a Veetag from the day it's made.
- **Open to any app.** The rules are public, so another app can read a Veetag, or make one.

### Why it can grow

- **There's no big database to outgrow.** Every tag is its own record on Stellar, so a million of them don't slow each other down.
- **It's cheap to run.** On the test network, making a tag costs us about 0.17 XLM. A whole return, from tag to payment, is about half an XLM. That's a few US cents.
- **The fee service has room.** It can send 24 actions with every new ledger, about 414,000 a day, and more is a one-number change.
- **Every return brings someone new.** The finder now has a Veetag account, and they have things of their own to tag.
- **It pays its own way** [without touching rewards](#how-veetag-earns).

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

There are 49 contract tests and 54 app tests, and none of them needs the network. The contract tests include the cheating attempts. One of them plays random moves by an owner and three finders, up to 40 at a time over 128 games, and checks after each one that no money appeared, vanished or got stuck. The app's tests cover the promises about private chats, picture tags and notifications, what the fee service refuses to pay for, and what people are told when something goes wrong.

`npm --prefix app run check` checks every type and runs the linter.

## What's finished, and what isn't

| Part | Status |
|---|---|
| Reward contract | Working and tested. Not audited. |
| [Web app](https://myveetag.vercel.app), stickers, pictures, wallpapers, chat, money history | Live on the test network |
| [Trying it as a finder](https://myveetag.vercel.app/try) | Real contract, real test payment. The owner is our own server, playing a part. |
| Notifications | Built. On iPhone, Veetag has to be on the Home Screen first. |
| Passkey wallets | Working. The [wallet kit](https://github.com/stellar/smart-account-kit) they use isn't audited either. |
| Real money | Not yet. [An audit and backup passkeys come first.](#where-this-is-going) |

And some things Veetag can't do:

- **It won't stop a thief.** It helps an honest person return something.
- **It can't see who is holding the item.** If there's a reward, a finder who hands it over before seeing Paid is relying on the owner's word.
- **Whoever printed a blank sticker has seen its code.** Use ones you printed yourself, or from someone you trust. They could make a false claim with it, never take the money.
- **A photo of a sticker can open a false claim.** That can delay the owner's refund by up to three days. It can never move the money.
- **It can't reset your passkey.** Your phone's password manager can move it to a new phone. If it's gone for good, so is the account, because a back door for you would be a back door for us.
- **Stellar can see that two people wrote to each other, and when.** It can't see what they said.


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

**How a return without a reward ends.** There is no payment to show that it's over, so the owner's "I have it back" does it. It goes as an encrypted message with a mark in front, and both phones close the chat when they read it. Only the owner's messages can carry that mark: [`app/src/said.ts`](app/src/said.ts). The finder's fingerprint then closes it on Stellar, so the tag is ready for next time. If they never do that, it closes by itself after three days.

**How a chat is locked.** Each side publishes an X25519 key through the contract, signed by their own wallet. Each phone combines its secret with the other's public key, HKDF-SHA-256 turns the result into one key for that chat, and AES-256-GCM locks every message with it. The secrets follow from each person's passkey, so a chat opens on their other phones. If a passkey can't share a secret, the chat stays on the phone that made it.

Two things to know. Keeping old chats readable means someone who got into your passkey could read them too. And as with any web app, you're trusting the code the site sends you, which is why it's all here: [`app/src/chain/seal.ts`](app/src/chain/seal.ts).

**How a picture hides a tag.** The picture gets slightly lighter and darker in 4,096 small squares, spread so that a thumb or a scratch can't remove any one part of the message. An error-correcting code repairs what a bad photo loses. Before you can print it, the app takes three bad photos of its own work, one far away, one in a dim room and one out of focus, and turns the strength up until all three read. It all happens on your phone, and the picture never leaves it. The code and the reader are ours, written from scratch: [`app/src/picture`](app/src/picture).

We tried it on 37 pictures, from photos to cartoons to a blank white square, each in 11 kinds of bad photo, made on a computer so that every picture got the same treatment: dark, blurred, tilted, far away, badly printed and so on. 740 of 740 were read, and none as the wrong tag. The one it struggles with is a thumb covering a whole edge, which it reads about half the time (35 of 74). Next is measuring it across many real printers and phones.

**How a notification stays private.** Your phone's address for notifications is kept on Stellar in a small contract of its own, [`doorbell`](contracts/doorbell/src/lib.rs), locked so that only the other side of that chat can read it. Their phone writes the notification and locks it for yours, using the web's own standard for this. Our server, [`app/api/ring.ts`](app/api/ring.ts), and Google, Mozilla or Apple only carry it. When you switch notifications on, Veetag rings your own phone, and tells you if that didn't arrive.

**How a payment notification proves itself.** The payer's phone only gives our server the transaction's hash. [`app/api/purse.ts`](app/api/purse.ts) waits for it on Stellar, reads who was paid and how much, and signs that for one phone. The phone checks the signature before it shows an amount, so a made-up one reads "We couldn't check this one" instead. For this, our server can read which phone belongs to a wallet, from a locked note on Stellar. It keeps no list of its own. Money sent from another wallet app shows up in your history, but nobody tells us about it, so it doesn't ring.

**How the app stays quick.** Stellar confirms every five seconds, and the app doesn't make people sit through it. It writes out what is being signed on the phone, takes one fingerprint, and moves on. Signed actions go out in order behind the page, and if one fails, the screen goes back to how it was and says so. "Paid" is the exception: it only ever shows once the payment is final.

**What the fee service can do.** [`app/api/send.ts`](app/api/send.ts) pays network fees, so nobody needs to hold XLM. It only sends Veetag's own actions, each already signed, and it can't change them.

**The pretend dollars** come from a second small contract, [`test-dollars`](contracts/test-dollars/src/lib.rs), which gives anyone $50 a day. The account that issued them is locked, so we can't print any for ourselves.

Working on the code, or pointing an AI agent at it? Start with [AGENTS.md](AGENTS.md).

## Licence

[MIT](LICENSE). Made for Stellar Hacks: Full Orbit, starting 22 December 2026. Design by Estee.
