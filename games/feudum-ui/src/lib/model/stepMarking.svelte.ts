import { isHistoryGroup, type HistoryGroup } from '$lib/utils/actionAggregator.js'
import type { FeudumGameSession } from './session.svelte.js'
import { marksOfStep, type ShownMarks } from './shownMarks.js'
import type { LeftBeside } from './stepFrame.js'
import { stepMarks } from './stepMarks.js'
import { spacesOf } from './stepShown.js'

interface Pointed {
    readonly entryId: string
    readonly drawn: Pick<Element, 'isConnected'>
}

export class StepMarking {
    private pointed: Pointed | undefined = $state.raw()

    constructor(private readonly session: FeudumGameSession) {}

    pointAt(entryId: string, drawn: Pointed['drawn']) {
        if (this.pointed?.entryId !== entryId || this.pointed.drawn !== drawn) {
            this.pointed = { entryId, drawn }
        }
    }

    leave(entryId = this.pointed?.entryId) {
        if (this.pointed?.entryId === entryId) {
            this.pointed = undefined
        }
    }

    private seatOf({ playerId, actions }: HistoryGroup): string | undefined {
        const [first] = actions
        return playerId ?? (actions.length === 1 ? first.playerId : undefined)
    }

    private readonly pickOpen: boolean = $derived.by(() => {
        const { boardOffer, isViewingHistory, pickFrame } = this.session
        return !isViewingHistory && (pickFrame !== undefined || boardOffer.targets.size > 0)
    })

    /** An entry the list has let go of is drawn anew when it comes back: nothing is on it then. */
    private readonly ofEntry: ShownMarks | undefined = $derived.by(() => {
        const { historyLog } = this.session
        const { pointed } = this
        const entry = historyLog.entries.find(({ id }) => id === pointed?.entryId)
        if (!entry || !isHistoryGroup(entry) || !pointed?.drawn.isConnected || this.pickOpen) {
            return undefined
        }
        const drawn = spacesOf(historyLog.rowsOf(entry))
        const { spaces, ...marks } = stepMarks(entry.actions, drawn, this.seatOf(entry))
        return {
            ...marks,
            key: entry.id,
            spaces: spaces.map((space) => ({ ...space, gone: [] })),
            arrows: [],
            left: []
        }
    })

    private readonly ofStep: ShownMarks | undefined = $derived.by(() => {
        const { chipSizes, gameState, historyLog, stepPicture } = this.session
        const { step } = historyLog
        return step && stepPicture
            ? marksOfStep(step, stepPicture.spaces, gameState, chipSizes.told.pixel)
            : undefined
    })

    readonly leftBeside: readonly LeftBeside[] = $derived(
        (this.ofStep?.left ?? []).map(({ spaceId, place: { box } }) => ({ spaceId, box }))
    )

    readonly shown: ShownMarks | undefined = $derived.by(() => {
        const { historyLog, readCharter, updatingVisibleState } = this.session
        if (historyLog.replaying || readCharter) {
            return undefined
        }
        // A step on its way shows itself: the marks of the one before are gone as it sets off.
        return this.ofEntry ?? (updatingVisibleState ? undefined : this.ofStep)
    })
}
