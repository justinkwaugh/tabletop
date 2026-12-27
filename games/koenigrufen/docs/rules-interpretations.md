# Rules interpretations

Königrufen follows the Austrian rules as Pagat (pagat.com) and the German and English Wikipedia articles describe them. Where those sources differ, are silent, or leave a choice to the table, the implementation makes the choices below. Each is covered by tests in `src/definition/*.spec.ts` or `src/model/*.spec.ts`.

## Dealing and the auction

- **Four players, anticlockwise.** The last seat deals the first hand, so the first seat is Forehand. Six cards to each player, six face down to the talon, then six more to each. A game is two to five times around the table (configurable, three by default).
- **Contract order** follows Wikipedia's auction order (Austrian Final / Hausruckviertel), with Pagat's Zwiccolo and Farbendreier fitted in by value. Sechserdreier ranks above the Dreier of equal value.
- **Forehand opens with "Mein Spiel" or Sechserdreier.** Rufer and Trischaken are only named by Forehand after "Mein Spiel" is passed out. Bids compete on value: a player seated earlier than the holder may bid any contract of equal or higher value (Pagat's "an equal or higher contract", read as equal value by user ruling, 2026-12-08); anyone else must bid a higher value. Contracts of equal value are listed in the order above.

## Besserrufer (house rules)

- **The bird is named in the bid**, before the next player bids: Besserrufer Pagat, Uhu, Kakadu or Quapil.
- **Its value is the game (1) plus the bird's announced value**: Pagat 3, Uhu 5, Kakadu 7, Quapil 9. Quapil outranks Solodreier (8).
- **It competes on its value** like any bid (Pagat ties with Farbendreier, Uhu with Farbensolo, Kakadu with Bettel Ouvert): an earlier seat may hold it with anything of equal value, anyone else must bid higher. It is listed with the contract of its value, or just above the most valuable one below it.
- **The bird is announced for the declarer's side** when announcements open; the defenders may Kontra it.
- **Giving up** with the called King in the talon pays the game plus the named bird in full to each opponent (the Spieleversum convention). Only that bird counts: the talon is settled before any other announcement, so no Kontra and no other bonus can have been said, and no card is played.

## The called King in the talon

- Declarer either gives up, paying the game to each opponent, or takes a half and plays alone against three; Kontra is not allowed then (Wikipedia).
- In Solorufer the untouched talon counts for the opponents unless the called King is in it; then that half belongs to the declarer (Wikipedia).

## Calling a King

- **Declarer may call a King of their own** (Pagat; user ruling 2026-12-16, ruleset 3) and then plays alone against three, paid by or paying each of them, though nobody knows it until that King is played. The Upper Austrian Tarockcup rules forbid this, and German Wikipedia calls the ban a house rule of some tables.
- With exactly three Kings declarer may also call "the fourth King" without naming its suit. With all four, declarer must name one of their own; "the fourth King" is not allowed then (Pagat), and a player holding all four may still bid a King-calling contract.

## Laying away

- Kings and the Trull may never be laid away; other trumps only when no suit card can be, and trumps laid away are shown face up.
- **Farbendreier** reverses this (house rule): trumps other than the Trull must be laid away before any suit card, declarer choosing which when there are more than three. Suit cards laid away are shown face up and trumps stay face down. Kings still may not be laid away.

## Play

- **Negative games and Trischaken**: beat the highest card so far if possible, and play the Pagat only as the last trump. Declarer leads in the negative games and Farbensolo; Forehand leads in Trischaken, Farbendreier and every other contract. A negative game stops as soon as declarer has failed.
- **Ouvert games** lay every hand open once a card has been led to the second trick (Pagat).
- **Colour games** (Farbendreier, Farbensolo): trumps do not beat the suit led and may not be led while the leader holds a suit card (Wikipedia). A player without the suit led must still play a trump before any other suit, as in other contracts (user ruling, 2026-12-08); the trump cannot win the trick.
- **A player with nothing to announce** (no bonus left for any side they might be on, nothing to double) passes at once, and the history says so. A possible partner's side is not given away: they are skipped only if neither side would have anything.
- **An announced bird** is kept for its trick unless nothing else may be played (Wikipedia).

## Scoring

- **Bonuses** follow Wikipedia's Austrian table, silent / announced: Trull, Four Kings, King ultimo and Pagat 1 / 2, Uhu 2 / 4, Kakadu 3 / 6, Quapil 4 / 8; Valat multiplies the game by 4 / 8. Kontra, Re and Sub each double.
- **Valat** (Upper Austrian tournament rules, Tarockcup 2023, by user ruling 2026-12-08): a Valat, announced or made silently, replaces the game, and beside it only announced bonuses count; silent ones drop out. The Valat concerns only the game, so a failed Valat does not lose the other announcements, which are each won or lost on their own. Research and alternatives: Pagat (everything scores independently), Wikipedia (birds and King ultimo count, Trull and Four Kings not, or only if announced), and the variant where no bonus counts.
- **The Sack** (house rule) is announced only, worth 2: the announcing side takes 46 or more card points.
- **Solorufer and Solodreier** double every bonus but Valat (Pagat). Negative games score no bonuses. The colour games, Farbendreier and Farbensolo, score only Valat and Four Kings, silent or announced (house rule, after Austrian variants).
- **Trischaken**, each for themselves: the two with the most card points pay one each to the two with the fewest; anyone with 36 or more pays two to each other player; anyone without a trick is paid two by each other player. The payments add up. When the second and third highest totals tie, the payment between the two highest and the two lowest is skipped. The winner of the last trick takes the talon.
- **Trischaken talon by trick** (house rule, a game option, off by default): instead, as each of the first six tricks is won, the top card of the talon is shown to everyone and goes into that trick's winner's pile, so the talon is gone after the sixth trick. Each card is given by a System Action (`GiveTalonCard`) that reveals it, so the play that completes one of those tricks cannot be undone once it is shown. Games created before the option existed play the standard rule.
- **The game ends** after the chosen number of times around; the highest score wins, and a tie for highest is a draw between those players.

## Trull house rules (game options)

Three options, all off by default and absent from games created before they existed. They are read from the game's config when a trick is completed and when a hand is scored, so they need no ruleset.

- **Emperor Trick**: if Sküs, Mond and Pagat are all played to one trick, the Pagat wins it. It applies wherever a trump would win the trick, in every contract; in the colour games a suit card that wins a suit lead still wins.
- **Mondfang**: 1 point, silent only, for the side whose Sküs wins a trick holding the other side's Mond. A partner's Mond does not count, and in an Emperor Trick the Pagat, not the Sküs, takes the Mond.
- **Sküsfang**: 2 points, silent only, for the side that wins a trick holding the other side's Sküs. Only the Emperor Trick can do that, so the option needs it: the new-game form greys Sküsfang out until the Emperor Trick is on, and Sküsfang never counts without it.
- Both bonuses score like the other silent bonuses: for the capturing side, doubled in Solorufer and Solodreier, not at all in negative games, Trischaken or the colour games, and not beside a Valat. They cannot be announced or doubled.

## Rulesets

A game keeps the rules it was started under, so its recorded Actions replay as they were played. The State's `rules` holds the ruleset; games started before it existed have none and play ruleset 1.

- **Ruleset 2** (2026-12-08): a colour-game player without the suit led must play a trump; a seat with priority may hold with any bid of equal value, and everyone else must bid a higher value; a player with nothing to announce passes at once; a Valat counts announced bonuses beside it. Ruleset 1 had colour-game players hold trumps back while suit cards remained, compared bids by rank, waited for every announcer, and let a Valat replace every other bonus.
- **Ruleset 3** (2026-12-16): declarer may call a King of their own and play alone, and a player holding all four Kings may bid a King-calling contract. Ruleset 2 allowed only Kings declarer did not hold, so a player with all four could not bid one. The UI's descriptions give ruleset 3.
