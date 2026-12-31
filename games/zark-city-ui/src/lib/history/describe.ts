import type { GameAction } from '@tabletop/common'
import { sizeName } from '@tabletop/card-territory'
import {
    type BidsShown,
    bidsShownWords,
    type Describer,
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

const card = (cardId: number) => ({ cardId, words: cardName(cardId) })
const pyramid = (pieceId: number) => ({
    pieceId,
    words: `a ${sizeName(STOCK.sizeOf(pieceId))}`
})
const counted = (count: number, noun: string) => `${count} ${noun}${count === 1 ? '' : 's'}`

// One line of a turn, after the name of the colour taking it; undefined for one history skips, as the
// card every turn starts by drawing.
export function describeStep(action: GameAction, names: Describer): Phrase | undefined {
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
        const { cardId, besideCardIds } = action.metadata
        const beside = listed(besideCardIds.map(card))
        return say`flew ${card(cardId)} beside ${beside} with ${card(action.aceId)}`
    }
    if (isAttack(action)) {
        if (!action.metadata) return undefined
        const { added, cardId, drawnCount } = action.metadata
        const { pieceId } = action
        const whose = `${names.factionName(STOCK.factionOf(pieceId))}’s`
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

// The bids turned up, by the colours that bid.
export function bidsShownBy(
    action: GameAction,
    factionOf: (playerId: string) => number
): BidsShown | undefined {
    if (!isRevealBids(action) || !action.metadata) return undefined
    const { bids, seats } = action.metadata
    return {
        bids: bids.map(({ playerId, cardId }) => ({ factionId: factionOf(playerId), cardId })),
        seats: seats.map(factionOf)
    }
}

// What an action outside any turn did, read from its input and metadata: the bids and starting cards.
export function describeAction(action: GameAction, names: Describer): string | undefined {
    const shown = bidsShownBy(action, names.factionOf)
    if (shown) return bidsShownWords(shown, names.factionName)
    // Sealed until all are in, and told together then.
    if (isBid(action)) return undefined
    if (action.playerId === undefined) return undefined
    const who = names.playerName(action.playerId)
    if (isDrawCard(action)) return `${who} drew a card`
    const step = describeStep(action, names)
    return step && `${who} ${wordsOf(step)}`
}

// What a player's action did, for the Undo and Redo lists, which name every kind, a bid still sealed
// and the turn's first draw among them.
export function describeMove(action: GameAction, names: Describer): string {
    if (isBid(action)) return `bid ${cardName(action.cardId)}`
    if (isDrawCard(action)) return 'drew a card'
    const step = describeStep(action, names)
    return step ? wordsOf(step) : 'took an action'
}
