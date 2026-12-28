import {
    BUILDINGS,
    BUILDING_TYPES,
    BuildingType,
    SCHOOL_TERRAIN,
    SchoolSite,
    Site
} from '../components/buildings.js'
import { Good, goodsOf, type Goods } from '../components/goods.js'
import { MIXTURES, Mixture, SHAFT_COST } from '../components/mines.js'
import { Module } from '../components/modules.js'
import { Subject } from '../components/research.js'
import { Terrain } from '../components/terrain.js'
import { buildersAt, joinedBanks, reachablePlaces, type Muster } from './access.js'
import type { Building, HydratedRoadsAndBoatsGameState } from './gameState.js'
import { edgeTiles, tileOf, type BridgeSite, type Land, type Lane, type PlaceId } from './land.js'
import {
    asIngredients,
    meetsIngredients,
    paidGoods,
    paymentProblem,
    sourcesAt,
    suggestPayment,
    type Payment
} from './payment.js'
import {
    SIDES,
    acrossSide,
    edgeId,
    edgeSides,
    oppositeSide,
    type EdgeId,
    type TileId
} from './tiles.js'
import type { Transporter } from './transporter.js'

type State = HydratedRoadsAndBoatsGameState

export const ROAD_COST: Goods = goodsOf({ [Good.Stone]: 1 })
export const BRIDGE_COST: Goods = goodsOf({ [Good.Stone]: 1 })
export const POWER_LINE_COST: Goods = goodsOf({ [Good.Iron]: 1 })
export const STRENGTHEN_COST: Goods = goodsOf({ [Good.Stone]: 1 })
export const BOMBING_COST: Goods = goodsOf({ [Good.Bomb]: 1 })

export const EXTRA_FROM_SEA = 2

// Until the first irrigation brick only roads and walls (rulebook and FAQ, Building in the desert).
const NOT_YET_IN_DESERT = 'Nothing can be built in a desert yet'

export function buildingRoom(land: Land, tile: TileId): number {
    return land.tile(tile).terrain === Terrain.City ? 2 : 1
}

export function siteProblem(
    state: State,
    land: Land,
    tile: TileId,
    site: Site
): string | undefined {
    const terrain = land.terrain(tile)
    if (site === Site.Sea) return terrain === Terrain.Sea ? undefined : 'It is built at sea'
    // Oil lies where the sea always was, whether it dries up or other land sinks (splotter.nl, Aral
    // and Atlantis).
    if (site === Site.Seabed) {
        return land.tile(tile).terrain === Terrain.Sea ? undefined : 'There is no oil here'
    }
    if (terrain === Terrain.Sea) return 'It is built on land'
    if (site === Site.School) return schoolProblem(state, land, tile)
    if (terrain === Terrain.Desert) return NOT_YET_IN_DESERT
    if (site === Site.Shore) return land.isShore(tile) ? undefined : 'It needs a shore'
    if (site === Site.Land) return undefined
    const needed: Partial<Record<Site, Terrain>> = {
        [Site.Woods]: Terrain.Woods,
        [Site.Rock]: Terrain.Rock,
        [Site.Mountain]: Terrain.Mountain
    }
    return terrain === needed[site] ? undefined : `It needs a ${site} tile`
}

// There is one business school for each kind of land, and one for the shore (&Cetera, Management).
export function openSchoolSites(state: State, land: Land, tile: TileId): SchoolSite[] {
    const { terrain } = land.tile(tile)
    if (terrain === Terrain.Sea || land.terrain(tile) === Terrain.Sea) return []
    // A desert that is watered keeps its color (designer, forum thread 2560003).
    const ofLand = SCHOOL_TERRAIN[terrain] ?? []
    const onShore = land.isShore(tile) && land.terrain(tile) !== Terrain.Desert
    const sites = [ofLand, onShore ? SchoolSite.Shore : []].flat()
    const taken = state.buildings.flatMap(({ school }) => school ?? [])
    return sites.filter((site) => !taken.includes(site))
}

function schoolProblem(state: State, land: Land, tile: TileId): string | undefined {
    return openSchoolSites(state, land, tile).length > 0
        ? undefined
        : 'That kind of land has its business school'
}

export function buildingProblem(
    state: State,
    playerId: string,
    type: BuildingType,
    place: PlaceId,
    land: Land = state.land()
): string | undefined {
    const { site, research, module } = BUILDINGS[type]
    const tile = tileOf(place)
    if (module !== undefined && !state.plays(module)) return 'That module is not in play'
    if (land.isRiver(place)) return 'Nothing is built in a river'
    if (research !== undefined && !state.getPlayerState(playerId).knows(research)) {
        return 'That must be researched first'
    }
    if (state.buildingsOn(tile).length >= buildingRoom(land, tile)) return 'The tile is built on'
    return siteProblem(state, land, tile, site) ?? presenceProblem(state, playerId, place, land)
}

function presenceProblem(
    state: State,
    playerId: string,
    place: PlaceId,
    land: Land
): string | undefined {
    return buildersAt(state, playerId, place, land).length > 0
        ? undefined
        : 'You have no transporter there'
}

export function costProblem(
    state: State,
    playerId: string,
    place: PlaceId,
    cost: Goods,
    payment: Payment,
    land: Land = state.land(),
    muster: Muster = buildersAt
): string | undefined {
    return (
        paymentProblem(state, playerId, place, payment, land, muster) ??
        (meetsIngredients(paidGoods(payment), asIngredients(cost))
            ? undefined
            : 'That is not the price')
    )
}

export function suggestCost(
    state: State,
    playerId: string,
    place: PlaceId,
    cost: Goods,
    land: Land = state.land()
): Payment | undefined {
    return suggestPayment(sourcesAt(state, playerId, place, land, buildersAt), asIngredients(cost))
}

export function mixtureProblem(state: State, playerId: string, mixture: Mixture) {
    const { research } = MIXTURES[mixture]
    return research === undefined || state.getPlayerState(playerId).knows(research)
        ? undefined
        : 'That must be researched first'
}

export function knownMixtures(state: State, playerId: string): Mixture[] {
    return Object.values(Mixture).filter(
        (mixture) => mixtureProblem(state, playerId, mixture) === undefined
    )
}

export function shaftProblem(
    state: State,
    playerId: string,
    building: Building,
    land: Land = state.land()
): string | undefined {
    if (building.type !== BuildingType.Mine) return 'Shafts are dug in a mine'
    if (!state.getPlayerState(playerId).knows(Subject.NewShafts)) {
        return 'That must be researched first'
    }
    return presenceProblem(state, playerId, building.place, land)
}

function lineProblem(state: State, playerId: string, lane: Lane, land: Land, wet: boolean) {
    if (!wet && [lane.from, lane.to].some((place) => land.terrain(tileOf(place)) === Terrain.Sea)) {
        return 'Roads run over land'
    }
    if (!lane.bridges.every((bridge) => state.bridges.includes(bridge))) {
        return 'It needs a bridge over the moat'
    }
    const ends = [lane.from, lane.to]
    return ends.some((place) => buildersAt(state, playerId, place, land).length > 0)
        ? undefined
        : 'You have no transporter there'
}

export function roadProblem(
    state: State,
    playerId: string,
    lane: Lane,
    land: Land = state.land()
): string | undefined {
    if (state.roads.includes(lane.id)) return 'There is a road'
    return lineProblem(state, playerId, lane, land, false)
}

export function powerLineProblem(
    state: State,
    playerId: string,
    lane: Lane,
    land: Land = state.land()
): string | undefined {
    if (state.powerLines.includes(lane.id)) return 'There is a power line'
    if ([lane.from, lane.to].some((place) => land.terrain(tileOf(place)) === Terrain.Desert)) {
        return NOT_YET_IN_DESERT
    }
    return lineProblem(state, playerId, lane, land, true)
}

export function bridgeFootings(land: Land, { tile, banks, side }: BridgeSite): PlaceId[] {
    if (side === undefined) return [...banks]
    return [...banks, ...land.banksAlong(acrossSide(tile, side), oppositeSide(side))]
}

export function bridgeProblem(
    state: State,
    playerId: string,
    site: BridgeSite,
    from: PlaceId,
    land: Land = state.land()
): string | undefined {
    if (state.bridges.includes(site.id)) return 'There is a bridge'
    if (site.side !== undefined) {
        const terrain = land.terrain(acrossSide(site.tile, site.side))
        if (terrain === Terrain.Sea) return 'No bridge leads out to sea'
    }
    if (
        site.side === undefined &&
        joinedBanks(state, site.banks[0], land).includes(site.banks[1])
    ) {
        return 'Those banks are joined already'
    }
    if (land.terrain(site.tile) === Terrain.Desert) return NOT_YET_IN_DESERT
    if (!bridgeFootings(land, site).includes(from)) return 'A bridge is built from its banks'
    return presenceProblem(state, playerId, from, land)
}

export type WallWork = { readonly cost: number; readonly fromSea: boolean }

function wallSide(
    state: State,
    playerId: string,
    edge: EdgeId,
    from: PlaceId,
    land: Land
): { problem: string } | { fromSea: boolean } {
    const ends = edgeSides(edge)
    if (!ends.every(({ tile }) => land.has(tile))) return { problem: 'That is off the map' }
    const wet = ends.map(({ tile }) => {
        const terrain = land.terrain(tile)
        return terrain === Terrain.Sea || terrain === Terrain.Polder
    })
    if (wet.every(Boolean)) return { problem: 'No wall stands between those tiles' }
    const terrains = ends.map(({ tile }) => land.terrain(tile))
    if (terrains.includes(Terrain.City) && terrains.includes(Terrain.Sea)) {
        return { problem: 'No wall stands between those tiles' }
    }
    const index = ends.findIndex(({ tile }) => tile === tileOf(from))
    if (index < 0) return { problem: 'A wall is built from beside it' }
    const { tile, side } = ends[index]
    const crew = buildersAt(state, playerId, from, land)
    if (crew.length === 0) return { problem: 'You have no transporter there' }
    // A boat in the moat does as well as a bridge (designer, forum thread 1374966).
    const crossed =
        state.bridges.includes(`${tile}/m${side}`) || crew.some(({ place }) => land.isRiver(place))
    if (land.tile(tile).terrain === Terrain.City && !crossed) {
        return { problem: 'It needs a bridge over the moat' }
    }
    if (!wet[index]) {
        const banks = reachablePlaces(state, from, land)
        if (!land.banksAlong(tile, side).some((bank) => banks.includes(bank))) {
            return { problem: 'That side is across the river' }
        }
    }
    return { fromSea: wet[index] }
}

export function wallWork(
    state: State,
    playerId: string,
    edge: EdgeId,
    from: PlaceId,
    land: Land = state.land()
): WallWork | { problem: string } {
    const side = wallSide(state, playerId, edge, from, land)
    if ('problem' in side) return side
    const wall = state.wall(edge)
    if (wall?.ownerId !== undefined && wall.ownerId !== playerId) {
        return { problem: 'That wall is not yours' }
    }
    const strength = (wall?.strength ?? 0) + 1
    return wallUpTo(strength, side.fromSea)
}

export function demolitionWork(
    state: State,
    playerId: string,
    edge: EdgeId,
    from: PlaceId,
    land: Land = state.land()
): WallWork | { problem: string } {
    const side = wallSide(state, playerId, edge, from, land)
    if ('problem' in side) return side
    const wall = state.wall(edge)
    if (wall?.ownerId === undefined) return { problem: 'There is no wall to break down' }
    return wallToBreak(wall.strength, side.fromSea)
}

export function wallUpTo(strength: number, fromSea: boolean): WallWork {
    return { cost: strength + (fromSea ? EXTRA_FROM_SEA : 0), fromSea }
}

export function wallToBreak(strength: number, fromSea: boolean): WallWork {
    return wallUpTo(strength + 1, fromSea)
}

export function wallCost(work: WallWork): Goods {
    return goodsOf({ [Good.Stone]: work.cost })
}

export function demolitionCost(work: WallWork): Goods {
    return goodsOf({ [Good.Boards]: work.cost })
}

export function strengthenProblem(
    state: State,
    playerId: string,
    building: Building,
    land: Land = state.land()
): string | undefined {
    if (building.strengthened) return 'It is bomb-proof already'
    return presenceProblem(state, playerId, building.place, land)
}

export function bombProblem(
    state: State,
    playerId: string,
    building: Building,
    land: Land = state.land()
): string | undefined {
    if (building.strengthened) return 'It is bomb-proof'
    return presenceProblem(state, playerId, building.place, land)
}

export enum WorkKind {
    Building = 'building',
    Shaft = 'shaft',
    Road = 'road',
    PowerLine = 'powerLine',
    Bridge = 'bridge',
    Wall = 'wall',
    Demolition = 'demolition',
    Strengthening = 'strengthening',
    Bombing = 'bombing'
}

export type Work = { readonly place: PlaceId; readonly cost: Goods; readonly payment: Payment } & (
    | {
          readonly kind: WorkKind.Building
          readonly building: BuildingType
          readonly school?: SchoolSite
      }
    | {
          readonly kind: WorkKind.Shaft | WorkKind.Strengthening | WorkKind.Bombing
          readonly buildingId: string
      }
    | { readonly kind: WorkKind.Road | WorkKind.PowerLine; readonly lane: Lane }
    | { readonly kind: WorkKind.Bridge; readonly site: BridgeSite }
    | { readonly kind: WorkKind.Wall | WorkKind.Demolition; readonly edge: EdgeId }
)

export function bridgeTiles({ tile, side }: BridgeSite): TileId[] {
    return side === undefined ? [tile] : [tile, acrossSide(tile, side)]
}

export function tilesOfWork(work: Work): TileId[] {
    switch (work.kind) {
        case WorkKind.Road:
        case WorkKind.PowerLine:
            return edgeTiles(work.lane.edge)
        case WorkKind.Wall:
        case WorkKind.Demolition:
            return edgeTiles(work.edge)
        case WorkKind.Bridge:
            return bridgeTiles(work.site)
        default:
            return [tileOf(work.place)]
    }
}

export function worksFrom(
    state: State,
    transporter: Transporter,
    land: Land = state.land()
): Work[] {
    if (transporter.aboard !== undefined) return []
    const { playerId } = transporter
    const tile = tileOf(transporter.place)
    const places = reachablePlaces(state, transporter.place, land).filter(
        (place) => !land.isRiver(place)
    )
    const works: Work[] = []
    const tryWork = (
        place: PlaceId,
        cost: Goods,
        problem: string | undefined,
        make: (paid: { place: PlaceId; cost: Goods; payment: Payment }) => Work
    ) => {
        if (problem !== undefined) return
        const payment = suggestCost(state, playerId, place, cost, land)
        if (payment) works.push(make({ place, cost, payment }))
    }
    for (const place of places) {
        for (const building of BUILDING_TYPES) {
            tryWork(
                place,
                BUILDINGS[building].cost,
                buildingProblem(state, playerId, building, place, land),
                (paid) => ({ ...paid, kind: WorkKind.Building, building })
            )
        }
        for (const lane of land.lanes(tile).filter(({ from }) => from === place)) {
            tryWork(place, ROAD_COST, roadProblem(state, playerId, lane, land), (paid) => ({
                ...paid,
                kind: WorkKind.Road,
                lane
            }))
            if (!state.plays(Module.Electricity)) continue
            tryWork(
                place,
                POWER_LINE_COST,
                powerLineProblem(state, playerId, lane, land),
                (paid) => ({ ...paid, kind: WorkKind.PowerLine, lane })
            )
        }
        for (const site of bridgeSitesFrom(land, place)) {
            tryWork(
                place,
                BRIDGE_COST,
                bridgeProblem(state, playerId, site, place, land),
                (paid) => ({ ...paid, kind: WorkKind.Bridge, site })
            )
        }
        for (const edge of edgesFrom(land, place)) {
            const wall = wallWork(state, playerId, edge, place, land)
            if (!('problem' in wall)) {
                tryWork(place, wallCost(wall), undefined, (paid) => ({
                    ...paid,
                    kind: WorkKind.Wall,
                    edge
                }))
            }
            const demolition = demolitionWork(state, playerId, edge, place, land)
            if (!('problem' in demolition)) {
                tryWork(place, demolitionCost(demolition), undefined, (paid) => ({
                    ...paid,
                    kind: WorkKind.Demolition,
                    edge
                }))
            }
        }
    }
    for (const building of state.buildingsOn(tile)) {
        const { id: buildingId, place } = building
        tryWork(place, SHAFT_COST, shaftProblem(state, playerId, building, land), (paid) => ({
            ...paid,
            kind: WorkKind.Shaft,
            buildingId
        }))
        if (!state.plays(Module.Bombs)) continue
        tryWork(
            place,
            STRENGTHEN_COST,
            strengthenProblem(state, playerId, building, land),
            (paid) => ({ ...paid, kind: WorkKind.Strengthening, buildingId })
        )
        tryWork(place, BOMBING_COST, bombProblem(state, playerId, building, land), (paid) => ({
            ...paid,
            kind: WorkKind.Bombing,
            buildingId
        }))
    }
    return works
}

function edgesFrom(land: Land, place: PlaceId): EdgeId[] {
    const tile = tileOf(place)
    return SIDES.filter((side) => land.neighbor(tile, side) !== undefined).map((side) =>
        edgeId(tile, side)
    )
}

export function bridgeSitesFrom(land: Land, place: PlaceId): BridgeSite[] {
    const tile = tileOf(place)
    const own = land.bridgeSites(tile)
    const moats = land
        .neighbors(tile)
        .filter((neighbor) => land.tile(neighbor).terrain === Terrain.City)
        .flatMap((city) => land.bridgeSites(city))
    return [...own, ...moats].filter((site) => bridgeFootings(land, site).includes(place))
}
