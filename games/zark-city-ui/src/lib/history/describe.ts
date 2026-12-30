import type { GameAction } from '@tabletop/common'
import { sizeName } from '@tabletop/card-territory'
import {
    bidsShownWords,
    DID,
    listed,
    mentionSize,
    type Phrase,
    say,
    wordsOf
} from '@tabletop/card-territory-ui'
import {
    cardName,
    DRAW_MORE,
    isAttack,
    isBid,
    isBuild,
    isDiscard,
    isDrawCard,
    isDrawMore,
    isFly,
    isGrow,
    isHatch,
    isMove,
    isPlaceStarter,
    isRevealBids,
    isSpawn,
    STOCK
} from '@tabletop/zark-city'

type NameOf = (factionId: number) => string

const card = (cardId: number) => ({ cardId, words: cardName(cardId) })
const pyramid = (pieceId: number) => ({
    pieceId,
    words: `a ${sizeName(STOCK.sizeOf(pieceId))}`
})
const counted = (count: number, noun: string) => `${count} ${noun}${count === 1 ? '' : 's'}`

// One line of a turn, after the name of the colour taking it; undefined for one history skips, as the
// card every turn starts by drawing.
export function describeStep(action: GameAction, nameOf: NameOf): Phrase | undefined {
    if (isPlaceStarter(action)) {
        return action.metadata && say`started on ${card(action.metadata.cardId)}`
    }
    if (isDrawMore(action)) {
        const count = action.metadata?.drawnCount
        return count === 0 ? 'passed' : `drew ${counted(count ?? DRAW_MORE, 'card')}`
    }
    if (isGrow(action)) {
        if (!action.metadata) return undefined
        const { to, cardId } = action.metadata
        return say`grew to ${pyramid(to)} on ${card(cardId)}`
    }
    if (isSpawn(action)) {
        if (!action.metadata) return undefined
        const { pieceId, cardId } = action.metadata
        return say`spawned ${pyramid(pieceId)} on ${card(cardId)}`
    }
    if (isBuild(action)) return say`built ${card(action.cardId)}`
    if (isHatch(action)) {
        if (!action.metadata) return undefined
        return say`hatched ${pyramid(action.metadata.pieceId)} on ${card(action.cardId)}`
    }
    if (isMove(action)) {
        if (!action.metadata) return undefined
        const { fromCardId, toCardId } = action.metadata
        return say`moved ${pyramid(action.pieceId)} from ${card(fromCardId)} to ${card(toCardId)}`
    }
    if (isFly(action)) {
        if (!action.metadata) return undefined
        return say`flew ${card(action.metadata.cardId)} with ${card(action.aceId)}`
    }
    if (isAttack(action)) {
        if (!action.metadata) return undefined
        const { added, cardId, drawnCount } = action.metadata
        const { pieceId } = action
        const whose = `${nameOf(STOCK.factionOf(pieceId))}’s`
        const target = say`${{ ...mentionSize(pieceId, STOCK), whose }} on ${card(cardId)}`
        const done =
            added === undefined
                ? say`demolished ${target}`
                : say`converted ${target} to ${pyramid(added)}`
        const change = drawnCount > 0 ? `, drawing ${counted(drawnCount, 'card')}` : ''
        return say`${done} with ${listed(action.cardIds.map(card))}${change}`
    }
    if (isDiscard(action)) return DID.discarded(action.cardIds.map(card))
    return undefined
}

// What an action outside any turn did, read from its input and metadata: the bids and starting cards.
export function describeAction(action: GameAction, nameOf: NameOf): string | undefined {
    if (isRevealBids(action)) {
        return action.metadata && bidsShownWords(action.metadata, nameOf)
    }
    // Sealed until all are in, and told together then.
    if (isBid(action)) return undefined
    if (!('factionId' in action) || typeof action.factionId !== 'number') return undefined
    if (isDrawCard(action)) return `${nameOf(action.factionId)} drew a card`
    const step = describeStep(action, nameOf)
    return step && `${nameOf(action.factionId)} ${wordsOf(step)}`
}

// What a player's action did, for the Undo and Redo lists, which name every kind, a bid still sealed
// and the turn's first draw among them.
export function describeMove(action: GameAction, nameOf: NameOf): string {
    if (isBid(action)) return `bid ${cardName(action.cardId)}`
    if (isDrawCard(action)) return 'drew a card'
    const step = describeStep(action, nameOf)
    return step ? wordsOf(step) : 'took an action'
}
