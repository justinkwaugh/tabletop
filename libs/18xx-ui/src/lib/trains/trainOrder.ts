import type { TrainDefinition, TrainDepot } from '@tabletop/18xx'

/** One supply certificate's faces, cheapest first, as the depot chart lists them. */
export function facesByPrice(depot: TrainDepot, definitionId: string): TrainDefinition[] {
    return depot
        .certificateDefinitions(definitionId)
        .map((id) => depot.trainDefinition(id))
        .toSorted((first, second) => first.price - second.price)
}

/**
 * The depot chart's train order. Trains no supply certificate holds, such as a title's assigned
 * private trains, come after it, cheapest first.
 */
export function depotChartOrder(depot: TrainDepot): string[] {
    const supplied = depot.definition.supply.flatMap(({ definitionId }) =>
        facesByPrice(depot, definitionId).map(({ id }) => id)
    )
    const unsupplied = depot.definition.trains
        .filter(({ id }) => !supplied.includes(id))
        .toSorted((first, second) => first.price - second.price)
        .map(({ id }) => id)
    return [...supplied, ...unsupplied]
}

/** Trains in the depot chart's order; trains of one kind keep their order. */
export function inDepotOrder<T extends { definitionId: string }>(
    depot: TrainDepot,
    trains: readonly T[]
): T[] {
    const order = depotChartOrder(depot)
    return trains.toSorted(
        (first, second) => order.indexOf(first.definitionId) - order.indexOf(second.definitionId)
    )
}
