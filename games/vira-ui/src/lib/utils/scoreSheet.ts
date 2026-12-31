import type { GameAction } from '@tabletop/common'
import { isEndHand, suitCategory, SuitCategory, suitOf, type HandRecord } from '@tabletop/vira'

// The score sheet's lines: each hand as its end recorded it.
export function handRecords(actions: readonly GameAction[]): HandRecord[] {
    return actions.filter(isEndHand).flatMap(({ metadata }) => metadata?.record ?? [])
}

// What a hand did to the pool, in pinnar as the players' changes are, so that a line of the score
// sheet adds up to zero: what the pool takes in, the players paid.
export function poolChange({ changes }: Pick<HandRecord, 'changes'>): number {
    return changes.reduce((pool, { pinnar }) => pool - pinnar, 0)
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
