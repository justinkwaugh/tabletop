import {
    ALL_SIDES,
    type Hex,
    isParty,
    neighborAt,
    type Side,
    tileDefinition,
    type TileId,
    type Town,
    turnSide
} from '@tabletop/cannes'

function doorsOf(tileId: TileId, turns: Side): Side[] {
    return (tileDefinition(tileId).invitations ?? [])
        .map((side) => turnSide(side, turns))
        .toSorted()
}

// The turns a tile fits in that differ in where its invitations point.
export function turnsToTry(town: Town, tileId: TileId, hex: Hex): Side[] {
    const seen = new Set<string>()
    return town.turnsAllowed(tileId, hex).filter((turns) => {
        const doors = doorsOf(tileId, turns).join()
        if (seen.has(doors)) return false
        seen.add(doors)
        return true
    })
}

export function bestTurn(town: Town, tileId: TileId, hex: Hex, turns: readonly Side[]): Side {
    const open = ALL_SIDES.filter((side) => {
        const neighbor = neighborAt(hex, side)
        const lot = town.lotAt(neighbor)
        return town.isBuilt(neighbor) && !(lot && isParty(lot.tile))
    })
    const reached = (turn: Side) =>
        doorsOf(tileId, turn).filter((side) => open.includes(side)).length
    return turns.reduce((best, turn) => (reached(turn) > reached(best) ? turn : best))
}
