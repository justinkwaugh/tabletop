# Card-games design rule

For every model, Action, state/handler, logical or visual component, or other
functionality designed for the card-games family libraries (`libs/card-games`,
`libs/card-games-ui`) or for a card game that uses them, consider how that
functionality is used across **all titles in the
[family catalog](../../research/card-games/family-catalog.md)**. Choose the most
usefully reusable design with the least necessary complexity.

Königrufen and Doppelkopf are the first executable consumers. Doppelkopf was forked
from Königrufen, so their agreement is weak evidence of a family-wide invariant,
and their differences do not exhaust the family's variation.

The catalog covers trick-taking, climbing, and matching games in depth, plus modern
designer games (§2.4) as evidence only: no code, names, card names or art from a
commercial game may enter the repository. Rummy and fishing games are deferred: do
not design for them yet, but do not close them off where an open shape costs nothing.

## Two layers, title-named moves

The libraries supply moves (Actions) and flow (Machine State Handlers), as
`libs/18xx` does, in two layers:

1. A **base layer** any card game can use: card catalog and decks, zones and the
   visibility of zones and cards, shuffling, dealing, drawing and reshuffling,
   simultaneous choices, transfers between players, seats, sides and results.
2. **Ready-made procedures**: trick play, exchanges, bidding, announcements, hand
   results, online-play System Actions, and later the Climb.

Procedures are **optional**. A title may use one as is, adjust it through hooks,
wrap its handlers, run its own states between its steps, or skip it entirely and
write its own moves on the base layer alone. Design each procedure as replaceable
steps with points where the title takes over, as `EighteenXXTitleRules` lets 18xx
titles add `titleActions` and `titleStateHandlers`, wrap `decisionHandlers` and
choose their steps. Never make a base-layer part depend on a procedure.

**Every title names its own moves**, even when the library implements them, for
thematic reasons. Library internals, docs and tests use generic names from the
[Card Game Family glossary](../../libs/card-games/CONTEXT.md) (Contribution, Trick,
Climb, Round, Zone, Target); the layering is recorded in
[ADR 0001](../../libs/card-games/docs/adr/0001-layered-library-with-title-named-moves.md).

Rules in the catalog are evidence for requirements, not implementation templates.
Design every asset for this repository's architecture, domain model, runtime, UI
contracts, and coding conventions, reusing Common (shuffle, turn manager, auctions,
hidden-information policies) where its semantics actually match.

## Boundaries the catalog already settles

- Keep trick play and the Climb separate procedures. Share the base layer
  and the record envelope, not one universal "play".
- A trick play is a **contribution** that may hold more than one card and a declared
  payload, even when every current consumer plays one card.
- Ranking and effective suit are functions of game context (contract, level,
  declarations, changes during the hand), never static fields on a card definition.
- Don't assume cards are dealt once per hand, that hands may always be reordered,
  or that a hand's owner can see it: draw piles, fixed-order hands and hands seen by
  everyone but their owner all occur (catalog §3.16, §3.19–3.20).
- Sides must stay derivable from public facts plus each player's own hand; the
  platform has no team-knowledge policy.
- During play the table never adds up a player's points. A won trick may show what it
  gains (its points, or one trick where tricks are counted); a won pile shows its number
  of cards or tricks. The title says which, and it may change with the contract.
- Contract catalogs, scoring formulas, bonus tables, special-card powers, and
  announcement catalogs stay title-owned. Titles compose the shared modules.

## Stored games

Königrufen and Doppelkopf are live with stored games. Moving a released title onto a
family module must keep its serialized Game State and Actions loadable (same shapes and
type names, or an explicit migration), and identify the Logic and UI releases it needs.
Title-chosen move names keep most stored Action types unchanged. One Königrufen major
release with a stored-game conversion is acceptable where the family shape is
clearly better; batch such changes into it.

## Before settling an interface

1. Identify the mechanism and the Common or family functionality it could reuse.
2. Survey that mechanism in the catalog's §3 section and the relevant §2 profiles,
   **including the designer games (§2.4) and their layer-fit rows (§5.4)**. Every
   new or changed shared part is checked against these evidence games before its
   interface is settled. Group equivalent behaviour, note substantive variations,
   and include titles that lack the mechanism. A catalog evidence gap is not proof
   of absence; follow the cited primary rules for variations that affect the
   proposed interface.
3. Separate stable meaning and shared procedure from differing data, rule policy,
   decision sequence, hidden-information disclosure, and presentation. Test each
   proposed invariant against the known counterexamples, in serialized data, Action
   payloads, state sequencing, and visual assumptions.
4. Choose the smallest useful implementation for the current consumers. Implement
   hooks and options only when they earn their complexity, and record intentional
   limits where broader support would need a later extension.
5. Record a concise design note with the issue or design proposal: catalog sections
   surveyed; variations and counterexamples; shared behaviour versus title-owned
   choices; what is implemented now versus later; and examples that verify it.

Executable examples from Königrufen and Doppelkopf verify the implementation; the
wider catalog challenges its interface without requiring every title to be built.

## UI

Promote visual modules into `@tabletop/card-games-ui` once both consumers use them
(hand, trick area, card flights, seat layout, score sheet). Card faces, packs, and
art preferences stay title-owned behind a face adaptor. Follow
`docs/game-ui-layout.md`, `docs/phone-rendering.md`, and the animation skill as for
any game UI.
