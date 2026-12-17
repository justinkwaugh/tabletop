import { assert } from '@tabletop/common'
import { EmployeeType, employeeDefinition } from '../components/employees.js'
import type { HydratedFoodChainGameState } from './gameState.js'
import type { Employee, HydratedFoodChainPlayerState } from './playerState.js'

export function newEmployee(state: HydratedFoodChainGameState, type: EmployeeType): Employee {
    state.employeesMade += 1
    return { id: `${type}#${state.employeesMade}`, type }
}

export function giveEmployee(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState,
    type: EmployeeType
): Employee {
    assert(state.stockOf(type) > 0, `No ${employeeDefinition(type).name} is left`)
    assert(!holdsLimited(player, type), `You may hold one ${employeeDefinition(type).name}`)
    state.supply[type] = state.stockOf(type) - 1
    const employee = newEmployee(state, type)
    player.employees.push(employee)
    return employee
}

export function holdsLimited(player: HydratedFoodChainPlayerState, type: EmployeeType): boolean {
    const definition = employeeDefinition(type)
    // A chain has one movie star, whatever the billing.
    const alike = (other: EmployeeType) =>
        other === type ||
        (definition.billing !== undefined && employeeDefinition(other).billing !== undefined)
    return definition.limited && player.employees.some((employee) => alike(employee.type))
}

export function returnEmployee(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState,
    employeeId: string
) {
    const employee = player.employee(employeeId)
    state.supply[employee.type] = state.stockOf(employee.type) + 1
    player.employees = player.employees.filter((candidate) => candidate.id !== employeeId)
    player.hired = player.hired.filter((id) => id !== employeeId)
    player.working = player.working.filter((id) => id !== employeeId)
}
