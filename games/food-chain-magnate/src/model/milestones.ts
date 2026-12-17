import * as Type from 'typebox'
import { EmployeeType } from '../components/employees.js'
import { MilestoneId, milestonesInPlay } from '../components/milestones.js'
import { TRAINEES_FOR_HIRING_MILESTONE } from '../components/setup.js'
import type { Rules } from '../definition/gameConfig.js'
import type { HydratedFoodChainGameState } from './gameState.js'
import type { HydratedFoodChainPlayerState } from './playerState.js'
import { giveEmployee, holdsLimited } from './staff.js'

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
    if (!mayReach(state, player, milestone, rules)) return false
    player.milestones.push(milestone)
    if (!state.milestonesReached.includes(milestone)) state.milestonesReached.push(milestone)
    grantAtOnce(state, player, milestone)
    return true
}

export function isInPlay(milestone: MilestoneId, rules: Rules): boolean {
    return (
        rules.milestones && milestonesInPlay(rules.modules).some((entry) => entry.id === milestone)
    )
}

export function mayReach(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState,
    milestone: MilestoneId,
    rules: Rules
): boolean {
    return isInPlay(milestone, rules) && !player.has(milestone) && state.milestoneOpen(milestone)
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
        case MilestoneId.FirstMarketingTraineeUsed:
            grantEmployee(state, player, EmployeeType.KitchenTrainee)
            grantEmployee(state, player, EmployeeType.ErrandBoy)
            break
        case MilestoneId.FirstTrainerUsed:
            grantEmployee(state, player, EmployeeType.Trainer)
            break
        case MilestoneId.FirstRecruitingGirlUsed:
            grantVicePresident(state, player)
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

// The executive vice president of the first recruiting girl used never draws a salary. When the
// stock has none the card comes from the box (rulebook, First recruiting girl used).
function grantVicePresident(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState
) {
    const type = EmployeeType.ExecutiveVicePresident
    if (holdsLimited(player, type)) return
    state.supply[type] = Math.max(1, state.stockOf(type))
    giveEmployee(state, player, type).unpaid = true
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
