# Third-party notices

This project includes material from the open-source projects below. Each keeps its own license,
reproduced here as its terms require.

## 18xx.games

[18xx.games](https://18xx.games) ([source](https://github.com/tobymao/18xx)), by Tobias Mao and
its contributors. The 18xx titles and the shared 18xx libraries use its:

- **Recorded games**: 18xx.games games converted to this project's actions, in the
  `test/fixtures` folders of 1817, 1830, 1846, 1850, 1870, Shikoku 1889 and TOP, and positions
  taken from them: 1850's and 1870's stored games, 1846-ui's test fixture, the 1850, 1870 and TOP
  harness scenarios, and the board of 18USA's Phase 8 run harness scenario
  (`games/18usa-ui/scripts/fixtures/phase-8-fleet.json`).
- **Logos and icons**: company logos in the `src/lib/images` folders of the 1828, 1830, 1832,
  1846, 1850, 1856, 1870, 1894, 18Chesapeake, 18MEX, 18RoyalGorge, Shikoku 1889 and TOP UIs
  (some lightly edited or renamed), 1828's coal and blocking markers, and 1882's fishing and
  NWR icons.
- **Map and tile data**: the standard tile definitions in `libs/18xx` (from
  `lib/engine/config/tile.rb`, with its edge numbering), and the hex coordinates, terrain,
  printed track, tile manifests and market grids of many 18xx titles (from
  `lib/engine/game`), each checked against the title's rulebook.

As its license notes, the MIT License covers the 18xx.games software, not the rights in the game
titles themselves, which stay with their designers and publishers (see [PERMISSIONS.md](PERMISSIONS.md)).

```text
PLEASE NOTE:
The MIT License applies to the Software implementing the game platform on the website 18xx.Games.
All specific game titles appearing within the Software are published on such website
with permission from their respective designers and/or publishers.
The MIT License does not apply to any rights associated with such game titles.

MIT License

Copyright (c) 2021 Tobias Mao

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Acknowledgments

### Online Board Gamers

Some of the published game art in this project was obtained by way of
[Online Board Gamers](https://www.onlineboardgamers.com), and its implementations were consulted
to check some readings of the rules. The art belongs to the games' designers, artists and
publishers, not to Online Board Gamers (see [PERMISSIONS.md](PERMISSIONS.md)). None of the site's
code is included here.

Thank you to its developers for their work in bringing these games online.
