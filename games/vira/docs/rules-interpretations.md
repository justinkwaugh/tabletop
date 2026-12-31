# Rules interpretations

Vira follows the rules on Pagat (https://www.pagat.com/boston/vira.html) with the **bid table of the Stockholm Vira Society** (Stockholms Wirasällskap, adopted 1999), which Pagat reproduces. Where Pagat is silent, the Stockholm Society's own rules (http://www.brusdata.se/Vira/spelregler.htm, http://www.brusdata.se/Vira/Budtab.htm), Sten Helmfrid's (http://vira.lyckans-talisman.se/Vira.html) and Raymond Gallardo's summary of how the Sydgöken club plays (BoardGameGeek; the club runs the Swedish national tournaments) settle the point, and the choices below are made where none does.

User rulings (2026-12-19, 2026-12-21, 2026-12-22, 2026-12-29) are marked **ruling**. Readings taken where the sources are silent are marked **proposed** until confirmed. Tests in `src/components/*.spec.ts`, `src/model/*.spec.ts` and `src/definition/*.spec.ts` cover each one.

## Staging

The game is built in passes (**ruling**). Bids that are not yet offered are simply absent from the bid ladder; the ranks of the bids that are offered are their Stockholm ranks, so later contracts slot in between them.

1. **First pass:** begär, 7-, 8- and 9-spel; solo 6 to 12; vira; solo vira; solo petite and grande misär, their ouverte and ouverte royale forms; surrender.
2. **Second pass:** turné, vingel and tringel; köpmisär; the upgrade of a won solo or köpmisär.
3. **Third pass:** gask på 0 to 6; gök with its passing penalty.

Not planned for now: the four-player table, aces low in misär (Sydgöken tournaments forbid it), the Nivåvira and Isbergsvira variants.

## Table and deal

- **Three players, each for themselves.** Deal, bidding and play go clockwise, as Pagat has it.
- The last seat deals the first hand, so the first seat is Forehand. The deal passes to the dealer's left.
- A full 52-card pack, Ace high to 2 low in every suit. Each player is dealt 13 cards in packets of 4-3-3-3; the 13 cards left over form the stock, face down.
- **Preference.** Pagat turns up the top card of the spare pack. Here a card is drawn at random from a second, freshly shuffled pack and shown to everyone: its suit is Preference, the other suit of its colour is Second Preference, and the two suits of the other colour are Common suits.

## Length and score

- A set-up option for the length: 6 deals (short), 9 (normal, the default) or 12 (long, the length of a tournament game). The game is for three, so the deals come in multiples of three and everyone deals equally (**ruling**; Pagat has no end of game).
- Scores are kept in pinnar (1 bet = 8 pinnar), as each player's balance of chips won and lost, and the pool in betar beside them.
- After the last deal the pool is shared out: each player takes a third of it, counted in pinnar and rounded down, and the odd one or two pinnar go to the player with the lowest balance (Pagat), unless they would lift that player out of last place; then, by the Sydgöken club's rule, two odd pinnar go one each to the two lowest balances, and one odd pinne, when two players tie for lowest, goes to the third player (**ruling**). Drawing level is not leaving last place. A three-way tie is ordered by turn.
- The highest balance wins; a tie for highest is a draw between those players.

## Bidding

- Forehand opens and may not pass. The turn to bid goes clockwise round the players who have not passed. A player who passes is out of the auction. When two players have passed, the third is the declarer and plays the last bid.
    - Whose turn it is to bid is kept by the shared turn manager alone; the auction records only the last bid and who has passed. Tests: `src/definition/biddingTurns.spec.ts`.
- Each bid must be higher than the last. Jump bids are allowed.
- **Equal bids.** A player may hold, that is bid the same as, the last bid if they come before its bidder in the order Forehand, the player on Forehand's left, the dealer. Otherwise they must bid higher.
- **Colour.** A suit bid (begär, 7-, 8-, 9-spel, solo 6 to 12, vira, solo vira) is made plain, in colour or in Preference. The same bid in colour outranks it plain, and in Preference outranks it in colour; all three rank below the next contract in the table. In colour, the declarer must name Preference or Second Preference as trumps. In Preference there is nothing to choose, so the game names Preference as trumps itself, at the moment the declarer would (**ruling**).
- Every bid names its exact contract. Pagat's unnumbered bids ("solo", "köpmisär", "turné" without a number) are not offered as such: clicking the lowest cell of the kind that may be bid is the same bid, and the upgrade below gives the declarer the freedom Pagat gives an unnumbered bid.
- **Upgrade** (**ruling**, Gallardo's words): "If you won the auction with a Solo, Köpmisär/Buy Misère, or Gask contract, you can upgrade it to a higher ranked contract of the same type (Solo, Köpmisär/Buy Misère, or Gask contract, respectively). You can't upgrade a Köpmisär/Buy Misère contract to a Solo Misär/Solo Misère contract, nor can you upgrade a Gask contract to Vira." The solos are solo 6 to 12 and solo vira; the gasks are gask på 0 to 6, in their table order (gask 6 ranks below gask 5). Gök is not upgraded, and no contract is upgraded to gök (Gallardo's table: "upgradeable (except Gök and Vira)"). Any higher-ranked bid of the type may be chosen, whatever its colour: solo 7 in Preference may become solo 8 plain (**ruling**). The declarer upgrades, or keeps the bid, straight after the auction, before naming trumps or buying. Turné, vingel and tringel are not upgraded.
- **Tringel 9** is offered unless the game is set up without it (**ruling**: a set-up option, on by default). Gallardo: the Sydgöken tournaments forbid it, "because another player at the same table is carelessly bidding, and losing, Tringel 9"; many smaller, regional tournaments include it.
- **Passing over gök** (the passing convention; Pagat and Gallardo agree). While the last bid is gök, the first player to pass over it should hold two low guards in different suits, and the second, if they pass too, one. Any player may still pass without them: a **thief pass**. Outbidding the gök ends the obligation; a player who passed before the gök was bid has none. If a gök is held, the count starts again over the holding bid. Each passer's hand is judged as it was when they passed (in gök the opponents do not exchange, so it is also the hand they play).
    - A **low guard** is a 2; a 4 with one lower card of its suit; a 6 with two; an 8 with three; or a 10 with four (**ruling**: five-card low guards count, as in Gallardo's table; Pagat recognises them only "in some circles"). Other cards of the suit do not spoil it: Q-10-8-7-6-3 holds the low guard 8-7-6-3.
    - On screen, a player who lacks the low guards they need sees their Pass button read "Thief pass". The low guards they need and hold are shown beside the button, and its tooltip gives the penalty (**ruling**, 2026-12-29). The others learn of a thief pass only if the gök is won and the penalty paid; when both opponents are thieves, nobody is told (**ruling**, 2026-12-29).
    - The Göken club's re-entry, letting a player who passed over gök bid again when the third player overbids it, is not offered.

## Exchange and surrender

- **Begär, 7-, 8-, 9-spel.** The declarer names trumps, then discards any number of cards, none included, and draws as many from the top of the stock. Then they surrender, play, or, if cards remain in the stock, exchange again (omköp).
    - **Omköp.** Before exchanging again the declarer pays each opponent pinnar as for a simple loss in the trump named, but nothing to the pool. They keep the same trumps, discard at least one card and draw as many. Then they surrender or play.
- **Turné, vingel, tringel.** The declarer turns the top 1, 2 or 3 cards of the stock face up for everyone, and names trumps among their suits (in turné, and when the turned cards share a suit, the game names them itself). Then they discard at least as many cards as were turned and draw as many from the top of the stock, the turned cards first. Then they surrender, play, or, while one more card than they turn remains in the stock, turn again: they pay each opponent pinnar as for a simple loss in the first trumps, turn the next 1, 2 or 3 cards, name trumps among them afresh, and discard and draw at least as many again. Then they surrender or play. There is no bidding in colour: the turned cards decide the trumps.
- **Köpmisär.** The declarer discards exactly the number of cards in the bid (1 to 6) and draws as many. Then they surrender, play, or, while that many cards remain in the stock, exchange the same number again (omköp, paying each opponent the misär's pinnar first). On playing they discard one more card, two in köpmisär 1, before the opponents exchange (**ruling**, Pagat; Gallardo has this discard after the opponents' exchange), and play a closed misär with 12 cards, 11 in köpmisär 1 (the Stockholm table and Gallardo).
- **Vira.** The declarer picks up the whole stock, discards 13, names trumps, and surrenders or plays. The opponents do not exchange.
- **Gask på n** (Pagat and Gallardo). The declarer keeps n cards of their hand (0 to 6, the number in the bid), discards the rest and picks up the whole stock. They then choose the goal, and discard down to the hand they play with (Gallardo's order; Pagat has the discard to 13 come first, then the choice and any further discard, which shows no one anything more):
    - **To win:** they name trumps and discard down to 13. Gask 0, 1, 2, 3, 4 need 7, 8, 9, 10, 11 tricks; gask 6 and gask 5 both need 12. In colour or in Preference the trumps are restricted as in a suit bid.
    - **Misär**, in gask 0 to 4 bid plain only: they discard down to 11, 12, 13, 12, 13 cards for gask 0, 1, 2, 3, 4 and play at no trump to lose every trick. Gask 3 and 4 are open: the hand is laid face up before the first lead.
    - Then they surrender or play. The opponents do not exchange.
- **Gök.** The declarer picks up the whole stock, discards 13, and surrenders or plays a 13-card misär at no trump, the hand laid face up before the first lead. The opponents do not exchange.
- **Solo.** The declarer names trumps, then surrenders or plays. **Solo misär.** In a petite misär the declarer discards one card and plays with 12; in a grande with 13. Then they surrender or play.
- **The opponents' exchange.** When the declarer plays and cards remain in the stock, the opponent on the declarer's left discards any number of cards, up to the number left in the stock, and draws as many; then the other opponent does the same with what is left. Cards left in the stock stay unseen until the hand is over, and are then shown to everyone (**ruling**). Discards, and the cards drawn for them, stay private to whoever made them; that player may consult their own discards until the first card is led, and not after (**ruling**, after the table rule). On screen they show beside the player's hand and in their history until then; after it the history says only how many cards were exchanged, and History View never shows them.
- **Open hands.** In an ouverte misär the declarer's hand is laid face up after the opponents' exchange, before the first lead. In an ouverte royale it is laid face up before the opponents' exchange, and before the declarer decides whether to play. The opponents never see each other's hands: Pagat lets them consult in solo grande misär ouverte royale, but the Sydgöken tournaments do not (**ruling**).
- **Surrender** is one decision, just before the opponents may exchange, or in vira, gask and gök, where they cannot, just before play (**ruling**, after Gallardo: "Before your opponents buy cards, you may surrender the hand"). There is no surrender once play has begun.
    - A contract the declarer exchanged in (begär, the spel, turné, vingel, tringel, köpmisär, vira, gask, gök) costs a simple loss: in the first exchange's columns, or after omköp in the second exchange's.
    - A solo or solo misär costs a codille (Stockholm: "Lagda solospel betalas som om spelföraren gått kodilj").
    - The pinnar are at the rate of the trumps named, as for a game played; misär has its one rate (**ruling**, after Gallardo: "You pay each opponent, in points, the number underneath the pawn". The Stockholm and Helmfrid rules instead pay a surrendered solo at the Common rate unless it was bid in colour).

## Play

- Forehand always leads to the first trick; the winner of each trick leads to the next.
- A player must follow suit if they can. A player who cannot may trump or discard at will.
- The highest trump wins the trick; without a trump, the highest card of the suit led.
- Misär is played at no trump. In a 12-card misär, or the 11-card misär of gask 0, the play ends when the declarer has played their last card; the opponents' last cards are not played.
- **Early end.** The hand stops as soon as no further trick can change its payment: when the declarer has taken enough tricks, or so few that they can no longer avoid a codille. In misär, a second trick for the declarer is a codille (**ruling**; Pagat is silent). The cards still in the players' hands are not shown.

## Payments

Each contract has a row in the Stockholm table: betar to or from the pool for a game won, lost simply (one trick short; in misär, one trick taken) and lost codille (two or more short; in misär, two or more taken), in the first exchange and after omköp; and a number of pinnar for each trump category, Common, Second Preference and Preference (misär has only the Common column).

- A declarer who wins takes the betar from the pool and the pinnar from **each** opponent. A declarer who loses pays the betar into the pool and the pinnar to **each** opponent. The pinnar are the same for a win, a simple loss and a codille (Helmfrid: "Förlusten i pinnar för spelföraren är lika stor vid bet som vid kodilj"). There is no bonus for overtricks.
- **Turning again** in turné, vingel and tringel works like omköp: the pinnar paid before the second turn are those of the first trumps; the hand then pays at the rate of the trumps finally named. Turné 8, vingel 8 and tringel 9 have their own pool columns. Won after a second turn, turné 8 and vingel 8 take 1 bet from the pool (**ruling**, confirmed 2026-12-22: the Sydgöken table as Gallardo gives it is correct; the Stockholm table as Pagat gives it has 0), and tringel 9 takes 1.
- **Gask and gök** (the Sydgöken and Stockholm tables agree): gask takes or pays 1, 1 or 2 betar (won, lost simply, codille), gök 1, 2 or 4; neither has a second exchange. A gask played to win pays pinnar at the rate of the trumps named; a gask misär pays the first column, as any misär. Gök pays no pinnar.
- **Thief pass** (**ruling**, the Sydgöken tournament rule of 2022, as Gallardo gives it). If the gök is won, an opponent who made a thief pass pays the other opponent 3 pinnar, if that opponent was not a thief too; if both were, nothing more is paid. An opponent who passed before the gök was bid, and so needed no low guards, counts as honest and is paid (**ruling**). The original rule, each thief paying 1 bet into the pool (Pagat), is not used. A gök that is lost or surrendered brings no penalty.
- **The pool** starts empty. When a declarer wins more betar than the pool holds, each player puts in one bet, as often as needed, before the declarer takes theirs (**ruling**, the Sydgöken club's practice; Pagat has everyone ante at the start). A loser's betar go into the pool whatever it holds.
