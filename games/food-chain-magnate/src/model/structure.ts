import { EmployeeType, employeeDefinition, isManager } from '../components/employees.js'
import { MilestoneId } from '../components/milestones.js'
import { AIRPLANE_ORDER_SLOTS, CEO_HIRES } from '../components/setup.js'
import type { HydratedFoodChainGameState } from './gameState.js'
import type { HydratedFoodChainPlayerState } from './playerState.js'

export type StructureFit = { managers: number; staff: number; slots: number; fits: boolean }

// Managers report to the CEO alone, and everyone else to the CEO or to a manager.
export function structureFit(types: readonly EmployeeType[], ceoSlots: number): StructureFit {
    const managers = types.filter(isManager)
    const staff = types.length - managers.length
    const managerSlots = managers.reduce(
        (total, type) => total + (employeeDefinition(type).slots ?? 0),
        0
    )
    const slots = ceoSlots + managerSlots
    return {
        managers: managers.length,
        staff,
        slots,
        fits: managers.length <= ceoSlots && types.length <= slots
    }
}

// While a structure is rearranged it can hold more than fits (a manager sent to the beach leaves
// the staff it had room for), and a manager may always come back under a CEO with room: it
// brings at least the slot it takes.
export function joinProblem(
    types: readonly EmployeeType[],
    joining: EmployeeType,
    ceoSlots: number
): string | undefined {
    const fit = structureFit(types, ceoSlots)
    if (isManager(joining)) {
        if (fit.managers >= ceoSlots) return 'The CEO has no slot for another manager'
        const after = structureFit([...types, joining], ceoSlots)
        return excess(after) > excess(fit) ? 'There is no open slot' : undefined
    }
    return types.length >= fit.slots ? 'There is no open slot' : undefined
}

export function excess(fit: StructureFit): number {
    return Math.max(0, fit.managers + fit.staff - fit.slots)
}

export function availableEmployees(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState
) {
    return player.employees.filter((employee) => !state.isBusy(employee.id))
}

// Each manager under the CEO gives more slots than the one it takes, so the managers with the
// most slots go there.
export function staffCapacity(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState
): number {
    const gains = availableEmployees(state, player)
        .filter((employee) => isManager(employee.type))
        .map((employee) => (employeeDefinition(employee.type).slots ?? 0) - 1)
        .filter((gain) => gain > 0)
        .sort((a, b) => b - a)
        .slice(0, state.ceoSlots)
    return gains.reduce((total, gain) => total + gain, state.ceoSlots)
}

export function startingStructure(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState
): string[] {
    const available = availableEmployees(state, player)
    const kept = available.filter((employee) => player.previousWorking.includes(employee.id))
    const fit = structureFit(
        kept.map((employee) => employee.type),
        state.ceoSlots
    )
    return fit.fits ? kept.map((employee) => employee.id) : []
}

export function openSlots(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState
): number {
    const types = player.workers().map((employee) => employee.type)
    const fit = structureFit(types, state.ceoSlots)
    const bonus = player.has(MilestoneId.FirstAirplane) ? AIRPLANE_ORDER_SLOTS : 0
    return fit.slots - types.length + bonus
}

// The most open slots choose first; among equals, the player ahead in the turn just played.
export function orderOfChoosing(state: HydratedFoodChainGameState): string[] {
    const previous = state.turnManager.turnOrder
    return [...previous].sort((a, b) => {
        const difference =
            openSlots(state, state.getPlayerState(b)) - openSlots(state, state.getPlayerState(a))
        return difference !== 0 ? difference : previous.indexOf(a) - previous.indexOf(b)
    })
}

export function recruiterHires(player: HydratedFoodChainPlayerState, recruiterId: string): number {
    return employeeDefinition(player.employee(recruiterId).type).hires ?? 0
}

export function hiringCapacity(player: HydratedFoodChainPlayerState): number {
    return player
        .workers()
        .reduce(
            (total, employee) => total + (employeeDefinition(employee.type).hires ?? 0),
            CEO_HIRES
        )
}

// A recruiting manager's and an HR director's hires lower the salaries when left unused.
export function discountsUnusedHires(type: EmployeeType): boolean {
    return (employeeDefinition(type).hires ?? 0) > 1
}

export function unusedManagerHires(
    player: HydratedFoodChainPlayerState,
    fired: readonly string[] = []
): number {
    return player
        .workers()
        .filter((employee) => !fired.includes(employee.id))
        .filter((employee) => discountsUnusedHires(employee.type))
        .reduce(
            (total, employee) =>
                total +
                (employeeDefinition(employee.type).hires ?? 0) -
                (player.recruits[employee.id] ?? 0),
            0
        )
}
