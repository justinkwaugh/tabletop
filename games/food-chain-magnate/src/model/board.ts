import { assertExists, type Point } from '@tabletop/common'
import { campaignTile, CampaignKind, type CampaignTile } from '../components/campaigns.js'
import type { Good } from '../components/goods.js'
import { laid, parkTile, roadTile } from '../components/lobbying.js'
import {
    DRINK_OF_SQUARE,
    HOUSE_SIZE,
    ORTHOGONAL,
    Square,
    TILE_MIDDLE,
    TILE_SIZE,
    cellKey,
    mapTileDefinition,
    rectCells,
    rotatedSquare,
    squareOfChar,
    type CellKey
} from '../components/map.js'
import { GARDEN_DEMAND, HOUSE_DEMAND, RESTAURANT_SIZE } from '../components/setup.js'
import {
    Axis,
    Side,
    type Campaign,
    type Flight,
    type HydratedFoodChainGameState,
    type LaidPark,
    type LaidRoad,
    type Restaurant
} from './gameState.js'

export type HouseOnMap = {
    house: number
    // The squares of the building, the top left first.
    cells: Point[]
    gardenCells: Point[]
    // A house built during play comes with its garden.
    built: boolean
    apartment: boolean
}

export type DrinkSource = { cell: Point; good: Good }

export function gardenCells(houseCell: Point, side: Side): Point[] {
    switch (side) {
        case Side.North:
            return rectCells({ x: houseCell.x, y: houseCell.y - 1 }, HOUSE_SIZE, 1)
        case Side.South:
            return rectCells({ x: houseCell.x, y: houseCell.y + HOUSE_SIZE }, HOUSE_SIZE, 1)
        case Side.West:
            return rectCells({ x: houseCell.x - 1, y: houseCell.y }, 1, HOUSE_SIZE)
        case Side.East:
            return rectCells({ x: houseCell.x + HOUSE_SIZE, y: houseCell.y }, 1, HOUSE_SIZE)
    }
}

export function restaurantCells(cell: Point): Point[] {
    return rectCells(cell, RESTAURANT_SIZE, RESTAURANT_SIZE)
}

export function campaignFootprint(
    tile: CampaignTile,
    turned: boolean
): { width: number; height: number } {
    return turned
        ? { width: tile.height, height: tile.width }
        : { width: tile.width, height: tile.height }
}

export function campaignCells(campaign: Pick<Campaign, 'tile' | 'cell' | 'turned'>): Point[] {
    if (!campaign.cell) return []
    const { width, height } = campaignFootprint(
        campaignTile(campaign.tile),
        campaign.turned ?? false
    )
    return rectCells(campaign.cell, width, height)
}

type DriveStep = {
    cell: Point
    bordersCrossed: number
    squaresPassed: number
    before?: DriveStep
    entrance?: Point
}

export function roadCells(road: LaidRoad): Point[] {
    return roadTile(road.shape).cells.map((square) => laid(square, road))
}

export function parkCells(park: LaidPark): Point[] {
    return parkTile(park.shape).cells.map((square) => laid(square, park))
}

export type Drive = { distance: number; from: Point; road: Point[]; to: Point }

export class Board {
    // The squares the map spans, the far edges exclusive. A tile a lobbyist added may leave
    // corners of that span off the map.
    readonly left: number
    readonly top: number
    readonly right: number
    readonly bottom: number
    private readonly roadworks: Set<CellKey>
    private readonly squares = new Map<CellKey, Square>()
    private readonly occupied = new Set<CellKey>()
    private readonly printedHouses: HouseOnMap[] = []
    private readonly overpassTopRoadAxes = new Map<CellKey, Axis>()
    readonly drinkSources: DrinkSource[] = []

    // At dinnertime every roadworks marker driven past counts as another tile border; buyers and
    // marketeers are not held up (the designer on the forum, 2019).
    constructor(
        private readonly state: HydratedFoodChainGameState,
        atDinner = false
    ) {
        const columns = state.tiles.map((tile) => tile.column)
        const rows = state.tiles.map((tile) => tile.row)
        this.left = Math.min(...columns) * TILE_SIZE
        this.top = Math.min(...rows) * TILE_SIZE
        this.right = (Math.max(...columns) + 1) * TILE_SIZE
        this.bottom = (Math.max(...rows) + 1) * TILE_SIZE
        this.roadworks = new Set(atDinner ? state.roadworks.map(cellKey) : [])
        this.readTiles()
        for (const road of state.roads) {
            const square = road.underConstruction ? Square.Roadworks : Square.Road
            for (const cell of roadCells(road)) this.squares.set(cellKey(cell), square)
        }
        for (const restaurant of state.restaurants) this.occupy(restaurantCells(restaurant.cell))
        for (const house of this.houses()) this.occupy([...house.cells, ...house.gardenCells])
        for (const campaign of state.campaigns) this.occupy(campaignCells(campaign))
        for (const shop of state.coffeeShops) this.occupy([shop.cell])
        for (const park of state.parks) {
            for (const cell of parkCells(park)) this.squares.set(cellKey(cell), Square.Park)
        }
    }

    private readTiles() {
        for (const placed of this.state.tiles) {
            const tile = mapTileDefinition(placed.tileId)
            const onMap = (square: Point): Point => {
                const turned = rotatedSquare(square, placed.rotation)
                return {
                    x: placed.column * TILE_SIZE + turned.x,
                    y: placed.row * TILE_SIZE + turned.y
                }
            }
            if (tile.overpass) {
                this.overpassTopRoadAxes.set(
                    cellKey(onMap({ x: TILE_MIDDLE, y: TILE_MIDDLE })),
                    placed.rotation % 2 === 0 ? Axis.Row : Axis.Column
                )
            }
            tile.rows.forEach((row, y) => {
                ;[...row].forEach((written, x) => {
                    const cell = onMap({ x, y })
                    const square = squareOfChar(written)
                    this.squares.set(cellKey(cell), square)
                    const drink = DRINK_OF_SQUARE[square]
                    if (drink) this.drinkSources.push({ cell, good: drink })
                })
            })
            for (const printed of tile.houses) {
                const cells = printed.cells.map(onMap).sort(Board.readingOrder)
                const garden = this.state.gardenOf(printed.number)
                this.printedHouses.push({
                    house: printed.number,
                    cells,
                    gardenCells:
                        printed.gardenCells.length > 0
                            ? printed.gardenCells.map(onMap).sort(Board.readingOrder)
                            : garden
                              ? gardenCells(cells[0], garden.side)
                              : [],
                    built: false,
                    apartment: printed.apartment
                })
            }
        }
    }

    private occupy(cells: Point[]) {
        for (const cell of cells) this.occupied.add(cellKey(cell))
    }

    contains(cell: Point): boolean {
        return this.squares.has(cellKey(cell))
    }

    // Every square of the map, row by row.
    cells(): Point[] {
        const cells: Point[] = []
        for (let y = this.top; y < this.bottom; y++) {
            for (let x = this.left; x < this.right; x++) {
                if (this.contains({ x, y })) cells.push({ x, y })
            }
        }
        return cells
    }

    square(cell: Point): Square | undefined {
        return this.squares.get(cellKey(cell))
    }

    isRoad(cell: Point): boolean {
        return this.square(cell) === Square.Road
    }

    isFree(cell: Point): boolean {
        return this.square(cell) === Square.Empty && !this.occupied.has(cellKey(cell))
    }

    allFree(cells: Point[], ignoring: Point[] = []): boolean {
        const ignored = new Set(ignoring.map(cellKey))
        return cells.every(
            (cell) =>
                this.square(cell) === Square.Empty &&
                (!this.occupied.has(cellKey(cell)) || ignored.has(cellKey(cell)))
        )
    }

    tileOf(cell: Point): Point {
        return { x: Math.floor(cell.x / TILE_SIZE), y: Math.floor(cell.y / TILE_SIZE) }
    }

    // One when stepping between the squares leaves a tile, as range counts tile borders.
    crossing(from: Point, to: Point): number {
        const a = this.tileOf(from)
        const b = this.tileOf(to)
        const border = a.x === b.x && a.y === b.y ? 0 : 1
        return border + (this.roadworks.has(cellKey(to)) ? 1 : 0)
    }

    neighbors(cell: Point): Point[] {
        return ORTHOGONAL.map((step) => ({ x: cell.x + step.x, y: cell.y + step.y })).filter(
            (neighbor) => this.contains(neighbor)
        )
    }

    roadsBeside(cell: Point): Point[] {
        return this.neighbors(cell).filter((neighbor) => this.isRoad(neighbor))
    }

    houses(): HouseOnMap[] {
        const built = this.state.houses.map((house) => {
            const garden = this.state.gardenOf(house.house)
            assertExists(garden, `House ${house.house} was built with a garden`)
            return {
                house: house.house,
                cells: rectCells(house.cell, HOUSE_SIZE, HOUSE_SIZE),
                gardenCells: gardenCells(house.cell, garden.side),
                built: true,
                apartment: false
            }
        })
        return [...this.printedHouses, ...built].sort((a, b) => a.house - b.house)
    }

    house(number: number): HouseOnMap {
        const house = this.houses().find((candidate) => candidate.house === number)
        assertExists(house, `No house ${number} on the map`)
        return house
    }

    // An apartment building takes whatever is advertised to it.
    demandLimit(house: HouseOnMap): number {
        if (house.apartment) return Number.POSITIVE_INFINITY
        return house.gardenCells.length > 0 ? GARDEN_DEMAND : HOUSE_DEMAND
    }

    entrances(restaurant: Restaurant, driveIn: boolean): Point[] {
        return driveIn ? restaurantCells(restaurant.cell) : [restaurant.entrance]
    }

    // The direction of the road on top where the square is the middle of an overpass.
    overpass(cell: Point): Axis | undefined {
        return this.overpassTopRoadAxes.get(cellKey(cell))
    }

    // Any two road squares side by side join, on one tile or across a tile border (the designer on
    // the forum, 2022). The two roads of an overpass never meet: the road underneath leads straight
    // on to the square beyond the middle.
    roadLinks(cell: Point): Point[] {
        const over = this.overpassTopRoadAxes.get(cellKey(cell))
        const links: Point[] = []
        for (const step of ORTHOGONAL) {
            const axis = step.x !== 0 ? Axis.Row : Axis.Column
            if (over !== undefined && axis !== over) continue
            let next = { x: cell.x + step.x, y: cell.y + step.y }
            const crossed = this.overpassTopRoadAxes.get(cellKey(next))
            if (crossed !== undefined && axis !== crossed) {
                next = { x: next.x + step.x, y: next.y + step.y }
            }
            if (!this.contains(next) || !this.isRoad(next)) continue
            links.push(next)
        }
        return links
    }

    roadDistances(entrances: Point[]): Map<CellKey, number> {
        return new Map(
            [...this.drives(entrances)].map(([road, step]): [CellKey, number] => [
                road,
                step.bordersCrossed
            ])
        )
    }

    drives(entrances: Point[]): Map<CellKey, DriveStep> {
        const steps = new Map<CellKey, DriveStep>()
        const queue: DriveStep[] = []
        const shorter = (a: DriveStep, b: DriveStep) =>
            a.bordersCrossed - b.bordersCrossed || a.squaresPassed - b.squaresPassed
        const visit = (step: DriveStep) => {
            const known = steps.get(cellKey(step.cell))
            if (known !== undefined && shorter(known, step) <= 0) return
            steps.set(cellKey(step.cell), step)
            queue.push(step)
        }
        for (const entrance of entrances) {
            for (const road of this.roadsBeside(entrance)) {
                visit({
                    cell: road,
                    bordersCrossed: this.crossing(entrance, road),
                    squaresPassed: 1,
                    entrance
                })
            }
        }
        while (queue.length > 0) {
            queue.sort(shorter)
            const next = queue.shift()
            assertExists(next, 'The queue is not empty')
            if (steps.get(cellKey(next.cell)) !== next) continue
            for (const road of this.roadLinks(next.cell)) {
                visit({
                    cell: road,
                    bordersCrossed: next.bordersCrossed + this.crossing(next.cell, road),
                    squaresPassed: next.squaresPassed + 1,
                    before: next
                })
            }
        }
        return steps
    }

    driveTo(cells: Point[], drives: Map<CellKey, DriveStep>): Drive | undefined {
        let best: { step: DriveStep; distance: number; to: Point } | undefined
        for (const arrival of this.arrivals(cells, drives)) {
            const step = arrival.reached
            const distance = step.bordersCrossed + arrival.crossing
            if (
                best === undefined ||
                distance < best.distance ||
                (distance === best.distance && step.squaresPassed < best.step.squaresPassed)
            ) {
                best = { step, distance, to: arrival.to }
            }
        }
        if (!best) return undefined
        const road: Point[] = []
        let step = best.step
        for (;;) {
            road.unshift(step.cell)
            if (!step.before) break
            step = step.before
        }
        assertExists(step.entrance, 'A drive starts at an entrance')
        return { distance: best.distance, from: step.entrance, road, to: best.to }
    }

    distanceTo(cells: Point[], roads: Map<CellKey, number>): number | undefined {
        const distances = this.arrivals(cells, roads).map(
            (arrival) => arrival.reached + arrival.crossing
        )
        return distances.length > 0 ? Math.min(...distances) : undefined
    }

    private arrivals<Reached>(
        cells: Point[],
        roads: Map<CellKey, Reached>
    ): { reached: Reached; crossing: number; to: Point }[] {
        return cells.flatMap((cell) =>
            this.roadsBeside(cell).flatMap((road) => {
                const reached = roads.get(cellKey(road))
                return reached === undefined
                    ? []
                    : [{ reached, crossing: this.crossing(road, cell), to: cell }]
            })
        )
    }

    // A park raises what its neighbors pay, whether it touches the house or its garden.
    besidePark(house: HouseOnMap): boolean {
        return [...house.cells, ...house.gardenCells].some((cell) =>
            this.neighbors(cell).some((neighbor) => this.square(neighbor) === Square.Park)
        )
    }

    // Where the highway leaves town for the rural area: squares just off the map.
    offramps(): Point[] {
        return this.state.offramps.flatMap((offramp) => offramp.cells)
    }

    touchesRoad(cells: Point[]): boolean {
        return cells.some((cell) => this.roadsBeside(cell).length > 0)
    }

    block(cells: Point[]): Set<CellKey> {
        const block = new Set<CellKey>()
        const queue = [...cells]
        while (queue.length > 0) {
            const cell = queue.pop()
            assertExists(cell, 'The queue is not empty')
            const square = this.square(cell)
            if (block.has(cellKey(cell)) || square === Square.Road || square === Square.Roadworks) {
                continue
            }
            block.add(cellKey(cell))
            queue.push(...this.neighbors(cell))
        }
        return block
    }

    flightCells(flight: Flight, width: number): Point[] {
        const under = (line: number) => line >= flight.start && line < flight.start + width
        return this.cells().filter((cell) => under(flight.axis === Axis.Row ? cell.y : cell.x))
    }

    reach(campaign: Campaign): HouseOnMap[] {
        const tile = campaignTile(campaign.tile)
        const houses = this.houses()
        const within = (cells: Set<CellKey>) =>
            houses.filter((house) =>
                [...house.cells, ...house.gardenCells].some((cell) => cells.has(cellKey(cell)))
            )
        if (tile.kind === CampaignKind.Airplane) {
            assertExists(campaign.flight, 'An airplane has a flight')
            return within(new Set(this.flightCells(campaign.flight, tile.width).map(cellKey)))
        }
        const cells = campaignCells(campaign)
        switch (tile.kind) {
            case CampaignKind.Billboard:
                return within(new Set(cells.flatMap((cell) => this.neighbors(cell)).map(cellKey)))
            case CampaignKind.Mailbox:
                return within(this.block(cells))
            case CampaignKind.Radio: {
                const [cell] = cells
                assertExists(cell, 'A radio lies on the map')
                const home = this.tileOf(cell)
                const origin = { x: (home.x - 1) * TILE_SIZE, y: (home.y - 1) * TILE_SIZE }
                return within(new Set(rectCells(origin, TILE_SIZE * 3, TILE_SIZE * 3).map(cellKey)))
            }
            case CampaignKind.GourmetGuide:
                return houses.filter((house) => house.gardenCells.length > 0 && !house.apartment)
            case CampaignKind.GiantBillboard:
                return []
        }
    }

    private static readingOrder(a: Point, b: Point): number {
        return a.y - b.y || a.x - b.x
    }
}
