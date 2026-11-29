import {
    endlessOperatingSet,
    type EighteenXXState,
    type EndingRules,
    type GameEnding
} from '@tabletop/18xx'
import { assert, RecordedHistory, type GameAction, type RecordedTransition } from '@tabletop/common'
import { operatingSetUnderway, roundPosition } from './roundHeading.js'

/** Whether the title's own opening round, such as 1860's initial auction, is under way. */
export type OpeningRoundInProgress = (state: Readonly<EighteenXXState>) => boolean

function selectHistoryState(
    state: Readonly<EighteenXXState>,
    endingRules: Pick<EndingRules, 'trigger'> | undefined,
    openingRound: OpeningRoundInProgress | undefined
) {
    // The title's ending rule names the ending as soon as the bank breaks; the game records it
    // in a later step.
    const ending = state.gameEnding ?? (state.bank.broken ? endingRules?.trigger(state) : undefined)
    const cash = new Map<string, number>()
    for (const entry of state.cash) {
        if (entry.owner.kind !== 'company') continue
        assert(typeof entry.amount === 'number', 'Company history requires finite cash')
        cash.set(entry.owner.companyId, entry.amount)
    }
    return {
        cash,
        phase: state.phaseId,
        ...roundPosition(state),
        operating: operatingSetUnderway(state),
        order: state.operatingSet?.companyOrder ?? [],
        bankBroken: !!state.bank.broken,
        ending: ending ? { lastRound: lastOperatingRound(state, ending) } : undefined,
        opening: openingRound?.(state) ?? false,
        auction: !!(
            (state.offerAuction && !state.offerAuction.completed) ||
            (state.openingAuction && !state.openingAuction.completed) ||
            (state.selectionAuction && !state.selectionAuction.completed)
        )
    }
}
// A set's round count is fixed when it starts, so a later set's last round is not yet known.
function lastOperatingRound(
    state: Readonly<EighteenXXState>,
    ending: GameEnding
): string | undefined {
    const set = state.operatingSet
    if (!set || set.completed || set.number !== ending.finalOperatingSet) return undefined
    return endlessOperatingSet(set)
        ? ending.finalOperatingRound === undefined
            ? undefined
            : `${ending.finalOperatingRound}`
        : `${set.number}.${set.roundCount}`
}
export type HistoryStates = ReadonlyMap<
    string,
    RecordedTransition<ReturnType<typeof selectHistoryState>>
>
export type HistoryBankBreak = { ending?: { lastRound?: string } }

export function historyBankBreaks(states: HistoryStates): ReadonlyMap<string, HistoryBankBreak> {
    const breaks = new Map<string, HistoryBankBreak>()
    let unscheduled: string | undefined
    for (const [id, { before, after }] of states) {
        if (after.bankBroken && !before?.bankBroken) {
            breaks.set(id, {})
            unscheduled = id
        }
        if (unscheduled && after.ending) {
            breaks.set(unscheduled, { ending: after.ending })
            unscheduled = undefined
        }
    }
    return breaks
}

export function historyStates(
    actions: readonly GameAction[],
    state: EighteenXXState,
    endingRules?: Pick<EndingRules, 'trigger'>,
    openingRound?: OpeningRoundInProgress
): HistoryStates {
    return new RecordedHistory(state, actions).select((recorded) =>
        selectHistoryState(recorded, endingRules, openingRound)
    )
}
