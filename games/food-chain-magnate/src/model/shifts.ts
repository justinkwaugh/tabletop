import { employeeDefinition, isSalaried } from '../components/employees.js'
import type { HydratedFoodChainGameState } from './gameState.js'
import type { Employee, HydratedFoodChainPlayerState } from './playerState.js'

const NIGHT_SHIFTS = 2

export function worksNights(workers: readonly Employee[]): boolean {
    return workers.some((employee) => employeeDefinition(employee.type).nightShift)
}

// With a night shift manager among those at work, everyone who draws no salary works a second
// time (rulebook, Night shift managers). A card a milestone frees of its salary is still a
// salaried card (the designer on the forum, 2020).
export function shiftsAmong(workers: readonly Employee[], employee: Employee): number {
    return worksNights(workers) && !isSalaried(employee.type) ? NIGHT_SHIFTS : 1
}

export function shiftsOf(player: HydratedFoodChainPlayerState, employee: Employee): number {
    return shiftsAmong(player.workers(), employee)
}

// A marketeer whose campaign from an earlier turn still runs is off the job.
export function tiedUp(state: HydratedFoodChainGameState, employeeId: string): boolean {
    return state.campaigns.some(
        (campaign) => campaign.marketeerId === employeeId && campaign.round < state.round()
    )
}

// Times the card may still act this turn.
export function actionsLeft(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState,
    employee: Employee
): number {
    if (tiedUp(state, employee.id)) return 0
    const acted = (state.turn?.acted ?? []).filter((id) => id === employee.id).length
    return shiftsOf(player, employee) - acted
}

const NIGHT = '/night'

// A trainer at work, or the same trainer back for the night shift: that one counts as another
// trainer (the designer on the forum, 2020).
export type TrainerSeat = { id: string; employee: Employee; trainings: number }

export function trainerSeats(player: HydratedFoodChainPlayerState): TrainerSeat[] {
    return player.workers().flatMap((employee) => {
        const trainings = employeeDefinition(employee.type).trainings ?? 0
        if (trainings === 0) return []
        return Array.from({ length: shiftsOf(player, employee) }, (_, shift) => ({
            id: shift === 0 ? employee.id : `${employee.id}${NIGHT}`,
            employee,
            trainings
        }))
    })
}
