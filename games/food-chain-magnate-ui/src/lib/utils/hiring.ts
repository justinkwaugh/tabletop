import {
    EMPLOYEES,
    holdsLimited,
    nextCards,
    trainingsLeft,
    type EmployeeType,
    type HydratedFoodChainGameState,
    type HydratedFoodChainPlayerState,
    type WorkTurn
} from '@tabletop/food-chain-magnate'

export type HireOffer = {
    type: EmployeeType
    stock: number
    // Hired from an empty deck, to be trained the same day.
    borrowed: boolean
    limitReached: boolean
}

export function hireOffers(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState,
    turn: WorkTurn
): HireOffer[] {
    const spare = trainingsLeft(player, turn) > turn.mustTrain.length
    return EMPLOYEES.filter((employee) => employee.entry && state.inPlay(employee.type)).map(
        (employee) => {
            const stock = state.stockOf(employee.type)
            return {
                type: employee.type,
                stock,
                borrowed:
                    stock === 0 &&
                    spare &&
                    nextCards(employee.type, state.cardsInPlay()).length > 0,
                limitReached: holdsLimited(player, employee.type)
            }
        }
    )
}

export function mayHire(offer: HireOffer): boolean {
    return !offer.limitReached && (offer.stock > 0 || offer.borrowed)
}
