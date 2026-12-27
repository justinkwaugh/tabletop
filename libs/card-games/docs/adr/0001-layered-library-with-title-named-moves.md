# Layered library with title-named moves

The card-games libraries supply Actions and Machine State Handlers themselves, as `libs/18xx` does, rather than only helper functions, so a new card game can be assembled from shared parts instead of rewriting its moves and flow. They come in two layers: a Base Layer any card game can use (Cards, Zones and Visibility, Dealing, drawing, Transfers, simultaneous choices, Seats, Sides, results), and optional Procedures (trick play, Exchanges, bidding, scoring, later climbing) that a title may use, adjust through hooks, wrap, or skip. Every title gives its Actions its own names, for thematic reasons, while the library implements them under generic names.

## Considered Options

- **Helper functions only.** Kept every stored Action of Königrufen unchanged and constrained no title, but left each new title rewriting its moves and flow, and online-play features (auto-play, claims) would be added to every title by hand.
- **One template for all card games.** Fastest for titles that fit, but the catalog's designer games (Hanabi, Scout, drafting games, Dog Tag Trick) do not fit any single procedure.

## Consequences

- No Base Layer part may depend on a Procedure, and every Procedure hands control back to the title at defined points.
- Title-named Actions keep most of Königrufen's stored Action types unchanged; one Königrufen major release with a stored-game conversion is accepted where the family shape is clearly better.
- Decided with the maintainer in the review of PR #373; the evidence is the layer-fit table in `research/card-games/family-catalog.md` §5.4.
