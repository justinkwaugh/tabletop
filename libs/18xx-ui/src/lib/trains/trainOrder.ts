import type { TrainDepot } from '@tabletop/18xx'

/**
 * A company's trains in the depot chart's order: by supply, then by price within one certificate's
 * faces (a 3/5 before the 4 it shares a certificate with). A train it inherited or bought late
 * sits with its kind rather than where it joined the inventory; same-kind trains keep their order.
 */
export function inDepotOrder<T extends { definitionId: string }>(
    depot: TrainDepot,
    trains: readonly T[]
): T[] {
    const { supply, trains: definitions } = depot.definition
    const supplyIndex = (definitionId: string) => {
        const index = supply.findIndex(
            (entry) =>
                entry.definitionId === definitionId ||
                entry.variantDefinitionIds?.includes(definitionId)
        )
        return index < 0 ? supply.length : index
    }
    const rank = (definitionId: string) => [
        supplyIndex(definitionId),
        depot.trainDefinition(definitionId).price,
        definitions.findIndex((definition) => definition.id === definitionId)
    ]
    const compare = (first: T, second: T) => {
        const [these, those] = [rank(first.definitionId), rank(second.definitionId)]
        return these.map((value, index) => value - those[index]).find((delta) => delta) ?? 0
    }
    return [...trains].sort(compare)
}
