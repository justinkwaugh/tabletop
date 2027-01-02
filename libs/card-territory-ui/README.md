# Card territory UI

The table shared by the card-territory titles (Zarcana, Zark City): everything a player sees except
a title's prompts, its rules guide, its words for the history and its powers' flavours. A title
fills in what the library asks of it and draws nothing of the table itself.

- **The session**: a title's session extends `CardTableSession` (`model/tableSession.svelte.ts`),
  which holds the view settings, the hand's order, the card flights and the hand's motion; who
  the viewer acts for (from the title's `awaits`), the hand shown and the colours' labels; the
  staged choices kept for the viewer who made them (`ownSelection`); the card, or cards
  played together, staged to play from the hand (`stagedCards`), whose powers are offered from a local preview of the play
  (`turnState`, `turnActions`) and which is sent only with the first thing done with it, carried
  as `play` (a title names those actions in `carrierTypes`, and its logic takes them with
  `@tabletop/card-territory`'s `carriedPlayFields`), so other players never see a card tried and
  put back; and the action panel's state (`ended`, `acting`, `lastLine`, from
  the title's `describeAction`); and, for a title whose powers minions use, Auto-pick minions and
  the minions' ranking. `MinionChoosing` (`model/minionChoosing.svelte.ts`) chooses who uses a
  power and on what, minion first or, with Auto-pick, every minion's targets at once (the uses
  alike but for their minion offered once, by `alikeUses`). It declares what else the shared
  components read: the hand, piles and pool, the board, the choices on
  it, the last turns' marks and the spaces that won. Its preferences spread the shared view
  settings (`TABLE_VIEW_PREFERENCES` in `@tabletop/card-territory`). A title's `GameTable` calls
  `setTableSession` with it.
- **The table**: `TableFrame.svelte` lays out the board, the hand and piles, the tabs and the view
  menu round the title's rules guide, action panel, players panel and history (snippets), and anything
  it draws over the board. Its `TurnPanel.svelte` holds
  the action panel, under whose turn it is. `PlayersPanel.svelte` and `History.svelte` are
  the players and history a title fills with its own extras and wording
  (`history/historyEntries.ts` turns its actions into turns by its `HistoryRules`).
  `PromptPanel.svelte` holds a title's prompts, and `GameEnd.svelte` shows the end in it: the
  winners in their colours, or a called or conceded game, the title saying how it was won (or,
  for a draw, what stands in place of the winners).
- **The board**: `Board.svelte` and its animator (`animators/boardAnimator.svelte.ts`) draw and
  move the pyramids and cards, play the shared power effects (`animators/effects`) that a title's
  `powerShowOf` picks for each action, and mark the turns since the viewer's own.
- **The hand and piles**: `Hand.svelte`, `HandCard.svelte`, the card flights between the hand, the
  piles and the board (`animators/cardFlights.svelte.ts`) and the hand's motion
  (`animators/handMotion.svelte.ts`).
- **The cards**: `CardDrawing.svelte` draws a card from the title's `setCardRules`: the 1909
  Rider-Waite-Smith tarot (public domain) with its crops, coins (by where the card is: in a hand,
  or on the board; the shared ones, or any a title draws itself, `TitleCoin`), minimal faces, corner numbers and larger numerals (`board/centreNumeral.ts`) by default, whose
  sizes follow the player's settings (`board/numberLook.svelte.ts`); or, for another deck (Zark City's), the title's own
  face component, light and dark (the view menu's Dark cards, in place of Minimal faces), its
  back (`back`), its dodge circles, its pile groups and its tall card's length.
- **Words**: what the panels say for the same deed in every title (`words/`): the history's
  verbs and how it names pyramids (`describer.ts`, with the session's `describer`), the power
  prompts and how the board's marks are asked for (`powerPrompts.ts`), and the choice labels
  (`useLabels.ts`); `ChoiceButtons.svelte` offers the choices, pictured on a phone.
- **Pyramids and the grid**: pyramid geometry and pre-rendered looks in six colours
  (`board/pyramid.ts`, `board/looks.ts`), the card shapes laid in a basket weave or a plain grid
  (`board/geometry.ts`), and the pyramids laid out on each card clear of what it shows
  (`board/slots.ts`, `board/placement.ts`).
- **Colours**: the pyramids' player palette and colorizer (`definitions/playerColors.ts`), and the
  table's theme (`theme.css`), which a title imports in its `app.css` before setting its own cloth
  (`--ct-table`, `--ct-table-glow`, `--ct-panel`).

A title's `app.css` must also `@source` this library so its Tailwind classes are generated.

`pnpm run dev` serves the library's own pages, for setting by eye what some of its files hold: `/dodge`
(`board/dodgeZones.ts`, what a lone pyramid on each card stands aside from) and `/crop`
(`board/squareFocus.ts`, where each square tile is cut from its art) write their files on Save. With
them served, `pnpm run render-looks` draws the pyramid looks again from `/looks`; rerun it after
changing how a pyramid is drawn. It lists the files in two parts, as `pnpm run write-look-urls` does:
the pyramids standing upright, which every title ships, and those lying down, which a title whose
pyramids do adds as it loads, `addLooks(LYING_LOOKS)` with `LYING_LOOKS` from
`@tabletop/card-territory-ui/lying`. `pnpm run write-card-urls` lists the card images.

[What the table shows and does as players choose](docs/ui-interaction-visual-contract.md) is written once for every title.
