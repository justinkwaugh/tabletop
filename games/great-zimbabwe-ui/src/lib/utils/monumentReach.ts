import {
    CRAFTSMEN,
    cellsOf,
    usableInRitual,
    type CellId,
    type Craftsman,
    type HydratedZimbabweGameState,
    type Table
} from '@tabletop/great-zimbabwe'

export type CraftsmanInReach = { craftsmanId: string; hubs: number }

function hasPrimaryInReach(
    state: HydratedZimbabweGameState,
    table: Table,
    secondary: Craftsman
): boolean {
    const input = CRAFTSMEN[secondary.type].input
    if (input === undefined) return true
    return state.craftsmen.some(
        (primary) =>
            primary.type === input &&
            table.transport.hubRoute(cellsOf(secondary), cellsOf(primary), table.range) !==
                undefined
    )
}

// Whether a craftsman has resources to work with is left out: that changes by the round. The
// hubs are those between the square and the craftsman, not those a secondary's own supply takes.
export function craftsmenInReach(
    state: HydratedZimbabweGameState,
    table: Table,
    cell: CellId
): CraftsmanInReach[] {
    return state.craftsmen.flatMap((craftsman) => {
        if (!usableInRitual(state, craftsman.type)) return []
        if (!hasPrimaryInReach(state, table, craftsman)) return []
        const route = table.transport.hubRoute([cell], cellsOf(craftsman), table.range)
        return route ? [{ craftsmanId: craftsman.id, hubs: route.hubs.length }] : []
    })
}
