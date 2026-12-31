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
import { waitingSteps, type WaitingSteps } from '$lib/words/planWords.js'
import { Kept } from './kept.svelte.js'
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

export type StepList = { readonly count: number; readonly steps: readonly WaitingSteps[] }

export type Trouble = {
    readonly action: GameAction
    // There is nothing more to decide about bricks that can no longer be paid for.
    readonly mayLeaveOut: boolean
    readonly waiting: StepList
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
        const behind = mayLeaveOut
            ? session.plannedSteps.filter(({ status }) => status === 'behind')
            : []
        const waiting = this.listed(behind.map((step) => step.action))
        const spoiler = session.spoilerOf(action)
        return { action, tile, mayLeaveOut, waiting, spoiler }
    })

    // An Undo of something that was still waiting changes nothing on the map.
    private readonly takenOut = new Kept<StepList & { readonly left: ReadonlySet<string> }>(
        () => this.session.decision
    )
    lastTakenOut: StepList | undefined = $derived.by(() => {
        const { value } = this.takenOut
        const hasGoneOn = this.session.plannedSteps.some(
            ({ action }) => !value?.left.has(action.id)
        )
        return hasGoneOn ? undefined : value
    })

    private get unplayedSteps(): GameAction[] {
        return this.session.plannedSteps
            .filter(({ status }) => status !== 'played')
            .map(({ action }) => action)
    }

    async undoAndTellWhatWent(undo: () => Promise<void>) {
        const before = this.unplayedSteps
        this.takenOut.forget()
        await undo()
        const left = new Set(this.session.plannedSteps.map(({ action }) => action.id))
        const gone = before.filter(({ id }) => !left.has(id))
        if (gone.length > 0) this.takenOut.keep({ ...this.listed(gone), left })
    }

    dismissTakenOut() {
        this.takenOut.forget()
    }

    private listed(actions: readonly GameAction[]): StepList {
        const { gameState, land } = this.session
        const steps = actions.map((action) => ({ action, tile: this.placeOf(action, gameState) }))
        return { count: actions.length, steps: waitingSteps(gameState, land, steps) }
    }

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
