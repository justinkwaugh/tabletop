import {
    gameCallDescription,
    isCallGameAction,
    isCascadedSystemAction,
    type GameAction
} from '@tabletop/common'
import {
    card,
    isBid,
    isDealHand,
    isDeclareMisar,
    isDiscard,
    isEndHand,
    isExchange,
    isNameTrump,
    isPass,
    isPlayCard,
    isShowHand,
    isStand,
    isSurrender,
    isTakeStock,
    isTurnAgain,
    isTurnCards,
    isUpgrade,
    type Exchange,
    type HydratedViraGameState,
    type HandRecord,
    type HandResult
} from '@tabletop/vira'
import { capitalized, shortCard, suitName } from './cardFaces.js'
import {
    betarText,
    bidText,
    lossText,
    pinnarText,
    playedText,
    settlementText,
    tricksText
} from './contractText.js'

export type Names = { name: (playerId: string) => string }

// A line of history text, and the cards it names in order, which are drawn as small cards.
export type ActionLine = { text: string; cardIds?: string[] }

function cardsText(cardIds: readonly string[]): string {
    return cardIds.map(shortCard).join(' ')
}

function cardCountText(count: number): string {
    return count === 1 ? '1 card' : `${count} cards`
}

function exchangeLine(action: Exchange, who: string, showsCards: boolean): ActionLine {
    const count = action.metadata?.count ?? action.cardIds?.length ?? 0
    const omkop = action.metadata?.omkopPinnar
    const paid =
        omkop === undefined ? '' : `${who} paid ${pinnarText(omkop)} to each opponent for omköp. `
    if (count === 0) {
        return { text: `${paid}${who} kept their cards` }
    }
    const discarded = action.cardIds ?? []
    const drawn = action.metadata?.drawn ?? []
    if (showsCards && discarded.length > 0 && drawn.length > 0) {
        return {
            text: `${paid}${who} exchanged ${cardsText(discarded)} for ${cardsText(drawn)}`,
            cardIds: [...discarded, ...drawn]
        }
    }
    return { text: `${paid}${who} exchanged ${cardCountText(count)}` }
}

// "Anna won 8-spel in color, hearts trumps, with 8 tricks, and takes 1 bet from the pool and
// 2 pinnar from each opponent"; "Anna lost Gask 1 as misär, one trick taken, with 1 trick, and pays…".
export function handResultText({ record }: HandResult, names: Names): string {
    const declarer = names.name(record.declarerId)
    const contract = playedText(record.bid, record.trump, record.gaskMisar)
    const moved = `and ${settlementText(record.settlement)}`
    if (record.surrendered) {
        return `${declarer} surrendered ${contract}, ${moved}`
    }
    const loss = lossText(record.bid.contract, record.settlement.outcome, record.gaskMisar)
    return [
        `${declarer} ${loss === undefined ? 'won' : 'lost'} ${contract}`,
        ...(loss === undefined ? [] : [loss]),
        `with ${tricksText(record.declarerTricks)}`,
        moved
    ].join(', ')
}

// A won gök shows who passed it without the low guards it called for, if they pay for it. When both
// opponents did, nobody is told.
export function thiefPassText(
    record: Pick<HandRecord, 'thiefPasses' | 'thiefPenalty'>,
    names: Names
): string | undefined {
    const penalty = record.thiefPenalty
    if (penalty !== undefined) {
        const pass = record.thiefPasses.find((thief) => thief.playerId === penalty.thiefId)
        const guards = pass
            ? `, holding low guards in ${pass.held} of the ${pass.needed} suits needed`
            : ''
        return `${names.name(penalty.thiefId)} passed the gök as a thief${guards}, and pays ${names.name(penalty.partnerId)} ${pinnarText(penalty.pinnar)}`
    }
    return undefined
}

export function antesText(antes: number): string {
    return antes === 1
        ? 'Everyone put a bet into the pool first, so the declarer could be paid'
        : `Everyone put ${betarText(antes)} into the pool first, so the declarer could be paid`
}

function handEndLine(result: HandResult, names: Names): ActionLine {
    const parts = [`Hand over: ${handResultText(result, names)}`]
    if (result.record.antes > 0) {
        parts.push(antesText(result.record.antes))
    }
    const thieves = thiefPassText(result.record, names)
    if (thieves !== undefined) {
        parts.push(thieves)
    }
    if (result.unusedStock.length > 0) {
        parts.push(`Left in the stock: ${cardsText(result.unusedStock)}`)
    }
    if (result.poolShares) {
        parts.push('The pool was shared out')
    }
    return { text: parts.join('. '), cardIds: result.unusedStock }
}

// "Cecilia dealt hand 1. 2♥ was turned: hearts are Preference".
export function dealLine(
    deal: { dealerId: string; deal: number; preferenceCard: string },
    names: Names
): ActionLine {
    const preference = suitName(card(deal.preferenceCard).suit)
    return {
        text: `${names.name(deal.dealerId)} dealt hand ${deal.deal}. ${shortCard(deal.preferenceCard)} was turned: ${preference} are Preference`,
        cardIds: [deal.preferenceCard]
    }
}

// The first hand is dealt as the game starts, with no action of its own: its dealer and
// Preference card are in the record of how it ended, or, while it is played, in the state.
export function firstDealLine(
    actions: readonly GameAction[],
    state: HydratedViraGameState,
    names: Names
): ActionLine | undefined {
    const first = actions.find(isEndHand)?.metadata?.record
    if (first !== undefined) {
        return dealLine({ ...first, deal: 1 }, names)
    }
    return state.dealNumber() === 1
        ? dealLine(
              { dealerId: state.dealerId, deal: 1, preferenceCard: state.preferenceCard },
              names
          )
        : undefined
}

// Describes an Action from its input and metadata alone. `consultable` holds the exchanges and
// discards whose cards the viewer may still look at (see consulting.ts).
export function actionLine(
    action: GameAction,
    names: Names,
    consultable: ReadonlySet<string> = new Set()
): ActionLine | undefined {
    const who = action.playerId ? names.name(action.playerId) : ''
    switch (true) {
        case isDealHand(action):
            return action.metadata ? dealLine(action.metadata, names) : undefined
        case isBid(action):
            return { text: `${who} bid ${bidText(action.bid)}` }
        case isPass(action):
            return { text: `${who} passed` }
        case isUpgrade(action):
            if (action.metadata === undefined) {
                return undefined
            }
            return action.metadata.kept
                ? { text: `${who} kept ${bidText(action.bid)}` }
                : { text: `${who} upgraded to ${bidText(action.bid)}` }
        case isTurnCards(action): {
            const cardIds = action.metadata?.cardIds ?? []
            return { text: `${cardsText(cardIds)} turned up for trumps`, cardIds }
        }
        case isTurnAgain(action):
            return {
                text: `${who} paid ${pinnarText(action.metadata?.pinnar ?? 0)} to each opponent to turn again`
            }
        case isNameTrump(action): {
            if (action.playerId) {
                return { text: `${who} named ${suitName(action.suit)} trumps` }
            }
            if (action.metadata === undefined) {
                return undefined
            }
            const reason = action.metadata.turned ? 'as turned' : 'as bid in Preference'
            return { text: `${capitalized(suitName(action.suit))} are trumps, ${reason}` }
        }
        case isTakeStock(action): {
            if (action.metadata === undefined) {
                return undefined
            }
            const declarer = names.name(action.metadata.declarerId)
            return action.metadata.discardedHand
                ? { text: `${declarer} discarded their whole hand and took the stock` }
                : { text: `${declarer} took the stock` }
        }
        case isDeclareMisar(action):
            return { text: `${who} chose to play misär` }
        case isDiscard(action): {
            const cardIds = consultable.has(action.id) ? (action.cardIds ?? []) : []
            const kept = action.metadata?.kept
            if (kept !== undefined) {
                const keptText = `${who} kept ${cardCountText(kept)}`
                return cardIds.length > 0
                    ? { text: `${keptText} and discarded ${cardsText(cardIds)}`, cardIds }
                    : { text: `${keptText} and discarded the rest` }
            }
            return cardIds.length > 0
                ? { text: `${who} discarded ${cardsText(cardIds)}`, cardIds }
                : { text: `${who} discarded` }
        }
        case isExchange(action):
            return exchangeLine(action, who, consultable.has(action.id))
        case isStand(action):
            return { text: `${who} chose to play` }
        case isSurrender(action):
            return { text: `${who} surrendered` }
        case isShowHand(action):
            return action.metadata
                ? { text: `${names.name(action.metadata.declarerId)}’s hand was laid face up` }
                : undefined
        case isPlayCard(action): {
            const played = `${who} played ${shortCard(action.cardId)}`
            const winner = action.metadata?.trickWinnerId
            return {
                text: winner ? `${played}; ${names.name(winner)} won the trick` : played,
                cardIds: [action.cardId]
            }
        }
        case isEndHand(action):
            return action.metadata ? handEndLine(action.metadata, names) : undefined
        case isCallGameAction(action):
            return { text: gameCallDescription(action.call, names.name) }
        default:
            return undefined
    }
}

// Each action's line by its id.
export function actionLines(
    actions: readonly GameAction[],
    names: Names,
    consultable?: ReadonlySet<string>
): Map<string, ActionLine> {
    return new Map(
        actions.flatMap((action) => {
            const line = actionLine(action, names, consultable)
            return line === undefined ? [] : [[action.id, line] as const]
        })
    )
}

// The History Step that led to these actions' end: the latest User Action and the System Actions it
// set off, or a called game's ending, each described in order.
export function describeStep(
    actions: readonly GameAction[],
    names: Names,
    consultable?: ReadonlySet<string>
): ActionLine[] {
    const start = Math.max(
        0,
        actions.findLastIndex((action) => !isCascadedSystemAction(action))
    )
    return actions.slice(start).flatMap((action) => {
        const line = actionLine(action, names, consultable)
        return line === undefined ? [] : [line]
    })
}
