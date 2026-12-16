import * as Type from 'typebox'
import { goodsTotal, noGoods } from '../components/goods.js'
import { MilestoneId } from '../components/milestones.js'
import type { Rules } from '../definition/gameConfig.js'
import { MachineState } from '../definition/states.js'
import { Phase, WorkStep, type HydratedFoodChainGameState, type WorkTurn } from './gameState.js'
import { closeReachedMilestones, reachMilestone } from './milestones.js'
import { owesSalaries } from './payday.js'
import { availableEmployees, orderOfChoosing } from './structure.js'

function startPhase(state: HydratedFoodChainGameState, phase: Phase) {
    if (state.phases.currentPhase) state.phases.endPhase(state.actionCount)
    state.phases.startPhase(phase, state.actionCount)
}

export function beginReserveChoice(state: HydratedFoodChainGameState, rules: Rules): MachineState {
    state.firstRestaurants = undefined
    if (!rules.reserve) return beginRound(state)
    state.activePlayerIds = state.players.map((player) => player.playerId)
    return MachineState.ChoosingReserve
}

// Players with nobody to choose from have nothing to settle.
export function beginRound(state: HydratedFoodChainGameState): MachineState {
    state.rounds.startRound(state.actionCount)
    startPhase(state, Phase.Restructuring)
    if (state.reserve) state.ceoSlots = state.reserve.ceoSlots
    for (const player of state.players) {
        player.previousWorking = player.working
        player.working = []
        player.structure = undefined
        player.recruits = {}
        player.hired = []
    }
    state.activePlayerIds = state.players
        .filter((player) => availableEmployees(state, player).length > 0)
        .map((player) => player.playerId)
    return MachineState.Restructuring
}

export function beginOrderOfBusiness(state: HydratedFoodChainGameState) {
    startPhase(state, Phase.OrderOfBusiness)
    const choosing = orderOfChoosing(state)
    state.order = { track: choosing.map(() => null) }
    state.turnManager.startTurn(choosing[0], state.actionCount)
    state.activePlayerIds = [choosing[0]]
}

export function newWorkTurn(): WorkTurn {
    return {
        step: WorkStep.Recruit,
        trainingsUsed: {},
        trainedBy: {},
        acted: [],
        mustTrain: []
    }
}

export function beginWorking(state: HydratedFoodChainGameState) {
    state.order = undefined
    startPhase(state, Phase.Working)
    const playerId = state.turnManager.restartTurnOrder(state.actionCount)
    state.turn = newWorkTurn()
    state.activePlayerIds = [playerId]
}

export function endWorkTurn(state: HydratedFoodChainGameState) {
    const { playerId } = state.turnManager.endTurn(state.actionCount)
    if (playerId === state.turnManager.turnOrder.at(-1)) {
        state.turn = undefined
        state.activePlayerIds = []
        startPhase(state, Phase.Dinnertime)
        return
    }
    state.activePlayerIds = [state.turnManager.startNextTurn(state.actionCount)]
    state.turn = newWorkTurn()
}

export function beginPayday(state: HydratedFoodChainGameState, rules: Rules) {
    startPhase(state, Phase.Payday)
    state.activePlayerIds = rules.salaries
        ? state.turnManager.turnOrder.filter((playerId) =>
              owesSalaries(state.getPlayerState(playerId))
          )
        : []
}

// A freezer may keep up to its size, so its owner chooses what stays even when it all fits.
export function beginCleanUp(state: HydratedFoodChainGameState) {
    startPhase(state, Phase.CleanUp)
    state.activePlayerIds = state.turnManager.turnOrder.filter((playerId) => {
        const player = state.getPlayerState(playerId)
        return player.has(MilestoneId.FirstToThrowAway) && goodsTotal(player.goods) > 0
    })
}

export type CleanUpReport = Type.Static<typeof CleanUpReport>
export const CleanUpReport = Type.Array(
    Type.Object({ playerId: Type.String(), thrownAway: Type.Integer() })
)

export function cleanUp(state: HydratedFoodChainGameState, rules: Rules): CleanUpReport {
    const report: CleanUpReport = []
    for (const player of state.players) {
        if (player.has(MilestoneId.FirstToThrowAway)) continue
        const thrownAway = goodsTotal(player.goods)
        if (thrownAway === 0) continue
        player.goods = noGoods()
        report.push({ playerId: player.playerId, thrownAway })
        reachMilestone(state, player, MilestoneId.FirstToThrowAway, rules)
    }
    for (const restaurant of state.restaurants) restaurant.open = true
    closeReachedMilestones(state)
    state.phases.endPhase(state.actionCount)
    state.rounds.endRound(state.actionCount)
    return report
}
