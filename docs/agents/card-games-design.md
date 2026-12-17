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

The catalog covers trick-taking, climbing, and shedding games in depth. Rummy and
fishing games are deferred: do not design for them yet, but do not close them off
where an open shape costs nothing.

Rules in the catalog are evidence for requirements, not implementation templates.
Design every asset for this repository's architecture, domain model, runtime, UI
contracts, and coding conventions, reusing Common (shuffle, turn manager, auctions,
hidden-information policies) where its semantics actually match.

## Boundaries the catalog already settles

- Keep the trick engine and the climbing engine separate. Share the card catalog,
  zones and transfers, deals, and the record envelope, not one universal "play".
- Ranking and effective suit are functions of game context (contract, level,
  declarations), never static fields on a card definition.
- Sides must stay derivable from public facts plus each player's own hand; the
  platform has no team-knowledge policy.
- Contract catalogs, scoring formulas, bonus tables, special-card powers, and
  announcement catalogs stay title-owned. Titles compose the shared modules.

## Stored games

Königrufen is live with stored games. Moving a released title onto a family module
must keep its serialized Game State and Actions loadable (same shapes and type names,
or an explicit migration), and identify the Logic and UI releases it needs.

## Before settling an interface

1. Identify the mechanism and the Common or family functionality it could reuse.
2. Survey that mechanism in the catalog's §3 section and the relevant §2 profiles.
   Group equivalent behaviour, note substantive variations, and include titles that
   lack the mechanism. A catalog evidence gap is not proof of absence; follow the
   cited primary rules for variations that affect the proposed interface.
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
