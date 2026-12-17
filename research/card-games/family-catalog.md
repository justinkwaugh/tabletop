# Card-game family catalog

This is a research catalog for designing a shared card-games logic library
(`libs/card-games`) and UI library (`libs/card-games-ui`). It follows the 18xx
approach in [development slices](../18xx/development-slices.md) and the
[18xx design rule](../../docs/agents/18xx-design.md): survey every mechanism across
the researched titles, record the variation, note the titles that lack it, and only
then propose candidate modules. The rules described here are **evidence for
requirements, not implementation templates**. No library interface is committed by
this document.

Königrufen (`games/koenigrufen`, `games/koenigrufen-ui`) and Doppelkopf (branch
`origin/game-doppelkopf`, `games/doppelkopf`, `games/doppelkopf-ui`) are the first
consumers. Doppelkopf was forked from Königrufen, so what they agree on is weak
evidence of a family-wide invariant. Their differences don't cover the family's
variation either.

## 1. Purpose, approach and scope

**Approach.** For each title, a compact trait profile (§2) gives players, deck,
deal, sides, contract, trump, play unit, follow rules, hand end, scoring, match
length, special cards, hidden information and out-of-turn actions. The mechanism
catalog (§3) then groups equivalent behaviour across titles, records variations
and titles that lack the mechanism, and states what a shared library would have to
represent. §4 covers presentation and §5 proposes candidate modules. A rule that
wasn't verified in a cited source is an **evidence gap** (§6), not proof that it is
absent.

**Sources.** Federation or publisher rules are used where they could be obtained
and read: WBF Laws for Bridge, ISkO for Skat, DDV TSR for Doppelkopf, the Upper
Austrian Tarockcup rules for Königrufen, FFT for French Tarot, Fata Morgana for
Tichu, and China's General Administration of Sport Chess & Card Games Centre
(国家体育总局棋牌运动管理中心) rules for Guan Dan and Dou Dizhu. Where no
federation text was read, the catalog relies on pagat.com (John McLeod) and says
so. Citations use the keys listed in §7; each profile also links its sources
directly. Section numbers (`§`, `Law`, `第…条`) refer to those documents.

**Family boundaries used here.** The families are distinguished by what one _play_
is and how a play sequence ends, not by the hand's goal:

| Family         | Play unit                                                | A "trick" or round ends when                              | Typical goal                     |
| -------------- | -------------------------------------------------------- | --------------------------------------------------------- | -------------------------------- |
| Trick-taking   | One card per player per trick (multi-card in Sheng Ji)   | Every player has contributed once                         | Win tricks, card points or avoid |
| Climbing       | A card or a typed combination that beats the last play   | All other active players pass in succession               | Go out first (or win points)     |
| Shedding/match | A card that matches the top of a pile (rank/suit/colour) | Never: one continuous pile; draw when unable or unwilling | Go out first                     |

Pagat files climbing games under "Shedding and Accumulation Games" because their
goal is to go out ([P-GD], [P-DDZ]). This catalog keeps climbing separate because
its _mechanics_ (typed combinations, multi-round tricks closed by passes) differ
far more from Crazy Eights than its goal does.

**Where Guan Dan and Dalian Red 5 sit.** Both are **climbing games by mechanism**
with a shedding objective. Neither is a matching game like Crazy Eights.

- **Guan Dan (掼蛋)** is climbing with fixed partnerships, bombs, two wild cards,
  a promotion (level-up) match borrowed from the trick-taking Sheng Ji family, and
  a tribute exchange between hands. Pagat classifies it as "Climbing games, Shēng Jí
  (升级)" ([P-GD]); the official rules define winning by levels gained from
  finishing order ([GD-R 第一条, 第二条 12]). It has no trick points and no trump.
- **Dalian Red 5 (大连红五)** is climbing with a stripped 60-card double deck, a
  fixed special ranking (♥5 > jokers > other 5s > 2 > A …), large same-rank sets
  instead of bombs, and a **solo declaration** (不独 / 独牌 / 天独 / 天外天) that turns
  the hand into one against three with a declared goal ([U-R5], [PUB-R5], [BK-R5],
  [PK-R5]). Without a declaration it is every player for themselves, scored by
  finishing order. No source has **a kitty, trick collection or card points**.
- **Name collision.** Many games are called Red 5, climbers and trick-takers alike
  ([PUB-R5] notes). The posted rules warn that Dalian Red 5 isn't "the much more
  common Red5 (1vs3 Tractor variant)" ([PUB-R5]); a platform's "红五三打一" (three
  against one) has a page on burying the kitty ([BF-R5] related link, title only).
  Taihu (Anhui) 红5 is a Sheng Ji-family _trick-taking_ game where ♥5 is the highest
  trump, the declarer buries an 8-card kitty and calls a "friend" ([W-H5]). Climbing
  relatives played with sets only include "打红五" (Cangzhou, Zhejiang): 40 cards,
  10 each, ♥8 opens, the ♥5/♦5 holders form a hidden side revealed by 宣, with 天宣 /
  揪 / 揣 doublings ([BK-DR5], [PUB-R5]); a 5-player 54-card form also puts the red-5
  holders on a team against three ([PUB-R5]). Kitties belong to the trick-taking
  Red 5s, not to Dalian. The library must not assume one "Red 5".

**Deferred families** (noted only, no deep research):

| Family                                | What it would add                                                                                                                                                                                   |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rummy (Gin, Canasta, Rummikub-like)   | Melds as persistent public table objects that can be extended or rearranged; draw-then-discard turns with a public discard pile whose taken cards become known; deadwood scoring; team meld areas.  |
| Fishing (Scopa, Cassino, Chinese Ten) | A face-up table layout of loose cards; capture by rank match or by sums; builds that persist between turns; sweeps. Capture is a play onto a layout, not onto a trick or pile.                      |
| Beating games (Durak) and others      | Attack/defence pairs with throw-ins from several players, drawing back up to a hand size; also adding games (Cribbage), patience and vying games. None of these shares the trick or climbing round. |

Pinochle-style melding during a trick game (melds scored after the auction, before
play) is the one deferred mechanism that touches trick-taking; Belote and Jass
declarations (§3.5) are the closest researched case.

## 2. Title catalog

Each profile lists: **Pl** players · **Deck** · **Deal** · **Sides** · **Contract**
(bidding, declarations, doubling) · **Trump** · **Unit** (play unit) · **Follow** ·
**End** of hand · **Score** · **Match** · **Special** cards · **Hidden** information
and reveals · **OOT** out-of-turn actions. "—" means none in the cited rules.

### 2.1 Trick-taking

**Whist** (baseline) — **Pl** 4 · **Deck** 52 · **Deal** all, one at a time; last
card turned for trump · **Sides** fixed pairs · **Contract** — · **Trump** turned
card's suit · **Unit** single card · **Follow** suit, else any · **End** 13 tricks ·
**Score** tricks over six · **Match** short game to 5, rubber · **Special** — ·
**Hidden** hands; the turned trump card is public · **OOT** —. Sources: [P-Wh].

**Oh Hell** (baseline) — **Pl** 3–7 · **Deck** 52 · **Deal** hand size changes
every deal (e.g. 7…1…7), next card turned for trump; deals using every card have no
trump · **Sides** individual · **Contract** everyone bids an exact trick count,
dealer last; the "hook" forbids bids summing to the trick count (variants: no hook,
simultaneous finger bids) · **Unit** single card · **Follow** suit, else any ·
**End** tricks exhausted · **Score** bonus for exact bid · **Match** fixed sequence
of deals · **OOT** —. Sources: [P-OH].

**Contract Bridge** — **Pl** 4 · **Deck** 52 · **Deal** all, one at a time (Law 6);
duplicate boards fix deals, dealer and vulnerability · **Sides** fixed N–S / E–W ·
**Contract** auction of level 1–7 × strain (♣ < ♦ < ♥ < ♠ < NT), double and redouble,
ends after three passes (Laws 17–22); four passes: no play · **Trump** contract
strain or none · **Unit** single card · **Follow** suit, else any (Law 44C–D) ·
**End** 13 tricks; claims and concessions can end play early (Laws 68–71) ·
**Score** contract, overtricks, undertricks, game/slam bonuses, vulnerability (Law
77); duplicate compares results across tables (Law 78) · **Match** number of boards
· **Special** dummy: declarer's partner's hand is spread face up after the opening
lead and played by declarer (Law 41) · **Hidden** hands; dummy public; quitted
tricks may not be inspected; the current trick can be re-faced until your side
plays to the next (Law 66) · **OOT** none legal (out-of-turn acts are
irregularities). Sources: [WBF], [P-Bridge].

**Hearts** — **Pl** 4 (3–7 variants) · **Deck** 52 · **Deal** all · **Sides**
individual · **Contract** — · **Exchange** pass 3 cards left, right, across, hold,
repeating; pick up only after passing; variants "mix" and optional pass ·
**Trump** — · **Unit** single card · **Follow** suit; ♣2 leads; hearts can't be led
until broken (variants: any time; no points on the first trick) · **End** 13
tricks · **Score** penalty points (♥ 1, ♠Q 13), shooting the moon; Omnibus ♦J −10 ·
**Match** to a target (commonly 100), lowest wins · **Hidden** hands; passed cards
known to the giver · **OOT** —. Sources: [P-He], [HIS].

**Spades** — **Pl** 4 · **Deck** 52 · **Deal** all · **Sides** fixed pairs ·
**Contract** each player bids tricks, partners' bids add up; Nil (bonus/penalty);
Blind Nil before looking, with a two-card exchange with partner · **Trump** spades,
always · **Unit** single card · **Follow** suit; spade leads restricted until broken
in many groups, not all · **End** 13 tricks · **Score** 10 × bid, overtricks
("bags"), 10 bags cost 100 · **Match** to a target · **Hidden** hands; Blind Nil
bid before the bidder sees the cards · **OOT** —. Sources: [P-Sp].

**Euchre** — **Pl** 4 · **Deck** 24 (9–A) · **Deal** 5 each in packets of 2 and
3; next card turned up · **Sides** fixed pairs · **Contract** round 1: order up the
turned suit (dealer takes it and discards); round 2: name another suit; variants
force the dealer ("stick the dealer"); any player may go alone, partner sits out ·
**Trump** chosen suit; the jack of trumps (right bower) and the same-colour jack
(left bower) are the top trumps and the left bower changes suit · **Unit** single
card · **Follow** suit (left bower follows trumps) · **End** 5 tricks · **Score**
1/2/4 for makers, euchre for defenders · **Match** to 10 · **Hidden** hands, 3
unused cards, dealer's discard · **OOT** —. Sources: [P-Eu].

**Skat** — **Pl** 3 active; at four, the dealer sits out ([ISkO 3.2.7]) · **Deck**
32 (A, 10, K, Q, J, 9, 8, 7), 120 card points (A 11, 10 10, K 4, Q 3, J 2) · **Deal**
3, then 2 to the skat, then 4, then 3 ([ISkO 3.2.6]) · **Sides** declarer alone
against two · **Contract** pairwise bidding by game value (Middlehand to Forehand,
then Rearhand to the survivor) ([ISkO 3.3]); declarer takes the skat and discards
two, or plays Hand; game types suit, Grand, Null, each Hand or ouvert ([ISkO
2.1]); overbid games lose ([ISkO 3.6]) · **Trump** the four jacks, plus a suit in
suit games; no trumps in Null · **Unit** single card · **Follow** suit (jacks are
trumps), else any; no obligation to trump ([ISkO 4.2]) · **End** 10 tricks;
abbreviation by claim ([ISkO 4.4]); Null ends when declarer takes a trick · **Score**
base value (9–12, Grand 24) × (matadors "Spitzen" + win levels: game, Hand,
Schneider, Schwarz, announced, ouvert); Null fixed 23/35/46/59 ([ISkO 2.3–2.5]);
tournaments add ±50 per game won/lost and 40/30 to defenders (Seeger-Fabian,
[ISkO 6.3.1]) · **Match** list of deals · **Hidden** hands, skat, discards (counted
for declarer); ouvert opens declarer's hand; the last trick can be shown again
until the next card ([ISkO 4.3.3]) · **OOT** —. Sources: [ISkO], [P-Skat].

**Schafkopf (Bavarian)** — **Pl** 4 · **Deck** 32 German-suited · **Deal** 8 each
(two rounds of 4), no talon · **Sides** called-Ace partnership (Rufer/Sauspiel):
declarer calls a non-trump Ace in a suit they hold, the holder is a hidden partner
until the Ace is played; Wenz, Solo, Tout, Sie are alone · **Contract** each player
in turn may offer to play; higher-ranked contracts overcall; Kontra ("Stoß") and Re
double; Tout commits to all tricks · **Trump** all Obers, all Unters, then hearts (or
the Solo suit); Wenz: Unters only · **Unit** single card · **Follow** suit (trumps
are a suit); the called Ace must be played the first time its suit is led, with
"running away" exceptions · **End** 8 tricks · **Score** money tariff X/Y (Rufer /
Wenz-Solo), Schneider, Schwarz, runners (Laufende) · **Match** open-ended ·
**Special** all Obers and Unters dealt to one hand wins outright · **Hidden** hands,
partner identity · **OOT** doubling at fixed points (house rules also "Klopfen"
after the first four cards: evidence gap). Sources: [P-Schaf] (based on the 2007
Schafkopfschule official rules).

**Sheepshead** — **Pl** 3–5 (2–7 variants) · **Deck** 32 · **Deal** equal hands
plus a 2-card "blind" (4 at four players) · **Sides** picker alone (3 players) or
with a partner: holder of ♦J, or a called Ace · **Contract** each in turn may pick
the blind; picker buries the same number · **Trump** queens, jacks, diamonds (14) ·
**Unit** single card · **Follow** suit · **End** tricks exhausted · **Score**
cumulative points by schneider thresholds (30, no trick) · **Match** open-ended ·
**Special** "leaster" when nobody picks: individual, fewest points wins; blind
ignored or given to a nominated trick · **Hidden** hands, blind, buried cards,
partner · **OOT** —. Sources: [P-Shep].

**Doppelkopf** (DDV TSR) — **Pl** 4 · **Deck** 48 = two copies of A, 10, K, Q, J,
9 in four suits (40 without nines), 240 points · **Deal** 12 each · **Sides** the
two ♣Q holders are Re, hidden until revealed by play or announcement; reservations
change this: Hochzeit (both ♣Q, partner is first other trick winner within three
tricks), solos (alone), Armut (house rule: pass ≤3 trumps to a volunteer) ·
**Contract** reservation round (gesund / Vorbehalt), precedence of reservations;
compulsory solo per player per round ([TSR 4]) · **Doubling** Re/Kontra and "no 90,
no 60, no 30, schwarz", each with a card-count deadline ([TSR 6]) · **Trump** ♥10
(Dulle), queens, jacks, diamonds; solo kinds re-rank (queens, jacks, suit,
fleischlos) · **Unit** single card · **Follow** trump or suit led, else any ([TSR
5.2]) · **Tie** of identical cards: first played wins, second ♥10 wins as a house
rule ([TSR 5.3.3]) · **End** 12 tricks · **Score** game points (win, under 90/60/30,
schwarz, announcements, extra points: fox, Charlie, Doppelkopf, against the Queens)
plus-minus ([TSR 7]) · **Match** rounds of deals, compulsory solos add deals ·
**Special** "Schweinchen" (both ♦A) re-rank above Dullen (house rule) · **Hidden**
hands; reservations until resolved; side of each player; the previous trick can be
seen until the fourth card of the next ([TSR 5.3.5]) · **OOT** announcements at any
time while the speaker holds enough cards ([TSR 6.4.1]). Sources: [TSR], [P-Doko],
[DK] `docs/rules-interpretations.md`.

**Königrufen** (Austrian Tarock) — **Pl** 4 (5-player tables: dealer sits out,
[OÖT]) · **Deck** 54: 22 trumps (Tarock) + 32 suit cards, red pips 1–4 and black 10–7;
card points counted in threes, 70 total, 36 to win · **Deal** packets of 6, the
talon of 6 after the first round, anticlockwise · **Sides** Rufer: declarer calls a
King and its holder is a hidden partner; solo contracts alone; Trischaken (all pass)
individual · **Contract** auction opened by Forehand ("Mein Spiel" / Vorhand),
earlier seat may hold, contract hierarchy of ~14 games with talon use, partnership
and goal ([OÖT], [P-Kö]); announcements round: bonuses (Trull, four Kings, Pagat /
Uhu / Kakadu / Quapil ultimo, King ultimo, Valat) and Kontra / Re / Sub ·
**Exchange** talon exposed in halves, declarer takes 3 (or 6) and lays away the same
number; Kings and Trull may never be laid away; trumps laid away are shown ·
**Trump** Tarock; colour games make trumps not beat a led suit · **Unit** single
card · **Follow** suit, else trump (Tarockzwang), else any; negative games must
beat (Stichzwang) and play the Pagat last ([OÖT]) · **End** 12 tricks, or a negative
game as soon as it fails · **Score** game value × doubles, bonuses silent/announced,
Valat × 4 / × 8 · **Match** fixed rounds of deals · **Special** Pagat, Mond, Sküs
(Trull); called King in the talon: give up ("schleifen") or play on alone · **Hidden**
hands, talon, laid-away cards, partner identity; ouvert hands opened after the first
trick · **OOT** — (announcements go round in turn). Sources: [OÖT], [P-Kö], [W-Kö],
[K] `docs/rules-interpretations.md`.

**French Tarot** (FFT) — **Pl** 4 (3; 5 with called King) · **Deck** 78: 21 trumps,
the Excuse, 56 suit cards with Cavalier; three bouts (1, 21, Excuse) · **Deal** 3 by 3
anticlockwise, dealer puts single cards into a 6-card chien, never the first or
last card ([FFT]) · **Sides** taker alone against three; at five, taker calls a King
before the chien is turned, holder is a hidden partner ([FFT], "jeu à 5") ·
**Contract** one round, each speaks once: petite, garde, garde sans, garde contre;
petit sec forces a redeal · **Exchange** prise/garde: chien shown to all, taker
discards 6 (no Kings or bouts; trumps only if necessary, shown); garde sans/contre:
chien stays face down and counts for taker / defence · **Trump** fixed (Tarot) ·
**Unit** single card · **Follow** suit; must trump; must overtrump in trumps and
when trumping; undertrump if unable · **Special** Excuse: played to any trick,
never wins it, returned to its owner's side for a low card ([FFT]); petit au bout ·
**End** 18 tricks · **Score** (25 + margin) × contract multiplier 1/2/4/6, needed
points by bouts held (56/51/41/36), poignée 20/30/40, chelem ±200/400 · **Match**
deals ("donnes libres") or duplicate · **Hidden** hands, chien (until shown),
écart; poignée reveals trumps · **OOT** — (poignée shown before one's first card).
Sources: [FFT], [P-FT].

**Jass (Schieber)** — **Pl** 4 · **Deck** 36 Swiss- or French-suited · **Deal**
all, in threes · **Sides** fixed pairs · **Contract** Forehand names trump, Obenabe
or Undenufe, or "shoves" to partner who must choose; contracts carry multipliers
(house variants) · **Trump** trump Under (Buur, 20) and 9 (Nell, 14) top the trump
suit; no-trump contracts re-rank or invert suits · **Unit** single card · **Follow**
suit _or_ trump at any time; no undertrumping unless holding only trumps · **End**
9 tricks; last trick 5 points, 157 per hand · **Score** card points × multiplier,
Weis (sequences, four of a kind; only the best team's Weis count), Stöck (trump K+Q,
20), match bonus · **Match** to a target · **Hidden** hands; Weis declared at the
first trick and shown on request · **OOT** —. Sources: [P-Jass].

**Belote** — **Pl** 4 (2–3 variants) · **Deck** 32, not shuffled between deals ·
**Deal** 3 + 2, turn up a card, bidding, then 3 more each (2 to the taker, who also
gets the turned card) · **Sides** fixed pairs · **Contract** round 1: take the
turned suit; round 2: name another; Coinche variant has numeric bids and doubling ·
**Trump** J, 9, A, 10, K, Q, 8, 7 in trumps · **Unit** single card · **Follow** suit;
in trumps overtake; must trump if an opponent is winning; must overtrump, or
undertrump ("pisser") if unable; free when partner is winning · **End** 8 tricks;
last trick 10 · **Score** 162 card points + declarations (sequences, squares; only the
best side scores), Belote-Rebelote 20; taker must make more than half ·
**Match** to a target · **Hidden** hands; declarations shown on request · **OOT**
"Belote"/"Rebelote" said while playing the cards. Sources: [P-Bel].

**Sheng Ji / Tractor (拖拉机)** — **Pl** 4 (6 variants) · **Deck** 108 (two
decks + four jokers); points 5 = 5, 10 = 10, K = 10, 200 total · **Deal** players draw
25 each, 8 left · **Sides** fixed pairs; declarers vs opponents · **Trump** jokers,
the trump _rank_ (the declarers' level) and a trump suit, set **during the draw**
by exposing a level card; a pair overrides a single; jokers pairs give no trump suit
· **Exchange** starter takes the 8 cards and buries 8 · **Unit** single, identical
pair, tractor (consecutive pairs), or a "throw" of top cards that must be unbeatable
in other hands · **Follow** same number of cards; follow suit and shape (pairs for
pairs) as far as possible · **Tie** first of equal cards wins · **End** tricks
exhausted; kitty points multiplied to the last-trick winner's side · **Score**
opponents need 80; level promotion by margin · **Match** levels 2…A · **Hidden**
hands, kitty, buried cards; trump exposures public; opponents' point cards kept face
up · **OOT** trump exposure during the draw. Sources: [P-Tr]. _Taihu 红5_ belongs
here: ♥5 highest trump, 3s as trumps, buried 8-card kitty doubled if the defenders
win the last trick, a called pair as "friend", penalty levels for a ♥5 still held at
the end ([W-H5]).

**Zhao Pengyou (找朋友, Finding Friends)** — **Pl** 5–12 · **Deck** 2–4 decks +
jokers · **Sides** trump maker calls _the n-th copy_ of named cards; whoever plays
that copy joins the maker; team size varies and nobody (not even the holder) is sure
of sides at the start · otherwise as Sheng Ji. Sources: [P-ZP].

### 2.2 Climbing

**Tichu** — **Pl** 4 · **Deck** 56 = 52 + Mah Jong (1), Dog, Phoenix, Dragon ·
**Deal** players take cards one at a time to 14; Grand Tichu may be called before
taking the 9th card · **Sides** fixed pairs · **Exchange** each player passes one
card face down to each other player, picks up only after giving · **Contract**
Tichu (±100, any time before one's first card) and Grand Tichu (±200) are individual
bets · **Trump** — · **Unit** single, pair, consecutive pairs, trio, full house,
straight ≥ 5; bombs (four of a kind, straight flush) beat everything · **Follow**
same type and length, higher, or pass; a passer may play again in the same round ·
**Round** ends after three passes; the winner takes the cards · **Special** Mah Jong
leads first and makes a wish the next players must fulfil if able; Dog passes the
lead to partner; Phoenix wild (single = previous + ½), −25; Dragon highest single,
+25, the trick it wins goes to an opponent · **End** when only one player has cards;
the last player's hand goes to the opponents, their tricks to the first out ·
**Score** card points (5, 10, K; Dragon 25, Phoenix −25: 100 per hand), double victory
200 instead, Tichu bets · **Match** to 1000 · **Hidden** hands, passed cards; won
tricks counted at the end · **OOT** bombs "at any moment (e.g. out of turn)", also
after three passes before the trick is gathered; simultaneous bombs resolved by
order of play ([TI]). Sources: [TI].

**Big Two (大老二)** — **Pl** 4 (2–3) · **Deck** 52; 2 high; suits ♠ > ♥ > ♣ > ♦
(variants) · **Deal** all, 13 each · **Sides** individual · **Unit** single, pair,
triple, five-card hands (straight < flush < full house < four + one < straight
flush) · **Follow** same number of cards, higher; five-card hands beat lower types ·
**Round** ends when three pass · **Lead** holder of ♦3 leads first · **End** one
player out · **Score** penalties by cards left, multiplied for many cards ·
**Variants** many (suit order, no play after a pass, last-card warning) · **OOT** —.
Sources: [P-B2].

**President** — **Pl** 4–7 · **Deck** 52 · **Deal** all; some players get one
more · **Unit** single or set of equal rank · **Follow** same count, higher, or pass
· **Round** ends when everyone else passes; a player out of cards is skipped ·
**End** variants: to the last card; finishing order gives roles · **Exchange** next
hand: Scum gives best card to President, who returns any card; seating follows rank
· **Variants** single-round tricks, compulsory play, more cards beating fewer ·
**OOT** — (variants exist). Sources: [P-Pr].

**Dou Dizhu (斗地主)** — **Pl** 3 (4 with 108 cards) · **Deck** 54 · **Deal** 17
each, 3 kitty · **Sides** landlord alone vs two (temporary partnership) · **Contract**
bids 1, 2, 3; official rules: each player bids once, 3 ends it; all pass → redeal;
defenders choose double or not **simultaneously and separately**, landlord may
redouble ([DDZ-R 第六条]) · **Kitty** revealed to all, then taken (official);
traditional groups take it unseen ([P-DDZ]) · **Unit** 13 combination types incl.
triplet with attachment, airplanes with wings, four with two; bomb (4 of a kind);
rocket (both jokers) ([DDZ-R 第八–九条]) · **Round** ends after two consecutive
passes · **End** someone out · **Score** bid × 2^(bombs + rockets + spring +
anti-spring + doubles) per defender ([DDZ-R 附录一]) · **Match** duplicate deals in
tournaments · **Hidden** hands; kitty until taken; software announces counts below
two cards ([DDZ-R 第七条]) · **OOT** —. Four-player variant: 108 cards, 25 + 8, bombs
by count, only big bombs double ([P-DDZ]). Sources: [DDZ-R], [P-DDZ].

**Zheng Shangyou (争上游)** — **Pl** 3+ · **Deck** 54 · **Deal** all (Chinese
drawing) · **Unit** sets and sequences ≥ 3 (single, multiple); single-suited
sequences beat mixed; 2s and jokers wild in sets, jokers in sequences; pure beats
impure of equal rank · **Round** ends when all but one pass · **End** played to
the last player · **Score** 2 first, 1 second, to 11 · **Exchange** next hand: last
and second-last throw their highest card face up, winners take them; partnership
version for 4 or 6 · **OOT** —. Sources: [P-ZSY].

**Zheng Fen (争分)** — climbing mechanics with Sheng Ji point cards (5, 10, K):
trick winners keep the cards; last player's hand and tricks go to the first out;
target 500/1000 ([P-ZF]). With Tichu, it shows climbing rounds that _collect_ cards.

### 2.3 Shedding and climbing hybrids

**Guan Dan (掼蛋)** — **Pl** 4 · **Deck** 108 · **Deal** players draw one card at
a time, counter-clockwise, 27 each; first hand: a cut-and-turned card picks the first
drawer and the first leader ([GD-R 第七条]) · **Sides** fixed pairs (opposite) ·
**Level** both teams start at 2; the hand's level is the previous winners' level;
level cards rank above A; **the two ♥ level cards are wild** except for jokers
([GD-R 第二条 14, 第四条]) · **Exchange** tribute: the last player gives their
highest card (not the ♥ level card) to the first; the receiver returns a card of
rank ≤ 10 (or the lowest); double tribute after a double-down; holding both big
jokers cancels tribute ("抗贡") ([GD-R 第十条]) · **Unit** single, pair, three
consecutive pairs, triple, two consecutive triples, triple + pair, straight of five;
bombs: four or more of a kind (more cards beat fewer), straight flush (between 5- and
6-card bombs), four jokers highest ([GD-R 第三–四条]) · **Round** ends after three
passes ([GD-R 第二条 8]) · **Lead** a player who goes out with an unbeaten last play
hands the lead to partner ("借风", [GD-R 第九条]) · **End** both of a team out, or
three out · **Score** winners promoted by partner's place: 2nd +3, 3rd +2, last +1
([GD-R 第二条 12]); Pagat gives +4 for 1-2 and lists +3 as a variant ([P-GD]) ·
**Match** "A must be played": a team on A must win with partner not last ("过A");
fixed number of hands, time, or first past A ([GD-R 第十二条]); Pagat adds three
failed A attempts → back to 2, and demotion when beaten by an all-Ace last play, both
with variants ([P-GD]) · **Hidden** hands; played rounds turned face down and may
not be inspected ([GD-R 第八条 二.3]); players with ≤ 10 cards show a count card
([GD-R 第十一条]) · **OOT** — (out-of-turn plays are penalised). Sources: [GD-R],
[P-GD].

**Dalian Red 5 (大连红五)** — **Pl** 4 · **Deck** 60: from two 54-card decks,
the 5s, 10s, J, Q, K, A, 2 and the jokers, 8 of each rank plus 4 jokers ([U-R5],
[PUB-R5], [BK-R5]; [PK-R5] and [QQ-R5] say "10 and above" while ranking 5s) ·
**Deal** 15 each; one ♥10 is marked as the special 10: turned face up before the
shuffle and shuffled back in ([U-R5]; "marked", [PUB-R5]; ♥10 also [BK-R5], [BF-R5]) ·
**Ranking** ♥5 > big (red) joker > small (black) joker > other 5s > 2 > A > K > Q >
J > 10; the ♥5 plays only as a single or paired with the other ♥5 ([U-R5],
[PUB-R5]) · **Contract** once around from the special-10 holder: 不独 No Solo, 独牌
Solo (go out before any opponent), 天独 Shutout (go out before any opponent plays a
card), 天外天 Heavenly; a later speaker may only claim a higher contract; Heavenly
ends the auction; the highest claimer is declarer and leads ([U-R5], [PUB-R5],
[BK-R5]) · **Heavenly** every declarer play, the final one included, must be passed by all
three opponents in succession; any opponent who beats one on their turn defeats the
contract. This is the project's reading of "unbeaten" ([PUB-R5]), "unbeatable …
can show a higher play" ([U-R5]) and "the biggest, last included" ([BK-R5]): the
opponents share one goal, so whoever can beat a play will, and no out-of-turn reveal
is needed · **Sides** declarer against three; otherwise individual ·
**Unit** single, pair, 3–7 of a kind ("同张"), run of 4–5 singles, 3+ consecutive
equal groups (pairs, triples, …); runs use only 10–A, no 2s ([U-R5], [PUB-R5]) ·
**Beat** same type, size and structure only; no bombs, no cross-type beating ·
**Round** beat-or-pass, passing doesn't lock out; when the others pass, the last
player to play leads; players out are skipped ([U-R5], [QQ-R5]); if that player went
out with the play, the lead passes to the next player in turn order (project
decision; no source says) · **Lead** declarer; the special-10 holder if nobody
declares · **End** declarer's condition decided, or
three players out · **Score** No Solo +2 / +1 / −1 / −2 by finishing order; contracts
staked against each opponent: Solo 3, Shutout 5, Heavenly 10 (declarer ±9 / ±15 /
±30) ([U-R5], [PUB-R5], [BK-R5]) · **Special** 8 of an ordinary rank (10–2) isn't
playable; dealt to a player, it ends the round as an immediate win at the Shutout
stake of 5 ([U-R5], [PUB-R5], [BK-R5], [PK-R5]); eight 5s don't count because the ♥5
stays separate ([PUB-R5], [U-R5]); several holders all win and pay each other
([U-R5]); one platform redeals ([BF-R5]) · **House** in repeated rounds the player
after the previous declarer speaks first ([U-R5]) · **Hidden** hands · **OOT** —.
Sources: [U-R5], [PUB-R5], [BK-R5], [PK-R5], [QQ-R5], [BF-R5], [TCY-R5]. None is a
federation rule; [U-R5] and [PUB-R5] were supplied by the user.

**Crazy Eights** — **Pl** 2+ · **Deck** 52 (two packs for many players) · **Deal**
5 (7 at two players), stock, turn up a starter · **Unit** single card matching rank
or suit; 8 is wild and names a suit · **Draw** draw from stock if unable (variants:
draw until able, limited draws) · **Specials** (common variants) Q skips, A
reverses, 2 makes the next draw 2 and stacks · **End** someone out · **Score**
penalty points of cards left · **Hidden** hands, stock; "last card" warning with a
draw penalty · **OOT** —. Sources: [P-C8].

**Uno-style** (commercial pattern; no trademark copying intended) — **Pl** 2–10 ·
**Deck** coloured number and action cards plus wilds · **Unit** match colour,
number or symbol; may decline a playable card and draw instead ("reneging") ·
**Specials** Skip, Reverse, Draw 2, Wild, Wild Draw 4 (only without a card of the
current colour) · **Challenge** the next player may challenge a Draw 4: the
challenged player shows their hand **to the challenger only**; loser draws 4 or 6 ·
**End** someone out · **Score** points of opponents' cards, 500 suggested · **OOT**
calling "UNO" at one card and catching a player who didn't ([UNO]).

## 3. Mechanism catalog

Each mechanism lists what is common, the variations, titles lacking it, and the
implications for a shared library: data to represent, likely hooks, hidden
information and Undo. "K" and "DK" name the current Königrufen and Doppelkopf
implementation. DK paths are on branch `origin/game-doppelkopf`.

Undo note for every section: the repository blocks Undo only at information
reveals ([UI-I]; [D] Actions; Action `revealsInfo`). Card games reveal constantly:
deals, pickups, received passes, dummy and ouvert hands, turned trump cards.
Whether an action is a reveal depends on what the _acting_ player learns, so it is
decided per action instance, not per action type (K's `PlayCard` sets
`revealsInfo` only when it opens the ouvert hands).

### 3.1 Card identity and deck composition

**Common.** Cards are drawn from a closed, finite catalog fixed by the rules.
Every title needs a stable card identity, a suit or suit-like class, a rank, and a
title-specific order. Most point games give each card a fixed point value.

**Variations.**

| Variation                         | Titles                                                                                                                                                                                                                          |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Standard 52 / 54 with jokers      | Bridge, Hearts, Spades, Whist, Oh Hell, Big Two, President (52); Dou Dizhu, Zheng Shangyou (54); Tichu (52 + 4 named specials)                                                                                                  |
| Stripped decks                    | Skat, Schafkopf, Sheepshead, Belote (32); Euchre (24); Jass (36); Dalian Red 5 (60 of 108); Doppelkopf 48 or 40 without nines (option, [DK] `config.ts`)                                                                        |
| Duplicates (multiple copies)      | Doppelkopf (2 ×), Guan Dan, Tractor, Dalian Red 5, 4-player Dou Dizhu (2 decks), Zhao Pengyou (2–4 decks), Crazy Eights with many players                                                                                       |
| Two-class decks (trumps + suits)  | Königrufen, French Tarot (21 trumps + Excuse + suits); trump class is not a suit for ranking but is followed like one                                                                                                           |
| Regional suit systems             | German (Schafkopf, Skat variants), Swiss (Jass), French; same logical card, different faces                                                                                                                                     |
| Card points                       | Skat/Schafkopf/Doppelkopf A11 10 K4 Q3 J2 (Doppelkopf 9 = 0); Belote/Jass values change with trump (trump J 20, 9 14); Tarot points counted with a pairing rule; Sheng Ji 5/10/K; Tichu 5/10/K + specials; Hearts penalty cards |
| Points depend on contract         | Jass (Obenabe/Undenufe make 8s worth 8), Belote (trump vs plain), Doppelkopf extra points by card in trick                                                                                                                      |
| Non-additive counting             | Königrufen and Tarot count cards in groups of three with a deduction ([K] `cards.ts` `cardPoints`, [FFT])                                                                                                                       |
| Named specials with unique powers | Tichu (Mah Jong, Dog, Phoenix, Dragon), Tarot Excuse, Uno action cards                                                                                                                                                          |
| Rank depends on hand state        | Guan Dan level rank, Tractor trump rank, Doppelkopf Schweinchen once declared                                                                                                                                                   |

**Lacking.** No researched title is deckless. Uno-style needs a non-standard deck
(colours instead of suits).

**Implications.** The library needs a code-constant card catalog with stable,
JSON-safe IDs ([D] State shape: rule data lives in code). Duplicates need a copy
component in the ID; DK already uses `clubs-A-1` / `clubs-A-2`. Identity must stay
separate from _order_ and _power_, which depend on the contract, level or
declarations (DK `ranking.ts` `rankingOf(kind, pigs, withoutNines)`). The order
function is the main hook. Point counting must allow non-additive totals.
Presentation metadata (face art, regional suits) belongs in the UI. K already
switches between two art packs without changing IDs (K-UI `cardStyle.ts`,
`preferences.ts`).

**Existing implementation.** K `src/components/cards.ts` (trump and suit kinds,
strength, points, `cardPoints`, ID regex schema); DK `src/components/cards.ts` (suit
× rank × copy, `deckOf(withoutNines)`) and `ranking.ts` (ranking as a list of trump
faces plus a plain-rank order). Both define `CardIdSchema` as a regex string. The
shapes differ (K has a trump _kind_; DK makes trump membership contract-dependent).
That difference is real family evidence, not drift.

### 3.2 Shuffling, cutting and dealing

**Common.** A secret shuffle, then distribution to seats in a fixed direction,
sometimes with cards set aside.

**Variations.**

- **Packet schedules:** Skat 3–skat 2–4–3 ([ISkO 3.2.6]); Königrufen 6–talon–6 (K
  `gameState.ts` `dealHand`); Tarot 3 by 3 with the chien built from single cards,
  never first or last ([FFT]); Euchre 2/3 alternating; Bridge and Hearts singly.
- **Chinese drawing:** players take cards in turn from a face-down stack (Guan Dan,
  Tractor, Tichu, Zheng Shangyou, Dou Dizhu); a turned card marks the first drawer
  or leader ([GD-R 第七条], [P-DDZ]).
- **Interrupted deals:** decisions happen mid-deal. Belote deals 5, bids on a
  turned card, then deals 3 more ([P-Bel]); Tichu's Grand Tichu before the 9th card
  ([TI]); Tractor sets trumps by exposing cards _while drawing_ ([P-Tr]); Schafkopf's
  house "Klopfen" after four cards (evidence gap).
- **Turned card:** Whist/Oh Hell (trump), Euchre and Belote (bidding basis), Crazy
  Eights (starter); turned card can trigger special handling (Euchre Benny; Uno
  first-card effects).
- **Varying hand size:** Oh Hell changes it every deal; Zheng Shangyou and
  President allow unequal hands.
- **Set-aside cards:** talon/skat/kitty/blind/chien (Skat 2, Sheepshead 2–4,
  Königrufen 6, Tarot 6 or 3, Dou Dizhu 3, Tractor 8); unused cards (Euchre 3).
- **Redeal conditions:** Doppelkopf five nines (house) and "Neu geben"; Tarot petit
  sec ([FFT]); Dou Dizhu all pass ([DDZ-R 第六条]); Hearts none; Dalian Red 5 eight
  of a kind (an immediate win in [U-R5], [PUB-R5], [BK-R5]; a redeal on one platform); Schafkopf dealt all Obers+Unters wins.
- **Dealer rules:** Skat's four-player dealer sits out; Tarot five-player "mort"
  ([FFT]); Belote never shuffles; the same dealer deals again after a non-counting
  hand (DK `passDeal`).
- **Duplicate:** Bridge boards and Dou Dizhu tournaments replay identical deals
  at several tables ([WBF Law 6], [DDZ-R]).

**Lacking.** Nothing lacks a deal; drawing from a stock _during_ play is specific
to shedding games (and Rummy, deferred).

**Implications.** Shuffling uses the protected PRNG; drawing from a shuffled
deck consumes neither stream ([HI] Randomness). Physical packet order doesn't change
fairness after a shuffle but matters for animation; DK deals contiguous slices (DK
`gameState.ts` `dealHand`) while K follows packets. A deal schedule hook (who gets
how many, where the talon goes, where decisions interrupt) serves both logic and
the deal animator. Interrupted deals mean "deal" can't be one System Action in every
title: Tractor's trump exposure and Belote's bidding happen between distributions.
Each partial distribution is a reveal to its recipients. Redeal checks are a
post-deal hook that may show cards (DK shows five nines to everyone).

**Existing implementation.** K `actions/dealHand.ts` (System Action,
`revealsInfo: true`, protected PRNG, metadata `dealerId`, `deal`),
`model/gameState.ts` `dealHand`/`nextDealer`; DK `actions/dealHand.ts`, `gameState.ts`
`dealHand`, `holdsFiveNines`, `redealsAtOnce`, `passDeal`, `dealAgain`.

### 3.3 Exchanges

**Common.** Cards move between hands, or between a hand and a set-aside pile,
after the deal and before play.

| Pattern                                  | Titles and rules                                                                                                                                                                                                    |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Simultaneous blind pass, rotating target | Hearts: 3 cards left/right/across/hold; pick up only after passing ([P-He])                                                                                                                                         |
| Simultaneous pass to every other player  | Tichu: one card to each of three players ([TI])                                                                                                                                                                     |
| Partner exchange                         | Spades Blind Nil: two cards each way ([P-Sp]); Armut in Doppelkopf: ≤3 trumps passed, taker returns three ([DK] house rule)                                                                                         |
| Tribute by finishing order               | Guan Dan: highest card (not the ♥ level card) to the first; return ≤ 10; double tribute; cancelled by both big jokers ([GD-R 第十条]); President: best card(s) up, any card down ([P-Pr]); Zheng Shangyou ([P-ZSY]) |
| Talon pickup and lay-away                | Skat (take 2, discard 2, or Hand); Königrufen (exposed halves, take 3/6, lay away, restrictions, shown trumps); Tarot (chien shown, écart secret, restrictions); Sheepshead (pick and bury)                         |
| Kitty to declarer                        | Dou Dizhu: 3 cards, revealed to all in the official rules ([DDZ-R]); Tractor: 8 taken unseen and 8 buried ([P-Tr]); Taihu 红5 ([W-H5])                                                                              |
| Dealer takes the turned card             | Euchre (dealer discards one), Belote (taker gets it)                                                                                                                                                                |
| Excuse compensation                      | Tarot: Excuse returns to its owner's side, who give a low card instead ([FFT]) — an exchange _during_ play                                                                                                          |

**Variations.** Selection constraints (Kings and Trull never laid away; Tarot no
Kings or bouts; Guan Dan tribute must be the highest card; return ≤ 10); who sees
what (laid-away trumps shown in K and Tarot; Dou Dizhu kitty public or not; Tractor
buried cards hidden; Guan Dan tribute face up); simultaneity (Hearts, Tichu) versus
sequence (Armut offers in turn); conditional skipping (Hearts hold hand, Guan Dan
anti-tribute); scoring of set-aside cards (Skat skat counts for declarer; K untouched
talon goes to opponents or follows the called King; Tractor kitty multiplied).

**Lacking.** Bridge, Whist, Oh Hell, Schafkopf, Jass, Big Two, Crazy Eights, Dalian
Red 5 (rule texts found).

**Implications.** A transfer primitive (cards from zone A to zone B, with
per-recipient visibility) underlies all of these. On top of it, two shapes are
distinct: **simultaneous submissions** that resolve together (a Simultaneous group
in the engine; each submission is private until resolution, [HIS] Hearts), and
**sequential exchanges** (tribute, talon). A constraint hook validates the
selection; a disclosure hook says which moved cards become public. Receiving
cards is a reveal for the recipient: Undo stops there. K's lay-away is a staged
multi-select with Undo popping the latest choice (K-UI visual contract "Choosing
cards to lay away").

**Existing implementation.** K `model/talon.ts` (`talonHalves`, `canLayAway`,
`layAwayCandidates`, `shownDiscards`), `actions/revealTalon.ts`, `chooseTalonHalf.ts`,
`pickUpTalon.ts`, `layAway.ts`, `playerState.ts` (`discards` owner-only,
`shownDiscards` public); DK `actions/armut.ts`, `stateHandlers/armut.ts`,
`playerState.ts` `armutCards` (owner-only), `gameState.ts` `passArmut` /
`takeArmut` / `returnArmut`.

### 3.4 Auctions and bidding

**Common.** Players in turn order either commit to a contract or pass, until a
closing rule fires. The winner becomes declarer.

**Variations.**

| Shape                                   | Titles                                                                                                                                                                              |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ascending, ends after three passes      | Bridge (level × strain, double/redouble interleaved, Laws 17–22)                                                                                                                    |
| Ascending with seat priority ("hold")   | Königrufen (earlier seat may hold an equal bid; Forehand opening calls, [OÖT]); Skat (pairwise, Forehand holds; values are game values, [ISkO 3.3]); Schafkopf (holding, overcalls) |
| One round, everyone speaks once         | French Tarot ([FFT]); Dou Dizhu official (each player once, 3 closes, [DDZ-R 第六条])                                                                                               |
| Accept / pass on a proposal, two rounds | Euchre, Belote (turned card, then any other suit)                                                                                                                                   |
| Choose or delegate                      | Jass Schieber: Forehand chooses or shoves to partner, no competition ([P-Jass])                                                                                                     |
| Everyone bids a number, no competition  | Spades (team totals), Oh Hell (exact, hook rule, simultaneous variant)                                                                                                              |
| Pick in turn                            | Sheepshead (first to pick takes the blind)                                                                                                                                          |
| Precedence of private declarations      | Doppelkopf reservations: everyone answers, then reservations resolve by precedence ([TSR 4]; DK house rule makes answers simultaneous)                                              |
| Escalating solo declarations            | Dalian Red 5: 不独 → 独牌 → 天独 → 天外天, once around, each speaker only higher, highest claimer declares ([U-R5], [PUB-R5], [BK-R5])                                              |
| Exposure race during the deal           | Tractor: expose a level card to set trump; a pair overrides ([P-Tr])                                                                                                                |
| No bidding                              | Whist, Hearts, Big Two, President, Zheng Shangyou, Tichu (bets instead), Guan Dan, Crazy Eights                                                                                     |

Bids carry different payloads: a level and strain (Bridge), a game value (Skat), a
contract plus a named bird (K Besserrufer, `auction.ts` `BidChoice`), a number of
tricks (Spades), a points number and coinche (Coinche, not researched in depth).
All-pass outcomes differ: redeal (Dou Dizhu, Tarot), a default contract (K
Trischaken; Sheepshead leaster; Schafkopf Ramsch as a house rule), play on without
contract (Dalian Red 5 individual), passed-out board (Bridge).

**Implications.** One "auction" engine would need pluggable _bid domain_, _legal
next bids_, _closing rule_, _seat priority_ and _all-pass outcome_. The Common
auctions (`PassableBidding`, `onceAround`, `simultaneous`, `bidCommitment`) model
bids on lots with amounts; they fit Dou Dizhu's once-around 1–3 and the
simultaneous Oh Hell variant, but not Bridge's strain-ordered bids with doubles,
Skat's pairwise duel or K's hold-at-equal rule. The likely shared piece is a small
turn-and-pass driver with a title-owned bid order, not one universal auction.
Doubling inside the auction (Bridge) versus after it (Dou Dizhu, K announcements)
also differs. Bids are public except where the rules make them simultaneous (Oh
Hell variant, DK reservations): those need Actor-protected payloads (DK
`actions/reserve.ts` uses `Visibility.Policy.Actor`).

**Existing implementation.** K `model/auction.ts` (`Auction`, `HeldBid`,
`biddableChoices`, `bidRank`), `actions/bid.ts`, `pass.ts`, `sayMeinSpiel.ts`,
`chooseContract.ts`, `stateHandlers/bidding.ts`; DK `actions/reserve.ts`,
`resolveReservations.ts`, `stateHandlers/reserving.ts`, `gameState.ts`
`namedReservations`, `settle`.

### 3.5 Contracts, declarations, announcements and doubling

**Common.** A contract fixes who plays against whom, what wins, and the score.
Many titles add optional raises after the contract.

**Variations.**

- **Contract catalogs** as rule data: K has ~14 contracts with partnership, goal,
  talon use, who leads, bonus scope, ouvert ([K] `components/contracts.ts`
  `ContractDefinition`); Skat 18 game types; DK game kinds that re-rank trumps
  ([DK] `components/gameKinds.ts`); Tarot four contract levels with multipliers.
- **Doubling chains:** Bridge X/XX within the auction; K Kontra/Re/Sub on the game
  and on each announced bonus, per defender in negative games ([K]
  `model/announcements.ts` `DoubleTarget`); Schafkopf Stoß/Re; Dou Dizhu
  per-defender double then landlord redouble ([DDZ-R 附录一]); Coinche.
- **Announcements with deadlines:** Doppelkopf Re/Kontra, no 90/60/30, schwarz,
  each valid while the speaker holds enough cards, skipping levels allowed, late
  replies allowed one card later ([TSR 6]); Tarot chelem before play, poignée before
  one's first card ([FFT]); Tichu before one's first card, Grand Tichu before the 9th
  ([TI]).
- **Silent vs announced bonuses:** K bonuses score half silent and double when
  announced ([OÖT]); Tarot chelem 200/400; Skat "announced" Schneider/Schwarz.
- **Declarations of held combinations:** Jass Weis and Belote sequences/squares
  (only the best side scores; shown on request); Stöck/Belote-Rebelote declared
  while playing the cards; DK Schweinchen declared when the first ♦A is played.
- **Bets not tied to the contract:** Tichu calls are individual even in a
  partnership game ([TI]); Spades Nil inside a team bid.

**Lacking.** Whist, Hearts, Big Two, President, Zheng Shangyou, Guan Dan, Crazy
Eights have no contract or announcements.

**Implications.** Contracts are rule data keyed by ID; the library should not own
a contract list. A shared **announcement ledger** could own: who said what, for
which side or target, double levels, and validity windows expressed as hooks
(card count held, cards played, phase). Deadlines by cards held (DK) and by "before
first card" (Tarot, Tichu) are both "while the speaker's own hand count ≥ n". Weis
and Belote declarations reveal held cards: a reveal to the opponents, though not to
the declarer. Silent bonuses are computed from tricks at the end and need no ledger
entry.

**Existing implementation.** K `model/announcements.ts` (bonuses, sides, doubles,
`AnnouncingContext`, turn-based round with `passesInRow`),
`actions/announce.ts`, `stateHandlers/announcing.ts`, `model/bonusScoring.ts`; DK
`model/announcements.ts` (calls with card-count limits), `actions/announce.ts`
(out-of-turn, sequenced), `actions/forceAnnouncement.ts` (house rule).

### 3.6 Trump determination

| Rule                                  | Titles                                                                                                   |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| None                                  | Hearts, all climbing and shedding titles (high cards and bombs replace trump)                            |
| Fixed suit or class                   | Spades (♠), Königrufen and Tarot (Tarock), Sheepshead (Q, J, ♦), Doppelkopf normal game                  |
| Turned card                           | Whist, Oh Hell; Euchre/Belote as basis for bidding                                                       |
| Chosen by the contract                | Bridge strain, Skat suit/Grand/Null, Jass suit/Obenabe/Undenufe, Schafkopf Solo, Doppelkopf solos        |
| Rank-based trumps across suits        | Skat (jacks), Schafkopf (Obers, Unters), Doppelkopf (Dullen, queens, jacks), Euchre (bowers)             |
| Level rank plus suit, set by exposure | Tractor / Zhao Pengyou; Taihu 红5 also makes 3s trumps by trump colour ([W-H5])                          |
| Trump that doesn't win plain leads    | K colour games ([K] `tricks.ts` `PlayRules.trumpsWin`); Taihu 红5 "公主" cards beat only trumps ([W-H5]) |

**Implications.** Trump membership and the _effective suit_ of a card (Euchre left
bower, Doppelkopf ♦A in a ♣ solo, Tractor level cards) are functions of the
contract. Legal play and winner both depend on the effective suit, so it must be
one hook used by both. DK's `ledSuit(cardId, ranking)` returning `Suit | 'trump'`
is the right shape; K hard-codes trump as a card kind.

### 3.7 Partnerships and sides

| Pattern                                   | Titles                                                                                                                                  |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Individual                                | Hearts, Oh Hell, Big Two, President, Crazy Eights, Uno; Dalian Red 5 without a declaration; K Trischaken; Sheepshead leaster            |
| Fixed pairs (opposite)                    | Bridge, Whist, Spades, Euchre, Jass, Belote, Tichu, Guan Dan, Tractor                                                                   |
| Declarer alone vs the rest                | Skat, Tarot (4), Dou Dizhu, Dalian Red 5 declarations, solos in K/DK/Schafkopf, Euchre going alone                                      |
| Called card, hidden until played          | Schafkopf Ace, Königrufen King, Tarot King at five, Sheepshead called Ace                                                               |
| Holder of fixed cards, hidden             | Doppelkopf ♣Q (Re); Sheepshead ♦J; 打红五 red-5 holders ([BK-DR5], [PUB-R5])                                                            |
| n-th copy played                          | Zhao Pengyou: the first/second/… copy of a called card ([P-ZP]); Doppelkopf Hochzeit: first other trick winner within three tricks      |
| Partner may be declarer himself / missing | Called card in the talon (K: play alone or give up; Tarot five: alone); both ♣Q in one hand (DK silent solo); Zhao Pengyou smaller team |
| Temporary team without seating            | Dou Dizhu peasants; Uno partner variant                                                                                                 |
| Changing over a match                     | Uno variant: each player partners each other in turn ([UNO])                                                                            |

**Knowledge.** Who knows a side, and when, is part of the rules: K and Schafkopf
reveal on the called card's play; DK reveals on ♣Q play or announcement and
deliberately doesn't infer from "showed out of trumps" ([DK] rules-interpretations
"Sides"); Zhao Pengyou holders don't know their own side. The platform's visibility
contract doesn't promise "generic team/knowledge policies" ([HI] Authoring); side
knowledge must be derived from public facts in state.

**Implications.** Model sides as a function from public facts plus (for the owner)
private hand: K `sideOf` checks the caller's own hand, DK has `sideOf` and
`publicSideOf`. A shared **side resolver** could take: partnership kind (fixed
teams, declarer vs rest, called card, holder of cards, n-th copy), and expose
`publicSide(player)` and `ownSide(player)`. A partner revealed by a card play is
learned from a public action, so it needs no protected field.

**Existing implementation.** K `model/kingCall.ts`, `actions/callKing.ts`,
`gameState.ts` `sideOf`, `partnerId`, `calledKingPlayedBy`; DK `gameState.ts`
`sideOf`, `publicSideOf`, `hochzeitSettled`, `ui utils/sideText.ts`,
`panelFacts.ts`.

### 3.8 Turn order and leading

**Common.** A fixed seat rotation; the winner of a trick (or round) leads next.

**Variations.** Direction: clockwise (Bridge, Hearts, DK, Schafkopf, Euchre),
anticlockwise (K, Tarot, Jass, Belote, all Chinese games, Tichu). First lead:
left of dealer / Forehand (most), declarer (K negative games and Farbensolo, Dou
Dizhu landlord), defender on declarer's left (Bridge), holder of a card (Hearts ♣2,
Big Two ♦3, Tichu Mah Jong, Dalian special 10, Schieber seven of flowers in the
first hand), tribute payer (Guan Dan), chelem announcer (Tarot), compulsory soloist (DK).
Skipped seats: players out of cards (all climbing), partner sitting out (Euchre
alone, Bridge dummy plays through declarer), dealer sitting out (Skat, Tarot five).
Lead transfer: Tichu Dog to partner; Guan Dan "借风" to partner of the player who
went out; President/Zheng Fen to the next player with cards. Reverse direction (Uno
Reverse) and skip (Uno, Crazy Eights) change rotation mid-hand. President reseats
players by finishing order.

**Implications.** Use Common's `HydratedTurnManager` for order, reversal and new
first player ([D] Turns). Library helpers: `seatsFrom(player)`, `forehand(dealer)`,
"next seat with cards", "next active seat skipping a sitting-out partner". Leading
is a hook: K and DK both pass a leader into `Trick.leaderId`.

**Existing implementation.** K `gameState.ts` `forehandId`, `seats`, `startPlay`
(`declarerLeads`), `nextToPlay`; DK `gameState.ts` `forehandId`, `seats`,
`nextToPlay`.

### 3.9 Legal play in tricks

**Common.** Follow the led suit if possible.

**Variations** (composable rules seen in the catalog):

| Rule                                   | Titles                                                                                                                                                                         |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Follow suit, else anything             | Bridge, Whist, Hearts, Spades, Euchre, Skat, Schafkopf, Sheepshead, Doppelkopf                                                                                                 |
| Else must trump                        | Königrufen (Tarockzwang), Tarot, Belote (when an opponent is winning)                                                                                                          |
| Must overtrump / overtake in trumps    | Tarot, Belote                                                                                                                                                                  |
| Must undertrump if unable to overtrump | Tarot ("pisser"), Belote                                                                                                                                                       |
| Must beat the best card if able        | K negative games and Trischaken (Stichzwang)                                                                                                                                   |
| May trump instead of following         | Jass (no undertrump unless only trumps; Buur exception)                                                                                                                        |
| Lead restrictions                      | Hearts (hearts broken; ♣2 first), Spades (spades broken, variable), K colour games (no trump lead with suit cards), Tarot five-player (no lead of called suit unless the King) |
| Card-specific obligations              | Schafkopf called Ace on first lead of its suit; K announced bird kept for its trick; Pagat last trump in negative games                                                        |
| Follow by shape                        | Tractor: same count, pairs for pairs, tractors, throws ([P-Tr])                                                                                                                |
| Special cards exempt                   | Tarot Excuse can be played to any trick                                                                                                                                        |

**Implications.** Legal play is the most-shared logic in trick games and also the
most varied. A composable policy (follow → trump → overtrump → beat) over an
effective-suit function and a ranking would cover most single-card titles; K
already layers `followingOptions`, `withoutEarlyPagat`, must-beat and
`reservedBirds` this way. Card-specific obligations and lead restrictions are
title hooks. Tractor's multi-card follow needs a different algorithm entirely (§5
risks). Legal-play discovery runs on the acting player's own hand, which the Owner
policy allows ([HI] Local execution).

**Existing implementation.** K `model/tricks.ts` `legalPlays`, `PlayRules`
(`trumpsWin`, `mustBeat`), `gameState.ts` `legalPlays` + `reservedBirds`; DK
`model/tricks.ts` `legalPlays` (follow led suit or trump, else anything).

### 3.10 Trick resolution and ties

**Common.** Highest trump wins, else highest card of the led (effective) suit.

**Variations.** Identical cards: first played wins (DK [TSR 5.3.3], Tractor),
except the second ♥10 in DK's house rule; Tarot Excuse never wins; K colour games
where trumps don't beat plain leads; Tichu Dragon wins then gives the trick to an
opponent; Hearts/Oh Hell no special winner. Won-trick ownership: per player (Hearts,
Oh Hell, DK tracks winner per trick), per side (Bridge, Belote), points face up for
opponents (Tractor). Collected cards can move after the trick: Excuse exchange,
Tichu last player's tricks to the first out, Zheng Fen last player's cards.

**Implications.** Share the trick record (`leaderId`, ordered `plays` with
`playerId` and `cardId`, `winnerId`) and a winner function parameterised by
ranking, effective suit and tie policy. K and DK have identical `TrickPlay`,
`Trick` and `CompletedTrick` schemas ([K] and [DK] `model/tricks.ts`): the clearest
extraction candidate. Trick-winning metadata belongs on the completing play's
Action metadata (K `PlayCard.metadata.trickWinnerId`).

### 3.11 Climbing combinations and rounds

**Common.** The leader plays any legal combination. Each next player plays a
higher combination of the same type (and length), or a bomb, or passes. Passing
doesn't stop a player from playing later in the same round (Tichu, Guan Dan, Dou
Dizhu, Zheng Shangyou, President basic). The round ends when all other active
players pass; the last player to play leads.

**Variations.**

- **Combination types:** President only sets of equal rank; Big Two singles, pairs,
  triples, five-card poker hands; Dou Dizhu 13 types incl. attachments ([DDZ-R
  第八条]); Guan Dan seven ordinary types limited to ≤ 6 cards ([GD-R 第三条]);
  Tichu straights of any length ≥ 5 and consecutive pairs of any length; Dalian Red 5
  sets up to seven, runs of 4–5 singles and 3+ consecutive groups, all within 10–A ([U-R5], [PUB-R5], [BK-R5]); Zheng Shangyou
  sequences ≥ 3 with suited beating mixed.
- **Comparison:** same type and length (Dou Dizhu, Tichu, Guan Dan); five-card
  types ranked against each other (Big Two); suit breaks ties (Big Two); attachments
  ignored (Dou Dizhu, Guan Dan full house compares the triple); pure beats impure
  (Zheng Shangyou); straights rank by top card with Ace high or low (Guan Dan).
- **Bombs:** beat any ordinary type; ranked by size then rank (Guan Dan, 4-player
  Dou Dizhu), straight flush between sizes (Guan Dan), rocket above all (Dou Dizhu),
  four jokers (Guan Dan); Tichu bombs out of turn. Dalian Red 5 has no bombs.
- **Round closure:** all others pass (most); "one opportunity each" variant
  (President); no play after passing (Big Two and President variants).
- **Going out:** play continues among the rest; lead passes to the next seat with
  cards (President, Zheng Fen) or to the partner (Guan Dan, Tichu via the
  last-play rule).
- **Finishing order** is the hand's result in Guan Dan, President, Zheng Shangyou,
  Dalian Red 5; only "who went out first" matters in Dou Dizhu, Big Two and Dalian
  declarations.
- **Hidden history:** Guan Dan turns completed rounds face down and forbids
  inspection ([GD-R 第八条]); Dou Dizhu turns played cards face down ([P-DDZ]).

**Lacking.** All trick-taking and matching titles.

**Implications.** Needs a **combination classifier** (cards → candidate
interpretations), a **comparator** (beats(a, b) under title rules), and a **round
state** (leader, last play and its player, consecutive passes, players out). A play
of several cards can have several interpretations (Guan Dan wilds: 4-4-8-8-9-9 is a
tube or a plate; the player must say which, [P-GD], [GD-R 第五条]): the Action must
carry the declared interpretation, not only the card IDs. Typed combinations are
rule data per title. Climbing rounds are public; only hands are hidden.

### 3.12 Wild and special cards

| Kind                              | Titles and rules                                                                                                                                                                                        |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Wild standing for a declared card | Guan Dan ♥ level cards (not for jokers, not in four-joker bomb) ([GD-R 第五条]); Tichu Phoenix (single = last + ½; not in bombs); Zheng Shangyou 2s and jokers; Crazy Eights 8 (names a suit); Uno Wild |
| Power cards changing turn flow    | Tichu Dog (lead to partner), Dragon (give trick away), Mah Jong (wish constrains next plays); Uno Skip, Reverse, Draw 2, Draw 4; Crazy Eights Q/A/2 variants                                            |
| Card-specific scoring             | DK fox, Charlie, Dullen; K Pagat/Uhu/Kakadu/Quapil ultimo, Trull; Tarot petit au bout; Jass/Belote Stöck/Belote; Hearts ♠Q; Tichu Dragon/Phoenix                                                        |
| Cards with special rank           | Dalian ♥5 above jokers and barred from sets; Taihu ♥5 top trump that may not be led ([W-H5]); Euchre bowers; DK Dullen                                                                                  |
| Cards that never win              | Tarot Excuse; Tichu Dog                                                                                                                                                                                 |
| Cards that trigger reveals        | Uno Draw 4 challenge (hand shown to challenger only); DK Schweinchen declaration (shows both ♦A)                                                                                                        |

**Implications.** Specials are title hooks around shared primitives: a wild
declaration in the play payload; a "turn-flow effect" result from playing a card
(skip, reverse, lead-to, draw-penalty stack); a wish/constraint that persists
until fulfilled (Tichu Mah Jong; Crazy Eights/Uno named suit). These belong to
the title or a small climbing/shedding module, not to the core trick engine.

### 3.13 End of hand

**Common.** A hand ends when tricks run out (trick-taking) or someone goes out
(climbing, shedding).

**Variations.** Early end: K negative game failed ([K] `isHandOver`), Skat Null
lost, K Valat/Tout failed (variable, [OÖT] says Valat doesn't end the game),
Bridge and Skat claims; Dalian Red 5 declarations decided at the first opponent's
out or play, and in Heavenly by any opponent beating a declarer play, even the
last one, so the hand ends only once all three opponents have passed declarer's
final play ([U-R5], [PUB-R5]); Guan Dan both partners out; Tichu/Zheng Shangyou when one player is
left; Dou Dizhu at the first out; Uno and Crazy Eights at the first out. Post-hand
transfers: Tichu last player's hand and tricks; Zheng Fen; Tractor kitty to last
trick. Ending is a System Action with a result record (K `actions/endHand.ts`,
DK `actions/endHand.ts`), which also reveals untouched talons (K `endHand`
`revealsInfo`).

### 3.14 Scoring

| Kind                         | Titles                                                                                                       |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Trick counts                 | Bridge, Whist, Spades, Oh Hell, Euchre, K negative games                                                     |
| Card points with a threshold | Skat 61, Schafkopf 61, Sheepshead 61, DK 121 / 120, K 36 of 70, Tarot by bouts, Belote > half, Tractor 80    |
| Penalty card points          | Hearts                                                                                                       |
| Contract value × multipliers | Skat (base × level), Tarot ((25 + margin) × 1/2/4/6), Bridge table, Dou Dizhu (bid × 2^n), Jass              |
| Game points with add-ons     | DK (win, thresholds, announcements, extra points); K (game + bonuses × doubles)                              |
| Finishing order              | Guan Dan levels, President roles, Zheng Shangyou 2/1, Dalian Red 5 2/1/−1/−2                                 |
| Cards left in hands          | Big Two, Crazy Eights, Uno                                                                                   |
| Card points in climbing      | Tichu, Zheng Fen                                                                                             |
| Pairwise money settlement    | K, Schafkopf, Dalian declarations (declarer vs each opponent)                                                |
| Tournament conversion        | Skat Seeger-Fabian ([ISkO 6.3]); Bridge matchpoints/IMPs ([WBF Law 78]); Guan Dan 级差分 ([GD-R 第四十七条]) |

**Implications.** Score _formulas_ are title-owned. Shareable: a **hand result
record** (per-player deltas, sides, contract summary) carried in the end-of-hand
Action metadata, and a **score ledger** that totals rows. K and DK both put a
`HandResult` with `scoreChanges` in their end-hand Action and read it back from
history for the score sheet (K-UI `utils/scoreSheet.ts` `handResults(actions)`),
which matches [D]'s "history is in the Action record" rule.

### 3.15 Match structure

| Structure                           | Titles                                                                                                                                      |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Fixed deals, everyone deals equally | K (2–5 times around), DK (2–6 times around + compulsory solos), Hearts cycles of passing, Oh Hell sequence                                  |
| Target score                        | Hearts (100 ends it, lowest wins), Spades (500), Euchre 10, Belote, Jass, Tichu 1000, Zheng Shangyou 11, Uno 500                            |
| Levels                              | Guan Dan, Tractor, Zhao Pengyou, Taihu 红5: team level is both score and next hand's trump/wild rank                                        |
| Rubber / boards                     | Bridge (rubber; duplicate boards with fixed dealer and vulnerability)                                                                       |
| Open-ended / per-hand money         | Schafkopf, Sheepshead, Dalian Red 5, Dou Dizhu outside tournaments                                                                          |
| Compulsory deals                    | DK compulsory solo per player ([TSR 4.2]); K none                                                                                           |
| Dealer rotation                     | Next seat (most); winner deals (Big Two, Tichu); loser draws first (Guan Dan); President reseats; same dealer after non-counting hands (DK) |

**Implications.** Use Common's `HydratedRoundManager` for deals (K and DK do,
`roundManager.startRound`), which gives history grouping. A match module could own
deal count / target / level track and dealer rotation, with "does this deal count"
as a hook (DK `dealAgain`). Levels carry rules into the next hand (trump rank,
wilds), so the level is state, not just a score. Game Progress reporting ([D]) can
be derived generically from deals played vs total, or from score vs target.

### 3.16 Hidden information

| Information              | Titles                                                                                                                                                                                      | Visibility                               |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| Private hand             | All                                                                                                                                                                                         | Owner; count public                      |
| Set-aside cards          | Talon/skat/chien/kitty/blind                                                                                                                                                                | Nobody until exposed; some never         |
| Discards / buried cards  | Skat, K, Tarot, Sheepshead, Tractor, Euchre                                                                                                                                                 | Owner; K and Tarot show laid-away trumps |
| Passed / tribute cards   | Hearts, Tichu (giver and receiver); Armut (two players); Guan Dan tribute face up                                                                                                           | Giver + receiver, or public              |
| Simultaneous submissions | Hearts/Tichu passes, DK reservations (house), Dou Dizhu defender doubles, Oh Hell finger bids                                                                                               | Actor until resolution                   |
| Stock order              | Crazy Eights, Uno, Chinese draw before taking                                                                                                                                               | Nobody; count public                     |
| Partner identity         | Called card, ♣Q, n-th copy                                                                                                                                                                  | Derived from public plays                |
| Opened hands             | Bridge dummy, Skat/K ouvert, Tarot poignée (trumps), DK five nines, Uno challenge (challenger only)                                                                                         | Public or one viewer                     |
| Quitted tricks           | Bridge: not inspectable ([WBF Law 66]); Skat: last trick on request ([ISkO 4.3.3]); DK: last trick until the fourth card of the next ([TSR 5.3.5]); Guan Dan: no inspection ([GD-R 第八条]) | Public facts, _presentation_ restricted  |
| Card counts              | Guan Dan ≤ 10 cards public count card; Dou Dizhu < 2 announced; Crazy Eights "last card"; Uno "UNO"                                                                                         | Public (a rule, not a leak)              |

**Implications.** Both games already register visibility: hands use
`Visibility.Policy.Owner` (K also opens hands when `handsShown`), talon is
`HostOnly`, discards owner-only, and a public `handCount` sits beside the hand
([K] `playerState.ts`, `gameState.ts`; [DK] `playerState.ts`). This pattern is
identical in both and is the main hidden-information extraction. Gaps against the
platform contract: per-viewer disclosure to one non-owner (Uno challenge, Armut
receiver, Hearts receiver) needs projection beyond Owner/Actor ([HI] lists only
named custom policies, not trusted for guarded execution). "Quitted tricks not
inspectable" is a presentation rule: the cards were public, so projection can't
un-know them, and the UI just withholds them. Exploration needs a population hook
that deals unknown cards consistently with public plays and voids (shown out of a
suit) ([HI] Exploration).

### 3.17 Out-of-turn actions

| Action                         | Titles                                                                      | Sequencing needs                                  |
| ------------------------------ | --------------------------------------------------------------------------- | ------------------------------------------------- |
| Announcements with deadlines   | Doppelkopf ([TSR 6.4.1])                                                    | Affects others' choices: sequenced ([ADR9])       |
| Bets before first card         | Tichu, Grand Tichu ([TI])                                                   | Sequenced; Grand Tichu interrupts the deal        |
| Bombs interrupting a round     | Tichu ([TI])                                                                | Race resolution by order; may follow three passes |
| Trump exposure during the draw | Tractor ([P-Tr])                                                            | Race; override by pair                            |
| Calling "UNO" / catching       | Uno, Crazy Eights "last card"                                               | Window closes when the next player acts           |
| Declarations while playing     | Belote "Belote/Rebelote", Jass Stöck, DK Schweinchen                        | Attached to the play itself (no separate action)  |
| None                           | Bridge, Skat, Königrufen, Tarot, Guan Dan, Dou Dizhu, Big Two, Dalian Red 5 | —                                                 |

**Implications.** The engine supports out-of-turn Actions (`outOfTurn: true`) and
sequenced ones ([ADR7], [ADR9]); DK `actions/announce.ts` already uses both.
Declarations bound to a play should be a field of the play Action (DK `playCard`
takes a `pig` argument) rather than a separate out-of-turn Action. Tichu's bomb race
is the hardest case: a bomb may be played between other players' turns, and the
"round over" state must wait for possible bombs before the trick is gathered.

### 3.18 Irregularities and claims (brief)

Federation rules spend many pages on revokes, exposed cards and penalties (Bridge
Laws 61–64; Tarockcup Renonce, [OÖT]; Guan Dan penalties, [GD-R 第七–十一条]).
An online implementation prevents illegal plays, so these rules mostly don't apply.
Two do matter: **claims** (Bridge Laws 68–71, Skat [ISkO 4.4]: end play by
showing the hand) and **conceding** (K giving up with the called King in the
talon). Both end the hand early and reveal a hand.

## 4. UI-relevant patterns

**Hand display and sorting.** Every title groups the hand by effective suit with
trumps together, ordered by contract-dependent strength: DK sorts trumps first,
then plain suits alternating colour, with a high-to-low or low-to-high preference
([DK-UI] `utils/handOrder.ts`, `preferences.ts` `handLowToHigh`); K sorts by a fixed
suit order and trump number ([K-UI] `model/session.svelte.ts` `handSortKey`).
Climbing hands sort by rank with wilds and specials apart; Guan Dan players also
group bomb candidates and must place a wild in the position it stands for when
played ([GD-R 第五条 2]). Oh Hell's 1-card hands and Guan Dan's 27-card hands set the
range a hand layout must handle. Re-sorting when the trump changes (bidding,
Tractor exposure, Jass choice) is a requirement.

**Table layouts by player count.**

| Seats at the table              | Titles                                                                              |
| ------------------------------- | ----------------------------------------------------------------------------------- |
| 3                               | Skat, Dou Dizhu, Tarot (3), Sheepshead (3)                                          |
| 4 (the common case)             | Most titles; both first consumers                                                   |
| 4 active + 1 sitting out        | Skat at four, Tarot five-player "mort", K five-player dealer                        |
| 5                               | Tarot (5), Sheepshead (5)                                                           |
| 6+                              | Zhao Pengyou (to 12), President (to 7+), Zheng Shangyou 6-player teams, Uno (to 10) |
| One hand played by another seat | Bridge dummy; Euchre lone player's partner sits out                                 |

**Dealing, passing, playing, collecting.** Deal animations must follow the deal
schedule: packets and a talon in the middle (K `dealAnimator.ts` `dealOrder`),
Chinese drawing (cards taken in turn), interrupted deals (Belote, Tractor
exposures). Passing needs a fly-to-neighbour pattern (Hearts direction, Tichu three
ways, Armut, tribute face up). Trick play flies a card from the hand (or a seat
for others) to that seat's place in the trick, then the trick to the winner's pile
(K/DK `trickAnimator.ts`); Undo and history move cards straight to place within a
budget. Climbing replaces "one card per seat" with a **stack of successive plays**
and pass markers, cleared when the round ends; collected rounds go face down (Guan
Dan, Dou Dizhu) or to the winner (Tichu, Zheng Fen).

**Trick and pile presentation.** Won-trick piles per player with count (K/DK
seats), per side (Bridge), or point cards face up (Tractor). Last-trick review
varies by title (Bridge none, DK until the next trick completes, Skat on request);
DK makes keeping the won trick on the table a preference (`keepTricks`). Talon
halves and laid-away shown cards (K `Talon.svelte`, `talonAnimator.ts`,
`talonView.ts`). Fox-caught markers (DK `FoxHead.svelte`, `wonCards.ts`) show that
per-title pile annotations are needed.

**Combinations on the table.** A played combination needs grouping, its declared
interpretation when wilds are involved, and a type label (pair, tube, bomb). Bombs
and specials (Dragon, Dog) need distinct emphasis. Card-count badges are a rule
display in Guan Dan, Dou Dizhu, Uno.

**Score sheets.** Per-hand rows with running totals (K-UI `scoreSheet.ts`, DK-UI
`scoreSheet.ts`, `HandSummary.svelte`); Skat lists (game value, Seeger-Fabian);
Jass slate; Bridge contract table; level tracks (Guan Dan, Tractor); finishing
order and roles (President).

**What the existing UIs already do.** Both UIs have: overlapping one-row hand with
"expose the focused card" spacing ([K-UI]/[DK-UI] `utils/handSpacing.ts`,
identical), drag or two-click play ([K-UI]/[DK-UI] `utils/dragToPlay.ts`,
identical; DK adds `playOnClick`), a `CardPlaces` registry for flights
(`animators/cardPlaces.ts`, `flights.ts`), trick motion and animator
(`utils/trickMotion.ts`, `animators/trickAnimator.ts`), a deal animator, seats and
player panels (`components/Seat.svelte`, `PlayerPanel.svelte`), a history panel,
and a visual contract (`docs/ui-interaction-visual-contract.md`). K adds the
contract menu and bid table (`ContractMenu.svelte`, `BidTable.svelte`,
`utils/bidRows.ts`), talon views, called-King badge, card-style toggle. DK adds
announce and reservation buttons (`AnnounceButtons.svelte`,
`ReservationButtons.svelte`, `ArmutButtons.svelte`, `PigToggle.svelte`), side text
(`utils/sideText.ts`, `panelFacts.ts`), harness scenarios (`src/scenarios/*.json`).
`cardPlaces.ts`, `flights.ts`, `trickMotion.ts`, `trickAnimator.ts`,
`dealAnimator.ts` and `stagedSelection.ts` differ between the two by 30–140 diff
lines: forked and adapted, so extraction needs reconciliation, not a copy.

## 5. Candidate shared modules

These are candidates backed by §3, not a committed API. Following the 18xx rule,
each would get its own design note surveying this catalog before implementation.

### 5.1 `libs/card-games` (logic)

| Candidate module           | Shared behaviour                                                                                                     | Main customisation hooks                                                          | First consumers / evidence                                        |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Card catalog and decks     | Stable IDs incl. copy index; suit/rank/class; point values; deck builders (stripped, duplicated, jokers, specials)   | Title card definitions; point counting (additive or grouped)                      | K `cards.ts`, DK `cards.ts`; §3.1                                 |
| Ranking and effective suit | `effectiveSuit(card, context)`, `strength(card, context)` as one context object used by legality and winner          | Contract, level, declarations (Schweinchen) supply the context                    | DK `ranking.ts`; Euchre, Tractor, K colour games; §3.6            |
| Hand zone with visibility  | Owner-protected hand + public count; known-hand accessor; take/remove; opened-hands policy                           | Extra visibility conditions (ouvert)                                              | K/DK `playerState.ts` (identical pattern); §3.16                  |
| Deal procedure             | Protected shuffle, schedule of packets/talon, deal metadata, redeal check, dealer rotation via turn manager          | Schedule; interrupt points; redeal predicate; "counts as a deal"                  | K/DK `dealHand`; §3.2                                             |
| Trick engine               | `Trick`/`CompletedTrick` records; composable single-card legality; winner with tie policy; trick completion metadata | Follow policy chain; lead restrictions; card obligations; tie-break; "trumps win" | K/DK `tricks.ts` (identical schemas); §3.9–3.10                   |
| Exchanges                  | Transfer between zones with disclosure; simultaneous pass rounds; talon pickup + lay-away                            | Selection constraints; target schedule; disclosure; skip conditions               | K talon; DK Armut; Hearts/Tichu/Guan Dan; §3.3                    |
| Turn-and-pass driver       | Bidding turns, passes, closing rule, seat priority                                                                   | Bid domain and order; closing rule; all-pass outcome                              | K auction, DK reservations; Common auctions where they fit; §3.4  |
| Announcement ledger        | Calls per side/target, double levels, validity windows                                                               | Call catalog; deadline predicate; who may double whom                             | K/DK `announcements.ts`; §3.5                                     |
| Side resolver              | Fixed teams, declarer vs rest, called card, holder of cards, n-th copy; public vs own side                           | Partnership kind; reveal events                                                   | K `kingCall.ts`/`sideOf`; DK `sideOf`/`publicSideOf`; §3.7        |
| Hand result and match      | Result record in end-hand metadata; ledger; deals/target/level; Game Progress                                        | Formula; target; level effects                                                    | K/DK `endHand`, `handScoring.ts`, DK `progression.ts`; §3.14–3.15 |
| _Later:_ climbing module   | Combination classifier, comparator, round state, finishing order, lead handoff                                       | Combination catalog; wilds; bombs; go-out lead rule                               | Guan Dan, Dou Dizhu, Tichu, Dalian Red 5; §3.11–3.12              |
| _Later:_ matching module   | Pile top, match predicate, draw-from-stock, reshuffle, turn effects                                                  | Match rule; action card effects; draw policy                                      | Crazy Eights, Uno-style; §3.12                                    |

**Stays title-specific:** contract catalogs and their values; scoring formulas and
bonus tables; special-card powers (Tichu specials, Excuse, Dragon gift);
announcement catalogs; tribute and tie rules beyond the transfer primitive;
irregularity rules; tournament conversion tables.

### 5.2 `libs/card-games-ui`

| Candidate                    | Notes                                                                                                                    |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Card face adaptor            | Renders a title-supplied face for a card ID; packs and preferences stay title-owned (K `cardArt.ts`, DK `cardImages.ts`) |
| Hand                         | Overlap, expose-on-focus spacing, legal/dimmed states, staged picks, drag-to-play; sort key supplied by the title        |
| Seat ring layout             | 3–7 seats, sitting-out seat, dummy/open hand slot, per-seat badges (dealer, declarer, side, card count)                  |
| Trick area and piles         | One-card-per-seat trick; won piles with counts; last-trick view as a title-chosen policy                                 |
| Card flights and animators   | `CardPlaces`, flights, deal/trick/pass animators driven by schedule data; history/Undo direct moves                      |
| Score sheet                  | Rows from end-hand Action metadata, running totals, title-supplied columns                                               |
| _Later:_ climbing play stack | Successive plays with pass markers, combination grouping, wild interpretation labels                                     |

### 5.3 Riskiest abstractions

1. **Single card vs combination plays.** A "play" is one card in most trick
   games, a typed combination in climbing, and a multi-card _follow by shape_ in
   Sheng Ji. One Play Action shape for all would either be too loose (card list
   with no meaning) or too heavy. Keep trick and climbing engines separate and
   share only the zone transfer and the record envelope.
2. **What a "trick" is.** Trick-taking tricks close after one round; climbing
   rounds close after passes and may span many circuits; matching games have no
   trick. Naming one structure "trick" invites wrong assumptions.
3. **Ranking as a function of state.** Contract, level, declarations and even
   play history (Schweinchen once declared) change order and effective suit. A
   static `rank` field on the card definition would be wrong for DK, Euchre,
   Tractor, Guan Dan.
4. **Interleaved deal and decisions.** Belote, Tractor and Tichu interrupt the deal
   with decisions; a single deal System Action can't cover them.
5. **Side knowledge.** Hidden partners are known to some players and not others,
   and DK deliberately doesn't encode inferences. The platform doesn't offer team
   knowledge policies ([HI]); sides must stay derivable from public facts.
6. **Wild interpretations.** The same cards can form different combinations; the
   player's declared interpretation is part of the Action and must be validated.
7. **Out-of-turn races.** Tichu bombs and Tractor exposures can be claimed by
   several players at once; the sequencing order is a rule.
8. **Disclosure to one other player.** Uno challenges, Armut and Hearts passes
   reveal cards to exactly one non-owner. Current policies cover Owner, Actor and
   public; per-recipient disclosure needs title-specific conformance ([HI]).
9. **Scoring.** Formulas share almost nothing beyond a result row and totals.

## 6. Evidence gaps and open questions

**Dalian Red 5.**

- **Sources.** The posted rules ([PUB-R5]) are a BoardGameGeek geeklist entry; BGG
  refused automated access, so the text used is the copy pasted by the user. The rules
  sheet ([U-R5]) is a player's summary received via Discord. Neither names a governing
  body. The rest are
  online-platform help pages (娱网/pkgame, QQ游戏, 边锋, 同城游) and Baidu Baike. No
  association or local-club text was found. The baike.com (快懂百科) entry supplied
  (wikiid 809721230155731036) refused automated access (HTTP 403) and wasn't read.
  The qcds.com page supplied is a Q&A page on a car-repair site: it opens with the
  Dalian description but then lists the 打红五 rules almost word for word from
  [BK-DR5] (10 cards each, ♥8 opens, 天宣 / 揪 / 揣). It is evidence that online texts
  merge the two games, not a rule source.
- **Settled by [U-R5] and [PUB-R5]**, which agree with each other and with [BK-R5]:
  the special 10 is one marked ♥10 ([U-R5] turns it face up before the shuffle);
  天外天 is a fourth contract; the auction goes once around and the highest claimer
  declares; 8 of a kind is an immediate win at the Shutout stake; the two ♥5s may
  pair; stakes 3 / 5 / 10.
- **Decided with the user (2026-12-17).** Heavenly (天外天): every declarer play,
  the final one included, must be passed by all three opponents in succession; an
  opponent beating it on their turn defeats the contract, and there is no out-of-turn
  reveal. "Unbeatable" ([U-R5]) and "unbeaten" ([PUB-R5]) differ only if an opponent
  holding a beater passes, and the opponents share one goal. No Solo: when the last
  player to play went out with that play, the lead passes to the next player in turn
  order. Neither rule is stated in a source.
- **Not covered by any source:** whether a Solo or Shutout declarer's opponents keep playing
  once one is out (the contract is decided, so presumably not); payments between
  several 8-of-a-kind holders, beyond "they pay each other" ([U-R5]).
- **No hidden partnership** in Dalian: red-5 teams belong to 打红五 and the
  5-player 54-card form ([BK-DR5], [PUB-R5]). **No kitty** either: kitties belong to
  the trick-taking Red 5s (Taihu 红5 [W-H5]; the "1vs3 Tractor variant" [PUB-R5]).

**Guan Dan.**

- Promotion for a 1-2 win: official rules +3 ([GD-R 第二条 12]); Pagat +4 with +3 as
  a variant ([P-GD]). Choose per configuration.
- Failing at A: the official text read here defines "过A" but doesn't include
  Pagat's three-attempts or all-Ace demotion rules. The 2017 Huai'an rules
  (《淮安掼蛋竞赛规则》) were not read.
- The 级差分 conversion table (appendix 3) wasn't read.
- The official text was read in a provincial reproduction (Gansu Qiyuan), not on the
  issuing body's site.

**Dou Dizhu.** The official text was read from a .doc linked by Pagat (titled
竞技二打一扑克竞赛规则); its date and edition weren't confirmed. Kitty reveal before or
after doubling differs between that text and traditional play.

**Tichu.** Only the Fata Morgana English translation (1992, revised 2004) was read.
Abacusspiele's current German edition and any tournament rules were not compared.

**Trick-taking titles relying on Pagat.** Schafkopf (Pagat summarises the 2007
Schafkopfschule rules; neither the Schafkopfschule PDF nor the Bayerischer
Schafkopf-Verein text was read), Sheepshead, Jass (no Swiss federation text found),
Belote (no FFB text found; Coinche not researched in depth), Euchre, Hearts, Spades,
Whist, Oh Hell, Crazy Eights, Big Two, President, Zheng Shangyou, Tractor, Zhao
Pengyou.

**Other primary sources.** Skat: the ISkO read is the DSkV-hosted 2020 upload; a
November 2022 version is referenced elsewhere and wasn't read. Bridge: duplicate
Laws only; rubber-bridge Laws of Contract Bridge not read. French Tarot: FFT
"donnes libres" rules read; duplicate rules not read. Königrufen: Upper Austrian
Tarockcup rules (4/2023) read; other regional cups and the Austrian Final rules come
via Wikipedia. Doppelkopf: TSR read from the local copy used by the DK branch
(Stand 21.02.2026). Uno: one Mattel instruction sheet read; editions differ.

**Open design questions.**

1. Should card IDs encode suit and rank (readable, as both games do) or be opaque
   catalog keys? Regex ID schemas in K and DK suggest readable IDs.
2. Should the trick engine's ranking context be built once per hand (contract,
   level) and updated by declarations, or recomputed per play?
3. How should last-trick review be specified: as a title presentation policy (UI)
   or as a rule in logic?
4. Where does a per-recipient disclosure (pass receiver, Uno challenger) live given
   the current visibility policies?
5. Is a shared auction driver worth it, given K, Skat, Bridge and Tarot each have
   different priority and closing rules?
6. Which title after Königrufen and Doppelkopf best tests the trick engine's
   generality: Skat (3 players, skat, pairwise bidding), French Tarot (Excuse,
   must-overtrump) or Hearts (passing, no trump)? A climbing title (Guan Dan or Dou
   Dizhu) would be needed before any climbing module is designed.

## 7. Sources

**Repository**

- **[D]** [Game Implementation Design](../../docs/DESIGN.md) (State shape, Actions, Turns).
- **[HI]** [Hidden information](../../docs/hidden-information.md); **[HIC]**
  [adoption catalog](../../docs/hidden-information-game-catalog.md); **[HIS]**
  [scenarios incl. Hearts](../../docs/hidden-information-scenarios.md).
- **[UI-I]** [User interaction patterns](../../docs/user-interactions.md).
- **[ADR7]** [Out-of-turn actions](../../docs/adr/0007-out-of-turn-actions.md);
  **[ADR9]** [Sequenced out-of-turn actions](../../docs/adr/0009-sequenced-out-of-turn-actions.md).
- **[C]** Common [turn manager](../../libs/common/src/game/components/turnManager.ts),
  [round manager](../../libs/common/src/game/components/roundManager.ts),
  [auctions](../../libs/common/src/game/components/auctions/).
- **[K]** [games/koenigrufen](../../games/koenigrufen/) and
  [rules interpretations](../../games/koenigrufen/docs/rules-interpretations.md);
  **[K-UI]** [games/koenigrufen-ui](../../games/koenigrufen-ui/) and its
  [visual contract](../../games/koenigrufen-ui/docs/ui-interaction-visual-contract.md).
- **[DK]** `origin/game-doppelkopf:games/doppelkopf` (read with `git show`),
  including `docs/rules-interpretations.md`; **[DK-UI]**
  `origin/game-doppelkopf:games/doppelkopf-ui`.

**Trick-taking**

- **[WBF]** World Bridge Federation, [2017 Laws of Duplicate Bridge](https://www.worldbridge.org/wp-content/uploads/2017/03/2017LawsofDuplicateBridge-nohighlights.pdf). **[P-Bridge]** [Pagat: Contract Bridge](https://www.pagat.com/auctionwhist/bridge.html).
- **[ISkO]** DSkV/ISPA, [Internationale Skatordnung](https://dskv.de/app/uploads/sites/18/2020/08/ISKO.pdf). **[P-Skat]** [Pagat: Skat](https://www.pagat.com/schafkopf/skat.html).
- **[TSR]** Deutscher Doppelkopf-Verband, [Turnier-Spielregeln](https://doko-verband.de/shared-files/11534/) (Stand 21.02.2026). **[P-Doko]** [Pagat: Doppelkopf](https://www.pagat.com/schafkopf/doko.html).
- **[OÖT]** Oberösterreichische Tarockregeln – Königrufen, Version 4/2023 (Raiffeisen/Mühlviertler Tarockcup), linked from [haudum.at Tarockcup service](https://www.haudum.at/de/tarockcup/service.html). **[P-Kö]** [Pagat: Königrufen](https://www.pagat.com/tarot/koenig.html). **[W-Kö]** [Wikipedia (de): Königrufen](https://de.wikipedia.org/wiki/K%C3%B6nigrufen).
- **[FFT]** Fédération Française de Tarot, [Règlement officiel en donnes libres](https://fftarot.fr/assets/documents/ReglementFFT_DonnesLibres.pdf). **[P-FT]** [Pagat: French Tarot](https://www.pagat.com/tarot/frtarot.html).
- **[P-Schaf]** [Pagat: Bavarian Schafkopf](https://www.pagat.com/schafkopf/bavarian.html) (based on the 2007 Schafkopfschule rules). **[P-Shep]** [Pagat: Sheepshead](https://www.pagat.com/schafkopf/shep.html).
- **[P-Jass]** [Pagat: Schieber Jass](https://www.pagat.com/jass/schieber.html). **[P-Bel]** [Pagat: Belote](https://www.pagat.com/jass/belote.html).
- **[P-Eu]** [Pagat: Euchre](https://www.pagat.com/euchre/euchre.html). **[P-He]** [Pagat: Hearts](https://www.pagat.com/reverse/hearts.html). **[P-Sp]** [Pagat: Spades](https://www.pagat.com/auctionwhist/spades.html). **[P-Wh]** [Pagat: Whist](https://www.pagat.com/whist/whist.html). **[P-OH]** [Pagat: Oh Hell](https://www.pagat.com/exact/ohhell.html).
- **[P-Tr]** [Pagat: Tractor](https://www.pagat.com/kt5/tractor.html). **[P-ZP]** [Pagat: Zhao Pengyou](https://www.pagat.com/kt5/pengyou.html). **[W-H5]** [Wikipedia (zh): 红5 (Taihu, Anhui)](https://zh.wikipedia.org/zh-hans/%E7%BA%A25).

**Climbing**

- **[TI]** Fata Morgana, [Tichu rules (English)](https://fatamorgana.ch/media/pages/fatamorgana/tichu/english-rules/ee9126a1b5-1703236359/tichu_e.pdf).
- **[DDZ-R]** 国家体育总局棋牌运动管理中心, 竞技二打一扑克竞赛规则, [copy linked from Pagat](https://www.pagat.com/docs/landlord412005.doc). **[P-DDZ]** [Pagat: Dou Dizhu](https://www.pagat.com/climbing/doudizhu.html).
- **[P-B2]** [Pagat: Big Two](https://www.pagat.com/climbing/bigtwo.html). **[P-Pr]** [Pagat: President](https://www.pagat.com/climbing/president.html). **[P-ZSY]** [Pagat: Zheng Shangyou](https://www.pagat.com/climbing/shangyou.html). **[P-ZF]** [Pagat: Zheng Fen](https://www.pagat.com/climbing/zhengfen.html).

**Shedding and hybrids**

- **[GD-R]** 国家体育总局棋牌运动管理中心 审定, 《竞技掼蛋竞赛规则（试行）》, 2022-09-08, [reproduced by Gansu Qiyuan](http://www.gansuqiyuan.com/show/id/1320.html). **[P-GD]** [Pagat: Guan Dan](https://www.pagat.com/climbing/guan_dan.html).
- **[PUB-R5]** [BoardGameGeek geeklist "Chinese climbing card games", Dalian Red 5 entry](https://boardgamegeek.com/geeklist/295046/chinese-climbing-card-games?itemid=12032374#12032374) (text as pasted by the user; BGG refused automated access) and **[U-R5]** a player's rules summary `Dalian_Red_5.pdf` received via Discord (1 page, 2026-06-16), both recorded in [sources/dalian-red-5.md](sources/dalian-red-5.md).
- **[BK-R5]** [Baidu Baike: 红五（辽宁省大连地区特有的牌类玩法）](https://baike.baidu.com/item/%E7%B4%85%E4%BA%94/569821). **[PK-R5]** [娱网棋牌 (pkgame): 大连红五 游戏介绍](http://www.pkgame.com/help/Mygame/DLHWD.htm), same text as its [game page](http://www.pkgame.com/news.php?ac=ShowGameInfo&nid=83). **[QQ-R5]** [QQ游戏: 大连红五](https://qqgame.qq.com/app/gamedetail_179.shtml). **[BF-R5]** [边锋: 红五游戏中特殊十有什么作用](https://wap.gameabc.com/project/201911/568.html). **[TCY-R5]** [同城游: 红五游戏规则介绍重点](https://m.tcy365.com/news/d20840.html). **[BK-DR5]** [Baidu Baike: 打红五](https://baike.baidu.com/item/%E6%89%93%E7%BA%A2%E4%BA%94).
- **[P-C8]** [Pagat: Crazy Eights](https://www.pagat.com/eights/crazy8s.html). **[UNO]** Mattel, [UNO instruction sheet (30th anniversary edition)](https://service.mattel.com/instruction_sheets/42885-0920_Uno_30th_Instr.pdf).
- **[P-CN]** [Pagat: Card games in China](https://www.pagat.com/national/china.html).

This catalog reads rules; it doesn't execute any reference implementation or
certify every rule of every title. Where it relies on Pagat, it says so; where
sources disagree, both readings are recorded above.
