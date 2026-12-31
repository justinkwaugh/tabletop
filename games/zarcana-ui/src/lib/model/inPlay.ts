import type { GameAction } from '@tabletop/common'
import { carriesPlay } from '@tabletop/card-territory'
import type { InPlay } from '@tabletop/card-territory-ui'
import {
    carriesWildPair,
    type HydratedZarcanaGameState,
    isActivateTerritory,
    isDiscardForWild,
    isFromHand,
    isPlayCard,
    isTurnOverCard,
    isUsePower
} from '@tabletop/zarcana'

// Cards in play, shown over the hand: those that came from no space on the board (played from the
// hand, turned over by the Fool, copied by the World, or discarded for a wild power), stacked in the
// order they came, for as long as any of them still has a power to use. A card spent before the
// others stays in the stack (the game drops it, so the stack is read from the turn's actions), and
// all go to the discard pile together once the last is spent; the game has them there all along. The
// two discarded for a wild power are out together, joined under its coin. A position opened without
// its actions shows the cards the game still holds in play.
export function inPlayOf(state: HydratedZarcanaGameState, actions: readonly GameAction[]): InPlay {
    const live = (state.turn?.frames ?? []).filter(isFromHand).map((frame) => frame.cardId)
    if (live.length === 0) return { cards: [] }
    // Back through the turn to what began it: cards from the hand, or a territory activated.
    const came: { cardId: number; copy: boolean }[] = []
    let played: number | undefined
    for (const action of actions.toReversed()) {
        if (isTurnOverCard(action) && action.metadata?.cardId !== undefined) {
            came.unshift({ cardId: action.metadata.cardId, copy: false })
        } else if (isUsePower(action) && action.metadata?.copied !== undefined) {
            came.unshift({ cardId: action.metadata.copied, copy: true })
        }
        const [first, partner] = playedFrom(action)
        if (first !== undefined) {
            if (partner !== undefined)
                return { cards: [first, partner], played: first, joined: 'any' }
            played = first
            came.unshift({ cardId: first, copy: false })
            break
        }
        if (isActivateTerritory(action)) break
    }
    // A card copied is in play over the hand only when the card copying it was.
    const cards: number[] = []
    for (const { cardId, copy } of came) {
        if ((!copy || cards.length > 0) && !cards.includes(cardId)) cards.push(cardId)
    }
    return { cards: [...new Set([...cards, ...live])], played }
}

// The cards an action took from the hand to use their power.
function playedFrom(action: GameAction): readonly number[] {
    if (isPlayCard(action)) return [action.cardId]
    if (isDiscardForWild(action)) return action.cardIds
    if (carriesWildPair(action)) return action.wildPair
    return carriesPlay(action) ? [action.play] : []
}
