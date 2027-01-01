# Card games: proposed development slices

This proposes developing shared card-game libraries, `@tabletop/card-games`
(`libs/card-games`) and `@tabletop/card-games-ui` (`libs/card-games-ui`), in
reviewable slices. Each slice becomes a GitHub Issue when work on it starts; the
[tracking issue](https://github.com/justinkwaugh/tabletop/issues/378) shows which are
done. The evidence is the [family catalog](family-catalog.md), cited below by
section (for example [F §3.9]).

**Goal:** make it easier for anyone to build a new card game on BoardTogether. A new
trick-taking title should need only its own card definitions, contracts, special
rules, scoring and table presentation. Dealing, hidden hands, trick play, passing,
score sheets, hand layout and card animation come from the libraries.

**First consumers.** Königrufen (`games/koenigrufen`, `games/koenigrufen-ui`) and
Doppelkopf (`games/doppelkopf`, `games/doppelkopf-ui`) are both released in beta.
Doppelkopf was forked from Königrufen, so their agreement is weak evidence that
something is family-wide, and their differences don't cover the family [F §1].

## Approach

The approach follows the 18xx [development slices](../18xx/development-slices.md)
and [design rule](../../docs/agents/18xx-design.md). Develop one mechanism at a time
through its model, Action, Machine State Handler and the UI that exercises it.
Before settling an interface, survey the mechanism across the whole
[catalog](family-catalog.md), not just the two first consumers. Then record a short
design note with the slice's issue: the profiles surveyed, the variations and
counterexamples, what is shared and what the title owns, and what is supported now
versus later.

**Option A, layered (decided).** The library supplies moves (Actions) and flow
(Machine State Handlers), as `libs/18xx` does, in two layers [F §5]:

1. A **base layer** any card game can use: card catalog and decks; zones (hands,
   draw and discard piles, face-up rows, personal decks, public areas) with
   visibility of zones and cards; shuffling, dealing, drawing and reshuffling;
   simultaneous choices; transfers between players; seats, sides and the result
   ledger.
2. **Ready-made procedures** on top: trick play, exchanges, bidding (auctions and
   bidding for tricks), announcements, hand results, online-play System Actions, and
   later the Climb. A title may use a procedure as is, adjust it through
   hooks, wrap its handlers, run its own states between its steps, or skip it and
   write its own moves on the base layer.

This follows the 18xx precedent (`libs/18xx/src/game/eighteenXXTitleRules.ts`): the
family supplies Actions and state handlers, and titles add `titleActions` and
`titleStateHandlers`, wrap `decisionHandlers`, and choose which family steps run.
**Every title names its own moves** for thematic reasons, even when the library
implements them; library internals use generic names. Card definitions, contract
catalogs, point tables, special-card powers and scoring formulas stay in each title
[F §5.1]. There is no canonical card game to inherit from. Reuse Common
before adding to the library: the turn, round and phase managers, PRNG streams, the
Visibility helpers, the auctions where their meaning fits, and staged selections in
`@tabletop/frontend-components` [F §3.4, §3.8, §3.15]. Rules evidence supplies
requirements, not implementation templates; implementation and test code carry no
research citations.

### Constraints that shape every slice

**Released state stays readable.** Königrufen and Doppelkopf have stored games. A
library type that replaces one of their types should serialize identically: same
field names, same card ID strings, same Action shapes. Otherwise the adoption is a
major logic release under the [State shape](../../docs/DESIGN.md#state-shape) rules. Library schemas
therefore take the title's card-ID schema as a parameter rather than imposing one,
and title-chosen move names keep most stored Action types unchanged. **One
Königrufen major release, with a stored-game conversion, is acceptable** where the
family shape is clearly better; batch every such change into that one release. Each
adoption slice must include a check that stored state and Action records round-trip
unchanged, or name the conversion.

**Deals stay deterministic.** For the same seed, a refactored deal must consume the
protected PRNG in the same order and produce the same hands [F §3.2;
[DESIGN](../../docs/DESIGN.md#deterministic-execution)].

**Adoption is per title.** Libraries are bundled into each title's Logic and UI
Artifacts ([ADR 0004](../../docs/adr/0004-game-ui-host-bridge-contract.md)). A title
that doesn't adopt is unaffected, and adopting needs that title's own release
(UI-only when only UI code changed). Batch Königrufen's adoption into one release
rather than one per slice.

**Doppelkopf adopts in one slice.** Until X4, Doppelkopf serves as a second consumer
_by evidence_: its rules become title-neutral acceptance fixtures in library tests
(two copies of each card, contract-dependent trumps, out-of-turn announcements). A
library shape that Doppelkopf's stored games couldn't take unchanged should be
noticed in the slice that settles it, not in X4.

**Hidden information uses the platform contract.** Zones are built on `Visibility`
(Owner, Actor, HostOnly, conditional policies) with public counts beside protected
contents, as both games do today. Passing cards (Hearts, Armut, drafting) needs no
new policy: passed cards end in the receiver's owner-visible hand, the giver already
saw them, and pending submissions are actor-only. Team-knowledge policies, showing a
hand to one other player (the Uno challenge) and hands seen by everyone but their
owner (Hanabi, Luz) aren't built-in policies
([hidden information](../../docs/hidden-information.md)); they need a title's named
custom policy, which isn't trusted for guarded local execution. The library lets a
title supply a zone's policy but mustn't pretend such policies are optimistic-safe
[F §3.16, §5.3].

**Package shape** follows `libs/18xx` (TypeScript, `esm` output, Vitest, `testing`
and `scenarios` exports) and `libs/18xx-ui` (Svelte package). The logic library has
no DOM dependency. Library components show in the consuming titles' dev harnesses,
not a playground app.

## Family-wide checks throughout the slices

Each slice's design note challenges its interface with counterexamples from the
catalog. These are known useful ones, not a substitute for the survey:

| Slices                    | Assumptions to challenge                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1 cards                  | Duplicate copies (Doppelkopf, Guan Dan), two-class decks (Tarot trumps + Excuse), regional suits, colours instead of suits (Uno-style), suits of different sizes (Potato Man, Yokai Septet), cards outside suits (Wizard, Skull King), two-sided cards and orientation (Scout, Panda Spin, Luz), points that depend on the contract (Jass) or on a trump set mid-hand (Mittlere) or are counted in groups (Königrufen, Tarot) [F §3.1, §3.20]                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| C2–C3 zones, deals, draws | Interrupted deals (Belote, Tractor, Grand Tichu-style calls), Chinese drawing, varying and unequal hand sizes (Oh Hell, Shut the Books, Chimera), sitting-out dealer (Skat, Tarot 5), redeals and non-counting deals (Doppelkopf), drawing after each trick and closing the stock (Schnapsen, German Whist), draw and discard piles with reshuffles, face-up rows, personal decks, cards returning to hands (12 Chip Trick, Hachi Train), fixed-order hands (Scout, Hachi Train), hands seen by all but their owner (Hanabi, Luz), partly known hands (Bezique melds, The Crew), an unseen own hand (Blind Nil) [F §3.2, §3.16, §3.19–3.20]                                                                                                                                                                                                                                                                                                                                |
| C4 tricks                 | Effective suit (Euchre left bower, Doppelkopf solos), must-overtrump (Tarot, Belote), may-trump-instead (Jass), free when partner is winning (Belote), must-beat (Königrufen negatives), must-not-follow (Potato Man), match any colour in the trick (Texas Showdown), follow rules that change with the stock (Schnapsen), Excuse and cards outside suits, multi-card contributions (Dog Tag Trick, 3 Tricky Pigs, Sheng Ji), a declared value or face (Trick to the Future, The Green Fivura), suit order changing every trick (Boast or Nothing), direction reversed each trick or halfway (Coiffeur Jass's Slalom and Gustav), trump set by the first card that doesn't follow (Mittlere Jass), resolution not by highest card (Schadenfreude, Texas Showdown), no winner or ranked places (Skull King, Dog Tag Trick), early closure (American Bookshop), disposal not to the winner (Schadenfreude, Trick of the Rails), identical-card ties both ways [F §3.9–3.10] |
| C5 exchanges              | Simultaneous passes (Hearts, Tichu-style), pass to partner (Yokai Septet), tribute (Guan Dan, President), talon halves and shown discards (Königrufen), kitty shown to all (Dou Dizhu), whole hands changing owner (drafting, Luz), exchanges during play, one stock used by declarer then defenders with a second change or surrender (Vira), an exchange size set by the bid (Chimera) [F §3.3]                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| C6 bidding, announcements | Bridge strains with doubles inside the auction, Skat's pairwise bidding, once-around bidding (Tarot, Dou Dizhu), bids whose level stays open and a forehand who must open (Vira), passers who bid again (Chimera), bidding for tricks with the hook rule, Nil and Blind Nil (Oh Hell, Spades, Wizard), simultaneous bids (Skull King), range, category and card bids (Luz, 3 Tricky Pigs, Shut the Books), Doppelkopf deadlines by cards held, out of turn [F §3.4–3.5, §3.17]                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| C7 sides                  | Called card, holder of fixed cards, n-th copy played (Zhao Pengyou), partner in the talon, temporary teams (Dou Dizhu), cooperative play (The Crew, Hanabi), a dummy seat (Bridge, The Crew) [F §3.7]                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| C8 results, match         | Bid against tricks (made, set, exact, overtricks; a Nil player's tricks apart), finishing-order scoring, levels that set the next hand's trump or wilds (Guan Dan, Tractor), target scores, compulsory deals, a pool kept between hands (Vira), results settled only when every player has played a contract (Coiffeur Jass), the middle score losing (Mittlere Jass), cooperative pass/fail, hands ending mid-play (Yokai Septet, The Crew) [F §3.13–3.15]                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| C9 online play            | Forced single legal card (leaks when automatic), a settled result (Hearts' remaining points), claims (Bridge, Skat) [F §3.18]                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| V slices                  | 2 to 7 seats, a sitting-out seat, an open or half-open dummy hand, per-side piles, last-trick review rules, 27-card hands (Guan Dan), fixed-order and outward-facing hands, cards either way up, "tricks won / bid" badges [F §4]                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |

All of these are evidence; a slice builds only what its consumers need, but its
interfaces must leave room for the rest ([F §5.4] lists what each designer game would
need from the layers).

## Milestones and order

| Milestone              | Slices           | What can be demonstrated                                                                                                              |
| ---------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Foundations            | 0, C1–C3, V1     | Cards, zones, seats, deals and draws in the library; Königrufen running on them; the hand component on show                           |
| Trick play             | C4, V2           | Königrufen's play and trick animation on the library; Doppelkopf's trick rules pass as library fixtures                               |
| Second live game       | X5               | Coiffeur Jass's trick play on the library, checked against the released game                                                          |
| Hearts                 | X1 (with C5, C8) | Hearts played out in the library's tests, testing exchanges and results while they are designed                                       |
| Hand procedures        | C5–C9, V3        | Exchanges, bidding and announcements, sides, results, online-play features and score sheets; Königrufen released on the libraries     |
| Trumps and bids        | X2               | Oh Hell or Spades in the library's tests: trumps and bidding for tricks                                                               |
| Easier new card games  | X3               | A guide and skill for the next card game                                                                                              |
| Second consumer adopts | X4               | Doppelkopf on the libraries                                                                                                           |
| Climbing (when wanted) | L1–L3            | A climbing title on a climbing procedure, then wilds, bombs and out-of-turn interruptions; Tichu as the reference target if permitted |

Begin with slice 0. C1–C3 and V1 are independent enough to run in parallel once 0
is done. **Coiffeur Jass (X5) is the second live game on the libraries**, starting
with trick play right after C4: its card order changes with the contract and during a hand,
and players may trump instead of following. **Hearts (X1) starts with C4**, as a test in the
library rather than a title, so it exercises C5–C8 while they are designed rather than
after: its passing drives C5, and its penalty scoring and match target drive C8. Then
**Oh Hell or Spades (X2)** tests trumps and bidding for tricks (C6, C8) in the same way. Königrufen adopts each logic slice in its own branch commits,
and releases once after C9 and V3 (one major release if a stored-game conversion is
needed), or earlier if a slice fixes a player-visible problem. If a new title still
needs to copy code from Königrufen, the libraries are missing something.

## 0. Set up the design rule, domain language and packages

**Outcome:** the rules for working on the libraries exist before any code moves.

**Decisions recorded here** (from the maintainer's review of PR #373 and the user):

- **Who owns Actions and handlers: Option A, layered.** The library supplies Actions
  and Machine State Handlers in a base layer and in ready-made procedures, as
  described under [Approach](#approach). Procedures are optional: a title can use
  only the base layer (Hanabi, a drafting game and Scout would) [F §5.4].
- **Procedures hand control back.** Each procedure is a sequence of replaceable
  steps with points where the title runs its own states, in the manner of
  `EighteenXXTitleRules` (`titleActions`, `titleStateHandlers`, `decisionHandlers`
  wrappers, a chosen list of steps). A procedure that seals a whole trick into one
  step would push the designer games off it [F §5.3 risks 10–11].
- **Titles name their moves.** A title's Action types carry its own names (for
  example Königrufen's existing ones), mapped onto library implementations; library
  internals and docs use generic names (contribution, trick, round, zone). This also
  keeps most of Königrufen's stored Action types unchanged.
- **One Königrufen major release is acceptable** where the family shape is clearly
  better, with a stored-game conversion, batched into a single release.

**Work:** the [card-games design rule](../../docs/agents/card-games-design.md) and its
`AGENTS.md` route already exist (added with the catalog); revise them if later slices
show a gap. Add `libs/card-games/CONTEXT.md` with the terms the catalog
needs kept apart: card definition vs card instance (with optional orientation or
face state); zone (hand, talon, draw and discard piles, face-up row, public area);
contribution vs play; trick vs Climb; Round vs Dealing vs Hand vs Match; side vs seat;
declarer; target (a bid for tricks); reveal; base layer vs procedure; title move vs
library operation [F §1, §5]. Define the title-rules shape (the card-game
counterpart of `EighteenXXTitleRules`) only as far as the first slices need it.
Scaffold the two packages with build, check, test and lint scripts wired into the
workspace.

**Acceptance:** packages build and test empty; `AGENTS.md` routes card-game work to
the rule; `CONTEXT.md` defines every term later slices use; the layering and naming
decisions above are in the design rule.

## C1. Card catalog and deck builders

**Outcome:** titles describe their cards once as code constants and build decks from
them.

**Shared work:** a card definition with a stable ID, a suit-like class (suits, a
trump class, colours, or none) and a printed rank, plus optional named specials and
points. Deck builders for stripped decks, multiple copies with a copy index in the
ID, and jokers. Point counting is a title hook (additive by default; grouped for
Königrufen; contract-dependent for Jass). Order and strength are _not_ card fields:
they depend on the contract and come from C4's ranking context [F §3.1, §5.3 risk 3].
Leave room, without building it yet, for suits of different sizes, cards outside every
suit, and **card instance state** beside the identity (which end is up, face down),
which Scout, Panda Spin and The Green Fivura need; orientation is never part of the
ID [F §3.12, §3.20]. Don't assume a card is dealt once per hand: an instance may
pass through draw piles, discards and hands many times (C2, C3).

**Acceptance:** Königrufen's 54-card deck and Doppelkopf's 48- and 40-card decks are
expressed through the library and produce exactly today's ID strings and points.
Paper definitions in library tests cover Guan Dan's 108 cards with copies, the
60-card Dalian Red 5 strip, Tarot's Excuse, and a colour-based deck.

**Depends on:** 0.

## C2. Hands and other card zones with visibility

**Outcome:** one tested way to hold cards in zones, secretly or not, with public
counts.

**Shared work:** a hand zone protected by `Visibility.Policy.Owner`, with a public
count kept in step, a known-hand accessor that asserts when the hand is hidden, and
take and remove operations. A condition for opening hands (Königrufen's ouvert,
Bridge's dummy). A discard zone that is owner-only with a public shown subset
(Königrufen's laid-away trumps). A set-aside zone that is host-only until exposed
(talon, kitty, chien). Both games implement exactly this pattern today in their
`playerState.ts` and `gameState.ts` [F §3.16].

**Shape for later consumers** (record in the design note; build when a consumer
arrives): zones are not only hands dealt once. Draw and discard piles, face-up rows,
personal decks and public per-player areas are zones too [F §3.19]. A zone's
visibility policy is supplied by the title, so a title can use a named custom policy
for "everyone but the owner" (Hanabi, Luz) knowing it isn't optimistic-safe. A
public part beside a protected zone covers partly known hands (Bezique melds, The
Crew's communicated card, chips returned in 12 Chip Trick) and public attributes by
position (Luz colours), as `handCount` and Königrufen's shown discards already do.
An optional **ordered** mode makes order game state, with a reorder policy and
insert-at-position (Scout, Hachi Train). Card references by **position** let an owner
act on cards they can't see. A zone nobody sees can later be revealed to its owner
(Blind Nil) [F §3.16, §3.20].

**Acceptance:** Königrufen's canonical and projected schemas are unchanged (compare
the generated JSON Schema before and after) and its visibility specs pass. A library
fixture checks that a spectator projection exposes counts but no card IDs.

**Depends on:** C1.

## C3. Seats, dealers and deal procedures

**Outcome:** a title states its deal; the library performs it, and draws during
play.

**Shared work:** seat helpers on `HydratedTurnManager` (seats from a player,
Forehand from the dealer, next seat with cards, a sitting-out seat). Dealer
rotation, including "this deal doesn't count; the same dealer deals again". A deal
schedule (packets, set-aside cards and where they go) executed with the protected
PRNG as a System Action that reveals information. Deal metadata for history, and a
public count of deals that includes hands dealt again (Doppelkopf's `dealCount`). A
redeal check as a hook that may show cards. The schedule also drives the deal
animation (V2). Interrupted deals (Belote, Tractor) are a recorded intentional limit:
the schedule can name its interruption points, but implementing them waits for a
consumer [F §3.2, §5.3 risk 4]. Seats include **two-player tables** and a dummy seat
played by another player. Drawing during play is part of this slice's shape, not a
matching-only extra: draw from a stock with an order hook (winner first), a face-up
top card, closing the stock, and reshuffling a discard pile with the protected PRNG
(Schnapsen, German Whist, Hanabi, Crazy Eights). Build drawing when its first
consumer arrives; Königrufen and Hearts don't draw [F §3.19]. Leave room for a
shuffle that also turns each card one way up or the other (Scout) [F §3.20].

**Acceptance:** for the same seed, Königrufen deals the same hands and talon as
before. Library fixtures cover Doppelkopf's contiguous deal, the redeal with the
same dealer, and Skat's 3–2–4–3 schedule with a skat.

**Depends on:** C2.

## C4. Trick play

**Outcome:** trick play shared by every trick-taking title, as a procedure whose
steps a title can adjust, wrap or replace.

**Shared work:** the trick records (leader, ordered plays, winner), which are
already identical in both games. A ranking context per hand that supplies effective
suit and strength (Doppelkopf's `ledSuit` returning a suit or "trump" is the model);
the context is hand state that the procedure passes to every hook and that may change
after a trick (Boast or Nothing). Legal play as a chain of composable rules: follow;
else trump; overtrump; undertrump when unable; must beat; may trump instead of
following. The rules see the trick so far, **who is currently winning it and who
partners whom** (Belote has no obligation to trump when partner is winning), and
zone state (Schnapsen's stock). Title hooks for lead restrictions and card-specific
obligations. A winner function with a tie policy (first or later of identical cards,
or a title override) and "trumps don't win" for colour games. Trick-completion
metadata on the completing play [F §3.9–3.10].

**Shape for later consumers** (design the interfaces to admit these; build none until
a consumer needs it) [F §5.4]:

- A play is a **contribution**: one card by default, but the record allows several
  cards and an optional declared payload (value, role, face, tokens). Dog Tag Trick,
  3 Tricky Pigs, Trick to the Future, The Green Fivura and Sheng Ji need this.
- **Contributor order and trick closure** are a step with a default of one
  contribution per seat (Potato Man's two-player tricks have a seat contribute twice;
  American Bookshop's trick closes early).
- Legality may answer **"no legal play"**, which a title may turn into the end of the
  hand (Potato Man), and may be checkable only by the host (a face-down stand-in).
- **Resolution** may return one winner, ranked places (Dog Tag Trick) or nobody
  (Skull King); **disposal** says where each played card goes (to the winner, back to
  hands, to players' own areas); **next leader** may be a choice.
- An **after-trick step** where the title runs its own states (Shut the Books files a
  trick, Trick of the Rails applies a lane card, 12 Chip Trick redistributes) and
  updates the ranking context, before the end-of-hand check.

**Out of scope for now:** Sheng Ji's follow by shape and throw leads. The
contribution shape leaves room for them; their legality is title-owned and the throw
check reads other hands, so it would run on the host [F §5.3 risk 1].

**Acceptance:** Königrufen's trick and play specs pass unchanged on the library.
Doppelkopf's rules pass as library fixtures (second ♥10 option, solo re-ranking,
Schweinchen). Small paper fixtures cover Belote's must-overtrump and its
partner-winning exemption, Jass's no-undertrump, Euchre's left bower, the Tarot
Excuse and Hearts' broken-hearts lead. The design note shows how a must-not-follow
rule, a multi-card contribution and a per-trick hierarchy change would plug in.

**Depends on:** C1, C2, C3.

## C5. Exchanges

**Outcome:** passing, tribute and talon handling built from one transfer primitive.

**Shared work:** move cards between zones with a disclosure rule (who sees the moved
cards). Simultaneous pass rounds as a simultaneous Action group whose submissions
stay with their actor until resolution, with a direction schedule (Hearts),
partner targets (Yokai Septet) and per-recipient targets (one card to each player).
Sequential exchanges (tribute, Armut-style offers). Talon pickup and lay-away with
selection constraints and a shown subset. Each receipt reveals information to its
recipient [F §3.3]. **No new visibility policy is needed:** passed cards end in the
receiver's owner-visible hand, the giver already saw them, and pending submissions
are actor-only (`Visibility.Policy.Actor`, as Doppelkopf's reservations); Armut is
the same. Leave room for exchanges during play and whole hands changing owner
(drafting, Luz) [F §3.16].

**Acceptance:** Königrufen's talon reveal, half choice, pickup and lay-away run on
the library with unchanged Actions. Hearts (X1) passes on the library: in each player's
projected state nobody sees another's passed cards before resolution, and each then sees
only the cards they received.

**Depends on:** C2, C3.

## C6. Bidding driver and announcement ledger

**Outcome:** shared turn-and-pass bidding, bidding for tricks, and a ledger for
calls and doubles, if the survey shows they earn their cost.

**Shared work:** survey first. The catalog suggests a small driver (whose turn,
passes, closing rule, seat priority, all-pass outcome) with a title-owned bid domain,
not a universal auction. Use Common's auctions where their meaning fits (Dou
Dizhu's once-around bids). For announcements, a ledger of calls by side or target,
double levels, and a validity window as a hook (for example "while the speaker holds
at least n cards"), supporting out-of-turn sequenced calls as Doppelkopf already
does. The record of a call names a side only when the call itself makes that side public
[F §3.4–3.5, §3.17].

**Bidding for tricks** is its own shape, distinct from competitive auctions
[F §3.4]: everyone bids once (in turn, or simultaneously with actor-only bids until
all are in) and the bid is that player's target; a legal-bid hook sees earlier bids
(Oh Hell's hook rule, Wizard's "even" rule); a side's target can add partners' bids
while a **Nil** bid stays individual; **Blind Nil** deals the hand into a zone nobody
sees until the bidder's Action reveals it to them (an Undo barrier), then a partner
exchange (C5). The bid domain is title data (counts, Nil, ranges, categories,
card-based predictions).

**Acceptance:** the design note records whether Königrufen's auction and
announcements move to the library and why. If they move, their specs pass unchanged,
and Doppelkopf's announcement deadlines pass as fixtures. Bidding for tricks is
proven by X2 (Oh Hell or Spades), with paper fixtures for the hook rule, simultaneous
bids and Nil.

**Depends on:** C3.

## C7. Sides

**Outcome:** who plays with whom, and who knows it, derived from public facts.

**Shared work:** a side resolver over a partnership kind: fixed teams, declarer
against the rest, called card, holder of named cards, n-th copy played, and
cooperative play (everyone on one side, The Crew, Hanabi). It answers
"public side of a player" and "a player's own side". A partner shown by a card play
is learned from a public Action, so no protected state is needed. Inferences the
rules leave to the players (Doppelkopf's showing out of trumps) aren't encoded
[F §3.7, §5.3 risk 5].

**Acceptance:** Königrufen's called King, including the King in the talon and "the
fourth King", runs on the library. Doppelkopf's Re by ♣Q and Hochzeit settle as
fixtures.

**Depends on:** C4.

## C8. Round results, score ledger and match progress

**Outcome:** results recorded once in history and totalled everywhere.

**Shared work:** a hand-result record in the end-of-hand Action metadata
(per-player score changes plus a title-owned summary). A ledger that totals results
from history. Match length as deals, target score or levels, with Game Progress
derived from it. Scoring formulas stay title code [F §3.14–3.15]. A shared **bid
against tricks** comparison per player or side: made, set, exact and overtricks,
with a Nil player's tricks kept out of the partner's count; the title supplies the
predicate where a formula doesn't fit (ranges, categories, matched predictions,
late targets). An end-of-hand check after each trick, for hands that end mid-play
(Yokai Septet, The Crew) [F §3.13].

**Acceptance:** Königrufen's score sheet reads from the library ledger and matches
today's totals for a recorded game. Game Progress reports "Hand n of m" for
Königrufen and Doppelkopf fixtures. Hearts (X1) scores on the library, including
shooting the moon and the match target; X2 proves bid against tricks.

**Depends on:** C3.

## C9. Online play features

**Outcome:** conveniences online players expect, as library System Actions any title
using trick play gets.

**Shared work** [F §3.18]: **auto-play when only one card is legal**, as a per-player
preference that is off by default, because playing instantly tells the others the
card was forced; **play out the rest of the hand** once its result is settled, with a
title predicate saying when it is (all remaining points decided); **claims**, where a
player shows their hand and claims the rest, the others accept or play continues
(Bridge, Skat).

**Acceptance:** the preference is stored per player and honoured in the harness;
Hearts (X1) plays out a settled hand; a claim fixture ends a hand and reveals the
claimer's cards as an Undo barrier.

**Depends on:** C4, C8.

## V1. Card faces and the hand

**Outcome:** the most-used card-game UI, shared.

**Shared work:** a card-face adaptor that renders title-supplied art for a card ID
(packs and preferences stay with the title). The hand: one overlapping row that
opens the focused card, legal and dimmed states, staged picks, drag or two-click to
play, with the sort key supplied by the title. `handSpacing.ts` and `dragToPlay.ts`
are byte-identical in both UIs today [F §4]. Specs cover hands of 1 to 27 cards. Leave room for fixed-order hands with insert positions, cards shown
either way up, and hands held facing outward (backs or colours only) [F §3.20].

**Acceptance:** Königrufen's hand runs on the library component with its visual
contract unchanged.

**Depends on:** 0, C1.

## V2. Seats, trick area and card flights

**Outcome:** the table around the hand, shared.

**Shared work:** a seat ring for 2–7 seats with a sitting-out seat and an open-hand
slot, and per-seat badges (dealer, declarer, side, card count, and **"tricks won /
bid"** for bid-for-tricks games). A trick area with one contribution per seat,
allowing several cards in one contribution later. Won piles per player or per side,
with last-trick review as a
title-chosen policy. The card-place registry, flights, and deal, pass and trick
animators driven by C3's schedule, with direct moves for Undo and history.
`cardPlaces.ts`, `flights.ts`, `trickMotion.ts` and the animators differ between the
two UIs by 30–140 diff lines, so this slice reconciles them, not copies one
[F §4, §3.16].

**Acceptance:** Königrufen's deal and trick animations run on the library, within
the animation skill's budgets, and its visual contract is unchanged. Specs cover 2-,
3-, 4- and 5-seat table layouts.

**Depends on:** V1, C3, C4.

## V3. Score sheet and procedure panels

**Outcome:** the remaining reusable presentation.

**Shared work:** a score sheet from C8's ledger with title-supplied columns.
Generic panels for pass selection, bids for tricks and announcement buttons where
C5 and C6 produced shared procedures. Title-specific panels (Königrufen's contract menu, Doppelkopf's
reservation buttons) stay in the titles.

**Acceptance:** Königrufen's score sheet and hand summary run on the library.
Königrufen is released on the libraries (logic and UI).

**Depends on:** C8, V2.

## X1. Hearts, as a test of the library

**Outcome:** a game that owes nothing to Königrufen shapes C5–C8, without becoming a title.
The maintainer doesn't want Hearts on the site and named it only as an example, so it has
no package, table or release.

**Work:** write the rules of **Hearts** as a spec in `libs/card-games` that plays whole
hands: simultaneous passing with a rotating direction, no trump, individual play,
penalty scoring, shooting the moon and, with C8, a match target. C4 brings the first version,
which writes its passing and scoring itself; each moves onto the library with C5 and
C8, and that move is the test of the procedure. Record which library gaps appeared.

**Acceptance:** random legal hands play to the end and satisfy Hearts' rules, checked
independently of the library's own functions. Its passing runs on C5 and its scoring
on C8. Gaps found are fixed in the libraries or recorded as intentional limits. The
harness checks of hidden passing that C5 needs use Königrufen, or Doppelkopf's Armut.

**Depends on:** C4 to start; C5 and C8 to finish.

## X2. Oh Hell or Spades: trumps and bidding for tricks

**Outcome:** the trick procedure with trumps, and bidding for tricks, proven by a second
game in the library's tests, as Hearts is. It becomes a title only if one is wanted on
the site.

**Work:** write the rules of **Oh Hell** (changing hand sizes, a turned trump, exact bids with
the hook rule) or **Spades** (fixed trump, partnership bids, Nil, Blind Nil, bags),
both traditional. Either exercises C6's bidding for tricks and C8's bid against tricks;
Spades adds sides (C7) and the unseen-hand reveal of Blind Nil.

**Acceptance:** as X1, with bids, targets and their scoring on the libraries.

**Depends on:** C6, C8, X1.

## X3. Guide and skill for the next card game

**Outcome:** the next developer starts from instructions, not from reading two games.

**Work:** a `libs/card-games/README.md` with the module map, and a
`.agents/skills/new-card-game/SKILL.md` that walks through: defining cards, choosing
a deal schedule, choosing between the ready-made procedures and the base layer alone,
naming the title's moves, composing play rules, registering visibility, wiring the
hand and table components, adding harness scenarios, and the design-note step. Base
its examples on Königrufen, Coiffeur Jass and the games in the library's tests.

**Acceptance:** someone following only the guide can scaffold a dealt, playable
table for a new trick-taking title.

**Depends on:** X1, X2, X5.

## X4. Doppelkopf adopts the libraries

**Outcome:** the second consumer runs on the libraries.

**Work:** replace Doppelkopf's copies of library mechanisms. Doppelkopf's fixtures in the library tests become real consumers.

**Acceptance:** Doppelkopf's specs pass unchanged; its stored-state and Action
round-trip check passes, or the change is released as a major version.

**Depends on:** the library slices it adopts.

## X5. Coiffeur Jass adopts the libraries

**Outcome:** a released game by another author runs on the libraries, beside Königrufen.
Its author designed it with shared logic in mind and agrees.

**Work:** replace its copies of library mechanisms, starting with trick play as soon as C4
is merged: a ranking read from the declaration and the trick's number, Jass's trumping
instead of following, no undertrumping, and the Puur never forced out. Deck, Zones, dealing
and the later slices follow, and its hand moves onto V1's components.

**Acceptance:** its specs pass unchanged, and its stored state and Actions are the same for
recorded games.

**Depends on:** C4 to start; the library slices it adopts.

## Climbing slices (when a climbing title is wanted)

Climbing shares the base layer (cards, zones, seats, deals, transfers), exchanges,
results and the UI foundation with trick-taking, but not trick play [F §3.11, §5.3
risks 1–2]. It gets its own procedure, designed only when a climbing title is actually
being built. The designer climbers [F §2.4, §5.4] ask the same of it as of trick
play: replaceable steps with a hand-back point, a comparator context that plays can
update (Maskmen's learned colour order, LOOP's direction flip), a play that may
combine with the current combination (Five Three Five), closure and disposal hooks
(beaten cards to the beater's hand in Hachi Train, back to the passer's hand in Panda
Spin), per-player contributions in a round, a pass-rule hook, and fixed-order hands
(Hachi Train, Scout). Scout will likely use the base layer with its own moves.

| Tier | Example titles          | Adds                                                                                                   |
| ---- | ----------------------- | ------------------------------------------------------------------------------------------------------ |
| 1    | Dalian Red 5, President | Typed combinations, rounds closed by passes, finishing order                                           |
| 2    | Big Two, Zheng Shangyou | Five-card hand types, suit tie-breaks, simple wilds                                                    |
| 3    | Dou Dizhu               | Bidding, a kitty, attached cards, bombs, doubling                                                      |
| 4    | Guan Dan                | Wilds with a declared interpretation, bomb types, tribute, partner lead handoff, levels                |
| 5    | Tichu                   | Out-of-turn bombs, calls before the first card, special cards with turn effects, card points in rounds |

Tichu is a reference target for tier 5. It is a commercial title by Urs Hostettler
(Fata Morgana/Abacusspiele); permission to implement it has been requested from him
and is pending (as of 2026-12-17). Until it is granted, Tichu informs the climbing
interfaces as evidence only, and no Tichu-specific code, names or art go into the
repository. If permission is refused, an original climbing game with similar
mechanisms takes its place as the tier-5 consumer.

### L1. Combination rounds

**Shared work:** a combination classifier (cards to candidate interpretations), a
comparator under title rules with a context that plays may update, round state
(leader, last play, each player's contributions, consecutive passes, players out),
a pass rule (locks out or not), finishing order, and "next seat with cards" leads. The first consumer
is a tier-1 title. Dalian Red 5 ([F §2.3]) is the simplest
candidate, with no wilds and no bombs; its open rule questions are in [F §6]. The UI adds a play
stack with pass markers.

### L2. Wilds, bombs, tribute and levels

**Shared work:** plays carry the player's declared interpretation when wilds allow
several; bombs as a cross-type beating rule; the partner lead handoff; tribute on
C5's transfer primitive; levels that set the next hand's rank or wilds through C8.
The first consumer is Guan Dan or Dou Dizhu.

### L3. Interruptions and special-card effects

**Shared work:** out-of-turn plays that interrupt a round, built on sequenced
out-of-turn Actions ([ADR 0009](../../docs/adr/0009-sequenced-out-of-turn-actions.md)),
with a defined order when several players claim at once and a window before a
finished round is gathered; turn effects (pass the lead, skip, give the round away)
and constraints that persist until fulfilled (a wish, a named suit). First check
that the engine supports the race before designing the module [F §3.17, §5.3 risk 7].
The intended first consumer is Tichu, once permission is confirmed; its rules are
summarised in [F §2.2] from the publisher's rules.

## Deferred

Matching games (Crazy Eights, Uno-style) would add a pile-top match rule, drawing
from a stock with reshuffles, and turn effects from action cards [F §3.12]. Rummy and
fishing games are outside the catalog [F §1]. Sheng Ji's multi-card tricks would
extend C4 only if a Sheng Ji title is planned.

## Definition of done for a slice

- The design note records the catalog sections surveyed, variations and
  counterexamples considered (including the designer games in [F §2.4] and their
  layer-fit row in [F §5.4]), what is shared versus title-owned, and what is
  supported now versus later.
- Library code has unit tests, including fixtures for the catalog counterexamples
  named in its acceptance.
- Each adopting title's existing specs pass unchanged, and its stored State and
  Action records round-trip unchanged, or the slice says which major release it
  needs.
- Hidden information is checked in the harness's Protected mode for any new zone,
  transfer or reveal.
- UI slices keep each adopting title's visual contract, or update it in the same
  change.
- Package build, check, test and lint pass.

## Open questions

1. _Settled in C1:_ card IDs are readable `suit-rank[-copy]` strings in each title's own
   words, so Königrufen's and Doppelkopf's stored IDs stay as they are.
2. _Settled in C4:_ the ranking is made from the title's state whenever it is needed, so
   declarations (Schweinchen) and changes between tricks need no update step.
3. Is last-trick review a rule in logic or a presentation policy in the UI? The
   catalog shows it varies by title [F §3.16].
4. Does the bidding driver earn its cost (C6), given that Königrufen, Skat, Bridge
   and Tarot each have different priority and closing rules?
5. Which simultaneous-Action facilities does C5 need beyond what Doppelkopf's
   reservations already use? (Passing needs no new visibility policy [F §3.16].)
6. X2: Oh Hell or Spades? (Neither they nor Hearts need releasing, settled with the maintainer.)
7. Should Common gain a built-in "everyone but the owner" visibility policy (Hanabi,
   Luz), so Actions reading such hands can run optimistically? A shared-code decision
   for the maintainer; nothing in the plan depends on it [F §3.16].
8. Tichu: permission from Urs Hostettler is pending. Record the answer and its terms
   (naming, art, editions) here before L3 is planned in detail.

## Sources

- **F:** [card-game family catalog](family-catalog.md), cited by section.
- **D:** [Game Implementation Design](../../docs/DESIGN.md),
  [hidden information](../../docs/hidden-information.md),
  [hidden-information scenarios](../../docs/hidden-information-scenarios.md),
  [user interactions](../../docs/user-interactions.md),
  [ADR 0004](../../docs/adr/0004-game-ui-host-bridge-contract.md),
  [ADR 0007](../../docs/adr/0007-out-of-turn-actions.md),
  [ADR 0009](../../docs/adr/0009-sequenced-out-of-turn-actions.md).
- **K:** [Königrufen](../../games/koenigrufen/) and
  [Königrufen UI](../../games/koenigrufen-ui/).
- **DK:** [Doppelkopf](../../games/doppelkopf/) and
  [Doppelkopf UI](../../games/doppelkopf-ui/).
- **18xx precedent:** [development slices](../18xx/development-slices.md),
  [design rule](../../docs/agents/18xx-design.md), [`libs/18xx`](../../libs/18xx/README.md).
