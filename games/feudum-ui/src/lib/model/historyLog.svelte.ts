import { epochNumber } from '@tabletop/feudum'
import {
    aggregateHistory,
    entryAt,
    isHistoryGroup,
    type HistoryEntry,
    type HistoryGroup
} from '$lib/utils/actionAggregator.js'
import { sameRecord } from '$lib/utils/sameRecord.js'
import { entryRows, type EntryRows } from './historyLines.js'
import type { Looker } from './perspective.js'
import { stepShown, type StepShown } from './stepShown.js'
import type { FeudumGameSession } from './session.svelte.js'

interface Replaying {
    readonly entryId: string
    readonly entries: readonly HistoryEntry[]
    readonly viewerId: string | undefined
}

export class HistoryLog {
    /** An entry nothing was added to is handed back as it was, though its records are copies. */
    private readonly kept = new Map<string, HistoryGroup>()
    private readonly keptRows = new WeakMap<HistoryGroup, { looker: Looker; rows: EntryRows }>()

    private replayingNow = $state.raw<Replaying | undefined>(undefined)

    constructor(private readonly session: FeudumGameSession) {}

    /** R-2.2 */
    private readonly displayed: readonly HistoryEntry[] = $derived.by(() => {
        const { gameState, actions } = this.session
        return aggregateHistory(actions, {
            rounds: gameState.roundManager.series,
            epoch: epochNumber(gameState)
        }).map((entry) => (isHistoryGroup(entry) ? this.asKept(entry) : entry))
    })

    private sameGroup(one: HistoryGroup, other: HistoryGroup): boolean {
        return (
            one.id === other.id &&
            one.kind === other.kind &&
            one.playerId === other.playerId &&
            one.lastIndex === other.lastIndex &&
            one.jumpIndex === other.jumpIndex &&
            one.replays === other.replays &&
            one.actions.length === other.actions.length &&
            one.actions.every((action, at) => sameRecord(action, other.actions[at]))
        )
    }

    private asKept(entry: HistoryGroup): HistoryGroup {
        const before = this.kept.get(entry.id)
        if (before && this.sameGroup(before, entry)) {
            return before
        }
        this.kept.set(entry.id, entry)
        return entry
    }

    get entries(): readonly HistoryEntry[] {
        return this.replayingNow?.entries ?? this.displayed
    }

    /** R-5-H1 */
    get viewerId(): string | undefined {
        return this.session.myPlayerId
    }

    /** R-5-H1 */
    get replayedFor(): Pick<Replaying, 'viewerId'> | undefined {
        return this.replayingNow
    }

    /** On the way to a state stepped back to, the table on screen is still the live one. */
    private stoodBack = $state(false)

    stands() {
        this.stoodBack = this.session.history.inHistory
    }

    private readonly standsAfter: number | undefined = $derived.by(() => {
        const { currentAction, isViewingHistory } = this.session
        return isViewingHistory && this.stoodBack ? currentAction?.index : undefined
    })

    private readonly here: string | undefined = $derived(
        this.standsAfter === undefined ? undefined : entryAt(this.displayed, this.standsAfter)?.id
    )

    readonly step: StepShown | undefined = $derived(stepShown(this.displayed, this.standsAfter))

    get markedId(): string | undefined {
        return this.replayingNow?.entryId ?? this.here
    }

    rowsOf(entry: HistoryGroup): EntryRows {
        const looker = { viewerId: this.viewerId, hostView: this.session.isViewingHost }
        const kept = this.keptRows.get(entry)
        if (
            kept &&
            kept.looker.viewerId === looker.viewerId &&
            kept.looker.hostView === looker.hostView
        ) {
            return kept.rows
        }
        const rows = entryRows(entry, looker)
        this.keptRows.set(entry, { looker, rows })
        return rows
    }

    get replaying(): boolean {
        return this.replayingNow !== undefined
    }

    get replayingEntryId(): string | undefined {
        return this.replayingNow?.entryId
    }

    get available(): boolean {
        return !this.replaying && !this.session.history.isDisabled()
    }

    /** Another seat's Undo may have taken from it, or all of it. */
    private asItStands({ id }: Pick<HistoryEntry, 'id'>): HistoryEntry | undefined {
        return this.available ? this.entries.find((entry) => entry.id === id) : undefined
    }

    async replay(pressed: Pick<HistoryEntry, 'id'>, options?: { readonly holdMs?: number }) {
        const group = this.asItStands(pressed)
        if (!group || !isHistoryGroup(group) || !group.replays) {
            return
        }
        this.replayingNow = {
            entryId: group.id,
            entries: this.entries,
            viewerId: this.session.myPlayerId
        }
        try {
            await this.session.history.replayRange(group.firstIndex, group.lastIndex, options)
        } finally {
            this.replayingNow = undefined
        }
    }
}
