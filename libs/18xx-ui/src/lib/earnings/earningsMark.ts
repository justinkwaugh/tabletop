import { assert, type GameAction } from '@tabletop/common'
import {
    isDistributeEarnings,
    isRunTrains,
    type DistributeEarnings,
    type EarningsChoice,
    type RunTrains
} from '@tabletop/18xx'

/** A full payout, topped up or not, is unmarked. */
export const EarningsMarks = ['withheld', 'half-paid', 'split'] as const
export type EarningsMark = (typeof EarningsMarks)[number]

const ChoiceMarks: Readonly<Record<EarningsChoice, EarningsMark | undefined>> = {
    pay: undefined,
    'top-up': undefined,
    withhold: 'withheld',
    'half-pay': 'half-paid'
}

export function earningsMark({
    choice,
    separateChoice
}: Pick<DistributeEarnings, 'choice' | 'separateChoice'>): EarningsMark | undefined {
    const mark = ChoiceMarks[choice]
    return separateChoice && ChoiceMarks[separateChoice] !== mark ? 'split' : mark
}

export const EarningsMarkWords: Readonly<Record<EarningsMark, string>> = {
    withheld: 'withheld',
    'half-paid': 'half paid',
    split: 'split payout'
}

export const EarningsMarkGlyphs: Readonly<Partial<Record<EarningsMark, string>>> = {
    'half-paid': '½',
    split: '÷'
}

export function earningsMarkSuffix(mark: EarningsMark | undefined): string {
    return mark ? `, ${EarningsMarkWords[mark]}` : ''
}

export function runEarningsMark(
    actions: readonly GameAction[],
    run: RunTrains
): EarningsMark | undefined {
    const runIndex = actions.findIndex((action) => action.id === run.id)
    assert(runIndex >= 0, 'A run’s earnings are read from the actions that recorded it')
    let mark: EarningsMark | undefined
    for (const action of actions.slice(runIndex + 1)) {
        if (isRunTrains(action) && action.companyId === run.companyId) break
        if (
            isDistributeEarnings(action) &&
            action.companyId === run.companyId &&
            action.metadata?.round
        )
            mark = earningsMark(action)
    }
    return mark
}
