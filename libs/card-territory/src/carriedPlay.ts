import * as Type from 'typebox'
import type { GameAction } from '@tabletop/common'

// The card a player plays from the hand may ride on what they do with it next, such as a power
// use or a skip, rather than going ahead on its own: other players then see the card only once
// it is acted on, never one tried and put back. The action is taken as if the card had been
// played just before it. A title spreads these fields into each action that may carry a play.
export function carriedPlayFields(cardId: Type.TInteger) {
    return { play: Type.Optional(cardId) }
}

// Whether an action carries the card played from the hand for it.
export function carriesPlay<A extends GameAction>(action: A): action is A & { play: number } {
    return 'play' in action && typeof action.play === 'number'
}
