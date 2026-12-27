import type { Cost } from './costs.js'

export enum BuildingType {
    House = 'house',
    CartShop = 'cartShop',
    Storage = 'storage',
    Market = 'market',
    Explorer = 'explorer',
    Harbour = 'harbour',
    Brewery = 'brewery',
    Granary = 'granary',
    University = 'university',
    Fountain = 'fountain',
    Hospital = 'hospital',
    Stables = 'stables',
    Cathedral = 'cathedral',
    Dump = 'dump',
    ForcedLabour = 'forcedLabour',
    Theology = 'theology',
    Philosophy = 'philosophy',
    Biology = 'biology',
    Alchemy = 'alchemy'
}

export type BuildingDefinition = {
    name: string
    // Rows of squares, X where the building stands. Storage has none: its player chooses the size.
    shape?: readonly string[]
    cost: Cost
    takesMan: boolean
    faculty?: true
    supply?: number
}

// Shapes and costs from the player aid; the third edition's supply.
export const BUILDINGS: Record<BuildingType, BuildingDefinition> = {
    [BuildingType.House]: { name: 'House', shape: ['X'], cost: {}, takesMan: false },
    [BuildingType.CartShop]: {
        name: 'Cart shop',
        shape: ['.X', 'XX'],
        cost: { wood: 1 },
        takesMan: true,
        supply: 20
    },
    [BuildingType.Storage]: { name: 'Storage', cost: { wood: 1 }, takesMan: true, supply: 32 },
    [BuildingType.Market]: {
        name: 'Market',
        shape: ['XX', 'XX'],
        cost: { wood: 1 },
        takesMan: true
    },
    [BuildingType.Explorer]: {
        name: 'Explorer',
        shape: ['XXX'],
        cost: { wood: 1 },
        takesMan: true
    },
    [BuildingType.Harbour]: {
        name: 'Harbour',
        shape: ['X..X', 'XXXX'],
        cost: { wood: 1 },
        takesMan: true
    },
    [BuildingType.Brewery]: {
        name: 'Brewery',
        shape: ['XXXX', 'X...'],
        cost: { wood: 1 },
        takesMan: false
    },
    [BuildingType.Granary]: {
        name: 'Granary',
        shape: ['.X.', 'XXX'],
        cost: { wood: 1 },
        takesMan: false
    },
    [BuildingType.University]: {
        name: 'University',
        shape: ['XX', 'XX'],
        cost: { wood: 1 },
        takesMan: true
    },
    [BuildingType.Fountain]: {
        name: 'Fountain',
        shape: ['X'],
        cost: { luxury: 1 },
        takesMan: false,
        supply: 32
    },
    [BuildingType.Hospital]: {
        name: 'Hospital',
        shape: ['XXX', 'XXX'],
        cost: { luxury: 1 },
        takesMan: true
    },
    [BuildingType.Stables]: {
        name: 'Stables',
        shape: ['XX', 'XX'],
        cost: { luxury: 2, varied: true },
        takesMan: true
    },
    [BuildingType.Cathedral]: {
        name: 'Cathedral',
        shape: ['.X.', 'XXX', '.X.', '.X.'],
        cost: { stone: 1 },
        takesMan: false
    },
    [BuildingType.Dump]: {
        name: 'Dump',
        shape: ['XXX', 'XXX', 'XXX'],
        cost: { stone: 1 },
        takesMan: true
    },
    [BuildingType.ForcedLabour]: {
        name: 'Forced labour',
        shape: ['...X', 'XXXX', 'X...'],
        cost: { stone: 1 },
        takesMan: true
    },
    [BuildingType.Theology]: {
        name: 'Faculty of Theology',
        shape: ['XXX', 'XXX', 'XX.'],
        cost: { stone: 1 },
        takesMan: true,
        faculty: true
    },
    [BuildingType.Philosophy]: {
        name: 'Faculty of Philosophy',
        shape: ['.XX', 'XXX', 'XXX'],
        cost: { stone: 1 },
        takesMan: true,
        faculty: true
    },
    [BuildingType.Biology]: {
        name: 'Faculty of Biology',
        shape: ['XXX', 'XXX', '.XX'],
        cost: { stone: 2 },
        takesMan: true,
        faculty: true
    },
    [BuildingType.Alchemy]: {
        name: 'Faculty of Alchemy',
        shape: ['XX.', 'XXX', 'XXX'],
        cost: { stone: 2 },
        takesMan: true,
        faculty: true
    }
}

export const BUILDING_TYPES = Object.values(BuildingType)

export const LIMITED_BUILDINGS = [
    BuildingType.CartShop,
    BuildingType.Storage,
    BuildingType.Fountain
] as const

export function isLimitedBuilding(type: BuildingType): boolean {
    return BUILDINGS[type].supply !== undefined
}

export function mayBuildAgain(type: BuildingType): boolean {
    return type === BuildingType.House || isLimitedBuilding(type)
}
