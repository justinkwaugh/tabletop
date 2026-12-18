# Dalian Red 5: supplied rule sources

Two rule texts supplied by the user on 2026-12-17, kept here so the
[family catalog](../family-catalog.md) can cite them, and the rules decided with the
user where they leave a gap. Neither text names a governing body.

## [U-R5] Rules sheet `Dalian_Red_5.pdf`

A player's summary received by the user via Discord. One page, typeset with TeX,
created 2026-06-16. SHA-256
`765af5348f9b95399358c6f793274431033fd9ffc34fe6816a0a79f11e69c67a`. A copy is at
`/workspace/tmp/card-games-research/sources/Dalian_Red_5.pdf` (outside the
repository). Its rules, in summary:

- **Setup.** Four players; everyone for themselves, or one declarer against three.
  Two 54-card decks, keeping 5, 10, J, Q, K, A, 2 and the jokers: 60 cards, 8 of each
  kept rank plus 4 jokers. 15 cards each.
- **First speaker.** One ♥10 is turned face up before the shuffle and shuffled back
  in as the special 10. Its receiver declares first and leads if nobody declares;
  otherwise the declarer leads. House option: in repeated rounds, the player after
  the previous declarer speaks first.
- **Rank.** ♥5 > big joker > small joker > other 5s > 2 > A > K > Q > J > 10. The ♥5
  can't combine with other 5s in pairs, sets, connected sets or 8-of-a-kind checks;
  the two ♥5s may pair.
- **Declarations.** In order from the special-10 player: No Solo, Solo (go out
  before any opponent), Shutout (go out before any opponent plays a card), Heavenly
  (every declarer play must be unbeatable when played, including the final play).
  After a Solo only No Solo, Shutout or Heavenly; after a Shutout only No Solo or
  Heavenly; Heavenly ends the auction. The final player to claim the highest
  contract is declarer.
- **Plays.** Single; pair; set of 3–7 equal cards; single run of exactly 4 or 5
  using only 10–A; connected sets of 3+ consecutive equal-size groups using only
  10–A. A play beats only the same type with matching size, length and structure;
  sets compare by rank, runs and connected sets by their highest card or group. No
  bombs, no cross-type beating.
- **Turn flow.** Pass or beat; passing doesn't lock you out; when all other active
  players pass, the last player to play clears the pile and leads. Players out of
  cards are skipped.
- **End.** No Solo: after three players are out. Solo: declarer loses as soon as an
  opponent goes out first. Shutout: declarer loses as soon as an opponent plays any
  card. Heavenly: declarer loses as soon as an opponent can show a legal higher
  matching play.
- **8 of a kind.** Not playable. A player dealt 8 of one ordinary rank (10, J, Q, K,
  A, 2) ends the round and scores as a Shutout winner; several such players all score
  simultaneous Shutout wins and also pay each other.
- **Scoring** (base points, contracts paid between declarer and each opponent): No
  Solo +2 / +1 / −1 / −2 by finishing order; Solo ±9 (±3 each); Shutout ±15 (±5
  each); Heavenly ±30 (±10 each).

## [PUB-R5] Publicly posted rules

Posted on BoardGameGeek, geeklist ["Chinese climbing card games"](https://boardgamegeek.com/geeklist/295046/chinese-climbing-card-games?itemid=12032374#12032374),
item 12032374. BGG refused automated access (HTTP 403); this summary is of the text the
user pasted from that item. Read the original there.

- **Setup.** Four players; two 54-card decks without 3s, 4s, 6s–9s: 60 cards, 15 each.
  Rank ♥5 > red joker > black joker > other 5s > 2 > A > K > Q > J > 10. One ♥10 is
  marked to pick the first speaker; the declarer leads with any play.
- **Plays.** Single, pair, and sets of three to seven equal cards; runs of four or more
  singles; runs of three or more equal-size groups. No 2s in runs. The ♥5 plays only as
  a single or paired with the other ♥5. No bombs.
- **Contracts.** From the marked-10 holder, each player speaks once, in rising order:
  No Solo (free-for-all until three are out), Solo (declarer out before any opponent),
  Shutout (declarer out before any opponent plays a card), Heavenly Shutout (Shutout,
  and the declarer's final play must stay unbeaten). Eight of a kind wins at once.
- **Scoring.** No Solo 2 / 1 / −1 / −2 by finishing order; stakes Solo 3, Shutout 5,
  Heavenly 10, immediate win 5.
- **Notes.** Eight 5s don't give an immediate win. The post warns against confusing the
  game with the more common Red 5, a 1-vs-3 Tractor-style trick-taking game, and notes
  a wider family of "Red 5" climbing games with other player and deck counts (for
  example a 40-card, 4-player game opened by the ♥8, and a 5-player game where the red
  5 holders team against three).

## Decided with the user (2026-12-17)

- **Heavenly (天外天).** Every declarer play, the final one included, must be passed
  by all three opponents in succession. An opponent who beats a declarer play on
  their turn defeats the contract. There is no out-of-turn reveal: the opponents share
  one goal, so whoever can beat a play will, and "unbeatable" ([U-R5]) and "unbeaten"
  ([PUB-R5]) come to the same thing.
- **No Solo lead after going out.** When the last player to play went out with that
  play, the lead passes to the next player in turn order.
