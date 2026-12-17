import type { Point } from '@tabletop/common'
import { campaignTile } from '../components/campaigns.js'
import { employeeDefinition } from '../components/employees.js'
import {
    PARK_TILES,
    ROAD_TILES,
    laid,
    parkTile,
    roadTile,
    type ParkShape,
    type RoadShape
} from '../components/lobbying.js'
import {
    ORTHOGONAL,
    ROTATIONS,
    TILE_SIZE,
    cellKey,
    sameCell,
    type CellKey,
    type Rotation
} from '../components/map.js'
import { Board, parkCells, roadCells } from './board.js'
import type { HydratedFoodChainGameState, LaidPark, LaidRoad, PlacedTile } from './gameState.js'
import { playerRoads, restaurantEntrances } from './reach.js'
import { airplaneBerth } from './rural.js'

export function roadTilesLeft(state: HydratedFoodChainGameState, shape: RoadShape): number {
    return roadTile(shape).copies - state.roads.filter((road) => road.shape === shape).length
}

export function parkTilesLeft(state: HydratedFoodChainGameState, shape: ParkShape): number {
    return parkTile(shape).copies - state.parks.filter((park) => park.shape === shape).length
}

export function lobbyingRange(
    state: HydratedFoodChainGameState,
    playerId: string,
    employeeId: string
): number | undefined {
    return employeeDefinition(state.getPlayerState(playerId).employee(employeeId).type).lobbying
        ?.range
}

// Every site of a shape asks for the same reach, so it is worked out once for a board.
const reaches = new WeakMap<Board, Map<string, Set<CellKey>>>()

// The road squares a lobbyist reaches from the chain's restaurants and coffee shops.
function reachable(
    state: HydratedFoodChainGameState,
    board: Board,
    playerId: string,
    range: number
): Set<CellKey> {
    const known = reaches.get(board) ?? new Map<string, Set<CellKey>>()
    reaches.set(board, known)
    const key = `${playerId}/${range}`
    let reached = known.get(key)
    if (!reached) {
        const within = [...playerRoads(state, board, playerId, true)].filter(
            ([, distance]) => distance <= range
        )
        reached = new Set(within.map(([road]) => road))
        known.set(key, reached)
    }
    return reached
}

export type RoadPlan = Omit<LaidRoad, 'underConstruction'>

// The squares the arrows of a road under construction point at.
export function roadArrows(road: RoadPlan): Point[] {
    return roadTile(road.shape).arrows.map((square) => laid(square, road))
}

// A new road lies on empty squares, and one of its arrows points at a road the lobbyist reaches
// that is open to traffic, or at an entrance of one of the chain's restaurants (rulebook,
// Lobbyists; the designer on the forum, 2019 and 2020).
export function roadProblem(
    state: HydratedFoodChainGameState,
    board: Board,
    playerId: string,
    range: number,
    road: RoadPlan
): string | undefined {
    if (roadTilesLeft(state, road.shape) === 0) return 'No road tile of that shape is left'
    const cells = roadCells({ ...road, underConstruction: true })
    if (!cells.every((cell) => board.isFree(cell))) return 'A road must be laid on empty squares'
    const reached = reachable(state, board, playerId, range)
    const entrances = restaurantEntrances(state, board, playerId, true)
    const joins = roadArrows(road).some(
        (target) => reached.has(cellKey(target)) || entrances.some((door) => sameCell(door, target))
    )
    return joins
        ? undefined
        : 'A new road must point at a road within your lobbyist’s range, or at one of your entrances'
}

export type ParkPlan = LaidPark

// A park lies on empty squares beside a road the lobbyist reaches.
export function parkProblem(
    state: HydratedFoodChainGameState,
    board: Board,
    playerId: string,
    range: number,
    park: ParkPlan
): string | undefined {
    if (parkTilesLeft(state, park.shape) === 0) return 'No park tile of that shape is left'
    const cells = parkCells(park)
    if (!cells.every((cell) => board.isFree(cell))) return 'A park must be laid on empty squares'
    const reached = reachable(state, board, playerId, range)
    const beside = cells.some((cell) =>
        board.neighbors(cell).some((neighbor) => reached.has(cellKey(neighbor)))
    )
    return beside ? undefined : 'A park must lie beside a road within your lobbyist’s range'
}

const FLIPS: readonly boolean[] = [false, true]

function sameSquares(a: readonly Point[], b: readonly Point[]): boolean {
    return a.every((cell) => b.some((other) => sameCell(cell, other)))
}

// Every way to lay a road of the shape, each set of squares once.
export function roadSites(
    state: HydratedFoodChainGameState,
    board: Board,
    playerId: string,
    range: number,
    shape: RoadShape
): RoadPlan[] {
    const sites: RoadPlan[] = []
    for (const cell of board.cells()) {
        for (const rotation of ROTATIONS) {
            const plan = { shape, cell, rotation }
            if (roadProblem(state, board, playerId, range, plan)) continue
            const cells = roadCells({ ...plan, underConstruction: true })
            const known = sites.some((site) =>
                sameSquares(cells, roadCells({ ...site, underConstruction: true }))
            )
            if (!known) sites.push(plan)
        }
    }
    return sites
}

export function parkSites(
    state: HydratedFoodChainGameState,
    board: Board,
    playerId: string,
    range: number,
    shape: ParkShape
): ParkPlan[] {
    const sites: ParkPlan[] = []
    for (const cell of board.cells()) {
        for (const rotation of ROTATIONS) {
            for (const flipped of FLIPS) {
                const plan = { shape, cell, rotation, flipped }
                if (parkProblem(state, board, playerId, range, plan)) continue
                const cells = parkCells(plan)
                if (!sites.some((site) => sameSquares(cells, parkCells(site)))) sites.push(plan)
            }
        }
    }
    return sites
}

export function mayLobby(
    state: HydratedFoodChainGameState,
    board: Board,
    playerId: string,
    range: number
): boolean {
    return (
        ROAD_TILES.some(
            (tile) => roadSites(state, board, playerId, range, tile.shape).length > 0
        ) ||
        PARK_TILES.some((tile) => parkSites(state, board, playerId, range, tile.shape).length > 0)
    )
}

// Lays the road with its side under construction up, and a roadworks marker on every open road
// square an arrow points at.
export function layRoad(state: HydratedFoodChainGameState, board: Board, road: RoadPlan) {
    state.roads.push({ ...road, underConstruction: true })
    for (const target of roadArrows(road)) {
        const marked = state.roadworks.some((cell) => sameCell(cell, target))
        if (board.isRoad(target) && !marked) state.roadworks.push(target)
    }
}

export function openRoads(state: HydratedFoodChainGameState) {
    for (const road of state.roads) road.underConstruction = false
    state.roadworks = []
}

export type TileSlot = Pick<PlacedTile, 'column' | 'row'>

function slotCells(slot: TileSlot): Point[] {
    const cells: Point[] = []
    for (let y = 0; y < TILE_SIZE; y++) {
        for (let x = 0; x < TILE_SIZE; x++) {
            cells.push({ x: slot.column * TILE_SIZE + x, y: slot.row * TILE_SIZE + y })
        }
    }
    return cells
}

// The extra map tile fits the grid with a whole side against a tile of the map, and not where
// an airplane or a highway offramp lies (rulebook, Lobbyists).
export function mapTileProblem(
    state: HydratedFoodChainGameState,
    board: Board,
    tile: PlacedTile
): string | undefined {
    if (!state.spareTiles.includes(tile.tileId)) return 'That map tile is not available'
    const at = (slot: TileSlot) =>
        state.tiles.some((placed) => placed.column === slot.column && placed.row === slot.row)
    if (at(tile)) return 'There is already a map tile there'
    const joined = ORTHOGONAL.some((step) =>
        at({ column: tile.column + step.x, row: tile.row + step.y })
    )
    if (!joined) return 'The new tile must touch the map'
    const covered = new Set(slotCells(tile).map(cellKey))
    const beside = [
        ...state.offramps.flatMap((offramp) => offramp.cells),
        ...state.campaigns.flatMap((campaign) =>
            campaign.flight
                ? airplaneBerth(board, campaign.flight, campaignTile(campaign.tile).width)
                : []
        )
    ]
    return beside.some((cell) => covered.has(cellKey(cell)))
        ? 'An airplane or an offramp is already on that side'
        : undefined
}

export function mapTileSlots(state: HydratedFoodChainGameState, board: Board): TileSlot[] {
    const [tileId] = state.spareTiles
    if (tileId === undefined) return []
    const slots = new Map<string, TileSlot>()
    for (const placed of state.tiles) {
        for (const step of ORTHOGONAL) {
            const slot = { column: placed.column + step.x, row: placed.row + step.y }
            const rotation: Rotation = 0
            if (!mapTileProblem(state, board, { ...slot, tileId, rotation })) {
                slots.set(`${slot.column},${slot.row}`, slot)
            }
        }
    }
    return [...slots.values()]
}
