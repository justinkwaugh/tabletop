import { LAND_TYPES, type LandType } from '@tabletop/ur-1830-bc'

export const LAND_TYPE_NAME: Record<LandType, string> = {
    hills: 'Hills',
    forest: 'Forest',
    savannah: 'Savannah',
    desert: 'Desert'
}

// The order the market strip lists the land types in; the player cards follow it.
export const MARKET_ORDER: LandType[] = LAND_TYPES.toReversed()
