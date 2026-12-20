# Images

Everything here is Splotter Spellen's published component art for The Great Zimbabwe, used with
the publisher's permission for free online play. The files were taken from the game's
implementation at onlineboardgamers.com and saved as lossy WebP; nothing that site drew for its
own interface is included, and none of the art is redrawn in code.

- `cover.webp` is the catalog title image: the published box cover, 423 × 680, taken from the
  game's primary image at boardgamegeek.com rather than from that site.
- `tiles/` holds the starting tile and the ten map tiles, each resized to 528 × 528, 88 pixels a
  square, which is the board's unit. The squares a tile prints are transcribed in the logic
  package (`components/map.ts`); the two must agree.
- `craftsmen/` holds the craftsman tiles. The three types that cover one square by two come
  upright and turned (`-turned`), as the printed tile reads the right way up either way.
- `resources/` holds the resource tiles the Shaman lays and the Rain Ceremony's water tile,
  upright and turned.
- `gods/`, `specialists/` and `technologies/` hold the cards; a technology card's `-1` and `-2`
  are the first and the second card of its craftsman.
- `plaques/` holds the five empire plaques by seat colour and Shadipinyi's plaque, about 96
  pixels a side: twice the largest size the table draws one at.

The twelve Schism gods (`gods/agwuNsi` to `gods/yemoja`), `craftsmen/blacksmith` and
`technologies/blacksmith-1` are not Splotter's: they are the art of Schism, a fan expansion, as its
designers published it and as onlineboardgamers.com serves it.

The cards print their rules in English. The table states every power again in its own words
beside the card, so no rule is read from the art alone.

The fonts in `../fonts` are Skranji and Inter, both under the SIL Open Font License; the licence
texts sit beside them.
