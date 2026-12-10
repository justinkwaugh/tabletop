import {
    gameCallDescription,
    isCallGameAction,
    isCascadedSystemAction,
    type GameAction
} from '@tabletop/common'
import {
    HandOutcome,
    isChooseContract,
    isDealHand,
    isEndHand,
    isPass,
    isPlayCard,
    isSettleSlate,
    TieBreak,
    type HandResult,
    type RowSettlement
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

export function describeHandResult(result: HandResult, names: Names): string {
    const played = playedText(result.contract, result.declaration, names.cards)
    return `Hand over, ${played}: ${outcomeText(result, names)}`
}

const TieBreakNames: Readonly<Record<TieBreak, string>> = {
    [TieBreak.Random]: 'tie cut at random',
    [TieBreak.OtherContracts]: 'tie broken by other contracts'
}

export function describeRow(row: RowSettlement, names: Names): string {
    const tie = row.tieBrokenBy === undefined ? '' : ` (${TieBreakNames[row.tieBrokenBy]})`
    return `${contractName(row.contract, names.cards)}: ${names.name(row.highId)} ${sticksText(row.value)}, ${names.name(row.lowId)} ${potatoesText(row.value)}${tie}`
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
            return action.metadata
                ? `Score sheet settled. ${action.metadata.rows.map((row) => describeRow(row, names)).join('; ')}`
                : undefined
        case isCallGameAction(action):
            return gameCallDescription(action.call, names.name)
        default:
            return undefined
    }
}

// The History Step that led to these actions' end: the latest User Action and the System Actions it
// set off, or a called game's ending, each described in order.
export function describeStep(actions: readonly GameAction[], names: Names): string[] {
    const start = Math.max(
        0,
        actions.findLastIndex((action) => !isCascadedSystemAction(action))
    )
    return actions.slice(start).flatMap((action) => {
        const description = describeAction(action, names)
        return description === undefined ? [] : [description]
    })
}
