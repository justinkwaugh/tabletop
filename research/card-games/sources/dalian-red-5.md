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
item 12032374. BGG refused automated access (HTTP 403), so this is the text as pasted
by the user, verbatim:

```text
Terminology
Dalian Red 5 (大连红五)

Setup
4 players
2 decks of 54 cards (remove 3s, 4s, 6s, 7s, 8s, 9s), for a total of 60 cards / 15 cards hand
5 of hearts, Red Joker, Black Joker, 5 (other suits), 2, A, K, Q, J, 10
One 10 of hearts is marked for indicating the first speaker
Declarer plays first (any card)

Combinations
Single
Pair
Triple
Quad
5-of-a-kind
6-of-a-kind
7-of-a-kind

4+ run of singles
3+ run of pair, triple, quad,...

No 2s in run
5 of hearts can only be played as single or played as a pair with the other 5 of hearts
No Bomb

Round Format
Player with the marked 10 speaks first, then other players speak in turn. Can speak only once. Format ranked by priority (low to high) :

No Solo/ Free-for-all (不独) : Everyone plays against each other, play until 3 players are out
Solo (独牌): The player who calls Solo must go out first before any of the other three players
Shutout (天独): The player who announce this must go out before any of the other three players have played any cards
Heavenly Shutout  (天外天) : The player who announce this must go out before any of the other three players have played any cards. Declarer's final play should also remain unbeaten.
Immediate wins if someone has a 8-of-a-kind

Scoring
Free-for-all : 1st (2pts), 2nd (1pt), 3rd, (-1pt), 4th (-2pts)
Solo : stake 3
Shutout : stake 5
Godly solo : stake 10
Immediate wins : stake 5

Notes
- eight 5s can't lead to an immediate win
- Game is not to be mistaken with the much more common Red5 (1vs3 Tractor variant)

Red5 familly
There's a large number of games named Red 5 (climbers AND tricktakers). Red5 climbing games seems to be from an old type (like the Red10 familly), usually played with sets only, at various players and decks count. Some examples:
- 4 players / 1 deck of 40 cards / 10 cards hand / Red Joker, Black Joker, 5 of hearts/diamonds, 3, 2, A, K, Q, J,10, 9, 8 / 8 of hearts is the first card played (in any meld type) / Single to quad (jokers pair is possible) / 1v3 or Free-for-All
- 5 players / 1 deck of 54 cards / Red5 of hearts/diamonds are on a team vs 3
```

## Decided with the user (2026-12-17)

- **Heavenly (天外天).** Every declarer play, the final one included, must be passed
  by all three opponents in succession. An opponent who beats a declarer play on
  their turn defeats the contract. There is no out-of-turn reveal: the opponents share
  one goal, so whoever can beat a play will, and "unbeatable" ([U-R5]) and "unbeaten"
  ([PUB-R5]) come to the same thing.
- **No Solo lead after going out.** When the last player to play went out with that
  play, the lead passes to the next player in turn order.
