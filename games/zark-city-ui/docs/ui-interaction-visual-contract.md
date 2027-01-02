# Zark City interaction visual contract

The shared table's behaviour is in [the card-territory contract](../../../libs/card-territory-ui/docs/ui-interaction-visual-contract.md), Zark City's marquee and near wins with it. This holds what else Zark City adds.

## Visual intents

- **The turn's option.** With nothing picked, the player's pyramids that can do anything are marked, every hand card that can be used is choosable, and the panel offers Draw. A card or pyramid that can do nothing is left unmarked, with no reason given.
- **Drawing.** Every turn starts with a press of Draw, never by itself, so the player before can still undo. Draw names how many cards it takes, those discarded among them. With none left anywhere a turn starts at its option, and the button says Pass.
- **Bidding.** A card is lifted, then bid. Those that may not be bid are dimmed. It is the colour's starting card, held out over the hand until it is laid: the first player's goes to the board as the bids are shown, the others' stay out, each amber once its player is to lay it.
- **A number card** picked marks the spaces it may be built on: beside the player's own cards, or beside any card to hatch.
- **A lone ace** marks two things at once: the player's cards it may fly, and the pyramids it may attack. Tapping either settles which. Once a card to fly is chosen, only its landings are marked.
- **Attack cards.** Only cards the attack needs stay picked: a stronger one sends back the weaker ones it leaves unneeded, and one not needed is not choosable. The pyramids the picked cards pay for are marked, and the prompt names their sizes.
- **The target.** Choosing a pyramid to attack keeps the cards picked. The panel then offers Demolish, and Convert as one button for each size the stash allows, drawing that pyramid.
- **A pyramid of the player's own** picked marks the cards it may move to. Grow and Spawn are buttons, and only what it can do is named.
- **Discarding.** Every hand card is raised until as many are picked as must go. The button and the discard pile then both take them.
- **Large numbers.** As the corner numbers grow (`Number size`), the drawing in the middle shrinks a little for them, and the pip by each number keeps its size, so it is not counted with the middle's. Upright numbers at a card's foot keep the corner, their pips over them.

## Coexistence and precedence

- Cards come before the target: with none picked, another colour's pyramid is no choice.
- Picking a card lets go of a pyramid. Lifting cards to draw lets go of both, and any other choice puts the lifted cards back.
- While cards are picked, none of the player's own pyramids can be picked: a tap on any that is no target falls to the space under it.
- The winning marquee takes the place of the near-win frames.

## Shared visual state

- `picks`, `selectedPiece`, `selectedSpace` (the card to fly) and `victim`: the stages of one selection, read by the hand, the board, the discard pile and the panel. Undo steps back through them, and every new state clears them. They are the player's own, in Live View only.
- `frames`: the marquee or the near-win frames, drawn from the state shown, so they hold in History View too.

## Verification scenarios

| Scenario          | Do                                         | Expect                                                                    |
| ----------------- | ------------------------------------------ | ------------------------------------------------------------------------- |
| Near a win        | choose the Ace of Hearts                   | cards to fly and the small pyramid in reach marked together               |
| Attack every size | choose a Jack, then the King               | the Jack goes back, and every pyramid in reach is marked                  |
| Attack every size | choose the King, then the large, then Undo | the target let go, the King still picked                                  |
| Hemmed in         | look at the hand                           | neither number card choosable                                             |
| Last card         | draw, then pass from player to player      | Draw 1, then Pass and no first draw                                       |
| Reshuffle         | draw three                                 | one card off the old deck, the discards riffled, two off the new; 54 left |

`tests/table.spec.ts` automates the attack cards, the discard, near wins, the last card, the hemmed-in hand and the reshuffle. The others are checked by hand.
