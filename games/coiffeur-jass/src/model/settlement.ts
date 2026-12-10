import * as Type from 'typebox'
import { assertExists, type RandomFunction } from '@tabletop/common'
import { ContractSchema, ContractValues, type Contract } from '../components/contracts.js'
import { TieBreak, TieBreakSchema } from '../definition/config.js'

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
    value: Type.Integer({ minimum: 1 }),
    highId: Type.String(),
    lowId: Type.String(),
    // How a tie for the highest or lowest score was decided, when there was one.
    tieBrokenBy: Type.Optional(TieBreakSchema)
})

type Ranked = {
    readonly playerId: string
    readonly written: number
    readonly otherPoints: number
    readonly cut: number
}

export function settleSlate(
    contracts: readonly Contract[],
    entries: readonly SlateEntry[],
    tieBreak: TieBreak,
    random: RandomFunction
): RowSettlement[] {
    return contracts.map((contract) => settleRow(contract, entries, tieBreak, random))
}

function settleRow(
    contract: Contract,
    entries: readonly SlateEntry[],
    tieBreak: TieBreak,
    random: RandomFunction
): RowSettlement {
    const row = entries.filter((entry) => entry.contract === contract)
    const ranked: Ranked[] = row.map((entry) => ({
        playerId: entry.playerId,
        written: entry.written,
        otherPoints: tieBreak === TieBreak.OtherContracts ? otherPoints(entries, entry) : 0,
        cut: random()
    }))
    const ordered = ranked.toSorted(
        (a, b) => b.written - a.written || b.otherPoints - a.otherPoints || b.cut - a.cut
    )
    const high = ordered.at(0)
    const low = ordered.at(-1)
    assertExists(high, 'Every row has scores')
    assertExists(low, 'Every row has scores')
    const tieBrokenBy = decidedBy(ordered, tieBreak)
    return {
        contract,
        value: ContractValues[contract],
        highId: high.playerId,
        lowId: low.playerId,
        ...(tieBrokenBy === undefined ? {} : { tieBrokenBy })
    }
}

function otherPoints(entries: readonly SlateEntry[], entry: SlateEntry): number {
    return entries
        .filter((other) => other.playerId === entry.playerId && other.contract !== entry.contract)
        .reduce((sum, other) => sum + other.written, 0)
}

// With three players every tie is for the highest or the lowest score. The variant decides a tie
// only when the tied players' other contracts differ.
function decidedBy(ordered: readonly Ranked[], tieBreak: TieBreak): TieBreak | undefined {
    const ties = ordered.flatMap((entry, index) => {
        const below = ordered[index + 1]
        return below !== undefined && below.written === entry.written ? [[entry, below]] : []
    })
    if (ties.length === 0) {
        return undefined
    }
    const byOtherContracts =
        tieBreak === TieBreak.OtherContracts &&
        ties.every(([above, below]) => above?.otherPoints !== below?.otherPoints)
    return byOtherContracts ? TieBreak.OtherContracts : TieBreak.Random
}
