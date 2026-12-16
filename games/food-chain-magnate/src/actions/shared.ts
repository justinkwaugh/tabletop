import * as Type from 'typebox'
import { GameAction, assert, remove, type MachineContext } from '@tabletop/common'
import { rulesOf, type Rules } from '../definition/gameConfig.js'
import { MachineState } from '../definition/states.js'
import {
    WORK_STEPS,
    WorkStep,
    type HydratedFoodChainGameState,
    type WorkTurn
} from '../model/gameState.js'
import type { HydratedFoodChainPlayerState } from '../model/playerState.js'
import { EmployeeType } from '../components/employees.js'
import { MilestoneId } from '../components/milestones.js'

export const PlayerAction = Type.Omit(GameAction, ['playerId'])

export const MilestonesReached = Type.Array(Type.Enum(MilestoneId))

export function milestonesSince(
    player: HydratedFoodChainPlayerState,
    held: readonly MilestoneId[]
): MilestoneId[] {
    return player.milestones.filter((milestone) => !held.includes(milestone))
}

export function rulesIn(context: MachineContext | undefined): Rules {
    return rulesOf(context?.gameConfig)
}

export function isAtWork(state: HydratedFoodChainGameState, playerId: string): boolean {
    return state.machineState === MachineState.Working && state.turnPlayerId() === playerId
}

export function stepIndex(step: WorkStep): number {
    return WORK_STEPS.indexOf(step)
}

// The steps come in a fixed order: acting in a later one closes those before it.
export function stepProblem(
    state: HydratedFoodChainGameState,
    playerId: string,
    step: WorkStep
): string | undefined {
    if (!isAtWork(state, playerId)) return 'It is not your working day'
    const turn = state.workTurn()
    return stepIndex(step) < stepIndex(turn.step) ? `The time to ${step} has passed` : undefined
}

export function assertNoProblem(problem: string | undefined): asserts problem is undefined {
    assert(problem === undefined, problem)
}

export function enterStep(
    state: HydratedFoodChainGameState,
    playerId: string,
    step: WorkStep
): WorkTurn {
    assertNoProblem(stepProblem(state, playerId, step))
    const turn = state.workTurn()
    turn.step = step
    return turn
}

export const UntrainedHires = Type.Array(Type.Enum(EmployeeType))

export type LateStepMetadata = Type.Static<typeof LateStepMetadata>
export const LateStepMetadata = Type.Object({ untrained: UntrainedHires })

export type LateStep = { turn: WorkTurn; untrained: EmployeeType[] }

// Rulings, choice 8: a card hired from an empty deck and not trained on was never hired, so it
// leaves and its recruiter has the hire back.
export function enterStepAfterTraining(
    state: HydratedFoodChainGameState,
    playerId: string,
    step: WorkStep
): LateStep {
    assert(stepIndex(step) > stepIndex(WorkStep.Train), `${step} does not follow training`)
    const turn = enterStep(state, playerId, step)
    const player = state.getPlayerState(playerId)
    const untrained = turn.mustTrain.map((hire) => {
        const { type } = player.employee(hire.employeeId)
        player.employees = player.employees.filter((employee) => employee.id !== hire.employeeId)
        remove(player.hired, hire.employeeId)
        player.takeBackHire(hire.recruiterId)
        return type
    })
    turn.mustTrain = []
    return { turn, untrained }
}

export function spendAction(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState,
    turn: WorkTurn,
    employeeId: string
) {
    assert(player.isWorking(employeeId), 'That employee is not at work')
    assert(!state.isBusy(employeeId), 'That employee is busy with a campaign')
    assert(!turn.acted.includes(employeeId), 'That employee has done their work for the turn')
    turn.acted.push(employeeId)
}
