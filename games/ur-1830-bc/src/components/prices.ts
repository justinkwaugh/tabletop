import { Terrain, type LandType } from './map.js'

// The land price bar, lowest box first.
export const PRICE_TRACK = [
    5, 10, 18, 25, 32, 39, 46, 53, 60, 67, 71, 76, 82, 90, 100, 112, 126, 142, 160, 180, 200, 225,
    250, 275, 300, 325
]
export const TOP_BOX = PRICE_TRACK.length - 1

// The intervention zone: the shaded boxes, 46 and below. A sale from above the zone stops at
// its first box; a sale from inside it drops one box.
export const INTERVENTION_PRICE = 46
export const INTERVENTION_BOX = PRICE_TRACK.indexOf(INTERVENTION_PRICE)

// Each piece of land sold drops its type one box, with a maximum of three boxes per action.
export const MAX_DROP_PER_SALE = 3

// Colonization prices: each type's marker starts on its colonization price.
export const COLONIZATION_PRICE: Record<LandType, number> = {
    [Terrain.Hills]: 100,
    [Terrain.Forest]: 82,
    [Terrain.Savannah]: 71,
    [Terrain.Desert]: 60
}

export function priceAt(box: number): number {
    const price = PRICE_TRACK[box]
    if (price === undefined) throw Error(`No price box ${box}`)
    return price
}

// The box a price is printed in; every price on the bar is printed once.
export function boxOf(price: number): number {
    const box = PRICE_TRACK.indexOf(price)
    if (box < 0) throw Error(`No price box shows ${price}`)
    return box
}
