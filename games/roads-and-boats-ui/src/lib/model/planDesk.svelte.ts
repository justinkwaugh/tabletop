import type { GameAction } from '@tabletop/common'
import {
    tileOf,
    type HydratedRoadsAndBoatsGameState,
    type Phase,
    type TileId
} from '@tabletop/roads-and-boats'
import type { Deed } from '$lib/history/deeds.js'
import { traceOf } from '$lib/history/trace.js'
import { historyEntries } from '$lib/history/historyEntries.js'
import { unplayedIn, type Unplayed } from '$lib/map/unplayed.js'
import type { RoadsAndBoatsGameSession } from './session.svelte.js'

// What waits for the same players. What waits for nobody but follows on from it is part of it.
export type StillToCome = {
    readonly phase: Phase
    readonly waitsFor: readonly string[]
    readonly deeds: readonly Deed[]
}

export type Trouble = {
    readonly holdsUpMore: boolean
    readonly action: GameAction
    readonly tile?: TileId
    readonly spoiler?: GameAction
}

export class PlanDesk {
    constructor(private readonly session: RoadsAndBoatsGameSession) {}

    private failed: GameAction | undefined = $derived.by(
        () => this.session.plannedSteps.find(({ status }) => status === 'failed')?.action
    )
    trouble: Trouble | undefined = $derived.by(() => {
        const { failed: action, session } = this
        if (action === undefined) return undefined
        const tile = this.placeOf(action, session.gameState)
        const holdsUpMore = session.plannedSteps.some(({ status }) => status === 'behind')
        return { action, tile, holdsUpMore, spoiler: session.spoilerOf(action) }
    })

    isDone: boolean = $derived.by(
        () =>
            this.session.plannedSteps.length > 0 &&
            this.failed === undefined &&
            this.session.working === undefined
    )

    waitsFor: readonly string[] = $derived.by(() => {
        const next = this.session.plannedSteps.at(0)
        return next?.status === 'played' ? this.session.waitsFor(next) : []
    })

    stillToCome: StillToCome[] = $derived.by(() => {
        const { session } = this
        const { actions, plannedSteps, recordedGameState } = session
        const phases = new Map(
            recordedGameState.players.map(({ playerId, phase }) => [playerId, phase])
        )
        const planned = actions.filter((action) => session.isPlanned(action))
        const told: StillToCome[] = []
        for (const entry of historyEntries(planned, phases)) {
            if (entry.kind !== 'work') continue
            const { phase } = entry
            for (const deed of entry.deeds) {
                const steps = plannedSteps.filter(({ action }) =>
                    deed.actionIds.includes(action.id)
                )
                const waitsFor = [...new Set(steps.flatMap((step) => session.waitsFor(step)))]
                const last = told.at(-1)
                if (last && last.phase === phase && this.isNobodyElse(waitsFor, last)) {
                    told[told.length - 1] = { ...last, deeds: [...last.deeds, deed] }
                } else told.push({ phase, waitsFor, deeds: [deed] })
            }
        }
        return told
    })

    unplayed: Unplayed | undefined = $derived.by(() =>
        this.session.plannedSteps.length > 0
            ? unplayedIn(this.session.gameState, this.session.recordedGameState)
            : undefined
    )

    private plannedIds: ReadonlySet<string> = $derived.by(() => {
        const { actions } = this.session
        return new Set(
            actions.filter((action) => this.session.isPlanned(action)).map(({ id }) => id)
        )
    })

    isPlanned({ actionIds }: Pick<Deed, 'actionIds'>): boolean {
        return actionIds.some((id) => this.plannedIds.has(id))
    }

    leaveOut() {
        if (this.failed) this.session.dropPlannedStep(this.failed.id)
    }

    private isNobodyElse(waitsFor: readonly string[], last: StillToCome): boolean {
        return waitsFor.length === 0 || waitsFor.join() === last.waitsFor.join()
    }

    // Before an action is played it seldom names its tile, but always the piece it is about.
    private placeOf(action: GameAction, state: HydratedRoadsAndBoatsGameState): TileId | undefined {
        const { tiles, transporters, buildings } = traceOf(action, state)
        const pieces = [
            ...state.transporters.filter(({ id }) => transporters.includes(id)),
            ...state.buildings.filter(({ id }) => buildings.includes(id))
        ]
        return tiles.at(-1) ?? pieces.map(({ place }) => tileOf(place)).at(0)
    }
}
