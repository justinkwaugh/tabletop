/**
 * A run of the same train in a list, shown once with its count from three on; a train that ran
 * with rolling stock attached, such as a Pullman or 1880 Romania's tender, stands alone with it.
 */
export type TrainGroup = {
    definitionId: string
    count: number
    attachedDefinitionIds?: readonly string[]
}

/**
 * The trains of a list by kind, in the order each kind first appears, a train with rolling stock
 * attached in its own place. ``attachments`` holds each train's attached stock, by its place in
 * the list.
 */
export function trainGroups(
    definitionIds: readonly string[],
    attachments: readonly (readonly string[] | undefined)[] = []
): TrainGroup[] {
    const groups: TrainGroup[] = []
    definitionIds.forEach((definitionId, index) => {
        const attached = attachments[index]
        if (attached?.length) {
            groups.push({ definitionId, count: 1, attachedDefinitionIds: attached })
            return
        }
        const group = groups.find(
            (entry) => entry.definitionId === definitionId && !entry.attachedDefinitionIds
        )
        if (group) group.count++
        else groups.push({ definitionId, count: 1 })
    })
    return groups
}

/** How attached stock follows its train: its own name where that leads with a plus, as +1. */
export function attachedStockPrefix(name: string): string {
    return name.startsWith('+') ? '' : '+'
}
