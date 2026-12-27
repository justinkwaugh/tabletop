import { Call, ScoreKind, Side, type HandResult, type ScoreItem } from '@tabletop/doppelkopf'
import type { Names } from './actionDescription.js'
import { gameName } from './contractText.js'
import { callName, SideNames } from './sideText.js'

const HeldUnder: Readonly<Record<Exclude<Call, Call.Side>, string>> = {
    [Call.No90]: 'under 90',
    [Call.No60]: 'under 60',
    [Call.No30]: 'under 30',
    [Call.Black]: 'without a trick'
}

const Defied: Readonly<Record<Exclude<Call, Call.Side>, string>> = {
    [Call.No90]: '120 against no 90',
    [Call.No60]: '90 against no 60',
    [Call.No30]: '60 against no 30',
    [Call.Black]: '30 against schwarz'
}

function otherSideName(side: Side): string {
    return SideNames[side === Side.Re ? Side.Kontra : Side.Re]
}

export function scoreItemText(item: ScoreItem, names: Names): string {
    const by = item.playerId === undefined ? '' : ` (${names.name(item.playerId)})`
    switch (item.kind) {
        case ScoreKind.Won:
            return `${SideNames[item.side]} won`
        case ScoreKind.HeldUnder:
            return item.call === undefined || item.call === Call.Side
                ? ''
                : `${otherSideName(item.side)} ${HeldUnder[item.call]}`
        case ScoreKind.Announced:
            return item.call === undefined || item.caller === undefined
                ? ''
                : item.call === Call.Side
                  ? `${SideNames[item.caller]} announced`
                  : `${SideNames[item.caller]} announced ${callName(item.caller, item.call)}`
        case ScoreKind.Defied:
            return item.call === undefined || item.call === Call.Side
                ? ''
                : `${SideNames[item.side]} took ${Defied[item.call]}`
        case ScoreKind.AgainstQueens:
            return 'Against the Queens'
        case ScoreKind.Doppelkopf:
            return `Doppelkopf${by}`
        case ScoreKind.FoxCaught:
            return `Fox caught${by}`
        case ScoreKind.Charlie:
            return `Charlie${by}`
    }
}

// The side the score is told from: the winners, or with none, whichever side came out ahead.
export function scoringSide(result: HandResult): Side {
    return result.winner ?? (result.value < 0 ? Side.Kontra : Side.Re)
}

// An item's points to `side`.
export function pointsTo(item: ScoreItem, side: Side): number {
    return item.side === side ? item.points : -item.points
}

export function resultTitle(result: HandResult): string {
    const outcome = result.winner === undefined ? 'Nobody won' : `${SideNames[result.winner]} won`
    const game = gameName(result)
    return game === undefined ? outcome : `${outcome} (${game})`
}

export function signed(value: number): string {
    return value > 0 ? `+${value}` : String(value)
}
