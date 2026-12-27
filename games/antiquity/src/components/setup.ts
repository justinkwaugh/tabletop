import { Good } from './goods.js'
import type { Cost } from './costs.js'

export const STARTING_WOOD = 6
export const FIRST_CITY_SIZE = 7
export const LATER_CITY_SIZE = 6
export const MAX_CITIES = 4
export const FISHERY_SUPPLY = 16

export const ZONE_STEPS = 2
export const STABLES_STEPS = 1

export const POLLUTION_PER_CITY = 3
export const DUMP_REDUCTION = 4
export const GRANARY_REDUCTION = 3
export const HOSPITAL_CLEARS = 5
export const MARKET_RATE = 2
export const FORCED_LABOUR_TAKES = 3

export const NICOLO_MEN = 20
export const CHRISTOFORI_EACH = 3
export const MARIA_CONDITIONS = 2

export const CITY_COST: Cost = { food: 1, wood: 1, stone: 1, luxury: 2, varied: true }
export const INN_COST: Cost = { food: 1 }

// One counter of each kind for every player.
export const EXPLORATION_GOODS: readonly Good[] = [Good.Olives, Good.Sheep, Good.Wine, Good.Grain]
