import { PinnarPerBet, suitCategory, SuitCategory, suitOf, type HandRecord } from '@tabletop/vira'

export type PoolLine = Pick<HandRecord, 'changes' | 'pool'>

// What each hand did to the pool, in pinnar as the players' changes are, so that a line of the
// score sheet adds up to zero: what the pool takes in, the players paid. Betar only ever come from
// the players, so the pool starts empty.
export function poolChanges(ledger: readonly PoolLine[]): number[] {
    return ledger.map(
        (record, index) => (record.pool - (ledger[index - 1]?.pool ?? 0)) * PinnarPerBet
    )
}

// What a player took from the pool when it was shared out after the last hand: the part of their
// balance that no hand explains.
export function poolShare(ledger: readonly PoolLine[], playerId: string, balance: number): number {
    return ledger.reduce(
        (rest, { changes }) =>
            rest - (changes.find((change) => change.playerId === playerId)?.pinnar ?? 0),
        balance
    )
}

const ShortCategories: Readonly<Record<SuitCategory, string>> = {
    [SuitCategory.Common]: 'Common',
    [SuitCategory.SecondPreference]: 'Second',
    [SuitCategory.Preference]: 'Preference'
}

// What the trumps were worth that hand, named as beside the Preference card on the table. A misär
// has none, nor a hand surrendered before they were named.
export function trumpStanding(
    record: Pick<HandRecord, 'trump' | 'preferenceCard' | 'gaskMisar'>
): string | undefined {
    return record.trump === undefined || record.gaskMisar
        ? undefined
        : ShortCategories[suitCategory(record.trump, suitOf(record.preferenceCard))]
}
