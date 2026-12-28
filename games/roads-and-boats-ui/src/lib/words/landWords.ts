import {
    BUILDINGS,
    BuildingType,
    Good,
    Phase,
    TRANSPORTER_NAMES,
    Terrain,
    isPlaceHolder,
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
    [Terrain.Rock]: 'Rocks',
    [Terrain.Mountain]: 'Mountains',
    [Terrain.Desert]: 'Desert',
    [Terrain.Sea]: 'Sea',
    [Terrain.Polder]: 'Polder',
    [Terrain.City]: 'City'
}

const ON_TERRAIN: Record<Terrain, string> = {
    [Terrain.Woods]: 'in the woods',
    [Terrain.Pasture]: 'on the pasture',
    [Terrain.Rock]: 'on the rocks',
    [Terrain.Mountain]: 'in the mountains',
    [Terrain.Desert]: 'in the desert',
    [Terrain.Sea]: 'at sea',
    [Terrain.Polder]: 'on the polder',
    [Terrain.City]: 'in the city'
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
    [Phase.Wonder]: 'building the wonder'
}

// A phase within a sentence.
export const PHASE_WORDS: Record<Phase, string> = {
    [Phase.Production]: 'production',
    [Phase.Movement]: 'movement',
    [Phase.Building]: 'building',
    [Phase.Wonder]: 'the wonder'
}

export function terrainWords(terrain: Terrain): string {
    return `the ${TERRAIN_NAMES[terrain].toLowerCase()}`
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

export function theBuilding(type: BuildingType): string {
    return `the ${BUILDINGS[type].name.toLowerCase()}`
}

// What a tile is called: by its buildings, or by its land.
export function groundName(
    state: HydratedRoadsAndBoatsGameState,
    land: Land,
    tile: TileId
): string {
    const [one, ...others] = state.buildingsOn(tile).map(({ type }) => buildingName(type))
    if (one === undefined) return TERRAIN_NAMES[land.terrain(tile)]
    return [one, ...others.map((name) => name.toLowerCase())].join(' and ')
}

export function transporterWords({ kind, cargo }: Transporter): string {
    const load = cargo.length > 0 ? ` with ${goodsWords(plain(cargo))}` : ''
    return `${TRANSPORTER_NAMES[kind]}${load}`
}

export function holderName(state: HydratedRoadsAndBoatsGameState, holder: HolderId): string {
    if (isPlaceHolder(holder)) return 'the ground'
    return `the ${transporterWords(state.transporter(holder))}`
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
    const terrain = land.terrain(tile)
    const what = building
        ? `${theBuilding(building.type)} ${ON_TERRAIN[terrain]}`
        : terrainWords(terrain)
    return `${what}${direction(tile, from)}`
}

function direction(tile: TileId, from: TileId | undefined): string {
    if (from === undefined || from === tile) return ''
    return ` to the ${compass(tileCenter(from), tileCenter(tile)).toLowerCase()}`
}

export function atTile(
    state: HydratedRoadsAndBoatsGameState,
    land: Land,
    tile: TileId,
    from?: TileId
): string {
    return state.buildingsOn(tile).length > 0
        ? `at ${tileWords(state, land, tile, from)}`
        : `${ON_TERRAIN[land.terrain(tile)]}${direction(tile, from)}`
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

export function atPlace(
    state: HydratedRoadsAndBoatsGameState,
    land: Land,
    place: PlaceId,
    from?: TileId
): string {
    const tile = tileOf(place)
    return bankName(land, tile, place)
        ? `on ${placeWords(state, land, place, from)}`
        : atTile(state, land, tile, from)
}

export function irrigationWords(land: Land, irrigation: Irrigation | undefined): string[] {
    const hadDesert = land.tiles.some(({ terrain }) => terrain === Terrain.Desert)
    return [
        ...(hadDesert ? ['The deserts were irrigated and became pastures'] : []),
        ...(irrigation?.into[Terrain.Pasture] === Terrain.Sea
            ? ['The old pastures began to sink into the sea']
            : []),
        ...(irrigation?.into[Terrain.Sea] === Terrain.Desert
            ? ['The sea dried up and became desert']
            : [])
    ]
}
