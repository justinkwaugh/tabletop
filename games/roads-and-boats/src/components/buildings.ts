import { Good, goodsOf, type Goods } from './goods.js'
import { Module } from './modules.js'
import { Subject } from './research.js'
import { Terrain } from './terrain.js'

export enum BuildingType {
    Woodcutter = 'woodcutter',
    Quarry = 'quarry',
    ClayPit = 'clayPit',
    OilRig = 'oilRig',
    Mine = 'mine',
    Sawmill = 'sawmill',
    CoalBurner = 'coalBurner',
    Papermill = 'papermill',
    StoneFactory = 'stoneFactory',
    Mint = 'mint',
    StockExchange = 'stockExchange',
    WagonFactory = 'wagonFactory',
    TruckFactory = 'truckFactory',
    RaftFactory = 'raftFactory',
    RowboatFactory = 'rowboatFactory',
    SteamerFactory = 'steamerFactory',
    PowerPlant = 'powerPlant',
    BusinessSchool = 'businessSchool',
    Atelier = 'atelier',
    PearlFishery = 'pearlFishery',
    Airport = 'airport',
    BombFactory = 'bombFactory'
}

export const BUILDING_TYPES: readonly BuildingType[] = Object.values(BuildingType)

export enum Site {
    Land = 'land',
    Shore = 'shore',
    Woods = 'woods',
    Rock = 'rock',
    Mountain = 'mountain',
    Sea = 'sea',
    Seabed = 'seabed',
    School = 'school'
}

export type BuildingDefinition = {
    readonly name: string
    readonly cost: Goods
    readonly site: Site
    readonly research?: Subject
    readonly module?: Module
}

function wood(boards: number, stone = 0): Goods {
    return goodsOf({ [Good.Boards]: boards, [Good.Stone]: stone })
}

export const BUILDINGS: Record<BuildingType, BuildingDefinition> = {
    [BuildingType.Woodcutter]: { name: 'Woodcutter', cost: wood(1), site: Site.Woods },
    [BuildingType.Quarry]: { name: 'Quarry', cost: wood(2), site: Site.Rock },
    [BuildingType.ClayPit]: { name: 'Clay pit', cost: wood(3), site: Site.Shore },
    [BuildingType.OilRig]: {
        name: 'Oil rig',
        cost: wood(3, 1),
        site: Site.Seabed,
        research: Subject.OilRigs
    },
    [BuildingType.Mine]: { name: 'Mine', cost: wood(3, 1), site: Site.Mountain },
    [BuildingType.Sawmill]: { name: 'Sawmill', cost: wood(2, 1), site: Site.Land },
    [BuildingType.CoalBurner]: { name: 'Coal burner', cost: wood(3), site: Site.Land },
    [BuildingType.Papermill]: { name: 'Papermill', cost: wood(1, 1), site: Site.Land },
    [BuildingType.StoneFactory]: { name: 'Stone factory', cost: wood(2), site: Site.Land },
    [BuildingType.Mint]: { name: 'Mint', cost: wood(2, 1), site: Site.Land },
    [BuildingType.StockExchange]: { name: 'Stock exchange', cost: wood(0, 3), site: Site.Land },
    [BuildingType.WagonFactory]: { name: 'Wagon factory', cost: wood(2, 1), site: Site.Land },
    [BuildingType.TruckFactory]: {
        name: 'Truck factory',
        cost: wood(2, 2),
        site: Site.Land,
        research: Subject.Trucks
    },
    [BuildingType.RaftFactory]: { name: 'Raft factory', cost: wood(1, 1), site: Site.Shore },
    [BuildingType.RowboatFactory]: {
        name: 'Rowboat factory',
        cost: wood(2, 1),
        site: Site.Shore,
        research: Subject.Rowboats
    },
    [BuildingType.SteamerFactory]: {
        name: 'Steamer factory',
        cost: wood(2, 2),
        site: Site.Shore,
        research: Subject.Steamers
    },
    [BuildingType.PowerPlant]: {
        name: 'Power plant',
        cost: wood(0, 3),
        site: Site.Land,
        module: Module.Electricity
    },
    [BuildingType.BusinessSchool]: {
        name: 'Business school',
        cost: wood(2),
        site: Site.School,
        module: Module.Management
    },
    [BuildingType.Atelier]: {
        name: 'Atelier',
        cost: wood(2, 1),
        site: Site.Land,
        module: Module.Art
    },
    [BuildingType.PearlFishery]: {
        name: 'Pearl fishery',
        cost: wood(3),
        site: Site.Sea,
        module: Module.Art
    },
    [BuildingType.Airport]: {
        name: 'Airport',
        cost: wood(0, 2),
        site: Site.Land,
        module: Module.Planes
    },
    [BuildingType.BombFactory]: {
        name: 'Bomb factory',
        cost: wood(2, 1),
        site: Site.Land,
        module: Module.Bombs
    }
}

export const PRIMARY_PRODUCTS: Partial<Record<BuildingType, Good>> = {
    [BuildingType.Woodcutter]: Good.Trunks,
    [BuildingType.Quarry]: Good.Stone,
    [BuildingType.ClayPit]: Good.Clay,
    [BuildingType.OilRig]: Good.Fuel
}

const PRIMARY: readonly BuildingType[] = [
    BuildingType.Woodcutter,
    BuildingType.Quarry,
    BuildingType.ClayPit,
    BuildingType.OilRig,
    BuildingType.Mine
]

export function isPrimary(type: BuildingType): boolean {
    return PRIMARY.includes(type)
}

export enum SchoolSite {
    Woods = 'woods',
    Pasture = 'pasture',
    Rock = 'rock',
    Mountain = 'mountain',
    Desert = 'desert',
    Shore = 'shore'
}

export const SCHOOL_TERRAIN: Partial<Record<Terrain, SchoolSite>> = {
    [Terrain.Woods]: SchoolSite.Woods,
    [Terrain.Pasture]: SchoolSite.Pasture,
    [Terrain.City]: SchoolSite.Pasture,
    [Terrain.Rock]: SchoolSite.Rock,
    [Terrain.Mountain]: SchoolSite.Mountain,
    [Terrain.Desert]: SchoolSite.Desert
}
