import {
    GameEngine,
    foreseePlan,
    playerUndoRestriction,
    type GameAction,
    type PlanForesight
} from '@tabletop/common'
import type { PlannedStep } from '@tabletop/frontend-components'
import {
    isEndPhase,
    isSkipPhase,
    isStartTurn,
    type RoadsAndBoatsProjectedState
} from '@tabletop/roads-and-boats'
import { moverOf } from './ofTransporter.js'
import {
    carriesOneOf,
    isBarred,
    playAgain,
    type Barred,
    type PlayedAgain,
    type UndoTable
} from './playedAgain.js'

export type TransporterUndo = {
    readonly target: GameAction
    readonly kept: readonly GameAction[]
    /** Other transporters of the player that did something they cannot do without it. */
    readonly along: readonly string[]
}

type Turn = {
    readonly playerId: string
    readonly actions: readonly GameAction[]
    readonly steps: readonly Pick<PlannedStep<RoadsAndBoatsProjectedState>, 'action' | 'status'>[]
}

/**
 * What it takes to have one transporter back as it was when the player's phase began, with what
 * their others did left standing. Undefined when there is nothing of it to take back.
 */
export function transporterUndo(
    table: UndoTable,
    { playerId, actions, steps }: Turn,
    transporterId: string
): TransporterUndo | Barred | undefined {
    const phase = sincePhaseBegan(actions, playerId)
    const isIts = (action: GameAction) =>
        action.playerId === playerId && moverOf(action) === transporterId
    const first = phase.findIndex(isIts)
    if (first < 0) return undefined
    const target = phase[first]
    const since = phase.slice(first)
    if (
        since.every(isIts) &&
        steps.every(({ action, status }) => status === 'played' || isIts(action))
    )
        return { target, kept: [], along: [] }

    const barrier = barrierIn(since, target, playerId)
    if (barrier) {
        const isOthers = barrier.playerId !== undefined && barrier.playerId !== playerId
        return isOthers ? { barredBy: barrier } : undefined
    }

    const planned = actions.findIndex((action) => table.isPlanned?.(action))
    const undone = planned < 0 ? since : actions.slice(Math.min(actions.indexOf(target), planned))
    const again = playAgain(table, undone, playerId, transporterId)
    if (isBarred(again)) return again
    const later = steps.findIndex(
        ({ action, status }) => status !== 'played' || phase.some(({ id }) => id === action.id)
    )
    const untilPhase = later < 0 ? steps : steps.slice(0, later)
    const plan = planAgain(table, playerId, steps.slice(untilPhase.length), again, untilPhase)
    const kept = [...again.kept, ...plan.kept]
    const { planning } = table.runtime
    return {
        target,
        // With nothing planned any more, the start of the plan goes as well.
        kept: kept.some((action) => !planning?.planningRole(action)) ? kept : [],
        along: [...plan.without].filter((id) => id !== transporterId)
    }
}

export function sincePhaseBegan(
    actions: readonly GameAction[],
    playerId: string
): readonly GameAction[] {
    const last = actions.findLastIndex(
        (action) =>
            isStartTurn(action) ||
            ((isEndPhase(action) || isSkipPhase(action)) && action.playerId === playerId)
    )
    return actions.slice(last + 1)
}

function barrierIn(
    undone: readonly GameAction[],
    target: GameAction,
    playerId: string
): GameAction | undefined {
    return undone.find(
        (_, index) =>
            playerUndoRestriction(undone.slice(0, index + 1), target, playerId) !== undefined
    )
}

function planAgain(
    { runtime, game, perspective }: UndoTable,
    playerId: string,
    steps: Turn['steps'],
    { state, without: gone }: PlayedAgain,
    untilPhase: Turn['steps']
): Pick<PlayedAgain, 'kept' | 'without'> {
    const context = { engine: new GameEngine(runtime), game, state, playerId, perspective }
    const without = new Set(gone)
    const worked = new Set(
        steps.filter(({ status }) => status === 'played').map(({ action }) => action.id)
    )
    const before = untilPhase.map(({ action }) => action)
    let kept = steps.map(({ action }) => action).filter((step) => !isOfOneOf(step, gone))
    for (;;) {
        const foresight = foreseePlan(context, [...before, ...kept])
        const stopped =
            foresight && (setsOffWith(foresight, without, before.length) ?? foresight.broken)
        const mover = stopped && worked.has(stopped.id) ? moverOf(stopped) : undefined
        if (stopped === undefined || mover === undefined) {
            return { kept: [...before, ...kept], without }
        }
        const from = kept.indexOf(stopped)
        kept = kept.filter((step, index) => index < from || moverOf(step) !== mover)
        without.add(mover)
    }
}

function isOfOneOf(action: GameAction, transporterIds: ReadonlySet<string>): boolean {
    const mover = moverOf(action)
    return mover !== undefined && transporterIds.has(mover)
}

function setsOffWith(
    { start, outcomes }: PlanForesight<RoadsAndBoatsProjectedState>,
    passengerIds: ReadonlySet<string>,
    first: number
): GameAction | undefined {
    return outcomes.find(({ step }, index) => {
        if (index < first) return false
        const mover = moverOf(step)
        const before = outcomes[index - 1]?.state ?? start
        return mover !== undefined && carriesOneOf(before, mover, passengerIds)
    })?.step
}
