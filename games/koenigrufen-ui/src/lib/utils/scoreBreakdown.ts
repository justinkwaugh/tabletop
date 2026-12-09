import {
    Contracts,
    DoubleNames,
    Side,
    trischakenPayments,
    TrischakenPaymentReason,
    type HandResult
} from '@tabletop/koenigrufen'
import type { Names } from './actionDescription.js'
import { bonusResultLine } from './announcementText.js'
import { declarerSide } from './scoreSheet.js'

// One step of a hand's score. `points` is what it is worth to declarer's side from each opponent;
// a line without points explains a payment in its words.
export type BreakdownLine = { readonly text: string; readonly points?: number }

export type ScoreBreakdown = {
    readonly lines: readonly BreakdownLine[]
    // Who pays whom in the end.
    readonly total: readonly string[]
}

// How a hand's score was reached, when anything beyond the bare game counted (playtest): Kontras,
// bonuses or a Valat, or in Trischaken a payment for 36 or more or for taking no trick. Undefined
// for a plain game, whose score sheet row says it all, and for a hand given up.
export function scoreBreakdown(
    result: HandResult,
    seats: readonly string[],
    names: Names
): ScoreBreakdown | undefined {
    if (result.givenUp) {
        return undefined
    }
    if (result.playerPoints !== undefined) {
        return trischakenBreakdown(result, seats, names)
    }
    const doubles = result.gameDoubles ?? []
    const bonuses = result.bonuses ?? []
    if (doubles.length === 0 && bonuses.length === 0 && !result.valat) {
        return undefined
    }
    const declarers = declarerSide(result)
    const defenders = seats.filter((playerId) => !declarers.includes(playerId))
    const definition = Contracts[result.contract]
    const game = result.made ? definition.win : -definition.loss
    const verdict = `Declarer ${result.made ? 'made' : 'lost'} the game`
    const lines: BreakdownLine[] = []
    if (result.valat) {
        lines.push({ text: 'The Valat replaces the game', points: 0 })
    } else {
        const shared = doubles.find((entry) => entry.defenderId === undefined)
        const alone = doubles.filter((entry) => entry.defenderId !== undefined)
        if (alone.length < defenders.length) {
            const level = shared?.doubles ?? 0
            const word = level > 0 ? ` (${DoubleNames[level - 1]})` : ''
            const from = alone.length > 0 ? ' against the others' : ''
            lines.push({ text: `${verdict}${from}${word}`, points: game * 2 ** level })
        }
        for (const entry of alone) {
            const word = DoubleNames[entry.doubles - 1]
            const name = names.name(entry.defenderId ?? '')
            lines.push({
                text: `${verdict} against ${name} (${word})`,
                points: game * 2 ** entry.doubles
            })
        }
    }
    for (const bonus of bonuses) {
        lines.push({
            text: bonusResultLine(bonus),
            points: bonus.side === Side.Declarer ? bonus.points : -bonus.points
        })
    }
    return { lines, total: payments(result, declarers, defenders, names) }
}

function payments(
    result: HandResult,
    declarers: readonly string[],
    defenders: readonly string[],
    names: Names
): string[] {
    const side = declarers.map((playerId) => names.name(playerId)).join(' & ')
    const pays = declarers.length > 1 ? 'pay' : 'pays'
    const fromEach = defenders.map((playerId) => -(result.scoreChanges[playerId] ?? 0))
    if (fromEach.every((amount) => amount === fromEach[0])) {
        const amount = fromEach[0] ?? 0
        if (amount === 0) {
            return ['Nobody pays']
        }
        return amount > 0
            ? [`Each opponent pays ${side} ${amount}`]
            : [`${side} ${pays} each opponent ${-amount}`]
    }
    return defenders.map((playerId, index) => {
        const amount = fromEach[index] ?? 0
        return amount >= 0
            ? `${names.name(playerId)} pays ${side} ${amount}`
            : `${side} ${pays} ${names.name(playerId)} ${-amount}`
    })
}

function trischakenBreakdown(
    result: HandResult,
    seats: readonly string[],
    names: Names
): ScoreBreakdown | undefined {
    const listed = trischakenPayments(
        seats,
        result.playerPoints ?? {},
        result.playerTricks ?? {},
        Contracts[result.contract].win
    )
    const extras = listed.filter((payment) => payment.reason !== TrischakenPaymentReason.Highest)
    if (extras.length === 0) {
        return undefined
    }
    const lines: BreakdownLine[] = []
    const highest = listed.filter((payment) => payment.reason === TrischakenPaymentReason.Highest)
    if (highest.length > 0) {
        const each = highest.map(
            (payment) =>
                `${names.name(payment.from)} pays ${names.name(payment.to)} ${payment.amount}`
        )
        lines.push({ text: `Most card points: ${each.join(', ')}` })
    }
    for (const playerId of seats) {
        const over = extras.filter(
            (payment) =>
                payment.reason === TrischakenPaymentReason.Over36 && payment.from === playerId
        )
        if (over.length > 0) {
            lines.push({
                text: `${names.name(playerId)} took 36 or more: pays ${over[0]?.amount} to each other player`
            })
        }
        const paid = extras.filter(
            (payment) =>
                payment.reason === TrischakenPaymentReason.NoTrick && payment.to === playerId
        )
        if (paid.length > 0) {
            lines.push({
                text: `${names.name(playerId)} took no trick: paid ${paid[0]?.amount} by each other player`
            })
        }
    }
    const total = seats.map((playerId) => {
        const change = result.scoreChanges[playerId] ?? 0
        return `${names.name(playerId)} ${change > 0 ? `+${change}` : change}`
    })
    return { lines, total: [total.join(' · ')] }
}
