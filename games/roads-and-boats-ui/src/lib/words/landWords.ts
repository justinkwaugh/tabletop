import {
    BUILDINGS,
    BuildingType,
    Good,
    Phase,
    TRANSPORTER_NAMES,
    Terrain,
    isPlaceHolder,
    moduleWords,
    plain,
    tileOf,
    type Building,
    type HolderId,
    type HydratedRoadsAndBoatsGameState,
    type Irrigation,
    type Land,
    type PlaceId,
    type TileId,
    type Transporter,
    type TransporterKind
} from '@tabletop/roads-and-boats'
import { anatomyOf } from '$lib/map/anatomy.js'
import { tileCenter, type Point } from '$lib/map/geometry.js'
import { goodsWords, oreWords } from './goodWords.js'

export const TERRAIN_NAMES: Record<Terrain, string> = {
    [Terrain.Woods]: 'Woods',
    [Terrain.Pasture]: 'Pasture',
    [Terrain.Rock]: 'Rock',
    [Terrain.Mountain]: 'Mountains',
    [Terrain.Desert]: 'Desert',
    [Terrain.Sea]: 'Sea',
    [Terrain.Polder]: 'Polder',
    [Terrain.City]: 'City'
}

export const PHASE_NAMES: Record<Phase, string> = {
    [Phase.Production]: 'Production',
    [Phase.Movement]: 'Movement',
    [Phase.Building]: 'Building',
    [Phase.Wonder]: 'Wonder'
}

export const PHASE_VERBS: Record<Phase, string> = {
    [Phase.Production]: 'producing',
    [Phase.Movement]: 'moving',
    [Phase.Building]: 'building',
    [Phase.Wonder]: 'at the wonder'
}

export function mapWords({ scenario, modules }: HydratedRoadsAndBoatsGameState): string {
    const ground = scenario?.name ?? 'a new map'
    return modules.length > 0 ? `${ground}, with ${moduleWords(modules)}` : ground
}

export function buildingName(type: BuildingType): string {
    return BUILDINGS[type].name
}

export function aBuilding(type: BuildingType): string {
    return withArticle(BUILDINGS[type].name.toLowerCase())
}

export function aTransporter(kind: TransporterKind): string {
    return withArticle(TRANSPORTER_NAMES[kind])
}

export function transporterWords({ kind, cargo }: Transporter): string {
    const load = cargo.length > 0 ? ` with ${goodsWords(plain(cargo))}` : ''
    return `${TRANSPORTER_NAMES[kind]}${load}`
}

export function holderName(state: HydratedRoadsAndBoatsGameState, holder: HolderId): string {
    if (isPlaceHolder(holder)) return 'Ground'
    return `The ${transporterWords(state.transporter(holder))}`
}

function withArticle(name: string): string {
    return `${/^[aeiou]/.test(name) ? 'an' : 'a'} ${name}`
}

export function buildingNote({ type, ore, strengthened }: Building): string | undefined {
    if (type === BuildingType.Mine && ore) {
        return oreWords(
            [
                { good: Good.Gold, count: ore.gold },
                { good: Good.Iron, count: ore.iron }
            ].filter(({ count }) => count > 0)
        )
    }
    return strengthened ? 'Strengthened' : undefined
}

const COMPASS = [
    'East',
    'Southeast',
    'South',
    'Southwest',
    'West',
    'Northwest',
    'North',
    'Northeast'
]

function compass(from: Point, to: Point): string {
    const angle = (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI
    return COMPASS[Math.round((angle + 360) / 45) % 8]
}

export function bankName(land: Land, tile: TileId, place: PlaceId): string | undefined {
    const { center, grounds } = anatomyOf(land, tile)
    if (grounds.length < 2) return undefined
    const ground = grounds.find((candidate) => candidate.place === place)
    if (!ground) return undefined
    return `${compass(center, ground.node)} bank`
}

// A tile by what is seen on it, and by where it lies from another.
export function tileWords(
    state: HydratedRoadsAndBoatsGameState,
    land: Land,
    tile: TileId,
    from?: TileId
): string {
    const [building] = state.buildingsOn(tile)
    const terrain = TERRAIN_NAMES[land.terrain(tile)].toLowerCase()
    const what = building
        ? `the ${buildingName(building.type).toLowerCase()} on the ${terrain}`
        : `the ${terrain}`
    if (from === undefined || from === tile) return what
    return `${what} to the ${compass(tileCenter(from), tileCenter(tile)).toLowerCase()}`
}

export function placeWords(
    state: HydratedRoadsAndBoatsGameState,
    land: Land,
    place: PlaceId,
    from?: TileId
): string {
    const tile = tileOf(place)
    const bank = bankName(land, tile, place)?.toLowerCase()
    const where = tileWords(state, land, tile, from)
    return bank ? `the ${bank} of ${where}` : where
}

export function irrigationWords(land: Land, irrigation: Irrigation | undefined): string[] {
    const hadDesert = land.tiles.some(({ terrain }) => terrain === Terrain.Desert)
    return [
        ...(hadDesert ? ['The deserts were irrigated, and are pastures now'] : []),
        ...(irrigation?.into[Terrain.Pasture] === Terrain.Sea
            ? ['The old pastures sink into the sea']
            : []),
        ...(irrigation?.into[Terrain.Sea] === Terrain.Desert
            ? ['The seas dried up into deserts']
            : [])
    ]
}
