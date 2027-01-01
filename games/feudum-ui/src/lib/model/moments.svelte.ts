import { RecordedHistory, type GameAction } from '@tabletop/common'
import type { HydratedFeudumGameState } from '@tabletop/feudum'
import {
    isHistoryGroup,
    type HistoryEntry,
    type HistoryGroup,
    type RoundDivider
} from '$lib/utils/actionAggregator.js'
import { isChord } from '$lib/utils/chord.js'
import type { FeudumGameSession } from './session.svelte.js'
import { entryTold, stepPicture, type StepPicture, type StepShown } from './stepShown.js'

export const MomentNames: Readonly<Record<Exclude<HistoryEntry['kind'], 'epoch'>, string>> = {
    round: 'the table as this round began',
    hands: 'the table with these hands chosen',
    turn: 'the table as this turn ended',
    progress: 'the table after this roll',
    nourishing: 'the table after this feeding',
    dawn: 'the table as this dawn ended',
    single: 'the table after this'
}

export interface MomentTold {
    readonly step: StepShown
    readonly picture: StepPicture
}

export interface Moment {
    readonly entry: HistoryGroup | RoundDivider
    readonly state: HydratedFeudumGameState
    readonly told?: MomentTold
}

type Closed = (entryId: string) => void

interface Opened {
    readonly ring: boolean
    /**
     * Its id changes as an Action that comes makes it another kind, and after an Undo another entry
     * may have the same.
     */
    readonly opensWith: string
    readonly index: number
    readonly closed: Closed
}

const ScrollKeys = ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'] as const
export type ScrollKey = (typeof ScrollKeys)[number]

export interface MomentPage {
    holds(target: EventTarget | null): 'button' | 'dialog' | undefined
    takeFocus(): void
    scroll(key: ScrollKey): void
}

interface Walked {
    readonly from: HydratedFeudumGameState
    readonly viewer: string | undefined
    readonly states: Map<string, HydratedFeudumGameState>
}

const startOf = (entry: HistoryGroup | RoundDivider): number =>
    isHistoryGroup(entry) ? entry.firstIndex : entry.jumpIndex

export class Moments {
    private opened: Opened | undefined = $state.raw()
    private page: MomentPage | undefined
    private walked: Walked | undefined

    constructor(private readonly session: FeudumGameSession) {}

    get available(): boolean {
        const { hasCompleteHistory, historyLog } = this.session
        return hasCompleteHistory && !historyLog.replaying
    }

    private readonly entries: readonly (HistoryGroup | RoundDivider)[] = $derived.by(() =>
        this.available
            ? this.session.historyLog.entries.filter((entry) => entry.kind !== 'epoch')
            : []
    )

    private actionAt(index: number): GameAction | undefined {
        const { actions } = this.session
        const [at] = actions
        return at ? actions[index - (at.index ?? 0)] : undefined
    }

    private opensWith(entry: HistoryGroup | RoundDivider): string | undefined {
        return isHistoryGroup(entry) ? entry.actions[0].id : this.actionAt(entry.jumpIndex)?.id
    }

    private readonly entry: HistoryGroup | RoundDivider | undefined = $derived.by(() => {
        const { opened } = this
        return (
            opened &&
            this.entries.find(
                (entry) =>
                    isHistoryGroup(entry) !== opened.ring &&
                    this.opensWith(entry) === opened.opensWith
            )
        )
    })

    readonly shown: Moment | undefined = $derived.by(() => {
        const { entry } = this
        const last = entry && this.actionAt(entry.jumpIndex)
        if (!entry || !last) {
            return undefined
        }
        const state = this.stateAfter(last)
        if (!isHistoryGroup(entry)) {
            return { entry, state }
        }
        const { historyLog, isViewingHost: hostView } = this.session
        const step = entryTold(entry)
        const picture = stepPicture(step, { viewerId: historyLog.viewerId, hostView })
        return { entry, state, told: { step, picture } }
    })

    readonly beside: { readonly before?: HistoryGroup; readonly after?: HistoryGroup } =
        $derived.by(() => {
            const at = this.entry ? this.entries.indexOf(this.entry) : -1
            if (at < 0) {
                return {}
            }
            const before = this.entries.slice(0, at).findLast(isHistoryGroup)
            const after = this.entries.slice(at + 1).find(isHistoryGroup)
            return { ...(before ? { before } : {}), ...(after ? { after } : {}) }
        })

    open({ id }: Pick<HistoryEntry, 'id'>, closed: Closed) {
        const entry = this.entries.find((one) => one.id === id)
        const opensWith = entry && this.opensWith(entry)
        if (entry && opensWith !== undefined) {
            this.opened = {
                ring: !isHistoryGroup(entry),
                opensWith,
                index: startOf(entry),
                closed
            }
        }
    }

    step(to: 'before' | 'after') {
        const { opened } = this
        const entry = this.beside[to]
        if (opened && entry) {
            this.open(entry, opened.closed)
        }
    }

    stands(page: MomentPage): () => void {
        this.page = page
        return () => {
            if (this.page === page) {
                this.page = undefined
            }
        }
    }

    /**
     * The app hears the arrows whatever is held with them, so held they are taken too, and do
     * nothing.
     */
    key(event: Pick<KeyboardEvent, 'key' | 'target' | 'altKey' | 'ctrlKey' | 'metaKey'>): boolean {
        const { key, target } = event
        if (!this.shown) {
            return false
        }
        const focused = this.page?.holds(target)
        if (key === 'Enter' || key === ' ') {
            return focused !== 'button'
        }
        if (isChord(event)) {
            return key.startsWith('Arrow')
        }
        const scrolls = ScrollKeys.find((each) => each === key)
        if (scrolls) {
            this.page?.scroll(scrolls)
        } else if (key === 'Escape') {
            this.close()
        } else if (key === 'ArrowLeft') {
            this.step('before')
        } else if (key === 'ArrowRight') {
            this.step('after')
        } else if (key === 'Tab') {
            // Inside, the dialog takes it round its buttons.
            if (focused === undefined) {
                this.page?.takeFocus()
            }
            return focused === undefined
        } else {
            return key.length === 1
        }
        return true
    }

    letGo() {
        const { opened } = this
        if (!opened || this.entry) {
            return
        }
        const { entries } = this
        this.opened = undefined
        this.walked = undefined
        const nearest = entries.findLast((entry) => startOf(entry) <= opened.index) ?? entries.at(0)
        if (nearest) {
            opened.closed(nearest.id)
        }
    }

    close() {
        const { opened, entry } = this
        this.opened = undefined
        this.walked = undefined
        if (opened && entry) {
            opened.closed(entry.id)
        }
    }

    /**
     * docs/hidden-information.md: the state this page was given, taken back by the records it was
     * given, so it holds no more than its seat saw then.
     */
    private stateAfter(action: GameAction): HydratedFeudumGameState {
        const { actions, gameState, runtime, viewer } = this.session
        if (this.walked?.from !== gameState || this.walked.viewer !== viewer) {
            this.walked = { from: gameState, viewer, states: new Map() }
        }
        const { states } = this.walked
        const known = states.get(action.id)
        if (known) {
            return known
        }
        const at = actions.indexOf(action)
        const later = actions.findIndex(({ id }, index) => index > at && states.has(id))
        const from = later < 0 ? undefined : states.get(actions[later].id)
        const recorded = from
            ? new RecordedHistory(from.dehydrate(), actions.slice(0, later + 1))
            : new RecordedHistory(gameState.dehydrate(), actions)
        const state = runtime.hydrator.hydrateState(recorded.after(action.id))
        states.set(action.id, state)
        return state
    }
}
