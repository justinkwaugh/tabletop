import { assertExists } from '@tabletop/common'
import type { Cost } from './costs.js'

const HOUSE_COSTS: readonly Cost[] = [
    {},
    {},
    {},
    {},
    { food: 1 },
    { food: 1 },
    { food: 2, varied: true },
    { food: 1, luxury: 1 },
    { food: 3, varied: true },
    { food: 1, luxury: 2, varied: true },
    { food: 2, luxury: 1, varied: true },
    { food: 4, varied: true },
    { food: 1, luxury: 3, varied: true },
    { food: 3, luxury: 1, varied: true },
    { food: 2, luxury: 2, varied: true },
    { food: 4, luxury: 1, varied: true },
    { food: 2, luxury: 3, varied: true },
    { food: 3, luxury: 2, varied: true },
    { food: 4, luxury: 2, varied: true },
    { food: 3, luxury: 3, varied: true }
]

export const HOUSE_COUNT = HOUSE_COSTS.length
export const HOUSE_NUMBERS: readonly number[] = HOUSE_COSTS.map((_cost, index) => index + 1)

export function houseCost(house: number): Cost {
    const cost = HOUSE_COSTS[house - 1]
    assertExists(cost, `There is no house ${house}`)
    return cost
}
