# Images

Everything here is the published art of Pax Pamir, first edition (Sierra Madre Games, 2015),
designed by Cole Wehrle, and is used with his approval. `scripts/generate-images.mjs <art folder>
[group …]` cuts it from scans of the cards, the board and the box, and writes the list in
`../utils/artFiles.ts`. The scans are not in this repository. No art of the second edition is used.

- `cover.webp` is the front of the box, the catalog's title image.
- `cards/` holds the court cards by their number in the logic package, and the Topple. Those from
  194 on are the cards of Khyber Knives (2016). The table shows them whole on a card's sheet.
- `vignettes/` holds the picture of each of these cards alone, for the tiles.
- `favors/` and `regimes/` hold the Favor cards and the pictures of the Regime cards.
- `portraits/` holds the five faction portraits of the player aids, by seat color.
- `wazirs/` holds the six Wazir cards of Khyber Knives (2016) by region, whole and as portraits.
- `icons/` holds the medals and stars of the four kinds of cards.
- `map/wide.webp` is the board without its margins. `map/tall.webp` is for phones: the board's six
  regions, a compass and some mountains laid out again with north to the right, on the paper of the
  rulebook. The table draws its connections.
- `news/` holds the mastheads and headlines of the newspapers on the backs of the Regime cards.
- `paper.webp` is a tile of the rulebook's paper.

The pictograms in `../utils/pictograms.ts` are not images. The actions and impacts are the vector
icons of the 2015 rulebook; the lion, bear and eagle of the empires, the hand and the shelter are
outlines traced from the cards and player aids.

The fonts in `../fonts` are Alfa Slab One and Caladea, both under the SIL Open Font License. The
license texts sit beside them.
