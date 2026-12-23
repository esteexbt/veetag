use soroban_sdk::{contracterror, contractevent, contracttype, Address, Bytes, BytesN};

/// How long a finder's claim protects the reward: three days.
pub const CLAIM_WINDOW: u64 = 3 * 24 * 60 * 60;
/// Most tags one person can hold at once.
pub const MAX_TAGS: u32 = 100;
/// Most notes kept for one claim. The oldest is dropped after that.
pub const MAX_NOTES: u32 = 20;
/// Longest private label, in bytes. It arrives already encrypted.
pub const MAX_LABEL_BYTES: u32 = 256;
/// Longest note, in bytes. Notes arrive already encrypted.
pub const MAX_NOTE_BYTES: u32 = 512;

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Tag {
    pub owner: Address,
    /// What the owner calls the item, encrypted so only they can read it. It
    /// lives here so a new phone can show their tags after they sign in.
    pub label: Bytes,
    /// Locked reward in the token's smallest unit. Zero until the owner adds one.
    pub reward: i128,
    /// Who says they have the item. Kept after the claim ends, so the owner can
    /// still pay a late finder.
    pub finder: Option<Address>,
    /// When the finder's claim stops protecting the reward.
    pub claim_ends: u64,
    /// The owner asked for the reward back, so no new claim may start.
    pub closing: bool,
    /// How many times a finder has been paid for this item.
    pub returns: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Note {
    pub from_owner: bool,
    pub at: u64,
    pub body: Bytes,
}

/// What happened when the owner asked for the reward back.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum TakeBack {
    /// The reward is back with the owner.
    Done(i128),
    /// A finder's claim is still open. Ask again at this time.
    WaitUntil(u64),
}

#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    Token,
    Tag(BytesN<32>),
    Notes(BytesN<32>),
    TagsOf(Address),
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    TagExists = 1,
    TagNotFound = 2,
    NotOwner = 3,
    BadAmount = 4,
    NoReward = 5,
    ClaimOpen = 6,
    NoClaim = 7,
    WrongFinder = 8,
    OwnerCannotClaim = 9,
    RewardClosing = 10,
    TooManyTags = 11,
    BadNote = 12,
    RewardLocked = 13,
    BadLabel = 14,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Registered {
    #[topic]
    pub tag: BytesN<32>,
    pub owner: Address,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct RewardAdded {
    #[topic]
    pub tag: BytesN<32>,
    pub added: i128,
    pub total: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Found {
    #[topic]
    pub tag: BytesN<32>,
    pub finder: Address,
    pub claim_ends: u64,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ClaimDropped {
    #[topic]
    pub tag: BytesN<32>,
    pub finder: Address,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Paid {
    #[topic]
    pub tag: BytesN<32>,
    pub finder: Address,
    pub amount: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Closing {
    #[topic]
    pub tag: BytesN<32>,
    pub until: u64,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct TakenBack {
    #[topic]
    pub tag: BytesN<32>,
    pub amount: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct NoteLeft {
    #[topic]
    pub tag: BytesN<32>,
    pub from_owner: bool,
}
