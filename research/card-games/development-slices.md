# Card games: proposed development slices

This proposes developing shared card-game libraries, `@tabletop/card-games`
(`libs/card-games`) and `@tabletop/card-games-ui` (`libs/card-games-ui`), in
reviewable slices. Nothing here is implemented; accepted slices become GitHub
Issues. The evidence is the [family catalog](family-catalog.md), cited below by
section (for example [F §3.9]).

**Goal:** make it easier for anyone to build a new card game on BoardTogether. A new
trick-taking title should need only its own card definitions, contracts, special
rules, scoring and table presentation. Dealing, hidden hands, trick play, passing,
score sheets, hand layout and card animation come from the libraries.

**First consumers.** Königrufen is released (`games/koenigrufen`,
`games/koenigrufen-ui`). Doppelkopf is in open
[PR #364](https://github.com/justinkwaugh/tabletop/pull/364) on `game-doppelkopf`.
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

The libraries supply mechanisms; titles keep their rule data and procedures. Card
definitions, contract catalogs, point tables, special-card powers and scoring
formulas stay in each title [F §5.1]. Titles compose library modules into their own
`GameDefinition`; there is no canonical card game to inherit from. Reuse Common
before adding to the library: the turn, round and phase managers, PRNG streams, the
Visibility helpers, the auctions where their meaning fits, and staged selections in
`@tabletop/frontend-components` [F §3.4, §3.8, §3.15]. Rules evidence supplies
requirements, not implementation templates; implementation and test code carry no
research citations.

### Constraints that shape every slice

**Released state stays readable.** Königrufen has stored games. A library type that
replaces a Königrufen type must serialize identically: same field names, same card
ID strings, same Action shapes. Otherwise the adoption is a major logic release
under the [State shape](../../docs/DESIGN.md#state-shape) rules. Library schemas
therefore take the title's card-ID schema as a parameter rather than imposing one.
Each Königrufen adoption slice must include a check that stored state and Action
records round-trip unchanged.

**Deals stay deterministic.** For the same seed, a refactored deal must consume the
protected PRNG in the same order and produce the same hands [F §3.2;
[DESIGN](../../docs/DESIGN.md#deterministic-execution)].

**Adoption is per title.** Libraries are bundled into each title's Logic and UI
Artifacts ([ADR 0004](../../docs/adr/0004-game-ui-host-bridge-contract.md)). A title
that doesn't adopt is unaffected, and adopting needs that title's own release
(UI-only when only UI code changed). Batch Königrufen's adoption into one release
rather than one per slice.

**Doppelkopf's open PR stays as it is.** Library work doesn't go into
`game-doppelkopf` while #364 is under review. Until it merges, Doppelkopf serves as
a second consumer _by evidence_: its rules become title-neutral acceptance fixtures
in library tests (two copies of each card, contract-dependent trumps, out-of-turn
announcements). It adopts the library in a follow-up after the merge (slice X3).

**Hidden information uses the platform contract.** Zones are built on `Visibility`
(Owner, Actor, HostOnly, conditional policies) with public counts beside protected
contents, as both games do today. Team-knowledge policies and disclosure to one
other player aren't offered by the platform ([hidden information](../../docs/hidden-information.md));
the library mustn't pretend otherwise [F §3.16, §5.3].

**Package shape** follows `libs/18xx` (TypeScript, `esm` output, Vitest, `testing`
and `scenarios` exports) and `libs/18xx-ui` (Svelte package). The logic library has
no DOM dependency. A playground app, like `apps/18xx-playground`, shows library
components without a Game Session.

## Family-wide checks throughout the slices

Each slice's design note challenges its interface with counterexamples from the
catalog. These are known useful ones, not a substitute for the survey:

| Slices                    | Assumptions to challenge                                                                                                                                                                                                                |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1 cards                  | Duplicate copies (Doppelkopf, Guan Dan), two-class decks (Tarot trumps + Excuse), regional suits, colours instead of suits (Uno-style), points that depend on the contract (Jass) or are counted in groups (Königrufen, Tarot) [F §3.1] |
| C2–C3 hands, deals        | Interrupted deals (Belote, Tractor, Grand Tichu-style calls), Chinese drawing, varying hand sizes (Oh Hell), sitting-out dealer (Skat, Tarot 5), redeals and non-counting deals (Doppelkopf) [F §3.2]                                   |
| C4 tricks                 | Effective suit (Euchre left bower, Doppelkopf solos), must-overtrump (Tarot, Belote), may-trump-instead (Jass), must-beat (Königrufen negatives), Excuse, identical-card ties, Sheng Ji multi-card follow (out of scope) [F §3.9–3.10]  |
| C5 exchanges              | Simultaneous passes (Hearts, Tichu-style), tribute (Guan Dan, President), talon halves and shown discards (Königrufen), kitty shown to all (Dou Dizhu) [F §3.3]                                                                         |
| C6 bidding, announcements | Bridge strains with doubles inside the auction, Skat's pairwise bidding, once-around bidding (Tarot, Dou Dizhu), exact trick bids (Oh Hell), Doppelkopf deadlines by cards held, out of turn [F §3.4–3.5, §3.17]                        |
| C7 sides                  | Called card, holder of fixed cards, n-th copy played (Zhao Pengyou), partner in the talon, temporary teams (Dou Dizhu) [F §3.7]                                                                                                         |
| C8 results, match         | Finishing-order scoring, levels that set the next hand's trump or wilds (Guan Dan, Tractor), target scores, compulsory deals [F §3.14–3.15]                                                                                             |
| V slices                  | 3 to 7 seats and a sitting-out seat, an open dummy hand, per-side piles, last-trick review rules, 27-card hands (Guan Dan) [F §4]                                                                                                       |

## Milestones and order

| Milestone              | Slices       | What can be demonstrated                                                                                                           |
| ---------------------- | ------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| Foundations            | 0, C1–C3, V1 | Cards, hidden hands, seats and deals in the library; Königrufen running on them; the hand component on show                        |
| Trick play             | C4, V2       | Königrufen's play and trick animation on the library; Doppelkopf's trick rules pass as library fixtures                            |
| Hand procedures        | C5–C8, V3    | Exchanges, bidding and announcements, sides, results and score sheets; Königrufen released on the libraries                        |
| Easier new card games  | X1, X2       | A new trick-taking title built almost entirely from the libraries, plus a guide and skill for the next one                         |
| Second consumer adopts | X3           | Doppelkopf on the libraries after PR #364 merges                                                                                   |
| Climbing (when wanted) | L1–L3        | A climbing title on a climbing module, then wilds, bombs and out-of-turn interruptions; Tichu as the reference target if permitted |

Begin with slice 0. C1–C3 and V1 are independent enough to run in parallel once 0
is done. Königrufen adopts each logic slice in its own branch commits, and releases
once after C8 and V3, or earlier if a slice fixes a player-visible problem. X1 can
start once C4 and V2 exist, and is the real test of the goal: if a new title still
needs to copy code from Königrufen, the libraries are missing something.

## 0. Set up the design rule, domain language and packages

**Outcome:** the rules for working on the libraries exist before any code moves.

**Work:** the [card-games design rule](../../docs/agents/card-games-design.md) and its
`AGENTS.md` route already exist (added with the catalog); revise them if later slices
show a gap. Add `libs/card-games/CONTEXT.md` with the terms the catalog
needs kept apart: card definition vs card instance; zone (hand, talon, pile); play;
trick vs climbing round; deal vs hand vs match; side vs seat; declarer; reveal
[F §1, §5.3]. Scaffold both packages and the playground with build, check, test and
lint scripts wired into the workspace.

**Acceptance:** packages build and test empty; `AGENTS.md` routes card-game work to
the rule; `CONTEXT.md` defines every term later slices use.

## C1. Card catalog and deck builders

**Outcome:** titles describe their cards once as code constants and build decks from
them.

**Shared work:** a card definition with a stable ID, a suit-like class (suits, a
trump class, colours, or none) and a printed rank, plus optional named specials and
points. Deck builders for stripped decks, multiple copies with a copy index in the
ID, and jokers. Point counting is a title hook (additive by default; grouped for
Königrufen; contract-dependent for Jass). Order and strength are _not_ card fields:
they depend on the contract and come from C4's ranking context [F §3.1, §5.3 risk 3].

**Acceptance:** Königrufen's 54-card deck and Doppelkopf's 48- and 40-card decks are
expressed through the library and produce exactly today's ID strings and points.
Paper definitions in library tests cover Guan Dan's 108 cards with copies, the
60-card Dalian Red 5 strip, Tarot's Excuse, and a colour-based deck.

**Depends on:** 0.

## C2. Hands and other card zones with visibility

**Outcome:** one tested way to hold cards secretly with public counts.

**Shared work:** a hand zone protected by `Visibility.Policy.Owner`, with a public
count kept in step, a known-hand accessor that asserts when the hand is hidden, and
take and remove operations. A condition for opening hands (Königrufen's ouvert,
Bridge's dummy). A discard zone that is owner-only with a public shown subset
(Königrufen's laid-away trumps). A set-aside zone that is host-only until exposed
(talon, kitty, chien). Both games implement exactly this pattern today in their
`playerState.ts` and `gameState.ts` [F §3.16].

**Acceptance:** Königrufen's canonical and projected schemas are unchanged (compare
the generated JSON Schema before and after) and its visibility specs pass. A library
fixture checks that a spectator projection exposes counts but no card IDs.

**Depends on:** C1.

## C3. Seats, dealers and deal procedures

**Outcome:** a title states its deal; the library performs it.

**Shared work:** seat helpers on `HydratedTurnManager` (seats from a player,
Forehand from the dealer, next seat with cards, a sitting-out seat). Dealer
rotation, including "this deal doesn't count; the same dealer deals again". A deal
schedule (packets, set-aside cards and where they go) executed with the protected
PRNG as a System Action that reveals information. Deal metadata for history. A
redeal check as a hook that may show cards. The schedule also drives the deal
animation (V2). Interrupted deals (Belote, Tractor) are a recorded intentional limit:
the schedule can name its interruption points, but implementing them waits for a
consumer [F §3.2, §5.3 risk 4].

**Acceptance:** for the same seed, Königrufen deals the same hands and talon as
before. Library fixtures cover Doppelkopf's contiguous deal, the redeal with the
same dealer, and Skat's 3–2–4–3 schedule with a skat.

**Depends on:** C2.

## C4. Trick engine

**Outcome:** single-card trick play shared by every trick-taking title.

**Shared work:** the trick records (leader, ordered plays, winner), which are
already identical in both games. A ranking context per hand that supplies effective
suit and strength (Doppelkopf's `ledSuit` returning a suit or "trump" is the model).
Legal play as a chain of composable rules: follow; else trump; overtrump; undertrump
when unable; must beat; may trump instead of following. Title hooks for lead
restrictions and card-specific obligations. A winner function with a tie policy
(first of identical cards, or a title override) and "trumps don't win" for colour
games. Trick-completion metadata on the completing play [F §3.9–3.10].

**Out of scope:** Sheng Ji's multi-card follow by shape and throw leads. They need a
different algorithm and would distort this one [F §5.3 risk 1].

**Acceptance:** Königrufen's trick and play specs pass unchanged on the library.
Doppelkopf's rules pass as library fixtures (second ♥10 option, solo re-ranking,
Schweinchen). Small paper fixtures cover Belote's must-overtrump, Jass's
no-undertrump, Euchre's left bower, the Tarot Excuse and Hearts' broken-hearts lead.

**Depends on:** C1, C2, C3.

## C5. Exchanges

**Outcome:** passing, tribute and talon handling built from one transfer primitive.

**Shared work:** move cards between zones with a disclosure rule (who sees the moved
cards). Simultaneous pass rounds as a simultaneous Action group whose submissions
stay with their actor until resolution, with a direction schedule (Hearts) and
per-recipient targets (one card to each player). Sequential exchanges (tribute,
Armut-style offers). Talon pickup and lay-away with selection constraints and a
shown subset. Each receipt reveals information to its recipient [F §3.3].

**Acceptance:** Königrufen's talon reveal, half choice, pickup and lay-away run on
the library with unchanged Actions. A Hearts-style simultaneous pass fixture works in
the dev harness's Protected mode: no player sees another's passed cards before
resolution, and each sees only the cards they received.

**Depends on:** C2, C3.

## C6. Bidding driver and announcement ledger

**Outcome:** shared turn-and-pass bidding and a ledger for calls and doubles, if the
survey shows they earn their cost.

**Shared work:** survey first. The catalog suggests a small driver (whose turn,
passes, closing rule, seat priority, all-pass outcome) with a title-owned bid domain,
not a universal auction. Use Common's auctions where their meaning fits (Dou
Dizhu's once-around bids). For announcements, a ledger of calls by side or target,
double levels, and a validity window as a hook (for example "while the speaker holds
at least n cards"), supporting out-of-turn sequenced calls as Doppelkopf already
does [F §3.4–3.5, §3.17].

**Acceptance:** the design note records whether Königrufen's auction and
announcements move to the library and why. If they move, their specs pass unchanged,
and Doppelkopf's announcement deadlines pass as fixtures.

**Depends on:** C3.

## C7. Sides

**Outcome:** who plays with whom, and who knows it, derived from public facts.

**Shared work:** a side resolver over a partnership kind: fixed teams, declarer
against the rest, called card, holder of named cards, n-th copy played. It answers
"public side of a player" and "a player's own side". A partner shown by a card play
is learned from a public Action, so no protected state is needed. Inferences the
rules leave to the players (Doppelkopf's showing out of trumps) aren't encoded
[F §3.7, §5.3 risk 5].

**Acceptance:** Königrufen's called King, including the King in the talon and "the
fourth King", runs on the library. Doppelkopf's Re by ♣Q and Hochzeit settle as
fixtures.

**Depends on:** C4.

## C8. Hand results, score ledger and match progress

**Outcome:** results recorded once in history and totalled everywhere.

**Shared work:** a hand-result record in the end-of-hand Action metadata
(per-player score changes plus a title-owned summary). A ledger that totals results
from history. Match length as deals, target score or levels, with Game Progress
derived from it. Scoring formulas stay title code [F §3.14–3.15].

**Acceptance:** Königrufen's score sheet reads from the library ledger and matches
today's totals for a recorded game. Game Progress reports "Hand n of m" for
Königrufen and Doppelkopf fixtures.

**Depends on:** C3.

## V1. Card faces and the hand

**Outcome:** the most-used card-game UI, shared.

**Shared work:** a card-face adaptor that renders title-supplied art for a card ID
(packs and preferences stay with the title). The hand: one overlapping row that
opens the focused card, legal and dimmed states, staged picks, drag or two-click to
play, with the sort key supplied by the title. `handSpacing.ts` and `dragToPlay.ts`
are byte-identical in both UIs today [F §4]. Shown in the playground with 1- to
27-card hands.

**Acceptance:** Königrufen's hand runs on the library component with its visual
contract unchanged. The playground shows the hand without a Game Session.

**Depends on:** 0, C1.

## V2. Seats, trick area and card flights

**Outcome:** the table around the hand, shared.

**Shared work:** a seat ring for 3–7 seats with a sitting-out seat and an open-hand
slot, and per-seat badges (dealer, declarer, side, card count). A trick area with
one card per seat. Won piles per player or per side, with last-trick review as a
title-chosen policy. The card-place registry, flights, and deal, pass and trick
animators driven by C3's schedule, with direct moves for Undo and history.
`cardPlaces.ts`, `flights.ts`, `trickMotion.ts` and the animators differ between the
two UIs by 30–140 diff lines, so this slice reconciles them, not copies one
[F §4, §3.16].

**Acceptance:** Königrufen's deal and trick animations run on the library, within
the animation skill's budgets, and its visual contract is unchanged. The playground
shows 3-, 4- and 5-seat tables.

**Depends on:** V1, C3, C4.

## V3. Score sheet and procedure panels

**Outcome:** the remaining reusable presentation.

**Shared work:** a score sheet from C8's ledger with title-supplied columns.
Generic panels for pass selection and announcement buttons where C5 and C6 produced
shared procedures. Title-specific panels (Königrufen's contract menu, Doppelkopf's
reservation buttons) stay in the titles.

**Acceptance:** Königrufen's score sheet and hand summary run on the library.
Königrufen is released on the libraries (logic and UI).

**Depends on:** C8, V2.

## X1. Build a new trick-taking title from the libraries

**Outcome:** proof that the goal is met.

**Work:** implement a traditional, public-domain trick-taking game using only the
libraries plus title code. **Hearts** is recommended: simultaneous passing with a
rotating direction, no trump, individual play, penalty scoring and shooting the
moon. It exercises C5 and C8 in ways Königrufen doesn't, and it is already a worked
case in the [hidden-information scenarios](../../docs/hidden-information-scenarios.md).
Oh Hell (changing hand sizes, exact bids) is the alternative. Record which title
code had to be written and which library gaps appeared.

**Acceptance:** the title is complete with hidden-information registration,
harness scenarios and a visual contract. Its own code holds rule data, procedures
and presentation only, with no copied library mechanism. Gaps found are fixed in the
libraries or recorded as intentional limits.

**Depends on:** C4, C5, C8, V2.

## X2. Guide and skill for the next card game

**Outcome:** the next developer starts from instructions, not from reading two games.

**Work:** a `libs/card-games/README.md` with the module map, and a
`.agents/skills/new-card-game/SKILL.md` that walks through: defining cards, choosing
a deal schedule, composing play rules, registering visibility, wiring the hand and
table components, adding harness scenarios, and the design-note step. Base its
examples on X1.

**Acceptance:** someone following only the guide can scaffold a dealt, playable
table for a new trick-taking title.

**Depends on:** X1.

## X3. Doppelkopf adopts the libraries

**Outcome:** the second consumer runs on the libraries.

**Work:** after PR #364 merges, replace Doppelkopf's copies of library mechanisms in
a follow-up PR. Doppelkopf's fixtures in the library tests become real consumers.

**Acceptance:** Doppelkopf's specs pass unchanged; its stored-state and Action
round-trip check passes, or the change is released as a major version.

**Depends on:** #364 merged; the library slices it adopts.

## Climbing slices (when a climbing title is wanted)

Climbing shares cards, hands, seats, deals, exchanges, results and the UI foundation
with trick-taking, but not the trick engine [F §3.11, §5.3 risks 1–2]. It gets its
own module, designed only when a climbing title is actually being built.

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
comparator under title rules, round state (leader, last play, consecutive passes,
players out), finishing order, and "next seat with cards" leads. The first consumer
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
  counterexamples considered, what is shared versus title-owned, and what is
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

1. Card IDs: keep readable `suit-rank[-copy]` strings (both games use regex-checked
   readable IDs) or allow opaque keys? C1 must decide, because IDs are stored.
2. Should the ranking context be built once per hand and updated by declarations
   (Schweinchen), or recomputed per play?
3. Is last-trick review a rule in logic or a presentation policy in the UI? The
   catalog shows it varies by title [F §3.16].
4. Does the bidding driver earn its cost (C6), given that Königrufen, Skat, Bridge
   and Tarot each have different priority and closing rules?
5. Which simultaneous-Action facilities does C5 need beyond what Doppelkopf's
   reservations already use?
6. X1: Hearts or Oh Hell?
7. Tichu: permission from Urs Hostettler is pending. Record the answer and its terms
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
- **DK:** Doppelkopf on `origin/game-doppelkopf`,
  [PR #364](https://github.com/justinkwaugh/tabletop/pull/364).
- **18xx precedent:** [development slices](../18xx/development-slices.md),
  [design rule](../../docs/agents/18xx-design.md), [`libs/18xx`](../../libs/18xx/README.md).
