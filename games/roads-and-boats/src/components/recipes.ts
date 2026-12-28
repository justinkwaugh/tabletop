import { BUILDINGS, BUILDING_TYPES, BuildingType } from './buildings.js'
import { Good, WOOD } from './goods.js'
import type { Module } from './modules.js'
import { TransporterKind } from './transporters.js'

export type Ingredient = { readonly goods: readonly Good[]; readonly count: number }

export type GoodsRecipe = {
    readonly inputs: readonly Ingredient[]
    readonly output: { readonly good: Good; readonly count: number }
}

export type TransporterRecipe = {
    readonly inputs: readonly Ingredient[]
    readonly makes: TransporterKind
    readonly fromDonkey?: true
}

function one(good: Good, count = 1): Ingredient {
    return { goods: [good], count }
}

function makes(good: Good, count: number, ...inputs: Ingredient[]): GoodsRecipe {
    return { inputs, output: { good, count } }
}

export const GOODS_RECIPES: Partial<Record<BuildingType, readonly GoodsRecipe[]>> = {
    [BuildingType.Sawmill]: [makes(Good.Boards, 2, one(Good.Trunks))],
    [BuildingType.CoalBurner]: [makes(Good.Fuel, 1, { goods: WOOD, count: 2 })],
    [BuildingType.Papermill]: [makes(Good.Paper, 1, { goods: WOOD, count: 2 })],
    [BuildingType.StoneFactory]: [makes(Good.Stone, 2, one(Good.Clay))],
    [BuildingType.Mint]: [makes(Good.Coins, 1, one(Good.Fuel), one(Good.Gold, 2))],
    [BuildingType.StockExchange]: [makes(Good.Stock, 1, one(Good.Paper), one(Good.Coins, 2))],
    [BuildingType.BusinessSchool]: [makes(Good.Manager, 1, one(Good.Gold))],
    [BuildingType.PearlFishery]: [makes(Good.Pearl, 1, one(Good.Stone))],
    [BuildingType.BombFactory]: [makes(Good.Bomb, 1, one(Good.Iron), one(Good.Fuel))],
    [BuildingType.Atelier]: [
        makes(Good.Carving, 1, one(Good.Trunks, 3)),
        makes(Good.Ring, 1, one(Good.Pearl, 2)),
        makes(Good.Sketch, 1, one(Good.Paper), one(Good.Fuel)),
        makes(Good.Pottery, 1, one(Good.Clay, 4)),
        makes(Good.Statue, 1, one(Good.Marble, 2))
    ]
}

export const TRANSPORTER_RECIPES: Partial<Record<BuildingType, TransporterRecipe>> = {
    [BuildingType.WagonFactory]: {
        inputs: [one(Good.Boards, 2)],
        makes: TransporterKind.Wagon,
        fromDonkey: true
    },
    [BuildingType.TruckFactory]: {
        inputs: [one(Good.Fuel), one(Good.Iron)],
        makes: TransporterKind.Truck
    },
    [BuildingType.RaftFactory]: {
        inputs: [one(Good.Trunks, 2)],
        makes: TransporterKind.Raft
    },
    [BuildingType.RowboatFactory]: {
        inputs: [one(Good.Boards, 5)],
        makes: TransporterKind.Rowboat
    },
    [BuildingType.SteamerFactory]: {
        inputs: [one(Good.Fuel, 2), one(Good.Iron)],
        makes: TransporterKind.Steamer
    },
    [BuildingType.Airport]: {
        inputs: [one(Good.Boards, 2), one(Good.Goose)],
        makes: TransporterKind.Plane
    },
    [BuildingType.Atelier]: {
        inputs: [],
        makes: TransporterKind.Caravan,
        fromDonkey: true
    }
}

export function moduleOf(kind: TransporterKind): Module | undefined {
    const maker = BUILDING_TYPES.find((type) => TRANSPORTER_RECIPES[type]?.makes === kind)
    return maker && BUILDINGS[maker].module
}

const BATCHES: Partial<Record<BuildingType, number>> = {
    [BuildingType.Sawmill]: 3,
    [BuildingType.CoalBurner]: 6,
    [BuildingType.StoneFactory]: 3,
    [BuildingType.StockExchange]: 6
}

export function batchesPerTurn(type: BuildingType): number {
    return BATCHES[type] ?? 1
}

// The order in which two buildings of a city use what lies there (&Cetera, City).
export const UNATTENDED_ORDER: readonly BuildingType[] = [
    BuildingType.Sawmill,
    BuildingType.StoneFactory,
    BuildingType.Papermill,
    BuildingType.CoalBurner,
    BuildingType.Mint,
    BuildingType.StockExchange,
    BuildingType.RaftFactory,
    BuildingType.WagonFactory,
    BuildingType.RowboatFactory,
    BuildingType.TruckFactory,
    BuildingType.SteamerFactory,
    BuildingType.Airport,
    BuildingType.BusinessSchool,
    BuildingType.BombFactory,
    BuildingType.Atelier,
    BuildingType.PearlFishery
]

export const LAND_FACTORIES: readonly BuildingType[] = [
    BuildingType.WagonFactory,
    BuildingType.TruckFactory
]
export const WATER_FACTORIES: readonly BuildingType[] = [
    BuildingType.RaftFactory,
    BuildingType.RowboatFactory,
    BuildingType.SteamerFactory
]
export const TRANSPORTER_FACTORIES: readonly BuildingType[] = [
    ...LAND_FACTORIES,
    ...WATER_FACTORIES,
    BuildingType.Airport,
    BuildingType.Atelier
]
