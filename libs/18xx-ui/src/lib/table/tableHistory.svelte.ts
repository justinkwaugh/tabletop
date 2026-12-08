import { ActionSource, type GameAction } from '@tabletop/common'
import { controllingOwner } from '@tabletop/18xx'
import type { EighteenXXSessionView } from '../session/eighteenXXSession.svelte.js'
import { describeAutomaticStep } from './historyAutomaticStep.js'
import { historyCash } from './historyCash.js'
import { historyCompanyChanges } from './historyCompanyChanges.js'
import {
    companyLabels,
    historyDescription,
    type HistoryDescription,
    type TitleActionDescription
} from './historyDescription.js'
import { historyLines } from './historyLines.js'
import { entryOrderChanges, historyOperatingOrder } from './historyOperatingOrder.js'
import { historyRounds, type HistoryRound } from './historyRounds.js'
import { historyBankBreaks, historyStates } from './historyStates.js'
import { sessionHistoryOptions } from './sessionHistoryOptions.js'

/**
 * The displayed history, read once for every part of the table that shows it. Each part is worked
 * out only once something shows it, as replaying the recorded states costs more as a game goes on.
 */
export class TableHistory {
    constructor(
        private readonly session: EighteenXXSessionView,
        private readonly describeTitle: () => TitleActionDescription | undefined
    ) {}

    // Stored form: the history is replayed from a copy, which the hydrated state's functions prevent.
    private readonly gameState = $derived.by(() => this.session.gameState.dehydrate())
    private readonly states = $derived.by(() =>
        historyStates(
            this.session.actions,
            this.gameState,
            this.session.endingRules,
            this.session.presentation.openingRound?.inProgress
        )
    )
    private readonly orderChanges = $derived.by(() =>
        historyOperatingOrder(this.session.actions, this.states)
    )
    private readonly companyChanges = $derived.by(() => historyCompanyChanges(this.session.actions))
    readonly cash = $derived.by(() => historyCash(this.states))
    readonly entryOrders = $derived.by(() =>
        entryOrderChanges(this.session.actions, this.orderChanges)
    )
    readonly bankBreaks = $derived.by(() => historyBankBreaks(this.states))
    readonly labels = $derived.by(() =>
        companyLabels(
            this.session.gameState.companies,
            (id) => this.session.companyInitials(id),
            (id) => this.session.companyName(id)
        )
    )

    /** The rounds the grouped history heads, newest first. */
    readonly groupedRounds = $derived.by(() =>
        this.rounds((action) => {
            // A system action the title describes is one of its own events, unless it is routine.
            if (action.source !== ActionSource.System) return false
            const description = this.titleDescription(action)
            return !!description && !description.routine
        })
    )

    /** The rounds that head the lines, oldest first, with those of the title's own events alone. */
    readonly lineRounds = $derived.by(() => this.rounds(() => true).toReversed())

    /** The history a line an action, oldest first. */
    readonly lines = $derived.by(() =>
        historyLines(this.session, {
            describeAction: this.describeTitle(),
            companyChanges: this.companyChanges,
            companyLabels: this.labels,
            bankBreaks: this.bankBreaks,
            currentController: (companyId) => this.currentController(companyId)
        })
    )

    describe(action: GameAction): HistoryDescription {
        const description = describeAutomaticStep(
            action,
            this.titleDescription(action) ?? this.describeShared(action),
            this.session.terms
        )
        return this.entryOrders.has(action.id) ? { ...description, important: true } : description
    }

    currentController(companyId: string): string | undefined {
        return controllingOwner(this.gameState, companyId)?.playerId
    }

    private rounds(isEvent: (action: GameAction) => boolean): HistoryRound[] {
        return historyRounds(
            this.session.actions,
            this.gameState,
            this.states,
            this.orderChanges,
            this.cash,
            {
                isEvent,
                rounds: this.session.presentation.titleRounds,
                openingRound: this.session.presentation.openingRound
            }
        )
    }

    private readonly titleNames = {
        companyName: (id: string) => this.session.historyCompanyName(id),
        place: (id: string) => this.session.placeName(id)
    }

    private titleDescription(action: GameAction) {
        return this.describeTitle()?.(action, this.titleNames, () => this.describeShared(action))
    }

    private describeShared(action: GameAction): HistoryDescription {
        return historyDescription(action, this.gameState, this.session.stockMarketChart, {
            ...sessionHistoryOptions(this.session, this.gameState, this.titleNames),
            companyChanges: this.companyChanges.get(action.id)
        })
    }
}
