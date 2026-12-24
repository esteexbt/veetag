import { Back } from '../ui/Bits.tsx';
import { Screen } from '../ui/Screen.tsx';

const MAIL = 'esteexbt@gmail.com';
const Mail = () => <a href={`mailto:${MAIL}`}>{MAIL}</a>;
const SINCE = '23 December 2026';

/** If you change what the app keeps or sends, change this page in the same commit. */
export function PrivacyPage() {
  return (
    <Screen>
      <Back />
      <h1>Your privacy</h1>
      <article className="paper">
        <p>
          <b>The short version.</b> We don't ask for your name, email, phone number or location. We don't track you,
          show ads or sell anything about you. We can't read your messages. But Veetag runs on Stellar, a public
          network, and what is written there can be seen by anyone and can't be erased.
        </p>
        <p className="soft">
          In force since {SINCE}. Veetag is made by Chimbuzor Ogodo Alagba in Nigeria, who is responsible for your
          information. Write to <Mail />.
        </p>

        <h2>What stays on your phone</h2>
        <ul>
          <li>Which account is signed in, and its latest balance and list of tags, so the app opens at once.</li>
          <li>The names you gave your things, and the keys that unlock them and your chats.</li>
          <li>
            Your chats, so they open at once. They're locked with a key your browser won't hand over, and signing out
            deletes them.
          </li>
          <li>Any picture you use as a tag. It's changed on your phone and never sent to us.</li>
          <li>Small choices, like your wallpaper and whether notifications are on.</li>
        </ul>
        <p>
          That is the "stored data" your browser shows for this site. There are no tracking cookies. If you delete it
          you'll be signed out, your pictures go, and on some phones old chats and item names can't be opened again.
        </p>

        <h2>What anyone can see on Stellar</h2>
        <ul>
          <li>
            Your wallet's address, and the public half of your passkey. Not your fingerprint or face: those never leave
            your phone.
          </li>
          <li>
            That this address made a tag, locked a reward, found something or was paid, with the amount and the time.
          </li>
          <li>That two addresses wrote to each other, and when.</li>
        </ul>
        <p>None of this has your name on it. But someone who knows an address is yours can see what it has done.</p>

        <h2>What is on Stellar but locked</h2>
        <ul>
          <li>The names of your things. Only you can open them.</li>
          <li>Your messages. Only you and the other person can open them.</li>
          <li>
            Where to send your notifications. Only the other side of a chat can open that, and anyone holding your
            sticker can open yours as an owner.
          </li>
          <li>
            Where to tell you about money. Only our server can open that one. It needs it to ring you when a payment
            lands, and it keeps no copy.
          </li>
        </ul>

        <h2>What passes through others</h2>
        <ul>
          <li>
            <b>Our server</b> passes on what you have already signed, and pays the network fee. It counts requests from
            each internet address for a minute, to stop abuse, and keeps no list of people. If you try being the finder,
            it plays the owner of that one bag, so it can read that one chat.
          </li>
          <li>
            <b>Vercel</b> hosts the site. Like any host, it sees your internet address and keeps short technical logs.
          </li>
          <li>
            <b>The Stellar Development Foundation</b> runs the servers your phone asks about tags and payments, so it
            sees your internet address too.
          </li>
          <li>
            <b>Google, Apple, Mozilla or Microsoft</b> deliver notifications, if you turn them on. They see that one
            arrived, not what it says.
          </li>
        </ul>
        <p>
          Their computers may be outside your country. We have no other partners, and give your information to nobody
          else unless the law makes us. We hold very little to give.
        </p>

        <h2>Your camera</h2>
        <p>
          It's used only while the scan page is open, to look for a tag. What it sees is read on your phone. Nothing is
          recorded or sent.
        </p>

        <h2>Why we're allowed to use it</h2>
        <p>
          To do what you asked: make a tag, hold a reward, carry a message. To keep the service safe from abuse. And
          notifications and the camera only with your permission, which you can take back in your browser at any time.
        </p>

        <h2>How long it's kept, and deleting it</h2>
        <ul>
          <li>
            <b>Delete a tag</b> on its page. That removes it and its chats from what Stellar's contract holds now.
          </li>
          <li>
            <b>Delete everything on this phone</b> in your browser's site settings.
          </li>
          <li>
            <b>Turn notifications off</b> in your account. Your phone's address is taken down, and it runs out by itself
            after 60 days.
          </li>
          <li>
            <b>Stellar's history stays.</b> Past actions, and the locked words that went with them, remain in the public
            record. Nobody can remove them, including us. Please don't put anything in an item's name or a message that
            you'd need erased for good.
          </li>
        </ul>

        <h2>Your rights</h2>
        <p>
          You can ask what we hold about you, ask for a copy, ask us to correct or delete it, or object to how it's
          used. Write to <Mail /> and we'll answer within 30 days. We make no automatic decisions about you. If you're
          not happy with our answer, you can complain to the{' '}
          <a href="https://ndpc.gov.ng" target="_blank" rel="noreferrer">
            Nigeria Data Protection Commission
          </a>
          , or the data authority where you live.
        </p>

        <h2>Children</h2>
        <p>Veetag isn't meant for anyone under 18 without a parent or guardian's permission.</p>

        <h2>If something goes wrong or changes</h2>
        <p>
          If your information is ever at serious risk because of us, we'll say so here and tell the authorities as the
          law requires. If this page changes in a way that matters, we'll change the date at the top and say so in the
          app.
        </p>
      </article>
    </Screen>
  );
}

export function TermsPage() {
  return (
    <Screen>
      <Back />
      <h1>Terms of use</h1>
      <article className="paper">
        <p>
          <b>The short version.</b> Veetag is a test version and its dollars are pretend. Tag only what's yours, be
          honest about what you find, meet somewhere safe, and pay only when you have your thing in your hands. We can't
          undo a payment.
        </p>
        <p className="soft">
          In force since {SINCE}. By using Veetag you agree to these terms and have read our privacy page. Veetag is
          made by Chimbuzor Ogodo Alagba. Write to <Mail />.
        </p>

        <h2>This is a test</h2>
        <p>
          Veetag runs on Stellar's test network. The dollars in it are worth nothing and can't be bought, sold or cashed
          out. The test network is sometimes wiped clean, and your tags and test dollars would go with it. Don't rely on
          Veetag as the only way to get something important back.
        </p>

        <h2>What Veetag does</h2>
        <p>
          It lets you put a tag on a thing, lock a reward for it, and talk to whoever finds it. The reward is held by a
          program on Stellar with fixed rules, not by us. We're not a bank, an insurer, a courier or the police. We
          don't keep lost things, we don't check who people are, and we can't promise anything will be found or
          returned.
        </p>

        <h2>If you're the owner</h2>
        <ul>
          <li>Tag only things that are yours, or that you're allowed to tag.</li>
          <li>Once someone says they found it, their claim to the reward is protected for three days.</li>
          <li>Check your thing before you tap Pay. Paying is final. We can't take money back from a finder.</li>
          <li>If the thing never comes back, you can take the whole reward back.</li>
        </ul>

        <h2>If you're the finder</h2>
        <ul>
          <li>
            The thing still belongs to its owner. Finding it doesn't make it yours, whether or not there's a reward.
          </li>
          <li>
            Say you found it only if you have it. Don't ask for more than the reward, and don't hold it back to get
            more.
          </li>
          <li>
            Hand it over only when Veetag itself says Paid, if you're expecting a reward. We can't make an owner pay.
          </li>
          <li>
            You can always give it to the police or a lost property desk instead. The law where you are may ask you to.
          </li>
        </ul>

        <h2>Meeting someone</h2>
        <p>
          Meet in a busy place, in daylight, and bring someone if you can. Don't go if it feels wrong. What happens
          between you and the other person is between the two of you.
        </p>

        <h2>Please don't</h2>
        <ul>
          <li>
            Use Veetag for stolen or illegal things, to cheat, threaten or harass anyone, or to find out where someone
            is.
          </li>
          <li>Use a picture you have no right to use.</li>
          <li>Try to break the service or use it to flood others with messages or notifications.</li>
        </ul>
        <p>We may stop paying network fees for anyone who does.</p>

        <h2>Your account</h2>
        <p>
          Your passkey is the only key to your wallet. We don't have a copy and can't reset it. If you lose it, you lose
          the account. You're responsible for what's done with it.
        </p>

        <h2>Our promises, and their limits</h2>
        <p>
          Veetag is free and comes as it is. It hasn't been audited and it may have mistakes or stop working. As far as
          the law allows, we aren't responsible for lost or damaged things, missed rewards, or loss that comes from
          using it or not being able to. Nothing here takes away rights that the law says you always have.
        </p>

        <h2>The rest</h2>
        <p>
          You must be 18, or have a parent or guardian's permission. The code is open under the MIT licence; the Veetag
          name and logo are ours. We may change these terms, and will change the date at the top when we do. The laws of
          Nigeria apply, along with any rights you have where you live. If we disagree about something, please write to
          us first and let's try to settle it.
        </p>
      </article>
    </Screen>
  );
}
