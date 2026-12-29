import {
    PlanStanding,
    PlanningRole,
    unprocessed,
    type GameAction,
    type GamePlanning,
    type PlanContext,
    type PlanningAction
} from '@tabletop/common'
import { isEndPhase } from '../actions/phases.js'
import { isEndPlan, isPlanAhead } from '../actions/planning.js'
import { HeldUpError } from '../model/conflicts.js'
import {
    HydratedRoadsAndBoatsGameState,
    type RoadsAndBoatsProjectedState
} from '../model/gameState.js'
import { groupOfTurn } from '../model/groups.js'
import { canPlanIn, phaseRank } from '../model/phases.js'
import { amongOthers, startPlanning } from '../model/planning.js'
import { ActionType } from './actions.js'
import { MachineState } from './states.js'

const PLANNABLE: readonly string[] = [
    ActionType.MoveGoods,
    ActionType.Move,
    ActionType.Fly,
    ActionType.DropGoods,
    ActionType.LandPlane,
    ActionType.TakeTrain,
    ActionType.Board,
    ActionType.Unload,
    ActionType.Build,
    ActionType.DigShaft,
    ActionType.BuildRoad,
    ActionType.BuildPowerLine,
    ActionType.BuildBridge,
    ActionType.BuildWall,
    ActionType.BreakWall,
    ActionType.Strengthen,
    ActionType.BombBuilding,
    ActionType.EndPhase
]

type State = RoadsAndBoatsProjectedState

const ROLES: Record<PlanningRole, PlanningAction> = {
    [PlanningRole.Starts]: { type: ActionType.PlanAhead },
    [PlanningRole.GoesOn]: { type: ActionType.PlanAhead, goesOn: true },
    [PlanningRole.Ends]: { type: ActionType.EndPlan },
    [PlanningRole.Fails]: { type: ActionType.EndPlan, failed: true }
}

export class RoadsAndBoatsPlanning implements GamePlanning<State> {
    // Buildings and transporters are known by their ids, and nothing else in these has an order.
    readonly unordered = [
        'roads',
        'powerLines',
        'bridges',
        'walls',
        'buildings',
        'transporters'
    ] satisfies readonly (keyof State)[]

    canPlan({ type }: GameAction): boolean {
        return PLANNABLE.includes(type)
    }

    finishes(action: GameAction): boolean {
        return isEndPhase(action)
    }

    standing(state: State, playerId: string): PlanStanding | undefined {
        return this.playerIn(state, playerId)?.plansAhead
    }

    planningState(state: State, playerId: string): State | undefined {
        const player = this.playerIn(state, playerId)
        if (state.machineState !== MachineState.Working || player === undefined) return undefined
        if (state.players.length === 1 || state.oneAtATime) return undefined
        if (!canPlanIn(player.phase)) return undefined
        const planned = new HydratedRoadsAndBoatsGameState(structuredClone(state))
        startPlanning(planned, playerId)
        return planned.dehydrate()
    }

    isOvertaken(state: State, action: GameAction): boolean {
        const player = this.playerIn(state, action.playerId)
        return (
            player !== undefined &&
            isEndPhase(action) &&
            phaseRank(player.phase) > phaseRank(action.phase)
        )
    }

    planningAction({ turn }: State, role: PlanningRole): PlanningAction {
        return { ...ROLES[role], simultaneousGroupId: groupOfTurn(turn) }
    }

    planningRole(action: GameAction): PlanningRole | undefined {
        if (isPlanAhead(action)) return action.goesOn ? PlanningRole.GoesOn : PlanningRole.Starts
        if (isEndPlan(action)) return action.failed ? PlanningRole.Fails : PlanningRole.Ends
        return undefined
    }

    private playerIn({ players }: State, playerId?: string) {
        return players.find((player) => player.playerId === playerId)
    }
}

// Whom an Action has to wait for in the position it was planned in. Without anybody it waits only
// for what was planned before it.
export function heldUpBy(
    {
        engine,
        game,
        state,
        perspective
    }: Omit<PlanContext<State, HydratedRoadsAndBoatsGameState>, 'playerId'>,
    action: GameAction
): readonly string[] {
    try {
        engine.executeAction({
            action: unprocessed(action),
            state: amongOthers(state),
            game,
            perspective
        })
        return []
    } catch (error) {
        return error instanceof HeldUpError ? error.playerIds : []
    }
}
