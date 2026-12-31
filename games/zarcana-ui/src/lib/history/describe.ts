import type { GameAction } from '@tabletop/common'
import { carriesPlay, type PyramidSize, sizeName } from '@tabletop/card-territory'
import {
    andList,
    type BidsShown,
    bidsShownWords,
    DID,
    type Describer,
    facingWords,
    mentionNew,
    mentionPiece,
    mentionSize,
    type Phrase,
    say,
    wordsOf
} from '@tabletop/card-territory-ui'
import {
    cardName,
    carriesWildPair,
    isActivateTerritory,
    isBid,
    isCallEnd,
    isDiscardForWild,
    isDrawCards,
    isEndTurn,
    isPass,
    isPayTribute,
    isPlayCard,
    isReorient,
    isRevealBids,
    isScoreGame,
    isSkipPower,
    isStart,
    isTurnOverCard,
    isUsePower,
    type PowerUse,
    type UsePower,
    STOCK,
    UseKind,
    type UseResult
} from '@tabletop/zarcana'

// The bids turned up, and the players tied for first with them if any were, by their colours.
export function bidsShownBy(
    action: GameAction,
    factionOf: (playerId: string) => number
): BidsShown | undefined {
    if (!isRevealBids(action) || !action.metadata) return undefined
    const { bids, seats, again } = action.metadata
    return {
        bids: bids.map(({ playerId, cardId }) => ({ factionId: factionOf(playerId), cardId })),
        seats: seats?.map(factionOf),
        tied: again?.map(factionOf)
    }
}

// What an action did, in a line starting from who did it, read from its input and its metadata
// alone, in the family's words for the deeds its titles share: the history lists the bids, the
// first pyramids, tribute and the final scores by it, and the panel the last thing that happened.
export function describeAction(action: GameAction, names: Describer): string | undefined {
    const shown = bidsShownBy(action, names.factionOf)
    if (shown) {
        const random = isRevealBids(action) && action.metadata?.random
        return `${bidsShownWords(shown, names.factionName)}${random ? ' (first drawn at random)' : ''}`
    }
    if (isScoreGame(action)) {
        const scores = action.metadata?.scores
            .map((entry) => `${names.playerName(entry.playerId)} ${entry.score}`)
            .join(', ')
        return scores ? `Final scores: ${scores}` : undefined
    }
    if (action.playerId === undefined) return undefined
    const who = names.playerName(action.playerId)
    // Sealed until all are in, and told together then.
    if (isBid(action)) return undefined
    if (isStart(action)) return `${who} placed a small pyramid`
    if (isPayTribute(action)) {
        const count = action.metadata?.count ?? action.cardIds.length
        const to = action.metadata?.toPlayerId
        const cards = `${count} card${count === 1 ? '' : 's'}`
        return `${who} handed ${cards} to ${to === undefined ? 'the Emperor' : names.playerName(to)}`
    }
    const step = describeStep(action, names)
    return step === undefined ? undefined : `${who} ${wordsOf(step)}`
}

// The cards an action drew from the deck: the option's one at a time, or a power's.
function drawnBy(action: GameAction): number | undefined {
    if (isDrawCards(action)) return action.metadata?.drawnCount ?? 1
    if (isUsePower(action) && action.use.kind === UseKind.Draw) {
        return action.metadata?.drawnCount ?? action.use.count
    }
    return undefined
}

// A line of a turn in the history: cards drawn one at a time are one line, on the first of
// them, counting them all ("drew 3"); the draws after it and stopping have none.
export function describeTurnStep(
    action: GameAction,
    turn: readonly GameAction[],
    names: Describer
): Phrase | undefined {
    if (isEndTurn(action)) return undefined
    const drawn = drawnBy(action)
    const index = turn.indexOf(action)
    if (drawn === undefined || index < 0) return describeStep(action, names)
    const before = turn[index - 1]
    if (isDrawCards(action) && before !== undefined && drawnBy(before) !== undefined) {
        return undefined
    }
    let total = drawn
    for (const next of turn.slice(index + 1)) {
        if (!isDrawCards(next)) break
        total += drawnBy(next) ?? 0
    }
    if (total === drawn) return describeStep(action, names)
    if (isDrawCards(action)) return DID.drew(total)
    if (!isUsePower(action) || !action.metadata) return describeStep(action, names)
    const counted: UsePower = {
        ...action,
        metadata: { ...action.metadata, drawnCount: total }
    }
    return describeStep(counted, names)
}

// One line of a turn, after the name of the colour taking it; undefined for one history skips.
// An action that carries the card it was played with names the play first.
export function describeStep(action: GameAction, names: Describer): Phrase | undefined {
    const step = describeOwnStep(action, names)
    const played = carriesPlay(action)
        ? DID.played(cardName(action.play))
        : carriesWildPair(action)
          ? discardedForWild(action.wildPair)
          : undefined
    if (played === undefined) return step
    return step === undefined ? played : say`${played} and ${step}`
}

function discardedForWild(cardIds: readonly number[]): string {
    return `discarded ${andList(cardIds.map(cardName))} for a wild power`
}

function describeOwnStep(action: GameAction, names: Describer): Phrase | undefined {
    if (isPlayCard(action)) return DID.played(cardName(action.cardId))
    if (isActivateTerritory(action)) {
        const cardId = action.metadata?.cardId
        return DID.activated(cardId === undefined ? undefined : cardName(cardId))
    }
    if (isDiscardForWild(action)) {
        return discardedForWild(action.cardIds)
    }
    if (isReorient(action)) {
        const [only, ...more] = action.facings
        if (only && more.length === 0) {
            return DID.turned(
                mentionPiece(only.pieceId, names.factionOf(action.playerId), names, STOCK),
                facingWords(only.facing, names)
            )
        }
        return `turned ${action.facings.length} of their pyramids`
    }
    if (isDrawCards(action)) return DID.drew(action.metadata?.drawnCount ?? 1)
    // Said by the cards drawn before it.
    if (isEndTurn(action)) return undefined
    if (isPass(action)) return DID.passed
    if (isCallEnd(action)) return 'called the end: one last turn each'
    if (isTurnOverCard(action)) {
        const { cardId, barred } = action.metadata ?? {}
        if (cardId !== undefined && barred) {
            return `turned over ${cardName(cardId)}, already used this turn`
        }
        return DID.turnedOver(cardId === undefined ? undefined : cardName(cardId))
    }
    if (isUsePower(action)) {
        return describeUse(action.use, action.metadata, names.factionOf(action.playerId), names)
    }
    return undefined
}

function describeUse(
    use: PowerUse,
    result: UseResult | undefined,
    actor: number,
    names: Describer
): Phrase {
    const piece = (pieceId: number) => mentionPiece(pieceId, actor, names, STOCK)
    const newPiece = (size: PyramidSize): Phrase =>
        result?.added === undefined
            ? `a ${sizeName(size)} pyramid`
            : mentionNew(result.added, STOCK)
    // Pyramids taken off besides the one the words name.
    const named = 'pieceId' in use ? use.pieceId : undefined
    const others = (result?.removed ?? []).filter((pyramid) => pyramid.id !== named)
    const lost = (where: string) =>
        DID.lost(
            others.map((pyramid) => piece(pyramid.id)),
            where
        )
    const discarded = result?.discarded?.[0]
    const territory = discarded === undefined ? 'a territory' : cardName(discarded)
    const on = result?.card === undefined ? undefined : cardName(result.card)
    switch (use.kind) {
        case UseKind.Grow: {
            const grown = result?.swapped?.to
            return DID.grew(
                piece(use.pieceId),
                grown === undefined ? undefined : mentionSize(grown, STOCK),
                on
            )
        }
        case UseKind.Clone:
            return DID.added(newPiece(use.size), on)
        case UseKind.Move:
            return say`${DID.moved(piece(use.minionId), undefined, on)}${lost('lost to the void')}`
        case UseKind.Build: {
            const fromDrawPile = use.cardId === undefined
            if (result?.laidFaceDown) return DID.laid('a card face down', fromDrawPile)
            const laid = result?.laid ?? use.cardId
            return DID.laid(laid === undefined ? 'a card' : cardName(laid), fromDrawPile)
        }
        case UseKind.Attack: {
            const swapped = result?.swapped
            const done = swapped
                ? DID.shrank(piece(use.pieceId), mentionSize(swapped.to, STOCK), on)
                : DID.destroyed(piece(use.pieceId), on)
            const demanded = result?.demanded
            return demanded
                ? say`${done} and demanded ${`${demanded} card${demanded === 1 ? '' : 's'}`}`
                : done
        }
        case UseKind.AttackCard:
            return say`${DID.destroyed(territory)}${lost('destroyed with it')}`
        case UseKind.Convert:
            return DID.replaced(piece(use.pieceId), on)
        case UseKind.DestroySpace:
            return say`${DID.destroyed(territory)}${lost('destroyed with it')}`
        case UseKind.PlaceInWasteland:
            return say`added ${newPiece(use.size)} in the wasteland`
        case UseKind.ReorientAround: {
            const [only, ...more] = use.facings
            return only && more.length === 0
                ? DID.turned(piece(only.pieceId), facingWords(only.facing, names))
                : `turned ${use.facings.length} pyramids`
        }
        case UseKind.Trade:
            return DID.traded(names.playerName(use.withPlayerId))
        case UseKind.Draw: {
            const drawn = result?.drawnCount ?? use.count
            return drawn === 0 ? 'took another turn' : DID.drew(drawn)
        }
        case UseKind.Recall:
            return DID.took((result?.recalled ?? []).map(cardName))
        case UseKind.Transport:
            return say`${DID.sent(on ?? 'a territory')}${lost('lost to the void')}`
        case UseKind.Copy:
            return DID.copied(result?.copied === undefined ? undefined : cardName(result.copied))
    }
}

// What a player's action did, for the Undo and Redo lists, which name every kind: those the
// history leaves to a line about something else, or until all have bid, among them.
export function describeMove(action: GameAction, names: Describer): string {
    if (isBid(action)) {
        return action.cardId === undefined ? 'bid nothing' : `bid ${cardName(action.cardId)}`
    }
    if (isStart(action)) return 'placed a small pyramid'
    if (isPayTribute(action)) {
        return `handed over ${andList(action.cardIds.map(cardName))}`
    }
    if (isEndTurn(action)) return 'stopped drawing'
    if (isSkipPower(action)) {
        const played = describeStep(action, names)
        return played === undefined ? 'skipped a power' : `${wordsOf(played)} and skipped its power`
    }
    return wordsOf(describeStep(action, names) ?? 'took an action')
}
