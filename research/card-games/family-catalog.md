# Card-game family catalog

This is a research catalog for designing a shared card-games logic library
(`libs/card-games`) and UI library (`libs/card-games-ui`). It follows the 18xx
approach in [development slices](../18xx/development-slices.md) and the
[18xx design rule](../../docs/agents/18xx-design.md): survey every mechanism across
the researched titles, record the variation, note the titles that lack it, and only
then propose candidate modules. The rules described here are **evidence for
requirements, not implementation templates**. No library interface is committed by
this document.

Königrufen (`games/koenigrufen`, `games/koenigrufen-ui`) and Doppelkopf
(`games/doppelkopf`, `games/doppelkopf-ui`), both released in beta, are the first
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

| Family       | Play unit                                                     | A "trick" or round ends when                              | Typical goal                     |
| ------------ | ------------------------------------------------------------- | --------------------------------------------------------- | -------------------------------- |
| Trick-taking | One card per player per trick (several cards: Sheng Ji, §3.9) | Every player has contributed once (exceptions in §3.10)   | Win tricks, card points or avoid |
| Climbing     | A card or a typed combination that beats the last play        | All other active players pass in succession               | Go out first (or win points)     |
| Matching     | A card that matches the top of a pile (rank/suit/colour)      | Never: one continuous pile; draw when unable or unwilling | Go out first                     |

Pagat files climbing games under "Shedding and Accumulation Games" because their
goal is to go out ([P-GD], [P-DDZ]). This catalog keeps climbing separate because
its _mechanics_ (typed combinations, multi-round tricks closed by passes) differ
far more from Crazy Eights than its goal does. **Shedding** (getting rid of one's
cards first) is therefore a goal here, not a family: climbing and matching games
usually share it, and the glossary calls it Going Out.

**Naming note.** "Ladder climbing" (BoardGameGeek's mechanic name, common in reviews of
designer games such as Scout) and "climbing" (Pagat's family name) are the same family;
no source found distinguishes them. One sequence of plays closed by passes is a
**Climb** in the [Card Game Family glossary](../../libs/card-games/CONTEXT.md), though
rulebooks often call it a trick.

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
  the hand into one against three with a declared goal ([PUB-R5], [BK-R5],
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
declarations (§3.5) are the closest researched case. Bezique's melds, which stay on
the table and can still be played to tricks (§2.1), are the nearest traced case.

**Designer games (evidence only).** §2.4 profiles modern commercial card games:
the evidence games the maintainer named in the review of PR #373 (The Crew, Wizard,
Skull King, Scout, Hanabi, a drafting game) and designer games the user asked for.
They stretch the shared interfaces in ways the traditional games don't: a play of
several cards, suit strength that changes during the hand, "must not follow", hands
everyone sees except their owner, and hands whose order is fixed. They are
**evidence for requirements only**. As with Tichu, no code, names, card names or art
from them may enter the repository, and nothing here copies their rules text beyond
short phrases.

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
**Contract** each player bids tricks once, partners' bids add up to the side's
target; Nil (bonus/penalty) is an individual bid, and the Nil player's tricks
usually don't count toward the partner's bid, though they count as overtricks
("bags") for the side (variants count them for the bid); Blind Nil is bid before
looking at one's cards, often only by a side 100 behind, then two cards are exchanged
face down with partner · **Trump** spades,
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

**Coiffeur Jass (Coiffeur-Schieber)** — **Pl** 3, or 4 · **Deck** 36, card points and
trump order as Schieber · **Deal** all, in threes · **Contract** every player (at four in
pairs, every side) must play **each contract once**: Forehand chooses one still open to
them or passes on, and must choose if all pass; whoever has none left is skipped ·
**Trump** a suit, or none: Obenabe (high wins), Undenufe (low wins), **Slalom** (the two
alternate trick by trick), **Gustav** (at three, six tricks one way, then six the other); a Joker
may be any of them · **Unit** single card · **Follow** as Schieber · **End** 12 tricks at three,
9 at four; 157 per hand. Sources: [P-Coif]; the three-player game is implemented in
[CJ].

- **Three players:** declarer against the other two; ten contracts each, 30 hands. The
  declarer's card points go on a slate, and only when a contract's row is complete does
  its highest score earn sticks and its lowest potatoes (1 to 3); taking every trick, or
  none, pays at once. Ties are cut for.
- **Four players:** usually fixed pairs with eight contracts per side (four suits,
  Obenabe, Undenufe, two Jokers), 16 hands; tens of points × 1 to 8 by contract, highest
  total wins. Also played all against all, 32 hands; Slalom and Gustav are optional.

**Mittlere Jass** — **Pl** 3 · **Deck** 36, card points and trump order as Schieber ·
**Deal** all, in threes · **Sides** individual · **Contract** — · **Trump** **none at
first**: the first card played by someone who can't follow makes its suit trump for that
trick and the rest of the hand, which also **revalues cards already won** (Under 20,
9 14); if everyone follows to the end there is no trump and the 8s count 8 · **Unit**
single card · **Follow** suit until there is a trump, then suit or trump; undertrumping only
when void in the led suit · **End** 12
tricks, 157 · **Score** the **middle** total loses: checked in order, all tricks, no
trick, 100 points or more, a tie, then the middle score; paid in sticks and potatoes ·
**Match** 12 hands · **Hidden** hands · **OOT** —. Its parent **Molotow** is the
four-player game (the middle two lose), and **Plus-Minus** plays the same way to 7
sticks. Sources: [P-Mit].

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

**Vira** (Sweden, Boston group) — **Pl** 3; at four, the player to the dealer's right
sits out · **Deck** 52 · **Deal** 13 each in packets, leaving a 13-card stock; a card
exposed from the spare pack names the hand's Preference suit, and the other suit of
that colour is Second Preference · **Sides** declarer against two · **Contract** forehand
must open; each bid names one of about 40 ranked contracts (the usual table) and must be
higher; a passer is out; forehand may hold an equal bid; a suit bid is outbid by the same
bid "in colour", then in Preference; some bids may leave their level open until the
auction ends · **Exchange** the contract sets who uses the stock: the declarer takes all
of it, or changes some cards, or none, and the defenders in turn may change up to what is
left. After a partial change the declarer plays, **surrenders**, or pays to **change
again** · **Trump** named, or chosen among one to three cards turned from the stock; none
in misär · **Unit** single card · **Follow** suit, else any · **End** 13 tricks, or 12 or 11
where a misär declarer first discards: the defenders are left with unplayed cards ·
**Score** win, simple loss (short by one) or codille (short by two or more), paid with a
**pool** kept between hands, plus side payments that depend on the trump suit ·
**Hidden** hands, stock, discards; open misärs lay the declarer's hand down before or
after the defenders' exchange; in the highest one the defenders may **show each other
their cards** and confer · **OOT** —. Groups play different bid tables, and "Vira in
Levels" ranks contracts in tiers of equals. Sources: [P-Vira], [IV].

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

**Two-player trick-and-draw games.** The next three deal short hands and refill
them from a stock after every trick, so cards keep entering hands during play.

**Schnapsen** (Sixty-six family) — **Pl** 2 · **Deck** 20 (A, 10, K, Q, J), card
points A 11, 10 10, K 4, Q 3, J 2 · **Deal** 3, turn a card for trump, 2; the rest is
a talon laid crosswise on the trump card, which stays visible · **Draw** after each
trick, winner draws first, loser second; the last face-down card goes to the winner
and the turned trump to the loser · **Trump** turned card; the trump Jack may be
exchanged for the turned card by the player about to lead, while the talon is open ·
**Follow** none while the talon lasts; once it is exhausted or **closed**, follow
suit and beat if possible, else trump · **Closing** the player to lead may turn the
trump card face down: no more drawing, strict rules apply, and the closer must reach
66 · **Marriages** K + Q of a suit (40 in trumps, 20 otherwise) declared by the
leader, who leads one and shows the other; the points count only once the declarer
has won a trick · **End** a player claims 66 just after winning a trick or declaring a
marriage; a false claim scores for the opponent · **Score** 1/2/3 game points by the
opponent's points and tricks (Schneider, Schwarz), counting down from 7 · **Hidden**
hands, talon; the turned trump and shown marriage partners are public; players must
count points in their heads. Sources: [P-Schn].

**Bezique** — **Pl** 2 · **Deck** 64: two 32-card packs (Pagat's worked rules use
one 32-card pack and 6-card hands; the 64-card hand size wasn't verified, §6) ·
**Deal** short hands, turn a card for trump · **Draw** after each trick, winner first
· **Follow** none until the stock is exhausted, then follow and win if possible, else
trump · **Melds** after
winning a trick, the winner may declare melds (four of a kind, marriages, the
Bezique of ♠Q + ♦J, trump sequence); melded cards stay face up on the table, still
belong to the player's hand and can be played to tricks from there; when the stock
runs out they return to the hand · **Score** melds plus Aces and Tens won ("brisques"),
last trick · **Hidden** hands, stock; melds public. Sources: [P-Bz] (rules of the
32-card relative and the Bezique meld table on the same page).

**German Whist** — **Pl** 2 · **Deck** 52 · **Deal** 13 each; the stock's top card is
face up and the first one sets trump · **Draw** the trick winner takes the face-up
top card, the loser the next card face down, unseen by the winner; the next top card
is turned up · **Follow** suit, else any (Pagat notes the follow rule can't be
enforced face to face during the drawing stage; online it can) · **End** 13 tricks
with drawing, then 13 without; only the second 13 count · **Score** majority of the
last 13 tricks. Sources: [P-GW].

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

### 2.3 Climbing hybrids and matching games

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
the 5s, 10s, J, Q, K, A, 2 and the jokers, 8 of each rank plus 4 jokers ([PUB-R5], [BK-R5]; [PK-R5] and [QQ-R5] say "10 and above" while ranking 5s) ·
**Deal** 15 each; one ♥10 is the special 10, marked ([PUB-R5]; ♥10 also [BK-R5], [BF-R5]) ·
**Ranking** ♥5 > big (red) joker > small (black) joker > other 5s > 2 > A > K > Q >
J > 10; the ♥5 plays only as a single or paired with the other ♥5 ([PUB-R5]) · **Contract** once around from the special-10 holder: 不独 No Solo, 独牌
Solo (go out before any opponent), 天独 Shutout (go out before any opponent plays a
card), 天外天 Heavenly; a later speaker may only claim a higher contract; Heavenly
ends the auction; the highest claimer is declarer and leads ([PUB-R5],
[BK-R5]) · **Heavenly** Shutout, and the declarer's final play must stay unbeaten ([PUB-R5]); "the biggest, last included" ([BK-R5]); exactly when it fails is open (§6) · **Sides** declarer against three; otherwise individual ·
**Unit** single, pair, 3–7 of a kind ("同张"), run of 4–5 singles, 3+ consecutive
equal groups (pairs, triples, …); runs use only 10–A, no 2s ([PUB-R5]) ·
**Beat** same type, size and structure only; no bombs, no cross-type beating ·
**Round** beat-or-pass, passing doesn't lock out; when the others pass, the last
player to play leads; players out are skipped ([QQ-R5]); if that player went
out with the play, no source says who leads (§6) · **Lead** declarer; the special-10 holder if nobody
declares · **End** declarer's condition decided, or
three players out · **Score** No Solo +2 / +1 / −1 / −2 by finishing order; contracts
staked against each opponent: Solo 3, Shutout 5, Heavenly 10 (declarer ±9 / ±15 /
±30) ([PUB-R5], [BK-R5]) · **Special** 8 of an ordinary rank (10–2) isn't
playable; dealt to a player, it ends the round as an immediate win at the Shutout
stake of 5 ([PUB-R5], [BK-R5], [PK-R5]); eight 5s don't count because the ♥5
stays separate ([PUB-R5]); one platform redeals ([BF-R5]) · **Hidden** hands · **OOT** —.
Sources: [PUB-R5], [BK-R5], [PK-R5], [QQ-R5], [BF-R5], [TCY-R5]. None is a
federation rule.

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

### 2.4 Designer games (evidence only)

Commercial designs, read as evidence for requirements only (§1): no code, names,
card names or art from them may enter the repository. Most were read in RulesPal's
transcriptions of the publisher rulebooks ([RP]); three only in reviews or a player's
summary, as noted. Profiles keep to what matters for the libraries: **Pl** ·
**Deck** · **Unit** · **Follow** · **Win** · **Score** · **Unusual** · **Hidden**.

#### Trick-taking

**Potato Man** — **Pl** 2–5 · **Deck** 52 in four colours with different number
ranges (5–18, 4–16, 3–14, 1–13) · **Follow** _must not follow_: each colour may
appear only once in a trick (at five players one colour may appear twice, but never
two of the lowest specials); a player holding only colours already in the trick ends
the hand at once, shows their hand, and the unfinished trick is discarded · **Win**
highest number; a later equal card beats an earlier one; the three lowest cards of
one colour beat the three highest of another whenever both are in the trick ·
**Score** the winner takes a token card of the winning colour from a finite public
supply (a fallback token when that colour runs out); most tokens over one hand per
player · **Unusual** at two players a trick is four cards with the players
alternating, so each plays twice per trick, refilling after each card from their
own face-down draw pile · **Hidden** hands, personal draw piles, unused cards.
Sources: [RP-PM].

**Dog Tag Trick** — **Pl** 3–5 · **Deck** 36, values 1–10 with icons that break ties;
one card reads 5 or 10 by orientation · **Unit** one or two cards, announced as an
"event": three two-card events (equal pair, low consecutive pair, pair summing to a
multiple of five) and one one-card event · **Follow** none; the leader's card count
and event decide who competes; after a one-card lead, a later two-card play opens a
two-card event · **Win** no single winner: first and second place in the two-card
event and first in the one-card event score (low wins in some events, high in
others) · **Score** 3/1/1 (last trick 5/–/1) · **End** when a hand is empty ·
**Hidden** hands. Sources: [RP-DTT].

**Boast or Nothing** — **Pl** 3–5 · **Deck** three colours 1–7 plus "pass" cards ·
**Follow** suit, else any; a pass card is always lowest and never wins (a review says
it lets a player sit out a trick without showing whether they could follow) · **Win**
one colour: highest; mixed: highest of the colour on top of a three-token "rank
tower", else of the middle colour · **Variable hierarchy** after each trick the
winning colour's token moves to the bottom, so suit strength changes every trick ·
**Score** over 7 tricks, the exact target (3/2/1 tricks at 3/4/5 players) scores 1,
no tricks scores 2. Sources: publisher description ([BON-D]) and a review ([OG-BON]);
the rulebook wasn't read (§6).

**The Green Fivura** (reissued as _Fives_) — **Pl** 3–4 · **Deck** four suits, one
of them trump; every card's back shows the same special 5 · **Unit** one card, face up
or **face down as that 5** · **Follow** suit; a face-down 5 belongs to its own suit,
so it is allowed only when the player has no other card of the led suit (the played
card may be the last one); a review says this is checked at the end of the trick; at
most one face-down 5 per trick · **Win** trump, else led suit; the winner stacks the
trick with their winning card on top · **Score** the sum of one's winning cards; the
player closest to 25 scores most, over 25 busts (the penalty differs between sources)
· **Hidden** a face-down card's real identity. Sources: two reviews ([WEM-GF],
[OG-F]); the rulebook wasn't read (§6).

**Shut the Books** — **Pl** 3–4 · **Deck** 60 numbered cards in several colours ·
**Contract** in turn, each player lays 0–5 hand cards face up as "prediction cards";
each predicts one trick won with a card matching its colour _or_ number · **Follow**
suit; one colour is trump (red in the rules read; a review of the English edition
describes a different trump colour and an exception, §6) · **Win** trump, else led
suit · **Unusual** the winner files each won trick under a matching prediction card
of their choice (winning off-suit with a trump may count as the led colour);
predictions shorten hands, so hands are unequal and the hand ends when any player
runs out · **Score** exact 4, one off 2, else −1 per trick off · **Hidden** hands;
predictions public. Sources: [RP-STB].

**Trick to the Future** — **Pl** 2–5 · **Deck** 36: four suits 0–8, one of them
trump (removed at two players) · **Unit** one card, optionally re-valued by rotating
it and/or placing fuel tokens on it, so it reads one of the values printed on its
edge · **Follow** suit · **Win** trump, else led suit; the later of equal cards wins;
the winner also collects the spent tokens · **Score** target = tokens left unspent at
the round's end: more tricks than that scores 0, exactly that doubles, no tricks
scores per empty token space · **Unusual** the holder of a named card leads first ·
**Hidden** hands; tokens public. Sources: [RP-TTF].

**Schadenfreude** — **Pl** 3–5 · **Deck** four suits −3…9 plus two jesters (0 and 10) belonging to every suit · **Follow** suit; jesters count as the led suit and may
always be played; after a jester lead the next suited card sets the suit · **Win**
the **second-highest** card of the led suit (a lone card of the led suit wins) ·
**Disposal** the winner keeps only their own card and the cards that didn't follow;
the rest are discarded; won duplicate values cancel out · **Score** sum of kept
values; whoever passes 40 ends the game and can't win. Sources: [RP-SF].

**Trick of the Rails** — **Pl** 3–5 · **Deck** 50 cards, five companies 1–10 with
station values · **Follow** suit · **Win** highest of the led company · **Unusual** a
public "trick lane" row decides each trick's effect: either the winner takes the lane
card as a share and every other played card becomes its player's own share, face up
in front of them, or the winner places a lane card and every played card extends its
company's public railway row · **Score** shares × company value · **Variant** fixed
teams at four · **Hidden** hands only. Sources: [RP-TotR].

**American Bookshop** — **Pl** 3–5 · **Deck** four colours: two 0s and 1–11 ·
**Follow** colour · **Trick** players announce the running sum; the player whose card
brings it to a limit (14/16/17 at 3/4/5 players) wins at once and **later players
don't play**; otherwise the highest card of the led colour wins (first of equal 0s) ·
**End** when someone plays their last card; the others then each secretly choose any
number of hand cards, all reveal together and add them to their winnings · **Score**
per colour: the sole majority holder +1 per card, everyone else −1 per card · **Note**
the rulebook's example uses 13 where its text says 14. Sources: [RP-AB].

**Texas Showdown** (originally _Strife_) — **Pl** 3–6 · **Deck** 60 in eight colours
of different sizes and number ranges · **Follow** play a colour **already in the
trick** if able, else any · **Win** highest card of the colour with the most cards in
the trick (tie: highest among the tied colours); a winner who won with a colour's top
card chooses the next leader · **Score** 1 penalty per trick, to a threshold ·
**Hidden** hands. Sources: a player's rules transcription ([HAM-TS]); no publisher
text read (§6).

**Yokai Septet** — **Pl** 3–4 (four in fixed partnerships) · **Deck** 49: seven
suits of seven with different rank ranges; one card beats everything · **Deal** 12
each, the last card turned for trump; each player passes 3 to partner (three players:
16 each, individual, pass 3 left) · **Follow** suit · **Win** the top card, else trump,
else led suit · **End** _mid-hand_ when a team holds 4 of the seven 7s, or has taken 7
tricks with 3 or fewer of them (the opponents win); otherwise the team holding the
lead marker after the last trick wins · **Score** only the round winners score, from
captured 7s, the trump suit's excluded · **Variant** two copies of the 7s, trump set
by the first lead, one card passed to each other player. Sources: [RP-YS].

**3 Tricky Pigs** — **Pl** 3–5 · **Deck** 62: three pig suits and a wolf suit,
numbered to 31, plus modifier cards · **Contract** each secretly chooses one of four
bid cards (no tricks / exactly 2 / 3 or more / most), face down until scoring ·
**Unit** one card plus up to two modifiers (one of each kind) that raise its rank;
modifiers can't be played alone · **Follow** suit; the first lead must be a pig;
wolves can't be led until one has been played as a discard (or the leader has
nothing else) · **Win** the **lowest** card, unless any wolf is in the trick, then the
highest; ties go to the later card · **End** when the leader holds no pig or wolf
(modifiers only) · **Score** 1 per trick, −1 per unplayed modifier, bid bonuses.
Sources: [RP-3TP].

**12 Chip Trick** — **Pl** 2–4 · **Deck** 12 (16 at four) numbered chips in two
colours; the colour shows on both sides · **Hand** 2 of each colour; values hidden,
colours public · **Follow** none · **Win** highest (earlier of equals) ·
**Redistribution** the winner gathers the trick; starting with them, each player
takes one chip back (red first while any remain); the winner's goes face up in front
of them, out of play; the others go back into hands, so **played chips return to
hands with publicly known values** · **End** when the next leader has nothing left;
the four chips in front of each player are summed, 21 or less, closest wins ·
**Two players** a dummy seat with a fixed procedure. Sources: [RP-12CT].

**Luz** — **Pl** 3–5 · **Deck** five colours 1–12 (scaled to player count); a card's
colour shows on both sides, its value only on the front; one colour is trump · **Deal**
10 each; each player sorts their hand by colour and value, marks which end is high,
and passes it face down to the left; the receiver holds it **facing outward**, seeing
only colours, never their own values · **Contract** each bets a trick count, with an
optional "safety" allowing one more · **Follow** colour · **Unit** a card chosen by
position, its value unknown to its holder until played · **Hidden** every player sees
every hand's values except their own; the passer has seen the hand they passed; won
tricks and unused cards may not be examined · **Score** bet made: 10/20/30/40 by deal
(half with the safety); missed: −5 per trick off. Sources: [RP-LUZ].

**The Crew (The Quest for Planet Nine)** — **Pl** 2–5, cooperative · **Deck** 36 in
four colours 1–9 plus four trump "rockets" · **Follow** suit · **Tasks** task cards are
taken by players; the mission succeeds only if each task's card is won by its
player, some in a set order; it fails as soon as one can't be met · **Communication**
once per mission, before a trick, a player puts one hand card face up in front of
them (still part of their hand) with a marker saying it is their highest, only or
lowest card of that colour, which must be true · **Distress** a mission may be played
with each player passing one card to a neighbour · **Two players** a dummy of seven
face-down cards each covered by a face-up card, played by the commander · **Hidden**
hands; communicated cards public; no talk about cards. Sources: [RP-CREW].

**Wizard** — **Pl** 3–6 · **Deck** 60: four suits 1–13, four Wizards, four Jesters ·
**Deal** rising hand sizes; the next card sets trump (a Jester: none; a Wizard: the
dealer chooses after looking); the last deal uses all cards, no trump · **Contract**
everyone bids an exact trick count in turn; an optional rule stops the last bidder
making the total even in some situations · **Follow** suit, but Wizards and Jesters may
always be played; a Wizard lead frees the trick; after a Jester lead the next suited
card sets the suit · **Win** first Wizard, else highest trump, else led suit; Jesters
lose (the first wins an all-Jester trick) · **Score** exact bid bonus, else a loss per
trick off. Sources: [RP-WIZ].

**Skull King** — **Pl** up to 8 · **Deck** four suits 1–14, one of them trump, plus
special cards (pirates, a king, mermaids, escapes, a card whose holder chooses on
playing it to use it as a pirate or an escape; optional extras) · **Contract** bids
revealed **simultaneously** with fingers · **Follow** suit; special cards may always
be played; a special lead frees the trick · **Win** a cycle among specials (pirate
beats mermaid, king beats pirate, mermaid beats king), else trump, else led suit;
first of equal specials wins; with an optional card **nobody wins** the trick and the
would-be winner leads; another optional card strips special powers from the trick ·
**Score** exact bid bonus with capture bonuses for particular cards, else a loss ·
**Hidden** hands; bids until the reveal. Sources: [RP-SK].

#### Climbing

**Of What's Left** — **Pl** 3–4 · **Deck** 2–13 in 3 or 4 suits, plus one wild and
one optional special card dealt to each player · **Unit** single, set of any length,
suited run of any length; a wild's suit and rank are announced when played · **Beat**
same type and size, higher; passing doesn't lock out · **Unusual** at 5 cards or fewer
a player may not pass while able to play; special cards (beat-all single, pass the
lead, a wish) are modelled on Tichu's · **End** at once when someone is out · **Score**
−1 per card held; players at 5 or fewer gain their lowest rank. Sources: [RP-OWL].

**Five Three Five** — **Pl** 2–6 · **Deck** 1–5, 7–9, 11–15 in 4–5 copies, with
penalty points · **Unit** a meld of 1–3 cards: single, set or run · **Actions**
_overwrite_ (same type and size, stronger, covering the previous cards; runs rank
reversed) or **_add_** (extend the shared central meld so that it stays one set or
one run, up to five cards); passing doesn't lock out · **Round** ends when all others
pass, when all copies of a number are in the meld, a five-card run is made, or any 8
is overwritten or added · **Two players** two hands each, the second set aside unseen
for the second half · **Score** points of cards left when someone is out. Sources:
[RP-535].

**LOOP** — **Pl** 4–6 · **Deck** 78: 1–13 × 6 (scaled) · **Unit** single, 2–4 of a
kind, 2–4 in sequence · **Beat** same type and size with at least one card higher —
or **lower** while the direction token is flipped; each player plays into their own
area · **Unusual** each player sets 2 cards aside face down; revealing a set-aside 8
flips the direction mid-round; playing an 8 makes every opponent skip a turn and
clears the table; each hand is bound to a scoreboard and the pair passes left every
round, so every player plays every hand · **Score** by finishing order per board.
Sources: [RP-LOOP].

**Panda Spin** — **Pl** 2–5 · **Deck** five suits of 13 two-ended cards plus one
special card per suit; only the upper half counts, the reverse is stronger or carries
a symbol · **Unit** single, set, run, sets of runs, bombs (4+ of a kind) · **Pass**
locks the player out of the trick; a passer who played only plain-side cards turns
them round and **takes them back into hand**, otherwise discards them · **Special**
symbols take a point from the previous player, turn a hand card round, discard,
or act as wild; a special card wins the trick outright · **Score** going out scores
the largest remaining hand (capped). Sources: [RP-PS].

**Hachi Train** — **Pl** 3–5 · **Deck** 40 (1–8 × 5, scaled) plus two-rank special
cards drawn during play · **Hand order** may never be changed; several equal cards
can be played together only if adjacent in hand · **Beat** more copies beats fewer;
equal counts compare rank · **Exchange** a player who beats the field **takes the
beaten cards into their hand** at positions of their choice (unless going out) ·
**Pass** draw a special card, may play again later · **End** the last player still
holding cards loses assets. Sources: [RP-HT].

**Maskmen** — **Pl** 2–6 · **Deck** six colours × 10 · **Unit** 1–3 cards of one
colour · **Beat** a colour already known to be stronger with the same count, or a
colour of **not yet known strength with one more card**, which records that it beats
the previous colour; the strength order is **established during play** as a partial
order (markers in one or more chains) kept for the whole season · **Pass** locks out
for the round · **Score** finishing order, +2/+1/−1. Sources: [RP-MM].

**Henhouse** — **Pl** 3–5 · **Deck** 64 (1–9 in four suits defined by two traits) plus
two wilds per player held **face up in front of them** · **Unit** single, set, run of
2–4; a "henhouse" of two consecutive pairs beats any other type · **Beat** same type
and size, higher, or the same value with all cards matching both traits · **Powers**
a shared face-up row of power cards: on their turn a player may take one, which lets
them play lower, or remove one card of the current combination and beat the smaller
size; each taken power costs a point · **Pass** doesn't lock out · **Score** finishing
order. Sources: [RP-HH].

**Scout** — **Pl** 2–5 · **Deck** 45 cards with a different number at each end ·
**Hand order** may never be changed; the whole hand may be turned round once, at the
start · **Unit** one card or adjacent cards forming a set or a run · **Beat** more cards
beats fewer, sets beat runs, then the lowest number · **Scout** instead of beating,
take an end card of the current set into one's hand at any position, either way up;
its owner scores a chip · **End** when a hand is empty or play returns to the current
set's owner. Sources: [RP-SC].

**Haggis** — **Pl** 2–3 (partnership and one-against-the-rest modes for more) · **Deck**
2–10 in four or five suits, plus J, Q and K for each player held **face up in front of
them**; a few cards are set aside unseen for the first player out · **Unit** single, set,
suited run of 3+, run of sets in the same suits; the J, Q and K are wild for lower ranks ·
**Beat** same type and size, higher; bombs (odd ranks 3-5-7-9 in four suits, combinations
of J, Q and K, 3-5-7-9 in one suit) beat everything, in turn only · **Pass** doesn't lock
out · **Bet** 5, 15 or 30 on going out first, at any time before one's own first card ·
**Unusual** a trick won **with a bomb** goes to an opponent, chosen by the winner ·
**Score** 5 per card in the fullest opposing hand when going out, captured cards, bets.
Sources: [RP-HAG].

**Chimera** (Ralph Anderson; Pagat's invented game of the same name is an unrelated
whist variant) — **Pl** 3 · **Deck** 54: 1–12 four times (suits mean nothing), four
unranked high cards, a top single, and a card just below it that is wild in straights
only · **Contract** auction of 20, 30 or 40; passers may bid again; a second passed-out
deal forces a bid of 20 · **Sides** the winner against two, for that hand only, each
scoring alone · **Exchange** the winner adds the three-card kitty and **discards nothing**
(20 cards against 17); the defenders swap 0, 1 or 2 cards simultaneously, **as many as the
bid sets** · **Unit** 14 types, including triples, runs of triples and fours with attached
singles or pairs · **Beat** same type and length, higher; four of a kind beats other types
and the two special cards together beat everything, in turn only · **End** at the first
out · **Score** twice the bid, plus bonuses for each bomb played and for an opponent who
never played; if beaten, the bid is lost; captured 2s and 11s score for whoever took them.
Sources: [RP-CHI], [OG-CHI].

#### Other

**Hanabi** — **Pl** 2–5, cooperative · **Deck** 50 in five colours · **Hidden** each
player holds their hand **facing outward**: they see every hand except their own ·
**Turn** give a clue (all of one player's cards of a colour or a number), play a card,
or discard one; play and discard draw a replacement · **Score** fireworks built.
Sources: [RP-HAN].

**Sushi Go** (a drafting game) — **Pl** 2–5 · **Turn** everyone **simultaneously**
picks one card face down, all reveal, and each **passes the rest of their hand** to the
neighbour; a card in one's tableau lets a player take two picks later · **Score**
tableau sets per round. Sources: [RP-SG].

## 3. Mechanism catalog

Each mechanism lists what is common, the variations, titles lacking it, and the
implications for a shared library: data to represent, likely hooks, hidden
information and Undo. "K" and "DK" name the current Königrufen and Doppelkopf
implementation.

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
| Points depend on contract         | Jass (Obenabe/Undenufe make 8s worth 8), Mittlere (known only once a trump appears, and then for cards already won), Belote (trump vs plain), Doppelkopf extra points by card in trick                                          |
| Non-additive counting             | Königrufen and Tarot count cards in groups of three with a deduction ([K] `cards.ts` `cardPoints`, [FFT])                                                                                                                       |
| Named specials with unique powers | Tichu (Mah Jong, Dog, Phoenix, Dragon), Tarot Excuse, Uno action cards                                                                                                                                                          |
| Rank depends on hand state        | Guan Dan level rank, Tractor trump rank, Doppelkopf Schweinchen once declared                                                                                                                                                   |
| Suits of different sizes          | Potato Man, Yokai Septet, Texas Showdown: each suit has its own number range ([RP-PM], [RP-YS], [HAM-TS])                                                                                                                       |
| Cards outside or across suits     | Wizard Wizards and Jesters, Skull King specials; Schadenfreude jesters in every suit; modifier cards that are never played alone (3 Tricky Pigs)                                                                                |
| Two-sided cards                   | Scout and Panda Spin (value by which end is up), Luz and 12 Chip Trick (colour on both sides), The Green Fivura (every back is a playable card) ([RP-SC], [RP-PS], [RP-LUZ], [RP-12CT], [OG-F])                                 |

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
- **Varying hand size:** Oh Hell and Wizard change it every deal; Zheng Shangyou and
  President allow unequal hands; Shut the Books makes hands unequal by the cards
  each player lays out as predictions.
- **Hands not seen on the deal:** Spades Blind Nil is bid before looking; Luz
  hands are sorted and passed on, then held facing outward; Hachi Train and Scout
  hands are picked up in dealt order and may not be rearranged; Five Three Five's
  two-player game deals each player a second hand set aside unseen (§3.20).
- **Set-aside cards:** talon/skat/kitty/blind/chien (Skat 2, Sheepshead 2–4,
  Königrufen 6, Tarot 6 or 3, Dou Dizhu 3, Tractor 8); unused cards (Euchre 3).
- **Redeal conditions:** Doppelkopf five nines (house) and "Neu geben"; Tarot petit
  sec ([FFT]); Dou Dizhu all pass ([DDZ-R 第六条]); Hearts none; Dalian Red 5 eight
  of a kind (an immediate win in [PUB-R5], [BK-R5]; a redeal on one platform); Schafkopf dealt all Obers+Unters wins.
- **Dealer rules:** Skat's four-player dealer sits out; Tarot five-player "mort"
  ([FFT]); Belote never shuffles; the same dealer deals again after a non-counting
  hand (DK `passDeal`).
- **Duplicate:** Bridge boards and Dou Dizhu tournaments replay identical deals
  at several tables ([WBF Law 6], [DDZ-R]).

**Lacking.** Nothing lacks a deal. Drawing _during_ play is **not** specific to
matching games: the two-player trick-and-draw games (Schnapsen, Bezique, German
Whist) refill hands from a stock after every trick, Potato Man's two-player game
draws from personal piles after every card, Hanabi draws after each play or discard,
and Hachi Train draws on a pass. §3.19 covers drawing and cycling decks; Rummy draws
too (deferred).

**Implications.** Shuffling uses the protected PRNG; drawing from a shuffled
deck consumes neither stream ([HI] Randomness). Physical packet order doesn't change
fairness after a shuffle but matters for animation; DK deals contiguous slices (DK
`gameState.ts` `dealHand`) while K follows packets. A deal schedule hook (who gets
how many, where the talon goes, where decisions interrupt) serves both logic and
the deal animator. Interrupted deals mean "deal" can't be one System Action in every
title: Tractor's trump exposure and Belote's bidding happen between distributions.
Each partial distribution is a reveal to its recipients. Redeal checks are a
post-deal hook that may show cards (DK shows five nines to everyone). A public
count of deals, including hands dealt again, lets the table and its animation tell one
deal from the next (DK `dealCount`).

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
| Stock use set by the contract            | Vira: declarer takes all, part or none; the defenders in turn change up to what is left; a second paid change or surrender ([P-Vira])                                                                               |
| Exchange size set by the winning bid     | Chimera: the defenders swap 0, 1 or 2 cards with each other; the kitty goes to the bidder, who discards nothing ([RP-CHI])                                                                                          |
| Dealer takes the turned card             | Euchre (dealer discards one), Belote (taker gets it)                                                                                                                                                                |
| Excuse compensation                      | Tarot: Excuse returns to its owner's side, who give a low card instead ([FFT]) — an exchange _during_ play                                                                                                          |
| Pass to partner                          | Yokai Septet: 3 cards to partner, simultaneously ([RP-YS]); The Crew distress signal: one card to a neighbour ([RP-CREW])                                                                                           |
| Whole hand changes owner                 | Sushi Go: after each pick the rest of the hand passes on ([RP-SG]); Luz: sorted hand passed left, then held facing outward ([RP-LUZ]); LOOP: hand and its board pass left each round ([RP-LOOP])                    |
| Played cards back into hands             | 12 Chip Trick: each player takes one played chip back, red first ([RP-12CT]); Hachi Train: the beater takes the beaten cards ([RP-HT]); Panda Spin: a passer takes back plain-side cards ([RP-PS])                  |
| Take from a public combination           | Scout: take an end card of the current set into one's hand ([RP-SC]); Schnapsen: trump Jack swapped for the turned trump ([P-Schn])                                                                                 |

**Variations.** Selection constraints (Kings and Trull never laid away; Tarot no
Kings or bouts; Guan Dan tribute must be the highest card; return ≤ 10); who sees
what (laid-away trumps shown in K and Tarot; Dou Dizhu kitty public or not; Tractor
buried cards hidden; Guan Dan tribute face up); simultaneity (Hearts, Tichu) versus
sequence (Armut offers in turn); conditional skipping (Hearts hold hand, Guan Dan
anti-tribute); scoring of set-aside cards (Skat skat counts for declarer; K untouched
talon goes to opponents or follows the called King; Tractor kitty multiplied).

**Lacking.** Bridge, Whist, Oh Hell, Schafkopf, Jass, Big Two, Crazy Eights, Dalian
Red 5 (rule texts found).

**Exchanges during play.** The table's last four rows happen during play, not
between the deal and the first lead: exchanges can't be assumed to be a pre-play
phase. Whole-hand passing (drafting, Luz, LOOP) moves a zone's entire contents to
another owner; the giver has seen what they passed, which they simply remember (no
projection change is needed).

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

| Shape                                   | Titles                                                                                                                                                                                                                                                                   |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Ascending, ends after three passes      | Bridge (level × strain, double/redouble interleaved, Laws 17–22)                                                                                                                                                                                                         |
| Ascending with seat priority ("hold")   | Königrufen (earlier seat may hold an equal bid; Forehand opening calls, [OÖT]); Skat (pairwise, Forehand holds; values are game values, [ISkO 3.3]); Schafkopf (holding, overcalls); Vira (forehand holds; about 40 named contracts, some bid without a level, [P-Vira]) |
| Ascending, passers may return           | Chimera: 20, 30 or 40; ends at 40 or two passes ([RP-CHI])                                                                                                                                                                                                               |
| One round, everyone speaks once         | French Tarot ([FFT]); Dou Dizhu official (each player once, 3 closes, [DDZ-R 第六条])                                                                                                                                                                                    |
| Accept / pass on a proposal, two rounds | Euchre, Belote (turned card, then any other suit)                                                                                                                                                                                                                        |
| Choose or delegate                      | Jass Schieber: Forehand chooses or shoves to partner, no competition ([P-Jass])                                                                                                                                                                                          |
| Choose from one's unplayed contracts    | Coiffeur Jass: pass the choice on; Forehand must choose if all pass; finished players are skipped ([P-Coif])                                                                                                                                                             |
| Bidding for tricks (below)              | Oh Hell, Spades, Wizard, Skull King, Luz, Shut the Books, 3 Tricky Pigs; not a competition, everyone bids once                                                                                                                                                           |
| Pick in turn                            | Sheepshead (first to pick takes the blind)                                                                                                                                                                                                                               |
| Precedence of private declarations      | Doppelkopf reservations: everyone answers, then reservations resolve by precedence ([TSR 4]; DK house rule makes answers simultaneous)                                                                                                                                   |
| Escalating solo declarations            | Dalian Red 5: 不独 → 独牌 → 天独 → 天外天, once around, each speaker only higher, highest claimer declares ([PUB-R5], [BK-R5])                                                                                                                                           |
| Exposure race during the deal           | Tractor: expose a level card to set trump; a pair overrides ([P-Tr])                                                                                                                                                                                                     |
| No bidding                              | Whist, Hearts, Big Two, President, Zheng Shangyou, Tichu (bets instead), Guan Dan, Crazy Eights                                                                                                                                                                          |

Bids carry different payloads: a level and strain (Bridge), a game value (Skat), a
contract plus a named bird (K Besserrufer, `auction.ts` `BidChoice`), a number of
tricks (Spades), a points number and coinche (Coinche, not researched in depth).
All-pass outcomes differ: redeal (Dou Dizhu, Tarot), a default contract (K
Trischaken; Sheepshead leaster; Schafkopf Ramsch as a house rule), play on without
contract (Dalian Red 5 individual), passed-out board (Bridge), redeal once and then force a
bid (Chimera). In Vira forehand must open, so a hand is never passed out.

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

**Bidding for tricks** is a separate shape from competitive auctions. Nobody
outbids anybody and there is no declarer: every player bids once, and the bid
becomes **that player's own target** for the hand.

| Variation                         | Titles                                                                                                                                                             |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| In turn, exact count              | Oh Hell ([P-OH]), Wizard ([RP-WIZ])                                                                                                                                |
| Legal bids depend on earlier bids | Oh Hell's "hook": the last bidder may not make the total equal the tricks available; Wizard's optional "even" rule ([RP-WIZ])                                      |
| Simultaneous reveal               | Skull King fingers ([RP-SK]), Oh Hell variant ([P-OH]); actor-only until all have bid                                                                              |
| Side target from individual bids  | Spades: partners' bids add up; Nil is individual, and the Nil player's tricks usually don't count toward the partner's bid ([P-Sp])                                |
| Bid before seeing one's cards     | Spades Blind Nil: the hand is dealt but unseen until the bid; then a two-card exchange with partner ([P-Sp])                                                       |
| Range or category                 | Luz: a count plus an optional "one more" ([RP-LUZ]); 3 Tricky Pigs: none / exactly 2 / 3 or more / most tricks, secret until scoring ([RP-3TP])                    |
| Bid with cards                    | Shut the Books: up to five hand cards laid out, each a target that a matching winning card fulfils ([RP-STB]); 3 Tricky Pigs variant: a face-down hand card's suit |
| Same target for all               | Boast or Nothing: an exact count set by player count, or none ([BON-D])                                                                                            |
| Target fixed late                 | Trick to the Future: the target is the fuel left unspent at the end, which the player spends during play ([RP-TTF])                                                |

**Implications.** A bid-for-tricks driver needs: bid order (in turn or
simultaneous), a legal-bid hook that sees earlier bids (the hook rule), a bid domain
(count, Nil, range, category, card-based), and per-player targets that scoring and
seat badges read. Blind Nil needs the hand dealt into a zone **nobody** sees
(HostOnly) until an Action moves it into the owner's hand: a reveal to the owner and
an Undo barrier. A Nil player's tricks need to be kept apart from the partner's for
the side's bid. Scoring compares bid with tricks (made, set, exact, overtricks) but
the comparison is a title predicate: ranges, categories, card-matched predictions and
late targets don't fit one formula (§3.14).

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
entry. The record of a call names a side only when the call makes that side public: DK's
forced announcement records the side when it announces Re or Kontra, and leaves it out
when it announces nothing.

**Existing implementation.** K `model/announcements.ts` (bonuses, sides, doubles,
`AnnouncingContext`, turn-based round with `passesInRow`),
`actions/announce.ts`, `stateHandlers/announcing.ts`, `model/bonusScoring.ts`; DK
`model/announcements.ts` (calls with card-count limits), `actions/announce.ts`
(out-of-turn, sequenced), `actions/forceAnnouncement.ts` (house rule).

### 3.6 Trump determination

| Rule                                      | Titles                                                                                                                                                                              |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| None                                      | Hearts, all climbing and matching titles (high cards and bombs replace trump)                                                                                                       |
| Fixed suit or class                       | Spades (♠), Königrufen and Tarot (Tarock), Sheepshead (Q, J, ♦), Doppelkopf normal game                                                                                             |
| Turned card                               | Whist, Oh Hell; Euchre/Belote as basis for bidding                                                                                                                                  |
| Chosen by the contract                    | Bridge strain, Skat suit/Grand/Null, Jass suit/Obenabe/Undenufe, Schafkopf Solo, Doppelkopf solos                                                                                   |
| Rank-based trumps across suits            | Skat (jacks), Schafkopf (Obers, Unters), Doppelkopf (Dullen, queens, jacks), Euchre (bowers)                                                                                        |
| Level rank plus suit, set by exposure     | Tractor / Zhao Pengyou; Taihu 红5 also makes 3s trumps by trump colour ([W-H5])                                                                                                     |
| Trump that doesn't win plain leads        | K colour games ([K] `tricks.ts` `PlayRules.trumpsWin`); Taihu 红5 "公主" cards beat only trumps ([W-H5])                                                                            |
| Turned card, else a chooser               | Wizard: a turned Wizard lets the dealer choose; a turned Jester means no trump ([RP-WIZ])                                                                                           |
| Set by the first lead                     | Yokai Septet variant ([RP-YS])                                                                                                                                                      |
| Set by the first card that doesn't follow | Mittlere, Molotow, Plus-Minus Jass; none if nobody ever fails to follow ([P-Mit])                                                                                                   |
| Suit strength that changes each trick     | Boast or Nothing: the winning colour drops to the bottom of the order after every trick ([BON-D]); Coiffeur's Slalom reverses every suit each trick, Gustav once halfway ([P-Coif]) |
| Cards above every suit                    | Wizard Wizards, Skull King specials, Yokai Septet's top card, The Crew rockets as a trump suit                                                                                      |
| Order learned during play (climbing)      | Maskmen: colour strength recorded as plays show it ([RP-MM]); LOOP's direction flip ([RP-LOOP])                                                                                     |

**Implications.** Trump membership and the _effective suit_ of a card (Euchre left
bower, Doppelkopf ♦A in a ♣ solo, Tractor level cards) are functions of the
contract. Legal play and winner both depend on the effective suit, so it must be
one hook used by both. DK's `ledSuit(cardId, ranking)` returning `Suit | 'trump'`
is the right shape; K hard-codes trump as a card kind. Boast or Nothing and Maskmen
show that the ranking context can change **during** a hand, after every trick or
play, so it is hand state updated by the procedure, not a value fixed at the start.
Cards outside every suit (Wizard, Skull King, Schadenfreude's jesters, the Excuse)
need an effective suit of "none" or "whatever was led".

### 3.7 Partnerships and sides

| Pattern                                   | Titles                                                                                                                                      |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Individual                                | Hearts, Oh Hell, Mittlere Jass, Big Two, President, Crazy Eights, Uno; Dalian Red 5 without a declaration; K Trischaken; Sheepshead leaster |
| Fixed pairs (opposite)                    | Bridge, Whist, Spades, Euchre, Jass (Coiffeur at four too), Belote, Tichu, Guan Dan, Tractor                                                |
| Declarer alone vs the rest                | Skat, Tarot (4), Dou Dizhu, Dalian Red 5 declarations, Coiffeur Jass at three, solos in K/DK/Schafkopf, Euchre going alone                  |
| Called card, hidden until played          | Schafkopf Ace, Königrufen King, Tarot King at five, Sheepshead called Ace                                                                   |
| Holder of fixed cards, hidden             | Doppelkopf ♣Q (Re); Sheepshead ♦J; 打红五 red-5 holders ([BK-DR5], [PUB-R5])                                                                |
| n-th copy played                          | Zhao Pengyou: the first/second/… copy of a called card ([P-ZP]); Doppelkopf Hochzeit: first other trick winner within three tricks          |
| Partner may be declarer himself / missing | Called card in the talon (K: play alone or give up; Tarot five: alone); both ♣Q in one hand (DK silent solo); Zhao Pengyou smaller team     |
| Temporary team without seating            | Dou Dizhu peasants; Uno partner variant                                                                                                     |
| Changing over a match                     | Uno variant: each player partners each other in turn ([UNO])                                                                                |
| Cooperative                               | The Crew, Hanabi: everyone on one side against the game ([RP-CREW], [RP-HAN])                                                               |
| Dummy seat played by another              | Bridge dummy; The Crew's two-player dummy; 12 Chip Trick's automated dummy                                                                  |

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
Reverse) and skip (Uno, Crazy Eights; LOOP's 8 skips every opponent) change
rotation mid-hand. President reseats players by finishing order. The next leader can
be a choice (Texas Showdown) or the holder of a marker (Yokai Septet), and Dog Tag
Trick's leader is the first place in the two-card event.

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
| Special cards exempt                   | Tarot Excuse can be played to any trick; Wizard Wizards and Jesters, Skull King specials, Schadenfreude jesters; Boast or Nothing pass cards                                   |
| Free when partner is winning           | Belote: no obligation to trump or overtrump when partner holds the trick ([P-Bel]); needs the current winner and the partnership                                               |
| **Must not follow**                    | Potato Man: a colour already in the trick may not be played; with no legal card the hand ends at once ([RP-PM])                                                                |
| Match any colour already in the trick  | Texas Showdown: legality reads every card played so far, not only the lead ([HAM-TS])                                                                                          |
| No follow rule                         | 12 Chip Trick; Dog Tag Trick; Schnapsen, Bezique while the stock lasts ([RP-12CT], [RP-DTT], [P-Schn], [P-Bz])                                                                 |
| Rules change when the stock is gone    | Schnapsen (also when closed), Bezique: follow and beat if possible, else trump ([P-Schn], [P-Bz])                                                                              |
| Face-down stand-in                     | The Green Fivura: any card played face down as the special 5 when it can't be shown to revoke; one per trick ([OG-F])                                                          |
| Several cards per contribution         | Dog Tag Trick: one or two cards as a typed "event"; 3 Tricky Pigs: a card plus modifiers; Sheng Ji shapes ([RP-DTT], [RP-3TP], [P-Tr])                                         |
| Declared value or role                 | Trick to the Future: rotate or fuel a card to a printed alternative value; Skull King: one card played as either of two roles ([RP-TTF], [RP-SK])                              |
| Play by position, value unknown        | Luz: the holder can't see their own values and picks a card by its place in the hand ([RP-LUZ])                                                                                |
| Adjacency in a fixed-order hand        | (climbing) Hachi Train, Scout: several cards only if adjacent in hand ([RP-HT], [RP-SC])                                                                                       |

**Implications.** Legal play is the most-shared logic in trick games and also the
most varied. A composable policy (follow → trump → overtrump → beat) over an
effective-suit function and a ranking would cover most single-card titles; K
already layers `followingOptions`, `withoutEarlyPagat`, must-beat and
`reservedBirds` this way. Card-specific obligations and lead restrictions are
title hooks. Tractor's multi-card follow needs a different algorithm entirely (§5
risks). Legal-play discovery runs on the acting player's own hand, which the Owner
policy allows ([HI] Local execution).

The designer games widen what a legality rule must be able to see: the whole trick
so far (Potato Man, Texas Showdown), **who is currently winning and who partners
whom** (Belote), the stock's state (Schnapsen), and earlier face-down stand-ins (one
per trick in The Green Fivura). A rule must also be able to say "no legal play", which
in Potato Man ends the hand rather than freeing the player. A **contribution** may be
more than one card (an event pair, a card with modifiers) and may carry a declared
value or role. Luz shows that the acting player may not know the identity of the
card they play: the Action must name a hand position, and the host resolves it. The
Green Fivura shows that legality may only be checkable by the host: the stand-in's real
card is hidden from the other players, so only the host can confirm it didn't break
the follow rule.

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

**Designer-game variations** (all [RP] unless noted):

| Variation                    | Titles                                                                                                                                             |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Variable hierarchy**       | Boast or Nothing: suit order changes after every trick ([BON-D])                                                                                   |
| Not the highest card         | Schadenfreude: second-highest of the led suit; 3 Tricky Pigs: lowest unless a wolf is present; Texas Showdown: highest of the most numerous colour |
| Later of equal cards wins    | Potato Man, Trick to the Future, 3 Tricky Pigs (first of equals: Doppelkopf, 12 Chip Trick, American Bookshop)                                     |
| Special beats                | Potato Man's lowest beat the highest of one colour; Yokai Septet's top card; first Wizard; Skull King's cycle of specials                          |
| Nobody wins                  | Skull King optional card: the trick is set aside and the would-be winner leads                                                                     |
| Ranked placements            | Dog Tag Trick: first and second in the two-card event and first in the one-card event all score                                                    |
| Trick closes early           | American Bookshop: the card reaching the sum limit wins and later players don't play; Potato Man: a stuck player ends the hand, trick discarded    |
| A seat plays more than once  | Potato Man at two players: four-card tricks, players alternating                                                                                   |
| Cards don't all go to winner | Schadenfreude: winner keeps own card and off-suit cards; Trick of the Rails: other players' cards become their own shares or extend public rows    |
| Cards return to hands        | 12 Chip Trick: one played chip back to each player, the winner's set aside face up                                                                 |
| Winning card kept apart      | The Green Fivura: the winning card on top, the only one that scores ([OG-F])                                                                       |
| Next leader chosen           | Texas Showdown: the winner with a colour's top card picks the leader ([HAM-TS]); Dog Tag Trick: the first place in the two-card event leads        |
| Post-trick decision          | Shut the Books: the winner files the trick under a matching prediction; Trick of the Rails: the lane card's effect                                 |
| Tokens travel with the trick | Trick to the Future: spent fuel goes to the winner                                                                                                 |

**Implications.** Share the trick record (`leaderId`, ordered `plays` with
`playerId` and `cardId`, `winnerId`) and a winner function parameterised by
ranking, effective suit and tie policy. The designer games show the procedure's
steps must each be replaceable: who contributes next and when the trick closes;
the resolution, which may name one winner, ranked places, or nobody; where each
played card goes; who leads next; and a point after each trick where the title can
run its own decision (filing a trick, a lane effect, redistributing chips) and update
the ranking context (Boast or Nothing). K and DK have identical `TrickPlay`,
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
  sets up to seven, runs of 4–5 singles and 3+ consecutive groups, all within 10–A ([PUB-R5], [BK-R5]); Zheng Shangyou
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

- **Designer-game variations** ([RP] unless noted):
    - _Order learned during play:_ Maskmen records which colour beats which as plays
      show it, a partial order kept across rounds; an unranked colour may beat the
      previous play only with one more card.
    - _Direction flips:_ LOOP reverses "higher" to "lower" when a set-aside 8 is
      revealed; Henhouse's taken power lets one player play lower.
    - _Growing the current play:_ Five Three Five lets a player **add** cards so that
      the central meld stays one set or run, or **overwrite** it with a stronger one;
      Henhouse's power removes a card from the current combination so a smaller one
      can beat it.
    - _Round closure by content:_ Five Three Five closes when all copies of a number are
      in the meld, a five-card run is made, or an 8 is overwritten or added; LOOP's 8
      clears the table and skips every opponent.
    - _Beaten cards go somewhere other than a discard:_ Hachi Train's beater takes them
      into hand; Panda Spin's passer takes back their own plain-side cards turned round;
      Scout takes one end card into hand.
    - _Per-player contributions:_ Panda Spin needs each player's cards in the current
      trick (to return or discard on passing); LOOP lays each player's plays in their
      own area.
    - _Pass rules:_ locks out for the round (Maskmen, Panda Spin) or not (Five Three
      Five, Henhouse, LOOP, Hachi Train, Of What's Left); forbidden while able to play
      with five cards or fewer (Of What's Left); a pass draws a card (Hachi Train).
    - _Comparison rules:_ more cards beat fewer (Hachi Train, Scout); sets beat runs
      (Scout); same value but suited beats unsuited (Henhouse); a cross-type combination
      (Henhouse's two pairs, Panda Spin bombs) or a special card (Panda Spin) beats
      everything.
    - _Attached cards:_ Chimera hangs singles or pairs on triples, runs of triples and
      fours; only the main part is compared, as in Dou Dizhu.
    - _Where a bomb's trick goes:_ Haggis gives a trick won with a bomb to an opponent
      of the winner's choice, so disposal depends on the winning combination.
    - _Wilds:_ declared suit and rank (Of What's Left), symbols used as any value
      (Panda Spin), two-rank cards (Hachi Train), public wilds held in front of the
      player (Henhouse, Haggis), wild only for lower ranks (Haggis) or only in straights
      (Chimera).

**Lacking.** All trick-taking and matching titles.

**Implications.** Needs a **combination classifier** (cards → candidate
interpretations), a **comparator** (beats(a, b) under title rules), and a **round
state** (leader, last play and its player, consecutive passes, players out). A play
of several cards can have several interpretations (Guan Dan wilds: 4-4-8-8-9-9 is a
tube or a plate; the player must say which, [P-GD], [GD-R 第五条]): the Action must
carry the declared interpretation, not only the card IDs. Typed combinations are
rule data per title. Climbing rounds are public; only hands are hidden. The
designer games add: a comparator whose context is updated by plays (Maskmen,
LOOP), a play that combines with the current combination rather than replacing it
(Five Three Five), a round-closure hook that inspects the current combination, a
disposal hook for beaten cards (discard, to the beater's hand, back to the player's
hand), per-player contributions within a round, and a pass rule hook.

### 3.12 Wild and special cards

| Kind                              | Titles and rules                                                                                                                                                                                        |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Wild standing for a declared card | Guan Dan ♥ level cards (not for jokers, not in four-joker bomb) ([GD-R 第五条]); Tichu Phoenix (single = last + ½; not in bombs); Zheng Shangyou 2s and jokers; Crazy Eights 8 (names a suit); Uno Wild |
| Power cards changing turn flow    | Tichu Dog (lead to partner), Dragon (give trick away), Mah Jong (wish constrains next plays); Uno Skip, Reverse, Draw 2, Draw 4; Crazy Eights Q/A/2 variants                                            |
| Card-specific scoring             | DK fox, Charlie, Dullen; K Pagat/Uhu/Kakadu/Quapil ultimo, Trull; Tarot petit au bout; Jass/Belote Stöck/Belote; Hearts ♠Q; Tichu Dragon/Phoenix                                                        |
| Cards with special rank           | Dalian ♥5 above jokers and barred from sets; Taihu ♥5 top trump that may not be led ([W-H5]); Euchre bowers; DK Dullen                                                                                  |
| Cards that never win              | Tarot Excuse; Tichu Dog                                                                                                                                                                                 |
| Cards that trigger reveals        | Uno Draw 4 challenge (hand shown to challenger only); DK Schweinchen declaration (shows both ♦A)                                                                                                        |
| Cards outside every suit          | Wizard Wizards and Jesters; Skull King specials (one chooses its role when played); Schadenfreude jesters belong to every suit                                                                          |
| Two-sided or re-valued cards      | Scout and Panda Spin (which end is up sets the value; Panda Spin cards turn round during play); Dog Tag Trick's 5-or-10 card; Trick to the Future rotation and fuel tokens                              |
| Modifier cards                    | 3 Tricky Pigs: played with a card to raise it, never alone, penalised if unplayed                                                                                                                       |
| Face-down stand-ins               | The Green Fivura: any card can be played face down as the special 5                                                                                                                                     |
| Powers from a shared row          | Henhouse: a face-up row of power cards any player may take on their turn, once each per round                                                                                                           |

**Implications.** Specials are title hooks around shared primitives: a wild
declaration (or a chosen role, side or value) in the play payload; a "turn-flow
effect" result from playing a card
(skip, reverse, lead-to, draw-penalty stack); a wish/constraint that persists
until fulfilled (Tichu Mah Jong; Crazy Eights/Uno named suit). These belong to
the title or a small climbing or matching procedure, not to the core trick engine.

### 3.13 End of hand

**Common.** A hand ends when tricks run out (trick-taking) or someone goes out
(climbing, matching).

**Variations.** Early end: K negative game failed ([K] `isHandOver`), Skat Null
lost, K Valat/Tout failed (variable, [OÖT] says Valat doesn't end the game),
Bridge and Skat claims; Dalian Red 5 declarations decided at the first opponent's
out or play, Heavenly also by a declarer play being beaten ([PUB-R5]); Vira surrender before
play, and misärs that end when the declarer's shorter hand runs out ([P-Vira]); Guan Dan both partners out; Tichu/Zheng Shangyou when one player is
left; Dou Dizhu at the first out; Uno and Crazy Eights at the first out. Post-hand
transfers: Tichu last player's hand and tricks; Zheng Fen; Tractor kitty to last
trick. Designer games end hands mid-play on conditions the title checks after
each trick: Yokai Septet (captured 7s or seven tricks), The Crew (a task can no
longer be met), Potato Man and 3 Tricky Pigs (the next player has no legal card or
lead), Of What's Left and Five Three Five (someone is out, the rest of the round is
not played), Shut the Books (any hand empty, hands being unequal). Schnapsen ends
on a player's claim. Ending is a System Action with a result record (K `actions/endHand.ts`,
DK `actions/endHand.ts`), which also reveals untouched talons (K `endHand`
`revealsInfo`).

### 3.14 Scoring

| Kind                         | Titles                                                                                                                                                                                                                                                |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Trick counts                 | Bridge, Whist, Spades, Oh Hell, Euchre, K negative games                                                                                                                                                                                              |
| Card points with a threshold | Skat 61, Schafkopf 61, Sheepshead 61, DK 121 / 120, K 36 of 70, Tarot by bouts, Belote > half, Tractor 80                                                                                                                                             |
| Penalty card points          | Hearts                                                                                                                                                                                                                                                |
| Neither high nor low         | Mittlere: the middle total loses, unless someone took every trick, none, or 100 or more ([P-Mit])                                                                                                                                                     |
| Compared across the match    | Coiffeur at three: a contract's row pays once every player has played it ([P-Coif])                                                                                                                                                                   |
| Contract value × multipliers | Skat (base × level), Tarot ((25 + margin) × 1/2/4/6), Bridge table, Dou Dizhu (bid × 2^n), Jass                                                                                                                                                       |
| Game points with add-ons     | DK (win, thresholds, announcements, extra points); K (game + bonuses × doubles)                                                                                                                                                                       |
| Finishing order              | Guan Dan levels, President roles, Zheng Shangyou 2/1, Dalian Red 5 2/1/−1/−2                                                                                                                                                                          |
| Cards left in hands          | Big Two, Crazy Eights, Uno                                                                                                                                                                                                                            |
| Card points in climbing      | Tichu, Zheng Fen                                                                                                                                                                                                                                      |
| Pairwise money settlement    | K, Schafkopf, Dalian declarations (declarer vs each opponent)                                                                                                                                                                                         |
| Tournament conversion        | Skat Seeger-Fabian ([ISkO 6.3]); Bridge matchpoints/IMPs ([WBF Law 78]); Guan Dan 级差分 ([GD-R 第四十七条])                                                                                                                                          |
| Bid against tricks           | Oh Hell, Wizard, Skull King, Luz exact (or range); Spades made / set / overtricks ("bags"), Nil apart; Shut the Books by matched predictions; 3 Tricky Pigs categories; Boast or Nothing fixed target; Trick to the Future target from unspent tokens |
| Sum of chosen cards          | The Green Fivura (winning cards only, closest to 25); 12 Chip Trick (four chips, 21 or less)                                                                                                                                                          |
| Majorities                   | American Bookshop: per colour, the sole majority holder gains, all others lose                                                                                                                                                                        |
| Collected sets               | Potato Man tokens by colour; Yokai Septet captured 7s; Sushi Go tableau sets; Schadenfreude duplicates cancel                                                                                                                                         |
| Cooperative pass/fail        | The Crew (all tasks met), Hanabi (fireworks built)                                                                                                                                                                                                    |

**Implications.** Score _formulas_ are title-owned. Shareable: a **hand result
record** (per-player deltas, sides, contract summary) carried in the end-of-hand
Action metadata, and a **score ledger** that totals rows. K and DK both put a
`HandResult` with `scoreChanges` in their end-hand Action and read it back from
history for the score sheet (K-UI `utils/scoreSheet.ts` `handResults(actions)`),
which matches [D]'s "history is in the Action record" rule. Bid-for-tricks scoring
compares each player's (or side's) target with tricks won: made, set, exact and
overtricks, with a Nil player's tricks kept out of the partner's count. The
comparison itself is a title predicate (ranges, categories, matched predictions, late
targets), but the record of bids and tricks won per player is shared, and seat
badges show "tricks won / bid".

### 3.15 Match structure

| Structure                           | Titles                                                                                                                                      |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Fixed deals, everyone deals equally | K (2–5 times around), DK (2–6 times around + compulsory solos), Hearts cycles of passing, Oh Hell sequence                                  |
| Every contract once                 | Coiffeur Jass: each player (or side) plays every contract; 30 hands at three, 16 or 32 at four ([P-Coif])                                   |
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

| Information                   | Titles                                                                                                                                                                                      | Visibility                               |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| Private hand                  | All                                                                                                                                                                                         | Owner; count public                      |
| Set-aside cards               | Talon/skat/chien/kitty/blind                                                                                                                                                                | Nobody until exposed; some never         |
| Discards / buried cards       | Skat, K, Tarot, Sheepshead, Tractor, Euchre                                                                                                                                                 | Owner; K and Tarot show laid-away trumps |
| Passed / tribute cards        | Hearts, Tichu (giver and receiver); Armut (two players); Guan Dan tribute face up                                                                                                           | Giver + receiver, or public              |
| Simultaneous submissions      | Hearts/Tichu passes, DK reservations (house), Dou Dizhu defender doubles, Oh Hell finger bids                                                                                               | Actor until resolution                   |
| Stock order                   | Crazy Eights, Uno, Chinese draw before taking                                                                                                                                               | Nobody; count public                     |
| Partner identity              | Called card, ♣Q, n-th copy                                                                                                                                                                  | Derived from public plays                |
| Opened hands                  | Bridge dummy, Skat/K ouvert, Tarot poignée (trumps), DK five nines, Uno challenge (challenger only)                                                                                         | Public or one viewer                     |
| Quitted tricks                | Bridge: not inspectable ([WBF Law 66]); Skat: last trick on request ([ISkO 4.3.3]); DK: last trick until the fourth card of the next ([TSR 5.3.5]); Guan Dan: no inspection ([GD-R 第八条]) | Public facts, _presentation_ restricted  |
| Card counts                   | Guan Dan ≤ 10 cards public count card; Dou Dizhu < 2 announced; Crazy Eights "last card"; Uno "UNO"                                                                                         | Public (a rule, not a leak)              |
| Hand seen by all but owner    | Hanabi; Luz (values; colours public to all) ([RP-HAN], [RP-LUZ])                                                                                                                            | Everyone except the owner                |
| Hands shared by allies        | Vira's highest open misär: the defenders may show each other their cards ([P-Vira])                                                                                                         | Owner and one ally                       |
| Public part of a hidden card  | Luz colours on the backs; 12 Chip Trick colours ([RP-LUZ], [RP-12CT])                                                                                                                       | Public attribute beside a hidden value   |
| Partly known hand             | 12 Chip Trick chips returned with known values; The Crew communicated card; Bezique melds on the table; Haggis's face-up J, Q and K; Scout's scouted card; Hachi Train's taken cards        | Public subset of an owner-visible hand   |
| Hidden card in a public trick | The Green Fivura face-down stand-in ([OG-F])                                                                                                                                                | Owner (and host); the stand-in is public |
| Own hand unseen               | Spades Blind Nil until the bid; Five Three Five's set-aside second hand ([P-Sp], [RP-535])                                                                                                  | Nobody, then owner                       |
| Secret until scoring          | 3 Tricky Pigs bid cards; American Bookshop's final face-down picks; LOOP's set-aside cards until revealed ([RP-3TP], [RP-AB], [RP-LOOP])                                                    | Owner, then public                       |

**Implications.** Both games already register visibility: hands use
`Visibility.Policy.Owner` (K also opens hands when `handsShown`), talon is
`HostOnly`, discards owner-only, and a public `handCount` sits beside the hand
([K] `playerState.ts`, `gameState.ts`; [DK] `playerState.ts`). This pattern is
identical in both and is the main hidden-information extraction. Gaps against the
platform contract, checked against the policies in
`libs/common/src/game/visibility/` (`Public`, `HostOnly`, `Owner`, `Actor`,
`configEquals`, `stateEquals`, `anyOf`, `SimultaneousAuction`, and named custom
policies):

- **Passing needs no new policy.** Hearts passes, Armut, Tichu-style passes,
  Yokai Septet and drafting all end with the passed cards in the receiver's hand,
  which is owner-visible; the giver already saw them and simply remembers; pending
  submissions before resolution are actor-only (`Actor`, as DK's reservations).
- **One non-owner viewer** remains a genuine gap: the Uno challenge shows a hand to
  the challenger only. `anyOf` can't name "the challenger" without a public field the
  policy could compare against the viewer, and no built-in policy does that; it needs
  a named custom policy. Vira's defenders sharing hands in one contract need the same.
- **All but the owner** (Hanabi, Luz) also isn't built in: there is no negation in
  `anyOf`, and `Owner` matches only the owner. A named custom policy can express it
  for projection, but custom policies are never trusted for guarded local execution
  ([HI] Authoring), so any Action that reads those hands runs on the host only (no
  optimistic application), and Action discovery must not read them. That works
  mechanically; a built-in "everyone but the owner" policy in Common would restore
  optimistic play, but is a shared-code change for the maintainer to decide. The
  owner's own Actions can't name card IDs they can't see: they name a position.
- **Public part of a hidden card** (Luz colours, 12 Chip Trick colours) fits the
  existing pattern of a public field beside a protected one, like `handCount` beside
  the hand: a public list of colours by position beside the protected values.
- **Partly known hands** also fit that pattern: a public zone owned by the player
  beside the protected one (K's `shownDiscards` beside `discards`), which legality
  treats as one hand. [HI] says reusable partially known zones aren't promised, so the
  library should use the two-zone pattern rather than per-card visibility.
- **A hidden card in a public trick** (The Green Fivura) fits `Owner` on the play
  record, which carries the player's ID; the public part shows the stand-in.

"Quitted tricks not inspectable" is a presentation rule: the cards were public, so
projection can't un-know them, and the UI just withholds them. Exploration needs a population hook
that deals unknown cards consistently with public plays and voids (shown out of a
suit) ([HI] Exploration).

### 3.17 Out-of-turn actions

| Action                         | Titles                                                                      | Sequencing needs                                  |
| ------------------------------ | --------------------------------------------------------------------------- | ------------------------------------------------- |
| Announcements with deadlines   | Doppelkopf ([TSR 6.4.1])                                                    | Affects others' choices: sequenced ([ADR9])       |
| Bets before first card         | Tichu, Grand Tichu ([TI]); Haggis ([RP-HAG])                                | Sequenced; Grand Tichu interrupts the deal        |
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
talon). Both end the hand early and reveal a hand. Schnapsen's "going out" is a
claim of 66 at fixed moments, penalised when false ([P-Schn]).

**Online play features.** Online tables add conveniences no rulebook has. They are
library **System Actions**, available to any title using the trick procedure:

- **Auto-play when only one card is legal.** A per-player preference, off by
  default: playing instantly tells the others the play was forced, so each player
  decides whether to accept that leak.
- **Play out the rest of the hand** once its result is settled (every remaining
  point or trick decided), finishing it automatically and recording the remaining
  plays in history.
- **Claims** (Bridge Laws 68–71, Skat [ISkO 4.4]): a player shows their hand and
  claims the rest; the others accept or the hand is played out. Accepting a claim
  ends the hand early and reveals the claimer's hand.

### 3.19 Drawing during play and cycling decks

**Common.** Cards are not always dealt once per hand. Several shapes recur:

| Shape                              | Titles                                                                                                                                                       |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Draw from a stock after each trick | Schnapsen, Bezique (winner first), German Whist (winner takes the face-up top card, loser the next one unseen) ([P-Schn], [P-Bz], [P-GW])                    |
| Closing the stock                  | Schnapsen: the leader turns the trump card down; no more drawing and the strict follow rules apply ([P-Schn])                                                |
| Follow rules change when it's gone | Schnapsen, Bezique: free play while drawing, then follow, beat and trump ([P-Schn], [P-Bz])                                                                  |
| Face-up top of the stock           | German Whist; Schnapsen's turned trump under the talon, exchangeable for the trump Jack                                                                      |
| Draw after each play               | Hanabi after a play or discard; Potato Man's two-player game from personal piles; Crazy Eights / Uno when unable ([RP-HAN], [RP-PM], [P-C8])                 |
| Draw on a pass                     | Hachi Train: a special card from a small deck ([RP-HT])                                                                                                      |
| Discard pile reshuffled into stock | Crazy Eights, Uno when the stock runs out ([P-C8], [UNO])                                                                                                    |
| Public face-up rows to take from   | Trick of the Rails' trick lane, Henhouse's power cards, Potato Man's token supply ([RP-TotR], [RP-HH], [RP-PM])                                              |
| Each player's own deck or pile     | Potato Man two-player draw piles; Five Three Five's second hand; LOOP's hands bound to boards ([RP-PM], [RP-535], [RP-LOOP]); deck-builders (not researched) |
| Played cards back into hands       | 12 Chip Trick, Hachi Train, Panda Spin, Scout (§3.3)                                                                                                         |
| Marriages and melds during play    | Schnapsen marriages declared by the leader, one card led and the other shown; Bezique melds on the table, playable from there ([P-Schn], [P-Bz])             |

**Lacking.** Almost all four-player trick and climbing games deal once and play the
hand out.

**Implications.** Zones and transfers can't assume a card is dealt once and only
leaves a hand by being played. Draw piles, discard piles, face-up rows and personal
decks are ordinary zones with their own visibility (stock order: nobody; face-up top:
public). Drawing is a transfer that reveals the card to its recipient, so it's an
Undo barrier for them. Reshuffling a discard pile uses the protected PRNG. A
follow-rule chain must be able to read zone state (stock open, closed or empty). The
draw order after a trick (winner first) is a hook. Marriages are a declaration that
shows a hand card (a public reveal of one card) attached to a lead, like DK's
Schweinchen flag on a play.

### 3.20 Hand order and card orientation

**Common.** Most games let players sort their hands freely; the order is a
presentation preference (§4).

**Variations.**

- **Fixed order:** Scout and Hachi Train hands are picked up in dealt order and may
  never be rearranged; adjacency decides which cards can be played together, and a
  card taken into hand goes to a position the player chooses ([RP-SC], [RP-HT]). Luz
  hands are sorted once by the passer and then held as they are ([RP-LUZ]).
- **Orientation:** Scout cards have a number at each end; the hand may be turned
  round once at the start, a scouted card may go in either way up. Panda Spin cards
  turn round during play to their stronger end. Dog Tag Trick has a 5-or-10 card read
  by orientation ([RP-SC], [RP-PS], [RP-DTT]).
- **Face-down plays:** The Green Fivura plays a card's back as a different card.

**Lacking.** Every traditional title.

**Implications.** A hand zone needs an optional **ordered** mode in which the order
is game state, not presentation: a reorder policy (free, never, once at the start),
"insert at position" in transfers, and adjacency for multi-card plays. A card
instance needs optional state beyond its identity (which end is up, face up or
down). Both share the hand's visibility. Card IDs stay identities; orientation
isn't part of the ID.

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
Tractor exposure, Jass choice) is a requirement. Designer games add hands the player
**may not reorder** (Scout, Hachi Train; insert-at-position when taking a card),
cards shown either way up (Scout, Panda Spin), hands held **facing outward** whose
owner sees only backs or colours and picks by position (Hanabi, Luz), and public
cards kept in front of a player that still belong to the hand (Henhouse wilds, The
Crew's communicated card, Bezique melds).

**Table layouts by player count.**

| Seats at the table              | Titles                                                                                                                         |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| 2                               | Schnapsen, Bezique, German Whist; two-player modes of Potato Man, Trick to the Future, Five Three Five, Maskmen, Scout, Hanabi |
| 2 + a dummy seat                | The Crew (half-open dummy), 12 Chip Trick (automated dummy)                                                                    |
| 3                               | Skat, Dou Dizhu, Vira, Haggis, Chimera, Tarot (3), Sheepshead (3)                                                              |
| 4 (the common case)             | Most titles; both first consumers                                                                                              |
| 4 active + 1 sitting out        | Skat and Vira at four (3 active), Tarot five-player "mort", K five-player dealer                                               |
| 5                               | Tarot (5), Sheepshead (5)                                                                                                      |
| 6+                              | Zhao Pengyou (to 12), President (to 7+), Zheng Shangyou 6-player teams, Uno (to 10)                                            |
| One hand played by another seat | Bridge dummy; Euchre lone player's partner sits out                                                                            |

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
seats), per side (Bridge), or point cards face up (Tractor). Bid-for-tricks games
show "tricks won / bid" on each seat; designer games show tricks filed under
prediction cards (Shut the Books), the winning card on top (The Green Fivura),
captured scoring cards face up (Yokai Septet), or public per-player tableaux (Trick
of the Rails shares, Sushi Go). Climbing designer games lay plays in each player's
own area (LOOP) and keep a learned strength order on the table (Maskmen). A face-up
stock top, a public row to take from, and a closed-stock marker (Schnapsen) are
table objects too. Last-trick review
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

**Layering (decided, see the [plan](development-slices.md) slice 0).** The library
supplies moves (Actions) and flow (state handlers), as `libs/18xx` does, in two
layers. The **base layer** is what any card game can use: card catalog and decks,
zones and their visibility, shuffling, dealing, drawing and reshuffling,
simultaneous choices, transfers between players, seats and the result ledger. The
**ready-made procedures** sit on top: trick play, bidding (auctions and bidding for
tricks), exchanges, the Climb, Round results. A title may use a procedure as
is, adjust it through hooks, wrap its handlers, run its own states between the
procedure's steps, or skip it and write its own moves on the base layer. **Every
title names its own moves**, even where the library implements them; library
internals use generic names.

### 5.1 `libs/card-games` (logic)

| Layer     | Candidate module                   | Shared behaviour                                                                                                                                                                                                                                         | Main customisation hooks                                                                                                                                                                                                      | First consumers / evidence                                         |
| --------- | ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Base      | Card catalog and decks             | Stable IDs incl. copy index; suit/rank/class (suits may differ in size and range); cards outside suits; point values; deck builders; optional instance state (orientation, face down)                                                                    | Title card definitions; point counting (additive or grouped)                                                                                                                                                                  | K `cards.ts`, DK `cards.ts`; §3.1, §3.12, §3.20                    |
| Base      | Ranking and effective suit         | `effectiveSuit(card, context)`, `strength(card, context)` as one context object used by legality and resolution; the context is hand state that may change mid-hand                                                                                      | Contract, level, declarations (Schweinchen), per-trick changes (Boast or Nothing) supply the context                                                                                                                          | DK `ranking.ts`; Euchre, Tractor, K colour games; §3.6             |
| Base      | Zones with visibility              | Hands, set-aside piles, draw and discard piles, face-up rows, personal decks, public per-player areas; public counts; known-hand accessor; ordered zones with a reorder policy; public subset zones beside protected ones; public attributes by position | Visibility policy per zone (Owner, HostOnly, public, opened hands, a title-supplied custom policy); reorder policy                                                                                                            | K/DK `playerState.ts` (identical pattern); §3.16, §3.19, §3.20     |
| Base      | Deal, draw and reshuffle           | Protected shuffle, schedule of packets/talon, deal metadata, redeal check; draws during play (winner first, face-up top), stock closing, reshuffling discards                                                                                            | Schedule; interrupt points; redeal predicate; "counts as a deal"; draw order                                                                                                                                                  | K/DK `dealHand`; Schnapsen, Hanabi; §3.2, §3.19                    |
| Base      | Transfers and simultaneous choices | Cards between zones with disclosure and insert position; simultaneous submissions private until resolution; whole-zone transfers                                                                                                                         | Selection constraints; target schedule; disclosure                                                                                                                                                                            | K talon; DK Armut; Hearts, Sushi Go; §3.3                          |
| Base      | Seats and turns                    | Seat helpers on Common's turn manager; two seats; a dummy seat played by another; skips                                                                                                                                                                  | Next seat, sitting-out seat, dummy controller                                                                                                                                                                                 | K/DK `gameState.ts`; Bridge, The Crew; §3.8                        |
| Base      | Side resolver                      | Fixed teams, declarer vs rest, called card, holder of cards, n-th copy; public vs own side; cooperative (everyone one side)                                                                                                                              | Partnership kind; reveal events                                                                                                                                                                                               | K `kingCall.ts`/`sideOf`; DK `sideOf`/`publicSideOf`; §3.7         |
| Base      | Hand result and match              | Result record in end-hand metadata; ledger; deals/target/level; Game Progress                                                                                                                                                                            | Formula; target; level effects                                                                                                                                                                                                | K/DK `endHand`, `handScoring.ts`, DK `progression.ts`; §3.14–3.15  |
| Procedure | Trick play                         | `Trick`/`CompletedTrick` records; contributions of one or more cards with a declared payload; composable legality; resolution with tie policy; disposal; next leader; trick-completion metadata                                                          | Contributor order and closure; legality chain (sees trick so far, current winner, partners, zone state; may answer "no legal play"); resolution (one winner, places or nobody); disposal; next leader; after-trick title step | K/DK `tricks.ts` (identical schemas); §3.9–3.10                    |
| Procedure | Exchanges                          | Simultaneous pass rounds with a direction schedule; talon pickup and lay-away; tribute                                                                                                                                                                   | Selection constraints; targets; disclosure; skip conditions                                                                                                                                                                   | K talon; DK Armut; Hearts, Yokai Septet; §3.3                      |
| Procedure | Auction driver                     | Bidding turns, passes, closing rule, seat priority                                                                                                                                                                                                       | Bid domain and order; closing rule; all-pass outcome                                                                                                                                                                          | K auction, DK reservations; §3.4                                   |
| Procedure | Bidding for tricks                 | Everyone bids once (in turn or simultaneously); targets per player or side; Nil and Blind Nil                                                                                                                                                            | Legal-bid hook seeing earlier bids; bid domain; side aggregation                                                                                                                                                              | Oh Hell, Spades, Wizard, Skull King; §3.4, §3.14                   |
| Procedure | Announcement ledger                | Calls per side/target, double levels, validity windows                                                                                                                                                                                                   | Call catalog; deadline predicate; who may double whom                                                                                                                                                                         | K/DK `announcements.ts`; §3.5                                      |
| Procedure | Online play features               | System Actions: auto-play a forced card (per-player preference), play out a settled hand, claims                                                                                                                                                         | "Is the result settled" predicate                                                                                                                                                                                             | §3.18                                                              |
| Procedure | _Later:_ Climb                     | Combination classifier, comparator, round state, finishing order, lead handoff                                                                                                                                                                           | Combination catalog; comparator context updated by plays; add-to-current; closure; disposal of beaten cards; pass rule; wilds; bombs                                                                                          | Guan Dan, Dou Dizhu, Tichu, Dalian Red 5, designer climbers; §3.11 |
| Procedure | _Later:_ matching round            | Pile top, match predicate, draw-from-stock, reshuffle, turn effects                                                                                                                                                                                      | Match rule; action card effects; draw policy                                                                                                                                                                                  | Crazy Eights, Uno-style; §3.12                                     |

**Stays title-specific:** contract catalogs and their values; scoring formulas and
bonus tables; special-card powers (Tichu specials, Excuse, Dragon gift);
announcement catalogs; tribute and tie rules beyond the transfer primitive;
irregularity rules; tournament conversion tables.

### 5.2 `libs/card-games-ui`

| Candidate                    | Notes                                                                                                                                                                                                                |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Card face adaptor            | Renders a title-supplied face for a card ID; packs and preferences stay title-owned (K `cardArt.ts`, DK `cardImages.ts`)                                                                                             |
| Hand                         | Overlap, expose-on-focus spacing, legal/dimmed states, staged picks, drag-to-play; sort key supplied by the title; a fixed-order mode with insert positions; cards either way up; a hand facing outward (backs only) |
| Seat ring layout             | 2–7 seats, sitting-out seat, dummy/open hand slot, per-seat badges (dealer, declarer, side, card count, tricks won / bid), public cards in front of a seat                                                           |
| Trick area and piles         | Trick with one or more cards per contribution; won piles with counts; last-trick view as a title-chosen policy                                                                                                       |
| Card flights and animators   | `CardPlaces`, flights, deal/trick/pass animators driven by schedule data; history/Undo direct moves                                                                                                                  |
| Score sheet                  | Rows from end-hand Action metadata, running totals, title-supplied columns                                                                                                                                           |
| _Later:_ climbing play stack | Successive plays with pass markers, combination grouping, wild interpretation labels                                                                                                                                 |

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
8. **Disclosure to one other player.** Passing (Hearts, Armut, drafting) needs no
   new policy: passed cards land in the receiver's owner-visible hand and the giver
   already saw them; pending submissions are actor-only. The Uno challenge, a hand
   shown to the challenger only, is the genuine one-recipient case and needs a named
   custom policy ([HI]).
9. **Hands seen by everyone but their owner.** Hanabi and Luz need a named custom
   policy, which isn't trusted for guarded execution: Actions reading those hands run
   on the host, and the owner's Actions name positions, not card IDs (§3.16).
10. **What one contribution is.** Designer games play two cards as one typed event,
    a card with modifiers, a face-down stand-in or a re-valued card; a seat may
    contribute twice to one trick, and a trick may close before everyone plays. A
    trick record of exactly one card per seat would exclude them (§3.10).
11. **A procedure that hands control back.** Titles act between the steps of a trick
    (filing it, redistributing it, choosing a leader, updating suit order). A
    procedure that runs a trick as one sealed step forces such titles to skip it.
12. **Scoring.** Formulas share almost nothing beyond a result row and totals.

### 5.4 Layer fit

How each unusual or designer game would sit on the two layers of §5 and the
[plan](development-slices.md). **Base** names base-layer parts: Cards, Zones, Deal,
Draw, Transfer, Simul (simultaneous choices), Seats, Sides, Result. **Procedure**
names the ready-made procedure and the hooks it needs. **Title** is what the title
writes itself. **Not yet planned** is what the layers would need that the plan didn't
already cover; the plan's slices now admit each of these (without building them).

#### Trick-taking designer games

| Game                | Base                                                                                          | Procedure (hooks)                                                                                                                      | Title                                    | Not yet planned                                                                                        |
| ------------------- | --------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Potato Man          | Cards, Zones (public token supply, personal draw piles), Draw, Result                         | Trick (legality, resolution, "no legal play" ends the hand; two-player contributor order)                                              | Token rewards, special beat              | **Must-not-follow** legality; "no legal play" outcome; a seat contributing twice; draw after each card |
| Dog Tag Trick       | Cards (orientation), Zones, Deal, Result                                                      | Trick only if contributions are multi-card and resolution returns ranked places                                                        | Event classifier, place scoring          | **Multi-card contributions**; ranked placements; otherwise its own trick moves on the base layer       |
| Boast or Nothing    | Cards, Zones, Deal, Result                                                                    | Trick (resolution; after-trick update of the ranking context; exempt pass cards)                                                       | Rank-tower update, target scoring        | **Hierarchy that changes mid-hand**                                                                    |
| The Green Fivura    | Cards (face-down state), Zones, Result                                                        | Trick (contribution with a declared face; host-checked legality; one per trick)                                                        | Sum-to-25 scoring                        | Hidden real card on a public play (`Owner` on the play record); host-only legality                     |
| Shut the Books      | Cards, Zones (public prediction rows), Result                                                 | Trick (hand ends when any hand is empty; after-trick title step); BidT (card bids)                                                     | Filing tricks under predictions, scoring | Bids made of cards; after-trick title step; unequal hands                                              |
| Trick to the Future | Cards, Zones (token supply), Result                                                           | Trick (contribution with declared value and tokens; later-of-equals tie)                                                               | Value rules, token scoring               | Declared value and tokens in a contribution; tokens travelling with the trick                          |
| Schadenfreude       | Cards (jesters in every suit), Zones, Result                                                  | Trick (resolution: second-highest; disposal: own and off-suit cards)                                                                   | Duplicate cancelling, threshold end      | Disposal hook (not everything to the winner)                                                           |
| Trick of the Rails  | Cards, Zones (public lane row, per-player shares, public rows)                                | Trick (disposal to many zones; after-trick lane effect)                                                                                | Lane effects, company scoring            | Disposal to several zones; after-trick title step                                                      |
| American Bookshop   | Cards, Zones, Simul (final picks), Result                                                     | Trick (closure: sum limit closes it early)                                                                                             | Majority scoring                         | **Trick closing before every seat plays**                                                              |
| Texas Showdown      | Cards, Zones, Result                                                                          | Trick (legality sees whole trick; resolution by most numerous colour; leader choice)                                                   | Penalty scoring                          | Legality reading the whole trick; chosen next leader                                                   |
| Yokai Septet        | Cards (uneven suits), Zones, Deal, Sides, Result                                              | Trick (mid-hand end check); Exch (pass to partner)                                                                                     | Capture scoring                          | — (end checks after each trick were planned)                                                           |
| 3 Tricky Pigs       | Cards (modifiers), Zones, Simul (secret bids), Result                                         | Trick (contribution: card + modifiers; lowest-wins resolution; lead restriction; end when leader can't lead); BidT (secret categories) | Bid scoring                              | **Multi-card contributions** (primary + modifiers); bids secret until scoring                          |
| 12 Chip Trick       | Cards (public colour), Zones (public subset, public attribute), Seats (dummy), Result         | Trick (no follow; disposal back into hands; after-trick redistribution)                                                                | Redistribution order, 21 scoring         | Played cards returning to hands; **partly known hands**; public attribute of a hidden card             |
| Luz                 | Cards (public colour), Zones (all-but-owner, fixed order), Transfer (pass whole hand), Result | Trick (play by position); BidT (range bid)                                                                                             | Range scoring                            | **Hands visible to all but their owner**; **fixed-order hands**; play by position                      |

#### Climbing designer games

| Game            | Base                                                                                               | Procedure (hooks)                                                                                                                          | Title                         | Not yet planned                                                            |
| --------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------- | -------------------------------------------------------------------------- |
| Of What's Left  | Cards (wilds, specials), Zones, Result                                                             | Climb (pass rule: compulsory at ≤ 5 cards; declared wilds; immediate end)                                                                  | Special cards, scoring        | Pass-rule hook                                                             |
| Five Three Five | Cards, Zones (second hand set aside), Result                                                       | Climb (add-to-current; overwrite; closure by content)                                                                                      | 8s rule, scoring              | **Play combining with the current combination**; closure hook              |
| LOOP            | Cards, Zones (per-player play areas, set-aside cards), Transfer (hand passes left), Result         | Climb (comparator direction in context; skip effect)                                                                                       | Reveal-to-flip, board scoring | **Comparator context changed mid-round**                                   |
| Panda Spin      | Cards (orientation), Zones, Result                                                                 | Climb (lock-out pass; disposal of a passer's cards back into hand; bombs; specials)                                                        | Symbols, scoring              | Per-player contributions in a round; disposal hook; card orientation       |
| Hachi Train     | Cards (two-rank specials), Zones (fixed order), Draw (on pass), Result                             | Climb (adjacency; beaten cards to the beater's hand at chosen positions)                                                                   | Asset scoring                 | **Fixed-order hands**; insert at position; draw on pass                    |
| Maskmen         | Cards, Zones, Result                                                                               | Climb (comparator learned from plays, kept for a season; lock-out pass)                                                                    | Strength chart                | **Order established during play** (comparator context updated by plays)    |
| Henhouse        | Cards (public wilds), Zones (public power row, public cards in front), Result                      | Climb (cross-type beat; powers changing the beat rule)                                                                                     | Powers, scoring               | Beat rule changed by a taken power; public cards owned by a seat           |
| Haggis          | Cards (public wilds), Zones (public cards in front, set-aside cards), Seats (two or three), Result | Climb (bombs in turn; disposal chosen by the winner after a bomb); Announcements (bet before one's first card)                             | Bomb ranking, scoring         | Disposal depending on the winning combination                              |
| Chimera         | Cards (outside ranks), Zones (kitty), Simul (defenders' swap), Sides (per hand), Result            | Bidding (passers may return; forced bid after a second passed-out deal); Exch (size set by the bid); Climb (attached cards; bombs in turn) | Combination list, bonuses     | Exchange size read from the contract; unequal hands; counting bombs played |

#### Evidence games named by the maintainer, and unusual traditional games

| Game          | Base                                                                                                        | Procedure (hooks)                                                                                                                                                       | Title                                               | Not yet planned                                                                                |
| ------------- | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| The Crew      | Cards, Zones (public subset: communicated card), Seats (dummy), Sides (cooperative), Transfer               | Trick (end check after each trick); Exch (distress pass)                                                                                                                | Tasks, communication rule, missions                 | Cooperative result; a partly open dummy                                                        |
| Wizard        | Cards (outside suits), Zones, Deal (rising sizes; turned card), Result                                      | Trick (exempt cards; "led" set by first suited card); BidT (in turn, even rule)                                                                                         | Trump choice after a turned Wizard                  | Cards outside suits beating trumps (an effective suit of "none")                               |
| Skull King    | Cards (specials), Zones, Simul (bids), Result                                                               | Trick (declared role; resolution may give nobody); BidT (simultaneous)                                                                                                  | Capture bonuses                                     | Resolution with no winner; declared role                                                       |
| Scout         | Cards (orientation), Zones (fixed order), Transfer (insert at position), Result                             | Climb possible (comparator: more cards, sets over runs) but its round ends differently                                                                                  | Show and Scout moves, chips                         | **Fixed-order hands**; orientation; likely writes its own moves on the base layer              |
| Hanabi        | Cards, Zones (all-but-owner), Draw, Seats, Sides (cooperative), Result                                      | none                                                                                                                                                                    | Clue, play, discard moves                           | **Hands visible to all but their owner**; play by position                                     |
| Sushi Go      | Cards, Zones (tableaux), Simul (picks), Transfer (whole hands)                                              | none                                                                                                                                                                    | Pick move, set scoring                              | Whole-zone transfers between owners                                                            |
| Sheng Ji      | Cards (duplicates), Zones, Deal (trump set during the draw), Sides, Result                                  | Trick, if contributions may be several cards with title-owned shape legality and comparison; the throw check reads other hands, so host-only                            | Shapes, throws, levels                              | Multi-card contributions; host-only validation; interrupted deal (already a known limit)       |
| Zhao Pengyou  | As Sheng Ji, plus Sides (n-th copy called)                                                                  | As Sheng Ji                                                                                                                                                             | Friend call                                         | As Sheng Ji                                                                                    |
| Schnapsen     | Cards, Zones (talon, face-up trump), Draw (winner first, closing), Seats (two), Result                      | Trick (legality reading stock state; marriage declaration on a lead; claim)                                                                                             | Trump Jack exchange, 66 claim, game points          | Draw after each trick; closing; follow rules depending on zone state; two seats                |
| Coiffeur Jass | Cards, Zones, Deal, Seats (three or four), Sides, Result                                                    | Trick (ranking by trick number; may trump instead of following)                                                                                                         | Contract choice from an open list, slate settlement | Ranking context that changes between tricks on a schedule; results settled several hands later |
| Mittlere Jass | Cards, Zones, Deal, Result                                                                                  | Trick (a contribution sets the trump; legality before and after it)                                                                                                     | Middle-score scoring                                | Trump fixed by a play; points of won cards valued only at the end of the hand                  |
| Bezique       | Cards (two packs), Zones (melds on table as a public subset), Draw                                          | Trick (as Schnapsen)                                                                                                                                                    | Melds and their scoring                             | Partly known hands (melds playable from the table)                                             |
| German Whist  | Cards, Zones (face-up stock top), Draw                                                                      | Trick                                                                                                                                                                   | Two-stage scoring                                   | Face-up stock top drawn by the winner                                                          |
| Vira          | Cards, Zones (stock), Deal (Preference suit), Seats (one sits out), Sides, Result (pool kept between hands) | Bidding (hold; open-level bids; named contracts); Exch (declarer, then defenders, from one stock; change again or surrender); Trick (ends when one named hand is empty) | Contract table, payments                            | Exchange that loops and can end the hand; allies' shared hands; a pool carried between hands   |

#### Verdict

**Every game above can work mechanically under Option A layered.** The reason is
structural: the base layer never forces a procedure, so a game whose play fits no
ready-made procedure (Hanabi, Sushi Go, and very likely Scout and Dog Tag Trick)
writes its own moves on cards, zones, draws, transfers and simultaneous choices, as
the layering intends. No game needs a third layer or a different split.

Two needs fall **outside the card-game libraries**, in the platform's visibility
contract, and neither blocks play:

- **Hands visible to everyone but their owner** (Hanabi, Luz) work today only through
  a named custom policy. That keeps play correct, but Actions reading those hands
  can't run optimistically on the client. A built-in "everyone but the owner" policy
  in Common would fix that; it is a shared-code decision for the maintainer.
- **A hand shown to one other player** (the Uno challenge, Vira's defenders in one
  contract) likewise needs a named custom policy. Passing (Hearts, Armut, drafting) does not.

The real risk is not that a game can't be built but that the procedures are too
narrow, so titles that should use them bypass them. Three shapings fix that, and
the plan now asks for them (not for building every hook now):

1. **A contribution, not a card.** Trick play records contributions of one or more
   cards with an optional declared payload (value, role, face, tokens), with the
   contributor order and the closing of the trick as hooks. The default stays one card
   per seat.
2. **Replaceable steps with a hand-back point.** Trick play (and later the climbing
   round) is a sequence of steps (contribute, close, resolve, dispose, lead next),
   each replaceable, with a point after each trick or play where the title runs its
   own states, as `libs/18xx` lets titles add `titleStateHandlers`, wrap
   `decisionHandlers` and choose `operatingSteps`.
3. **Mutable hand context.** Ranking and comparator context is hand state the
   procedure passes to every hook and that hooks may update after a trick or play
   (Boast or Nothing, Maskmen, LOOP), not a value fixed at the deal.

The base layer in turn needs zones that may be ordered (with a reorder policy and
insert positions), card instances with optional orientation or face state,
public-subset and public-attribute zones beside protected ones, a title-supplied
visibility policy per zone, and card references by position.

## 6. Evidence gaps and open questions

**Dalian Red 5.**

- **Sources.** The posted rules ([PUB-R5]) are a BoardGameGeek geeklist entry; BGG
  refused automated access, so the text used is a copy pasted by the user. The rest are
  online-platform help pages (娱网/pkgame, QQ游戏, 边锋, 同城游) and Baidu Baike. No
  association or local-club text was found. A baike.com (快懂百科) entry refused
  automated access and wasn't read. A qcds.com Q&A page opens with the Dalian
  description but then lists the 打红五 rules almost word for word from [BK-DR5]: online
  texts merge the two games.
- **Agreed by [PUB-R5] and [BK-R5]:** the special 10 is one marked ♥10; 天外天 is a
  fourth contract; the auction goes once around and the highest claimer declares; 8 of
  a kind is an immediate win at the Shutout stake; the two ♥5s may pair; stakes
  3 / 5 / 10.
- **Open, to settle when the game is built:** when exactly Heavenly (天外天) fails
  (only the final play must stay unbeaten, or every declarer play; whether an opponent
  "shows" a beating play out of turn); who leads when the last player to play went out
  with that play in No Solo; whether a Solo or Shutout declarer's opponents keep playing
  once one is out; payments between several 8-of-a-kind holders.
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

**Designer games.** RulesPal pages ([RP]) are transcriptions of publisher
rulebooks; they weren't compared against the printed rules or a publisher PDF, and
editions may differ.

- **Boast or Nothing:** only the publisher's description (as reproduced on a Steam
  Workshop page) and one review were read; the rulebook, including the full pass-card
  rule, wasn't found.
- **The Green Fivura / Fives:** only two reviews were read; they disagree on the bust
  penalty, and the exact rule for when a card may go face down comes from one
  reviewer.
- **Texas Showdown:** only a player's transcription was read; no publisher text.
- **Shut the Books:** the rules read name red as trump; a search summary of a review
  of the English edition describes blue as trump, with trumps not beating other
  suits unless numbers match. That review wasn't read.
- **Skull King:** the player range and the optional cards' exact rules were read only
  as far as listed in §2.4.
- **Bezique:** Pagat's worked rules use one 32-card pack and 6-card hands; the
  64-card game's hand size wasn't verified.
- **Chimera:** the transcribed rulebook matches a 2014 review of the prototype apart from
  the special cards' names; the later _Chimera & More_ wasn't read.
- **Vira:** Pagat's page and an English summary of one club's "levels" version were read;
  the Stockholm society's Swedish rules weren't.
- **Sushi Go** stands in for "a drafting game"; other drafting games weren't read.

**Other primary sources.** Skat: the ISkO read is the DSkV-hosted 2020 upload; a
November 2022 version is referenced elsewhere and wasn't read. Bridge: duplicate
Laws only; rubber-bridge Laws of Contract Bridge not read. French Tarot: FFT
"donnes libres" rules read; duplicate rules not read. Königrufen: Upper Austrian
Tarockcup rules (4/2023) read; other regional cups and the Austrian Final rules come
via Wikipedia. Doppelkopf: TSR read from the local copy used for DK
(Stand 21.02.2026). Uno: one Mattel instruction sheet read; editions differ.

**Open design questions.**

1. Should card IDs encode suit and rank or be opaque catalog keys? Settled in the
   plan's slice C1: readable IDs, as both games already store.
2. Should the trick engine's ranking context be built once per hand (contract,
   level) and updated by declarations, or recomputed per play?
3. How should last-trick review be specified: as a title presentation policy (UI)
   or as a rule in logic?
4. Where does a per-recipient disclosure live given the current visibility
   policies? Settled for passing (no new policy, §3.16); the Uno challenge and
   "all but the owner" (Hanabi, Luz) need named custom policies unless Common adds
   built-in ones.
5. Is a shared auction driver worth it, given K, Skat, Bridge and Tarot each have
   different priority and closing rules?
6. Which title after Königrufen and Doppelkopf best tests the trick engine's
   generality? Settled with the maintainer: Hearts as soon as the trick core exists,
   then Oh Hell or Spades for trumps and bidding for tricks (plan). A climbing title
   (Guan Dan or Dou Dizhu) would be needed before any climbing module is designed.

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
- **[CJ]** [games/coiffeur-jass](../../games/coiffeur-jass/) and its
  [rules interpretations](../../games/coiffeur-jass/docs/rules-interpretations.md).
- **[DK]** [games/doppelkopf](../../games/doppelkopf/) and its
  [rules interpretations](../../games/doppelkopf/docs/rules-interpretations.md);
  **[DK-UI]** [games/doppelkopf-ui](../../games/doppelkopf-ui/).

**Trick-taking**

- **[WBF]** World Bridge Federation, [2017 Laws of Duplicate Bridge](https://www.worldbridge.org/wp-content/uploads/2017/03/2017LawsofDuplicateBridge-nohighlights.pdf). **[P-Bridge]** [Pagat: Contract Bridge](https://www.pagat.com/auctionwhist/bridge.html).
- **[ISkO]** DSkV/ISPA, [Internationale Skatordnung](https://dskv.de/app/uploads/sites/18/2020/08/ISKO.pdf). **[P-Skat]** [Pagat: Skat](https://www.pagat.com/schafkopf/skat.html).
- **[TSR]** Deutscher Doppelkopf-Verband, [Turnier-Spielregeln](https://doko-verband.de/shared-files/11534/) (Stand 21.02.2026). **[P-Doko]** [Pagat: Doppelkopf](https://www.pagat.com/schafkopf/doko.html).
- **[OÖT]** Oberösterreichische Tarockregeln – Königrufen, Version 4/2023 (Raiffeisen/Mühlviertler Tarockcup), linked from [haudum.at Tarockcup service](https://www.haudum.at/de/tarockcup/service.html). **[P-Kö]** [Pagat: Königrufen](https://www.pagat.com/tarot/koenig.html). **[W-Kö]** [Wikipedia (de): Königrufen](https://de.wikipedia.org/wiki/K%C3%B6nigrufen).
- **[FFT]** Fédération Française de Tarot, [Règlement officiel en donnes libres](https://fftarot.fr/assets/documents/ReglementFFT_DonnesLibres.pdf). **[P-FT]** [Pagat: French Tarot](https://www.pagat.com/tarot/frtarot.html).
- **[P-Schaf]** [Pagat: Bavarian Schafkopf](https://www.pagat.com/schafkopf/bavarian.html) (based on the 2007 Schafkopfschule rules). **[P-Shep]** [Pagat: Sheepshead](https://www.pagat.com/schafkopf/shep.html).
- **[P-Jass]** [Pagat: Schieber Jass](https://www.pagat.com/jass/schieber.html). **[P-Coif]** [Pagat: Coiffeur-Schieber Jass](https://www.pagat.com/jass/coiffeur.html). **[P-Mit]** [Pagat: Mittlere, Molotow and Plus-Minus Jass](https://www.pagat.com/jass/mittlere.html). **[P-Bel]** [Pagat: Belote](https://www.pagat.com/jass/belote.html).
- **[P-Eu]** [Pagat: Euchre](https://www.pagat.com/euchre/euchre.html). **[P-He]** [Pagat: Hearts](https://www.pagat.com/reverse/hearts.html). **[P-Sp]** [Pagat: Spades](https://www.pagat.com/auctionwhist/spades.html). **[P-Wh]** [Pagat: Whist](https://www.pagat.com/whist/whist.html). **[P-OH]** [Pagat: Oh Hell](https://www.pagat.com/exact/ohhell.html).
- **[P-Schn]** [Pagat: Schnapsen](https://www.pagat.com/marriage/schnaps.html). **[P-Bz]** [Pagat: Bezique](https://www.pagat.com/marriage/bezique.html) and its [rules page](https://www.pagat.com/marriage/Bezique_and_Variations.html). **[P-GW]** [Pagat: German Whist](https://www.pagat.com/whist/german_whist.html).
- **[P-Vira]** [Pagat: Vira](https://www.pagat.com/boston/vira.html). **[IV]** Raymond Gallardo, [Iceberg Vira](https://www.pagat.com/docs/IcebergVira.pdf) (2021), a "levels" version.
- **[P-Tr]** [Pagat: Tractor](https://www.pagat.com/kt5/tractor.html). **[P-ZP]** [Pagat: Zhao Pengyou](https://www.pagat.com/kt5/pengyou.html). **[W-H5]** [Wikipedia (zh): 红5 (Taihu, Anhui)](https://zh.wikipedia.org/zh-hans/%E7%BA%A25).

**Climbing**

- **[TI]** Fata Morgana, [Tichu rules (English)](https://fatamorgana.ch/media/pages/fatamorgana/tichu/english-rules/ee9126a1b5-1703236359/tichu_e.pdf).
- **[DDZ-R]** 国家体育总局棋牌运动管理中心, 竞技二打一扑克竞赛规则, [copy linked from Pagat](https://www.pagat.com/docs/landlord412005.doc). **[P-DDZ]** [Pagat: Dou Dizhu](https://www.pagat.com/climbing/doudizhu.html).
- **[P-B2]** [Pagat: Big Two](https://www.pagat.com/climbing/bigtwo.html). **[P-Pr]** [Pagat: President](https://www.pagat.com/climbing/president.html). **[P-ZSY]** [Pagat: Zheng Shangyou](https://www.pagat.com/climbing/shangyou.html). **[P-ZF]** [Pagat: Zheng Fen](https://www.pagat.com/climbing/zhengfen.html).

**Climbing hybrids and matching**

- **[GD-R]** 国家体育总局棋牌运动管理中心 审定, 《竞技掼蛋竞赛规则（试行）》, 2022-09-08, [reproduced by Gansu Qiyuan](http://www.gansuqiyuan.com/show/id/1320.html). **[P-GD]** [Pagat: Guan Dan](https://www.pagat.com/climbing/guan_dan.html).
- **[PUB-R5]** [BoardGameGeek geeklist "Chinese climbing card games", Dalian Red 5 entry](https://boardgamegeek.com/geeklist/295046/chinese-climbing-card-games?itemid=12032374#12032374) (BGG refused automated access; read from a copy pasted by the user).
- **[BK-R5]** [Baidu Baike: 红五（辽宁省大连地区特有的牌类玩法）](https://baike.baidu.com/item/%E7%B4%85%E4%BA%94/569821). **[PK-R5]** [娱网棋牌 (pkgame): 大连红五 游戏介绍](http://www.pkgame.com/help/Mygame/DLHWD.htm), same text as its [game page](http://www.pkgame.com/news.php?ac=ShowGameInfo&nid=83). **[QQ-R5]** [QQ游戏: 大连红五](https://qqgame.qq.com/app/gamedetail_179.shtml). **[BF-R5]** [边锋: 红五游戏中特殊十有什么作用](https://wap.gameabc.com/project/201911/568.html). **[TCY-R5]** [同城游: 红五游戏规则介绍重点](https://m.tcy365.com/news/d20840.html). **[BK-DR5]** [Baidu Baike: 打红五](https://baike.baidu.com/item/%E6%89%93%E7%BA%A2%E4%BA%94).
- **[P-C8]** [Pagat: Crazy Eights](https://www.pagat.com/eights/crazy8s.html). **[UNO]** Mattel, [UNO instruction sheet (30th anniversary edition)](https://service.mattel.com/instruction_sheets/42885-0920_Uno_30th_Instr.pdf).
- **[P-CN]** [Pagat: Card games in China](https://www.pagat.com/national/china.html).

**Designer games (evidence only)**

- **[RP]** RulesPal transcriptions of publisher rulebooks, `https://rulespal.com/<game>/rulebook`:
  **[RP-PM]** [Potato Man](https://rulespal.com/potato-man/rulebook),
  **[RP-DTT]** [Dog Tag Trick](https://rulespal.com/dog-tag-trick/rulebook),
  **[RP-STB]** [Shut the Books](https://rulespal.com/shut-the-books/rulebook),
  **[RP-TTF]** [Trick to the Future](https://rulespal.com/trick-to-the-future/rulebook),
  **[RP-SF]** [Schadenfreude](https://rulespal.com/schadenfreude/rulebook),
  **[RP-TotR]** [Trick of the Rails](https://rulespal.com/trick-of-the-rails/rulebook),
  **[RP-AB]** [American Bookshop](https://rulespal.com/american-bookshop/rulebook),
  **[RP-YS]** [Yokai Septet](https://rulespal.com/yokai-septet/rulebook),
  **[RP-3TP]** [3 Tricky Pigs](https://rulespal.com/3-tricky-pigs/rulebook),
  **[RP-12CT]** [12 Chip Trick](https://rulespal.com/12-chip-trick/rulebook),
  **[RP-LUZ]** [Luz](https://rulespal.com/luz/rulebook),
  **[RP-OWL]** [Of What's Left](https://rulespal.com/of-whats-left/rulebook),
  **[RP-535]** [Five Three Five](https://rulespal.com/five-three-five/rulebook),
  **[RP-LOOP]** [LOOP](https://rulespal.com/loop/rulebook),
  **[RP-PS]** [Panda Spin](https://rulespal.com/panda-spin/rulebook),
  **[RP-HT]** [Hachi Train](https://rulespal.com/hachi-train/rulebook),
  **[RP-MM]** [Maskmen](https://rulespal.com/maskmen/rulebook),
  **[RP-HH]** [Henhouse](https://rulespal.com/henhouse/rulebook),
  **[RP-HAG]** [Haggis](https://rulespal.com/haggis/rulebook),
  **[RP-CHI]** [Chimera](https://rulespal.com/chimera/rulebook),
  **[RP-CREW]** [The Crew: The Quest for Planet Nine](https://rulespal.com/the-crew/rulebook),
  **[RP-WIZ]** [Wizard](https://rulespal.com/wizard/rulebook),
  **[RP-SK]** [Skull King](https://rulespal.com/skull-king/rulebook),
  **[RP-SC]** [Scout](https://rulespal.com/scout/rulebook),
  **[RP-HAN]** [Hanabi](https://rulespal.com/hanabi/rulebook),
  **[RP-SG]** [Sushi Go](https://rulespal.com/sushi-go/rulebook).
- **[BON-D]** Boast or Nothing publisher description, reproduced on a [Steam Workshop page](https://steamcommunity.com/sharedfiles/filedetails/?id=3268018540). **[OG-BON]** The Opinionated Gamers, [Boast or Nothing review](https://opinionatedgamers.com/2021/12/23/boast-or-nothing-review/) (2021).
- **[WEM-GF]** W. Eric Martin, "Tales of Tricks Taken: The Green Fivura, 12 Chip Trick, …" (BGG News, 2023), [reposted](https://svarogsden.com/tales-of-tricks-taken-the-green-fivura-12-chip-trick-tall-tales-and-tortenschlacht/). **[OG-F]** Dale Yu, [Review of Fives](https://opinionatedgamers.com/2025/03/05/dale-yu-review-of-fives/) (2025).
- **[OG-CHI]** Mary Dimercurio Prasad, [Review of Chimera](https://opinionatedgamers.com/2014/05/15/mary-dimercurio-prasad-review-of-chimera/) (2014, prototype).
- **[HAM-TS]** Juha-Matti Santala, [Texas Showdown rules](https://hamatti.org/tabletop/rules/texas-showdown) (player transcription).

This catalog reads rules; it doesn't execute any reference implementation or
certify every rule of every title. Where it relies on Pagat, it says so; where
sources disagree, both readings are recorded above.
