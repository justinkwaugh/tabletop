import type { GameAction } from '@tabletop/common'
import {
    Phase,
    isBuyBrick,
    isPassWonder,
    tileOf,
    type HydratedRoadsAndBoatsGameState,
    type TileId
} from '@tabletop/roads-and-boats'
import { deedOf, withDeed, type Deed } from '$lib/history/deeds.js'
import { traceOf } from '$lib/history/trace.js'
import { historyEntries } from '$lib/history/historyEntries.js'
import { unplayedIn, type Unplayed } from '$lib/map/unplayed.js'
import { isAbout, newTransporterOf } from './ofTransporter.js'
import type { RoadsAndBoatsGameSession } from './session.svelte.js'

// What waits for the same players. What waits for nobody but follows on from it is part of it.
export type StillToCome = {
    readonly phase: Phase
    readonly waitsFor: readonly string[]
    readonly deeds: readonly Deed[]
    // Those that wait for the player's own turn: whether the player wants to be asked first.
    readonly asksFirst?: boolean
}

export type Trouble = {
    readonly action: GameAction
    // There is nothing more to decide about bricks that can no longer be paid for.
    readonly mayLeaveOut: boolean
    readonly holdsUpMore: boolean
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
        if (action === undefined || isPassWonder(action) || session.wonder.open) return undefined
        const tile = this.placeOf(action, session.gameState)
        const mayLeaveOut = !isBuyBrick(action)
        const holdsUpMore =
            mayLeaveOut && session.plannedSteps.some(({ status }) => status === 'behind')
        const spoiler = session.spoilerOf(action)
        return { action, tile, mayLeaveOut, holdsUpMore, spoiler }
    })

    isDone: boolean = $derived.by(
        () =>
            this.session.plannedSteps.length > 0 &&
            this.failed === undefined &&
            this.session.working === undefined &&
            !this.session.wonder.open
    )

    waitsFor: readonly string[] = $derived.by(() => {
        const { wonder, plannedSteps } = this.session
        if (wonder.open) return wonder.waitsFor
        const next = plannedSteps.at(0)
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
        return [...told, ...this.bricksToCome(planned)]
    })

    private bricksToCome(planned: readonly GameAction[]): StillToCome[] {
        const { asksFirst, canBeForestalled } = this.session.wonder
        const deeds = planned
            .filter((action) => isBuyBrick(action))
            .flatMap((action) => deedOf(action) ?? [])
            .reduce(withDeed, [])
        return deeds.length === 0
            ? []
            : [
                  {
                      phase: Phase.Wonder,
                      waitsFor: [],
                      deeds,
                      asksFirst: asksFirst && canBeForestalled
                  }
              ]
    }

    unplayed: Unplayed | undefined = $derived.by(() => {
        const { me, gameState, recordedGameState } = this.session
        if (me === undefined || gameState === recordedGameState) return undefined
        return unplayedIn(gameState, recordedGameState, me.playerId)
    })

    private plannedIds: ReadonlySet<string> = $derived.by(() => {
        const { actions } = this.session
        return new Set(
            actions.filter((action) => this.session.isPlanned(action)).map(({ id }) => id)
        )
    })

    isPlanned({ actionIds }: Pick<Deed, 'actionIds'>): boolean {
        return actionIds.some((id) => this.plannedIds.has(id))
    }

    // Where the player was to get a transporter, what they planned with it goes too.
    leaveOut() {
        const { failed, session } = this
        if (failed === undefined) return
        const lost = newTransporterOf(failed, session.gameState)
        const steps = session.plannedSteps
            .map(({ action }) => action)
            .filter((action) => action.id === failed.id || (lost && isAbout(action, lost)))
        session.dropPlannedSteps(steps.map(({ id }) => id))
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
