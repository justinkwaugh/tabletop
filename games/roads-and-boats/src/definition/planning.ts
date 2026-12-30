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
import { isBuyBrick, isLaidBefore, isPassWonder } from '../actions/wonder.js'
import { HeldUpError } from '../model/conflicts.js'
import {
    HydratedRoadsAndBoatsGameState,
    type RoadsAndBoatsProjectedState
} from '../model/gameState.js'
import { simultaneousGroupId } from '../model/groups.js'
import { mustAnnounce } from '../model/managers.js'
import { Phase, phaseRank } from '../model/phases.js'
import { amongOthers, previewFor, startPlanning } from '../model/planning.js'
import { ActionType } from './actions.js'
import { MachineState } from './states.js'

const PLANNABLE: readonly string[] = [
    ActionType.Produce,
    ActionType.MakeTransporter,
    ActionType.Research,
    ActionType.UpgradeFactory,
    ActionType.BreedDonkeys,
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
    ActionType.EndPhase,
    ActionType.BuyBrick,
    ActionType.PassWonder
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
        'transporters',
        'bred'
    ] satisfies readonly (keyof State)[]

    canPlan({ type }: GameAction): boolean {
        return PLANNABLE.includes(type)
    }

    finishes(action: GameAction): boolean {
        return isEndPhase(action) || isPassWonder(action)
    }

    standing(state: State, playerId: string): PlanStanding | undefined {
        return this.playerIn(state, playerId)?.plansAhead
    }

    planningState(state: State, playerId: string): State | undefined {
        const player = this.playerIn(state, playerId)
        if (player === undefined) return undefined
        if (state.players.length === 1 || state.oneAtATime) return undefined
        const { machineState } = state
        const isAtWonder = machineState === MachineState.BuildingWonder && player.plansAhead
        if (machineState !== MachineState.Working && !isAtWonder) return undefined
        const planned = new HydratedRoadsAndBoatsGameState(state)
        if (mustAnnounce(planned, playerId)) return undefined
        startPlanning(planned, playerId)
        return planned.dehydrate()
    }

    previewState(state: State, playerId: string): State | undefined {
        return this.playerIn(state, playerId) && previewFor(state, playerId)
    }

    isOvertaken(state: State, action: GameAction): boolean {
        const player = this.playerIn(state, action.playerId)
        if (player === undefined) return false
        if (isEndPhase(action)) return phaseRank(player.phase) > phaseRank(action.phase)
        return player.skipsWonder && (isBuyBrick(action) || isPassWonder(action))
    }

    // Bricks are laid in turn: what becomes of them until then can still change.
    isForLater(state: State, playerId: string): boolean {
        const isTheirTurn =
            state.machineState === MachineState.BuildingWonder &&
            state.activePlayerIds.includes(playerId)
        return !isTheirTurn && this.playerIn(state, playerId)?.phase === Phase.Wonder
    }

    asksFirst(state: State, action: GameAction): boolean {
        return isBuyBrick(action) && isLaidBefore(state, action)
    }

    planningAction(state: State, role: PlanningRole): PlanningAction {
        const group = simultaneousGroupId(state)
        return { ...ROLES[role], ...(group ? { simultaneousGroupId: group } : {}) }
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
