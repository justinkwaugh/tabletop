import * as Type from 'typebox'
import { employeeDefinition } from '../components/employees.js'
import { Good, Goods, goodsTotal, noGoods } from '../components/goods.js'
import { MilestoneId, milestonesInPlay, removedAfterRound } from '../components/milestones.js'
import { FREEZER_SIZE } from '../components/setup.js'
import type { Rules } from '../definition/gameConfig.js'
import { MachineState } from '../definition/states.js'
import { Phase, WorkStep, type HydratedFoodChainGameState, type WorkTurn } from './gameState.js'
import { openRoads } from './lobbying.js'
import { closeReachedMilestones, reachMilestone } from './milestones.js'
import type { HydratedFoodChainPlayerState } from './playerState.js'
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
        mustTrain: [],
        coffeeShopsDue: { ranged: 0, anywhere: 0 },
        twoGoodAirplane: false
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

export function hasFreezer(player: HydratedFoodChainPlayerState): boolean {
    return player.has(MilestoneId.FirstToThrowAway) || player.has(MilestoneId.FirstCokeSold)
}

// Coffee never keeps: it is poured away at every clean-up, which is no throwing away of food
// or drink.
export function keepable(goods: Goods): Goods {
    return { ...goods, [Good.Coffee]: 0 }
}

// Kimchi needs the freezer to itself.
export function freezerProblem(held: Goods, keep: Goods): string | undefined {
    if (keep[Good.Coffee] > 0) return 'Coffee cannot be kept'
    if (goodsTotal(keep) > FREEZER_SIZE) return `A freezer keeps at most ${FREEZER_SIZE} items`
    if (!Object.values(Good).every((good) => keep[good] <= held[good])) {
        return 'You cannot keep more than you have'
    }
    return keep[Good.Kimchi] > 0 && goodsTotal(keep) > keep[Good.Kimchi]
        ? 'A freezer with kimchi in it cannot keep anything else'
        : undefined
}

// A freezer may keep up to its size, so its owner chooses what stays even when it all fits.
export function beginCleanUp(state: HydratedFoodChainGameState) {
    startPhase(state, Phase.CleanUp)
    state.activePlayerIds = state.turnManager.turnOrder.filter((playerId) => {
        const player = state.getPlayerState(playerId)
        return hasFreezer(player) && goodsTotal(keepable(player.goods)) > 0
    })
}

export type CleanUpReport = Type.Static<typeof CleanUpReport>
export const CleanUpReport = Type.Object({
    thrownAway: Type.Array(
        Type.Object({
            playerId: Type.String(),
            thrownAway: Type.Integer(),
            // What went, for the history; missing on clean-ups recorded before it was kept.
            goods: Type.Optional(Goods)
        })
    ),
    // What the kimchi masters put up for the next turn.
    preserved: Type.Array(Type.Object({ playerId: Type.String(), goods: Goods })),
    // Milestones nobody reached in time, which leave the game.
    milestonesRemoved: Type.Array(Type.Enum(MilestoneId))
})

function preserve(state: HydratedFoodChainGameState): CleanUpReport['preserved'] {
    const preserved: CleanUpReport['preserved'] = []
    for (const player of state.players) {
        const made = noGoods()
        for (const employee of player.workers()) {
            const preserves = employeeDefinition(employee.type).preserves
            if (preserves) made[preserves.good] += preserves.amount
        }
        if (goodsTotal(made) === 0) continue
        for (const good of Object.values(Good)) player.goods[good] += made[good]
        preserved.push({ playerId: player.playerId, goods: made })
    }
    return preserved
}

function removeUnreachedMilestones(state: HydratedFoodChainGameState, rules: Rules): MilestoneId[] {
    if (!rules.milestones) return []
    const removed = milestonesInPlay(rules.modules)
        .map((entry) => entry.id)
        .filter(
            (milestone) =>
                removedAfterRound(milestone, rules.modules) === state.round() &&
                state.milestoneOpen(milestone) &&
                !state.milestonesReached.includes(milestone)
        )
    state.milestonesClosed.push(...removed)
    return removed
}

export function cleanUp(state: HydratedFoodChainGameState, rules: Rules): CleanUpReport {
    const thrownAway: CleanUpReport['thrownAway'] = []
    for (const player of state.players) {
        player.goods[Good.Coffee] = 0
        if (hasFreezer(player)) continue
        const count = goodsTotal(player.goods)
        if (count === 0) continue
        const goods = { ...player.goods }
        player.goods = noGoods()
        thrownAway.push({ playerId: player.playerId, thrownAway: count, goods })
        reachMilestone(state, player, MilestoneId.FirstToThrowAway, rules)
    }
    const preserved = preserve(state)
    for (const restaurant of state.restaurants) restaurant.open = true
    openRoads(state)
    const milestonesRemoved = removeUnreachedMilestones(state, rules)
    closeReachedMilestones(state)
    state.phases.endPhase(state.actionCount)
    state.rounds.endRound(state.actionCount)
    return { thrownAway, preserved, milestonesRemoved }
}
