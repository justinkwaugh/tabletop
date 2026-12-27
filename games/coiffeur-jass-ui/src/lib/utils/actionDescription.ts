import {
    gameCallDescription,
    isCallGameAction,
    isCascadedSystemAction,
    type GameAction
} from '@tabletop/common'
import {
    ContractValues,
    HandOutcome,
    isChooseContract,
    isDealHand,
    isEndHand,
    isPass,
    isPlayCard,
    isSettleSlate,
    TieBreak,
    type HandResult,
    type RowOutcome,
    type RowSettlement,
    type TieCut
} from '@tabletop/coiffeur-jass'
import type { CardNames } from './cardFaces.js'
import { contractName, playedText } from './contractText.js'

export type Names = { name: (playerId: string) => string; cards: CardNames }

export function sticksText(count: number): string {
    return count === 1 ? '1 stick' : `${count} sticks`
}

export function potatoesText(count: number): string {
    return count === 1 ? '1 potato' : `${count} potatoes`
}

function othersOf(result: HandResult, names: Names): string {
    return result.players
        .filter((player) => player.playerId !== result.declarerId)
        .map((player) => names.name(player.playerId))
        .join(' and ')
}

// What the declarer wrote, and what a match or a hand without a trick paid.
export function outcomeText(result: HandResult, names: Names): string {
    const declarer = names.name(result.declarerId)
    switch (result.outcome) {
        case HandOutcome.Match:
            return `${declarer} took every trick: a match, worth ${result.written}. ${declarer} takes ${sticksText(2)}, ${othersOf(result, names)} 1 potato each`
        case HandOutcome.NoTricks:
            return `${declarer} took no trick and writes 0. ${declarer} takes ${potatoesText(2)}, ${othersOf(result, names)} 1 stick each`
        case HandOutcome.Made:
            return `${declarer} writes ${result.written}`
    }
}

// What the hand did to its contract's row: paid it, or left it tied until the last deal.
export function rowText(result: HandResult, names: Names): string | undefined {
    if (result.row) {
        return `${contractName(result.contract, names.cards)} row complete: ${describeAward(result.row, names)}${tieText(result.row, names, result.cut)}`
    }
    return result.rowTied
        ? `${contractName(result.contract, names.cards)} row tied: it pays after the last deal`
        : undefined
}

export function describeHandResult(result: HandResult, names: Names): string {
    const played = playedText(result.contract, result.declaration, names.cards)
    const row = rowText(result, names)
    return `Hand over, ${played}: ${outcomeText(result, names)}${row ? `. ${row}` : ''}`
}

const TieBreakNames: Readonly<Record<TieBreak, string>> = {
    [TieBreak.Random]: 'tie cut at random',
    [TieBreak.OtherContracts]: 'tie broken by other contracts'
}

function describeAward(row: RowSettlement, names: Names): string {
    const value = ContractValues[row.contract]
    return `${names.name(row.highId)} takes ${sticksText(value)}, ${names.name(row.lowId)} ${potatoesText(value)}`
}

// Each round of cut cards: "cut: Ana K acorns, Bruno K bells; re-cut: Ana 9 roses, Bruno A shields".
function cutText(cut: TieCut, names: Names): string {
    return cut.rounds
        .map(
            (round, index) =>
                `${index === 0 ? 'cut' : 're-cut'}: ${round
                    .map((card) => `${names.name(card.playerId)} ${names.cards.short(card.cardId)}`)
                    .join(', ')}`
        )
        .join('; ')
}

function tieText(row: RowOutcome, names: Names, cut: TieCut | undefined): string {
    if (row.tieBrokenBy === undefined) {
        return ''
    }
    return cut ? ` (tie ${cutText(cut, names)})` : ` (${TieBreakNames[row.tieBrokenBy]})`
}

export function describeRow(row: RowOutcome, names: Names, cut?: TieCut): string {
    return `${contractName(row.contract, names.cards)}: ${describeAward(row, names)}${tieText(row, names, cut)}`
}

// The cards a hand's end or the settling of the slate cut, in the order its text names them.
export function cutCards(cuts: readonly TieCut[]): string[] {
    return cuts.flatMap((cut) => cut.rounds.flatMap((round) => round.map((card) => card.cardId)))
}

// Describes an Action from its input and metadata alone.
export function describeAction(action: GameAction, names: Names): string | undefined {
    const who = action.playerId ? names.name(action.playerId) : ''
    switch (true) {
        case isDealHand(action):
            return action.metadata
                ? `${names.name(action.metadata.dealerId)} dealt hand ${action.metadata.deal}`
                : undefined
        case isPass(action):
            return `${who} passed`
        case isChooseContract(action): {
            const chose = `${who} chose ${playedText(action.contract, action.declaration, names.cards)}`
            return action.metadata?.inBarrel ? `${chose}, in the barrel` : chose
        }
        case isPlayCard(action): {
            const played = `${who} played ${names.cards.short(action.cardId)}`
            const winner = action.metadata?.trickWinnerId
            return winner ? `${played}; ${names.name(winner)} won the trick` : played
        }
        case isEndHand(action):
            return action.metadata ? describeHandResult(action.metadata, names) : undefined
        case isSettleSlate(action):
            return action.metadata && action.metadata.rows.length > 0
                ? `Tied rows settled. ${action.metadata.rows.map((row) => describeRow(row, names, cutOf(action.metadata?.cuts, row))).join('; ')}`
                : undefined
        case isCallGameAction(action):
            return gameCallDescription(action.call, names.name)
        default:
            return undefined
    }
}

// The History Step that led to these actions' end: the latest User Action and the System Actions it
// set off, or a called game's ending, each described in order.
export function cutOf(cuts: readonly TieCut[] | undefined, row: RowSettlement): TieCut | undefined {
    return cuts?.find((cut) => cut.contract === row.contract)
}

// A line of history text, and the cards it names in order, which are drawn with their suit signs.
export type ActionLine = { text: string; cardIds?: string[] }

export function actionLine(action: GameAction, names: Names): ActionLine | undefined {
    const text = describeAction(action, names)
    if (text === undefined) {
        return undefined
    }
    const cardIds = isPlayCard(action)
        ? [action.cardId]
        : isEndHand(action)
          ? cutCards(action.metadata?.cut ? [action.metadata.cut] : [])
          : isSettleSlate(action)
            ? cutCards(action.metadata?.cuts ?? [])
            : []
    return cardIds.length > 0 ? { text, cardIds } : { text }
}

export function describeStep(actions: readonly GameAction[], names: Names): ActionLine[] {
    const start = Math.max(
        0,
        actions.findLastIndex((action) => !isCascadedSystemAction(action))
    )
    return actions.slice(start).flatMap((action) => {
        const line = actionLine(action, names)
        return line === undefined ? [] : [line]
    })
}
