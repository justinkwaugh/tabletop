import {
    EmployeeType,
    employeeDefinition,
    type EmployeeDefinition
} from '../components/employees.js'
import { routeBuyer } from './supplies.js'
import type { HydratedFoodChainGameState } from './gameState.js'
import { actionsLeft } from './shifts.js'
import type { Employee, HydratedFoodChainPlayerState } from './playerState.js'

export function unspent(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState,
    does: (definition: EmployeeDefinition) => boolean
): Employee[] {
    return player
        .workers()
        .filter(
            (employee) =>
                actionsLeft(state, player, employee) > 0 && does(employeeDefinition(employee.type))
        )
}

export const isMarketeerCard = (definition: EmployeeDefinition) =>
    definition.marketing !== undefined

export const isSupplierCard = (definition: EmployeeDefinition) =>
    definition.produces !== undefined ||
    (definition.buys !== undefined && !routeBuyer(definition.buys))

export const isRouteBuyerCard = (definition: EmployeeDefinition) =>
    routeBuyer(definition.buys) !== undefined

export const isDeveloperCard = (definition: EmployeeDefinition) =>
    definition.type === EmployeeType.NewBusinessDeveloper

export const isLobbyistCard = (definition: EmployeeDefinition) => definition.lobbying !== undefined

export const isRestaurantCard = (definition: EmployeeDefinition) =>
    definition.restaurants !== undefined

export const mayMoveRestaurants = (definition: EmployeeDefinition) =>
    definition.restaurants?.mayMove === true
