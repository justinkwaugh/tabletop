import * as Type from 'typebox'
import { assertExists } from '@tabletop/common'
import { ContractSchema, type Contract } from '../components/contracts.js'
import { TieBreak, TieBreakSchema } from '../definition/config.js'
import { cutFor, type CutCard, type DrawCards, type TieCut } from './cut.js'

export type SlateEntry = {
    readonly playerId: string
    readonly contract: Contract
    readonly written: number
}

// One row of the score sheet, settled: its highest score takes the row's value in sticks and its
// lowest the same in potatoes.
export type RowSettlement = Type.Static<typeof RowSettlement>
export const RowSettlement = Type.Object({
    contract: ContractSchema,
    highId: Type.String(),
    lowId: Type.String()
})

// A row's settlement as the action that paid it records it, with how a tie was decided.
export type RowOutcome = Type.Static<typeof RowOutcome>
export const RowOutcome = Type.Object({
    ...RowSettlement.properties,
    // How a tie for the highest or lowest score was decided, when there was one.
    tieBrokenBy: Type.Optional(TieBreakSchema)
})

type Ranked = {
    readonly playerId: string
    readonly written: number
    readonly otherPoints: number
}

function rowOf(contract: Contract, entries: readonly SlateEntry[]): SlateEntry[] {
    return entries.filter((entry) => entry.contract === contract)
}

export function isRowComplete(
    contract: Contract,
    entries: readonly SlateEntry[],
    playerCount: number
): boolean {
    return rowOf(contract, entries).length === playerCount
}

// With three players, any two equal scores tie for the highest or the lowest.
export function isRowTied(contract: Contract, entries: readonly SlateEntry[]): boolean {
    const written = rowOf(contract, entries).map((entry) => entry.written)
    return new Set(written).size < written.length
}

// Whether a complete row pays now. A tie cut at random is cut at once (Pagat); a tie broken by the
// other contracts waits for the last deal, when all their points are known (user ruling).
export function paysOnCompletion(
    contract: Contract,
    entries: readonly SlateEntry[],
    playerCount: number,
    tieBreak: TieBreak
): boolean {
    return (
        isRowComplete(contract, entries, playerCount) &&
        (tieBreak === TieBreak.Random || !isRowTied(contract, entries))
    )
}

// The row's settlement, and the cards cut for its tie when there were any.
export type SettledRow = { row: RowOutcome; cut?: TieCut }

// Cuts cards only for a tie.
export function settleCompleteRow(
    contract: Contract,
    entries: readonly SlateEntry[],
    playerCount: number,
    tieBreak: TieBreak,
    draw: DrawCards
): SettledRow | undefined {
    if (!paysOnCompletion(contract, entries, playerCount, tieBreak)) {
        return undefined
    }
    return settleRow(contract, entries, tieBreak, draw)
}

export function settleRows(
    contracts: readonly Contract[],
    entries: readonly SlateEntry[],
    tieBreak: TieBreak,
    draw: DrawCards
): SettledRow[] {
    return contracts.map((contract) => settleRow(contract, entries, tieBreak, draw))
}

// Ranks the row by score, then, under the variant, by points over the other contracts; players
// still level cut cards.
function settleRow(
    contract: Contract,
    entries: readonly SlateEntry[],
    tieBreak: TieBreak,
    draw: DrawCards
): SettledRow {
    const ranked: Ranked[] = rowOf(contract, entries)
        .map((entry) => ({
            playerId: entry.playerId,
            written: entry.written,
            otherPoints: tieBreak === TieBreak.OtherContracts ? otherPoints(entries, entry) : 0
        }))
        .toSorted((a, b) => b.written - a.written || b.otherPoints - a.otherPoints)
    const levels = Map.groupBy(ranked, (entry) => `${entry.written}:${entry.otherPoints}`)
    const rounds: CutCard[][] = []
    const order = [...levels.values()].flatMap((level) => {
        const cut = cutFor(
            level.map((entry) => entry.playerId),
            draw
        )
        rounds.push(...cut.rounds)
        return cut.order
    })
    const high = order.at(0)
    const low = order.at(-1)
    assertExists(high, 'Every row has scores')
    assertExists(low, 'Every row has scores')
    const tied = ranked.some((entry, index) => ranked[index + 1]?.written === entry.written)
    const tieBrokenBy = !tied
        ? undefined
        : rounds.length > 0
          ? TieBreak.Random
          : TieBreak.OtherContracts
    return {
        row: {
            contract,
            highId: high,
            lowId: low,
            ...(tieBrokenBy === undefined ? {} : { tieBrokenBy })
        },
        ...(rounds.length > 0 ? { cut: { contract, rounds } } : {})
    }
}

function otherPoints(entries: readonly SlateEntry[], entry: SlateEntry): number {
    return entries
        .filter((other) => other.playerId === entry.playerId && other.contract !== entry.contract)
        .reduce((sum, other) => sum + other.written, 0)
}
