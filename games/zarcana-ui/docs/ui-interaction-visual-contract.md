# Zarcana interaction visual contract

The shared table's behaviour is in [the card-territory contract](../../../libs/card-territory-ui/docs/ui-interaction-visual-contract.md). This holds what Zarcana adds.

## Visual intents

- **The turn's option.** Territories the player may activate are marked; every hand card that may be played is choosable; the panel offers Draw, Turn pyramids, Discard 2 for wild, Call the end and Pass.
- **The Tower's wall** (`WallTray.svelte`): the hand's tray, mossy slate under battlements, the table showing between them.
- **A card held back.** The High Priestess drawn again in the turn she granted is not choosable. She may still be one of two cards discarded for a wild power.
- **Bidding and tribute.** A card is lifted, then bid; Hold back is offered throughout, until a rebid is forced. A tribute's cards are picked, amber, and handed over by the button.
- **Turning pyramids.** Each pyramid turns on the board as it is chosen, for the turn's option and for the Devil; End turn or Done sends them together. The Devil's flavour plays as each turns, not again when they are sent.
- **Who acts.** Where a power stands its minion up and several could use it, some lying down, those pyramids are marked after the target is chosen.
- **Any minion's.** A plain draw, Justice's trade and Judgement do the same whichever minion uses them, so none is asked for.
- **The Sun.** Its cards from the hand are offered in the hand, raised, and the deck is marked beside them: a tap on either lays it, and none is listed in the prompt.
- **The Moon.** The territory is chosen first, then where it goes.
- **The Tower.** A tap on a pyramid it could strike offers the blow, then destroying the card under it.
- **Growing.** A tap on a pyramid grows it at once; one is added by a tap on the card, though the shared contract would list both.
- **The Emperor.** The blow is chosen first, then the cards demanded, drawn as fans of card backs.
- **Cards on a card.** What the Fool turns over and what the World copies lie on it, each on the last, the coins of those under showing, until the last has no power left; then all go to the discard pile together. A card turned over has no Skip while it can be used.
- **Restriction icons.** Beside the prompt on a wide screen; on a phone only as the reason a power can do nothing.
- **Face-down cards.** Drawn by their back. Only the player who laid one has its eye. At the end they lift out from under their pyramids, turn over and slip back before the tally.

## Coexistence and precedence

- Discard 2 for wild and Turn pyramids each let go of the other and of a lifted draw, and hide the marks for activating.
- A tap away while turning lets go of the pyramid in hand and keeps the turns made.
- A wild power's suit comes before its minion and target. Choosing another suit lets go of both, and a tap away lets go of the suit last.
- Reaching for a use that shows a card nobody knew waits for its button, even where it is the only use.

## Shared visual state

- `chosenMode` (wild pair or turning): set by the panel, read by the hand, the board's marks and the panel, cleared by every new state. The player's own, in Live View only.
- `sentFacings`: the turns just sent, so the pyramids do not swing back before the state arrives. It holds for that one action count.

## Verification scenarios

| Scenario                  | Do                                  | Expect                                                         |
| ------------------------- | ----------------------------------- | -------------------------------------------------------------- |
| Major 15 devil            | turn two pyramids, Undo once, Done  | one turn taken back, the other sent; the history says how many |
| Major 18 moon             | choose the minion, then a space     | the territory first, then its destinations marked              |
| Major 04 emperor          | strike the pyramid to the east      | destroyed, then the demand's fans of backs                     |
| Major 16 tower            | tap the pyramid to the east         | its blow and the card under it both offered                    |
| Major 01 magician         | choose a suit, then another         | the marks follow the suit                                      |
| Major 10 wheel of fortune | lay the card, change to Bob's view  | Alice has its eye, Bob does not                                |
| Ready to call the end     | call it and play the last turns out | "turns left" counts down to the caller's own, then the tally   |

`tests/table.spec.ts` automates the Devil, the Moon, the Tower, the wild suits, who acts, the restriction icons and face-down cards. The others are checked by hand.
