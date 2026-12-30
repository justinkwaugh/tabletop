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
    readonly steps: readonly PlannedStep<RoadsAndBoatsProjectedState>[]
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

    const planned = phase.findIndex((action) => table.isPlanned?.(action))
    const undone = planned < 0 ? since : phase.slice(Math.min(first, planned))
    const again = playAgain(table, undone, playerId, transporterId)
    if (isBarred(again)) return again
    const plan = planAgain(table, playerId, steps, again)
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
    { state, without: gone }: PlayedAgain
): Pick<PlayedAgain, 'kept' | 'without'> {
    const context = { engine: new GameEngine(runtime), game, state, playerId, perspective }
    const without = new Set(gone)
    const worked = new Set(
        steps.filter(({ status }) => status === 'played').map(({ action }) => action.id)
    )
    const leaveOut = (
        plan: readonly GameAction[],
        mover: string | undefined,
        from = 0
    ): readonly GameAction[] =>
        plan.filter((step, index) => index < from || moverOf(step) !== mover)
    let kept = [...gone].reduce<readonly GameAction[]>(
        (plan, mover) => leaveOut(plan, mover),
        steps.map(({ action }) => action)
    )
    for (;;) {
        const foresight = foreseePlan(context, kept)
        const stopped = foresight && (setsOffWith(foresight, without) ?? foresight.broken)
        const mover = stopped && worked.has(stopped.id) ? moverOf(stopped) : undefined
        if (stopped === undefined || mover === undefined) return { kept, without }
        kept = leaveOut(kept, mover, kept.indexOf(stopped))
        without.add(mover)
    }
}

function setsOffWith(
    { start, outcomes }: PlanForesight<RoadsAndBoatsProjectedState>,
    passengerIds: ReadonlySet<string>
): GameAction | undefined {
    return outcomes.find(({ step }, index) => {
        const mover = moverOf(step)
        const before = outcomes[index - 1]?.state ?? start
        return mover !== undefined && carriesOneOf(before, mover, passengerIds)
    })?.step
}
