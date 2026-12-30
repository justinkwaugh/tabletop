import { PlanStanding } from '@tabletop/common'
import { isPhaseIdle } from './choices.js'
import { holdupOf } from './conflicts.js'
import { HydratedRoadsAndBoatsGameState, type RoadsAndBoatsProjectedState } from './gameState.js'
import { acceptOrder, canAnswer } from './order.js'
import { MachineState } from '../definition/states.js'
import { Phase, phaseRank } from './phases.js'
import type { HydratedRoadsAndBoatsPlayerState, WonderChoice } from './playerState.js'
import { finishBeside, finishForOthers, leavePhase } from './turn.js'
import type { Unattended } from './production.js'
import { canLayOn } from './wonder.js'

type State = HydratedRoadsAndBoatsGameState
type Player = HydratedRoadsAndBoatsPlayerState

export function activeWhilePlanning(state: State, planner: Player): string[] {
    const hasWork = planner.phase !== Phase.Wonder || isAtWonder(state, planner)
    const acts = hasWork || canAnswer(state, planner)
    return state.turnManager.turnOrder.filter((playerId) =>
        playerId === planner.playerId ? acts : state.activePlayerIds.includes(playerId)
    )
}

// The position as it stands, for one player to play the rest of the turn in as if everybody else
// were done.
export function startPlanning(state: State, plannerId: string) {
    const planner = state.getPlayerState(plannerId)
    state.planner = plannerId
    planner.plansAhead = PlanStanding.CalledBack
    planner.acceptsOrder = planner.phase !== Phase.Wonder
    planner.stopWaiting()
    state.calls = []
    finishForOthers(state, planner)
    if (planner.passesBuilding) {
        endIdlePhases(state, planner, Phase.Building, planner.passesBuilding)
    }
    state.activePlayerIds = activeWhilePlanning(state, planner)
    state.machineState = machineStateWhilePlanning(state, planner)
}

export function machineStateWhilePlanning(state: State, planner: Player): MachineState {
    return isAtWonder(state, planner) ? MachineState.BuildingWonder : MachineState.Working
}

// Whoever has planned a brick says when they are done, even with nothing left to pay with. Whoever
// has let the order stand decides on bricks when their turn comes.
function isAtWonder(state: State, planner: Player): boolean {
    const { phase, skipsWonder, bricksBought, acceptsOrder } = planner
    if (phase !== Phase.Wonder || skipsWonder) return false
    return bricksBought > 0 || (!acceptsOrder && canLayOn(state, planner))
}

// How far Done takes a plan, where that is past more phases than the one it ends.
export function lastIdlePhase(state: State, playerId: string): Phase | undefined {
    if (state.planner !== playerId) return undefined
    const after = new HydratedRoadsAndBoatsGameState(state.dehydrate())
    const player = after.getPlayerState(playerId)
    let last: Phase | undefined
    leavePhase(after, player)
    while (isPhaseIdle(after, player)) {
        last = player.phase
        leavePhase(after, player)
    }
    return last
}

// Ends the phases that a plan goes past, as long as there is still nothing to do in them. Where
// somebody could yet bring something to build with, the last of them ends once nobody can.
export function endIdlePhases(
    state: State,
    player: Player,
    last: Phase,
    choice: WonderChoice
): Phase | undefined {
    let ended: Phase | undefined
    while (phaseRank(player.phase) <= phaseRank(last) && isPhaseIdle(state, player)) {
        const { phase, playerId } = player
        if (phase === Phase.Building && holdupOf(state, playerId).playerIds.length > 0) {
            const { skipWonder, letsOrderStand } = choice
            player.passesBuilding = {
                ...(skipWonder ? { skipWonder } : {}),
                ...(letsOrderStand ? { letsOrderStand } : {})
            }
            return ended
        }
        leavePhase(state, player)
        ended = phase
    }
    comeToWonder(state, player, choice)
    return ended
}

function comeToWonder(state: State, player: Player, { skipWonder, letsOrderStand }: WonderChoice) {
    if (player.phase !== Phase.Wonder) return
    if (skipWonder) player.leaveWonder()
    if (letsOrderStand) acceptOrder(state, player)
}

// Ends a phase in which there is nothing to do. The bricks of a plan that waits are still planned.
export function skipPhase(state: State, player: Player): Unattended {
    const { passesBuilding, plansAhead } = player
    const left = leavePhase(state, player)
    if (passesBuilding === undefined) return left
    comeToWonder(state, player, passesBuilding)
    if (plansAhead === PlanStanding.Waits && !player.skipsWonder) {
        player.plansAhead = plansAhead
        acceptOrder(state, player)
    }
    return left
}

// Nobody can touch what lies where others still produce. A player who stands there too sees what the
// factories will make of it, for that is what they can plan with.
export function previewFor(
    state: RoadsAndBoatsProjectedState,
    playerId: string
): RoadsAndBoatsProjectedState | undefined {
    const preview = new HydratedRoadsAndBoatsGameState(state)
    if (preview.machineState !== MachineState.Working || !preview.playsTogether) return undefined
    const player = preview.getPlayerState(playerId)
    if (player.phase === Phase.Production || !finishBeside(preview, player)) return undefined
    return preview.dehydrate()
}

export function amongOthers<T extends RoadsAndBoatsProjectedState>(state: T): Omit<T, 'planner'> {
    const { planner: _planner, ...rest } = state
    return rest
}
