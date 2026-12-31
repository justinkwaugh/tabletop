# Vira scenarios

The dev harness lists the JSON files in this folder under **Scenarios** (see [harness scenarios](../../../../docs/harness-scenarios.md)). They are written by `scripts/build-scenarios.mjs`: build the logic package, then run `node scripts/build-scenarios.mjs` from this package. Each hand is dealt to order and its history starts there, so Undo goes back to the start of the hand; **Last deal** is a whole game played from the first deal.

The players are Anna, Björn and Cecilia. In every scenario but **Last deal**, Anna is Forehand, Björn Middlehand and Cecilia the dealer, and the Preference card is the 2 of hearts: hearts are Preference, diamonds Second Preference, clubs and spades Common.

- **Holding a bid**: Anna opened begär, Björn bid 7-spel, Cecilia passed; Anna to bid.
    - Anna bids 7-spel plain: she may hold it, as Forehand, and the pawn stays on 7-spel.
    - Björn must then bid higher (7-spel in colour or above) or pass; 7-spel plain is no longer his to bid.
- **Declarer's exchange**: Anna bid 7-spel in colour and named hearts; she is to exchange, with 13 cards in the stock.
    - Pick four cards and exchange: four come from the stock, which drops to 9.
    - Anna is then offered play, surrender, or buying again.
- **Buy again (omköp)**: the same 7-spel after Anna exchanged three; she decides, with 10 cards in the stock.
    - Buy again: Anna pays Björn and Cecilia 1 pinne each (balances −2, +1, +1); the pool stays at 0.
    - She must discard at least one card; afterwards she is offered only play or surrender.
- **Opponents buy**: Anna's begär in spades; she bought eight and plays, leaving 5 in the stock. Björn buys first.
    - Björn may exchange up to 5. Exchange 3: Cecilia may then exchange at most 2.
    - Each player's own discards show beside their hand until the first card is led, and not after.
- **Vira with 26 cards**: Anna bid vira and has picked up the whole stock.
    - Her hand shows 26 cards; narrow the window to see it close up.
    - Discard 13: the hand goes back to 13, she names trumps, then chooses to play or surrender.
- **Ouverte royale**: Anna's solo grande misär ouverte royale with a low hand, laid open while she decides.
    - From Björn's or Cecilia's seat, Anna's hand is face up; the other opponent's is not.
    - Play on: the opponents buy with Anna's hand still in view.
- **Petite misär, last card**: Anna's solo petite misär (she discarded one and holds 12); she is to play her last card in the twelfth trick.
    - Play it: the hand ends at once, won, with Björn and Cecilia each left holding a card that is never shown.
    - The unused stock, all 13 clubs, is shown to everyone.
- **Early end**: Anna's 7-spel in hearts, with six tricks taken; she leads the 8 of hearts for the seventh.
    - Play it and let the others follow: the hand ends after seven tricks, won, with six tricks unplayed.
    - The score sheet gets its row; the cards left in hands are not shown; the unused stock, 13 cards, is.
- **Last deal**: the sixth and last deal of a short game, every hand a begär by Forehand; Anna is to play the last card of the hand, her only legal card, the 3 of hearts.
    - Play it: Cecilia's begär ends in codille, and the game ends.
    - The pool, 4 betar (32 pinnar), is shared 12 / 10 / 10: Anna, on the lowest balance, takes both odd pinnar, which don't lift her out of last place. Björn wins with 11.
    - The score sheet shows all six deals.
- **Upgrading a solo**: Anna won the auction with solo 7; she keeps it or upgrades it on the bid table, which stays up for the decision.
    - Every higher solo is offered, in any colour (solo 8 plain included); no other contract is.
    - Keep solo 7: Anna names trumps from all four suits. Upgrade to solo 8 in Preference: the game names hearts for her.
- **Vingel, two suits turned**: Anna won vingel 6; the K♠ and 9♥ lie face up on the stock, for everyone to see.
    - Anna may name only spades or hearts.
    - She must then exchange at least two cards, and draws the K♠ and 9♥ first.
- **Turning again**: Anna won turné 7; the 5♣ made clubs (Common) trumps, and she has exchanged three. She may play, surrender, or turn again.
    - Turn again: she pays nothing, clubs being Common in turné 7; the next card of the stock is turned and names the new trumps.
    - She must exchange at least one card again; afterwards she may only play or surrender, and a loss pays the second-turn rates.
- **Köpmisär**: Anna won köpmisär 3, kept it, and has bought three. She may play, surrender, or buy three again (omköp, for no pinnar in köpmisär 3).
    - Buy again: exactly three cards, no more, no fewer.
    - Play: she first discards one card, to play a closed misär with 12, and then Björn buys from the stock.
- **Gask, keeping cards**: Anna won gask 2 bid plain and kept it. She chooses the two cards she keeps (A♥ K♥ suit her); the rest of her hand is discarded, and she takes the whole stock.
    - She then names trumps, playing for 9 tricks, or plays misär with 13 cards, and discards down to 13.
- **Gask, trumps or misär**: Anna won gask 1 bid plain, kept the A♥ and took the stock: 14 cards. She names trumps (8 tricks with 13) or plays misär (no trick with 12, discarding two).
    - Either way she then plays or surrenders; there is no opponents' exchange.
- **Gök, a thief pass**: Anna opened begär and Björn bid gök. Cecilia, with every diamond, has a low guard in one suit of the two she needs to pass honestly.
    - Her Pass reads "Thief pass". Passing, Anna follows; her hearts give her the one low guard the second passer needs.
- **Gök, the last card**: Cecilia passed Björn's gök as a thief and Anna honestly; Björn, with every spade, has lost no trick in twelve. Play the last trick: the summary shows Björn's gök won, and Cecilia paying Anna 3 pinnar.
