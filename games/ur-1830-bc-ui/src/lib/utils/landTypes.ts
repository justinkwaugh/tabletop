import { LAND_TYPES, type LandType, type Terrain } from '@tabletop/ur-1830-bc'

export const LAND_TYPE_NAME: Record<LandType, string> = {
    hills: 'Hills',
    forest: 'Forest',
    savannah: 'Savannah',
    desert: 'Desert'
}

// The order the market strip lists the land types in; the player cards follow it.
export const MARKET_ORDER: LandType[] = LAND_TYPES.toReversed()

// A land type's name where the record keeps it as any terrain.
export function landTypeName(terrain: Terrain): string {
    const type = LAND_TYPES.find((candidate) => candidate === terrain)
    if (!type) throw Error(`${terrain} is not a land type`)
    return LAND_TYPE_NAME[type]
}
