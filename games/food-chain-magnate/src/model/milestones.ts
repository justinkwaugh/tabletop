import * as Type from 'typebox'
import { EmployeeType } from '../components/employees.js'
import { MilestoneId } from '../components/milestones.js'
import { TRAINEES_FOR_HIRING_MILESTONE } from '../components/setup.js'
import type { Rules } from '../definition/gameConfig.js'
import type { HydratedFoodChainGameState } from './gameState.js'
import type { HydratedFoodChainPlayerState } from './playerState.js'
import { giveEmployee } from './staff.js'

export type MilestoneGain = Type.Static<typeof MilestoneGain>
export const MilestoneGain = Type.Object({
    playerId: Type.String(),
    milestone: Type.Enum(MilestoneId)
})

// A milestone goes to everyone who reaches it in the turn it is first reached.
export function reachMilestone(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState,
    milestone: MilestoneId,
    rules: Rules
): boolean {
    if (!rules.milestones || player.has(milestone) || !state.milestoneOpen(milestone)) return false
    player.milestones.push(milestone)
    if (!state.milestonesReached.includes(milestone)) state.milestonesReached.push(milestone)
    grantAtOnce(state, player, milestone)
    return true
}

function grantAtOnce(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState,
    milestone: MilestoneId
) {
    switch (milestone) {
        case MilestoneId.FirstToHireThree:
            for (let given = 0; given < TRAINEES_FOR_HIRING_MILESTONE; given++) {
                grantEmployee(state, player, EmployeeType.ManagementTrainee)
            }
            break
        case MilestoneId.FirstBurgerProduced:
            grantEmployee(state, player, EmployeeType.BurgerCook)
            break
        case MilestoneId.FirstPizzaProduced:
            grantEmployee(state, player, EmployeeType.PizzaCook)
            break
        case MilestoneId.FirstToHaveTwenty:
            showReserves(state, player)
            break
    }
}

// A milestone's card comes from the stock, so a chain goes without when the stock has run out.
function grantEmployee(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState,
    type: EmployeeType
) {
    if (state.stockOf(type) > 0) giveEmployee(state, player, type)
}

function showReserves(state: HydratedFoodChainGameState, player: HydratedFoodChainPlayerState) {
    if (state.reserve) return
    const cards = state.players.flatMap((other) =>
        other.reserve !== undefined ? [other.reserve] : []
    )
    if (cards.length > 0) player.reservesSeen = cards.sort((a, b) => a - b)
}

export function closeReachedMilestones(state: HydratedFoodChainGameState) {
    for (const milestone of state.milestonesReached) {
        if (state.milestoneOpen(milestone)) state.milestonesClosed.push(milestone)
    }
    state.milestonesReached = []
}
