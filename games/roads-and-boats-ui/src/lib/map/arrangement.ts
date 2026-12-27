import {
    GOODS,
    plain,
    tileOf,
    type Goods,
    type HydratedRoadsAndBoatsGameState,
    type Land,
    type PlaceId,
    type Side,
    type TileId,
    type Transporter
} from '@tabletop/roads-and-boats'
import { anatomyOf, type Ground, type Pocket } from './anatomy.js'
import { add, alongSide, distance, sideMiddle, tileCenter, type Point } from './geometry.js'

type State = HydratedRoadsAndBoatsGameState

export type Pile = {
    readonly key: string
    readonly place: PlaceId
    readonly goods: Goods
    readonly at: Point
    readonly scale: number
}

export type Standing = {
    readonly key: string
    readonly transporters: readonly Transporter[]
    readonly rider?: Transporter
    readonly at: Point
    readonly scale: number
    readonly dock?: Side
}

export type Arrangement = {
    readonly piles: readonly Pile[]
    readonly standing: readonly Standing[]
}

const KINDS_TO_A_PILE = 4
const FULL_SIZE = 54
const BESIDE_DOCK = 62
const DOCK_STEP = 88
const NEAR_DOCK = 96

type Cell = Point & { readonly scale: number }

const SHARED = [1, 1, 0.62, 0.56, 0.5] as const

function sizeIn({ radius }: Pocket, count: number): number {
    const shared = count < SHARED.length ? SHARED[count] : 1 / Math.ceil(Math.sqrt(count))
    return Math.min(1, radius / FULL_SIZE) * shared
}

function cellsIn(pocket: Pocket, count: number): Cell[] {
    const scale = sizeIn(pocket, count)
    if (count === 1) return [{ x: pocket.x, y: pocket.y, scale }]
    const across = count === 2 ? 2 : Math.ceil(Math.sqrt(count))
    const down = Math.ceil(count / across)
    const step = scale * 112
    return Array.from({ length: count }, (_, index) => {
        const row = Math.floor(index / across)
        const inRow = row === down - 1 ? count - row * across : across
        return {
            x: pocket.x + ((index % across) - (inRow - 1) / 2) * step,
            y: pocket.y + (row - (down - 1) / 2) * step,
            scale
        }
    })
}

function cellsFor(pockets: readonly Pocket[], needed: number): Cell[] {
    const counts = pockets.map(() => 1)
    for (let count = pockets.length; count < needed; count++) {
        const sizes = pockets.map((pocket, index) => sizeIn(pocket, counts[index] + 1))
        counts[sizes.indexOf(Math.max(...sizes))] += 1
    }
    return pockets.flatMap((pocket, index) => cellsIn(pocket, counts[index]))
}

function pilesOf(goods: Goods): Goods[] {
    const sorted = goods.toSorted((a, b) => GOODS.indexOf(a.good) - GOODS.indexOf(b.good))
    return Array.from({ length: Math.ceil(sorted.length / KINDS_TO_A_PILE) }, (_, index) =>
        sorted.slice(index * KINDS_TO_A_PILE, (index + 1) * KINDS_TO_A_PILE)
    )
}

type Company = Pick<Standing, 'key' | 'transporters' | 'rider'>

function companyOf(state: State, transporters: readonly Transporter[]): Company[] {
    const companies: Company[] = []
    const alike = new Map<string, Transporter[]>()
    for (const transporter of transporters) {
        const rider = state.passengerOf(transporter.id)
        if (transporter.cargo.length > 0 || rider) {
            companies.push({
                key: transporter.id,
                transporters: [transporter],
                ...(rider ? { rider } : {})
            })
            continue
        }
        const look = `${transporter.playerId}:${transporter.kind}`
        const group = alike.get(look)
        if (group) {
            group.push(transporter)
            continue
        }
        const started = [transporter]
        alike.set(look, started)
        companies.push({ key: transporter.id, transporters: started })
    }
    return companies
}

export function inOrder(state: State, transporters: readonly Transporter[]): Transporter[] {
    return transporters.toSorted((a, b) => state.position(a.playerId) - state.position(b.playerId))
}

function walkersAt(state: State, place: PlaceId): Transporter[] {
    return inOrder(
        state,
        state.transporters.filter(
            (transporter) =>
                transporter.place === place &&
                transporter.dock === undefined &&
                transporter.aboard === undefined
        )
    )
}

export function dockSpot(land: Land, place: PlaceId, dock: Side): Point {
    const id = tileOf(place)
    const banks = land.banksAlong(id, dock)
    const offset = banks.length < 2 ? 0 : banks.indexOf(place) === 0 ? -52 : 52
    return add(add(tileCenter(id), sideMiddle(dock, BESIDE_DOCK)), alongSide(dock, offset))
}

function dockedBoats(state: State, land: Land): Standing[] {
    const docked = state.transporters.filter(
        ({ dock, aboard }) => dock !== undefined && aboard === undefined
    )
    const spots = new Map<string, Transporter[]>()
    for (const boat of docked) {
        const spot = `${boat.place}@${boat.dock}`
        spots.set(spot, [...(spots.get(spot) ?? []), boat])
    }
    return [...spots.values()].flatMap((boats) => {
        const [{ place, dock }] = boats
        if (dock === undefined) return []
        const companies = companyOf(state, inOrder(state, boats))
        const middle = dockSpot(land, place, dock)
        const scale = Math.min(1, 1.9 / companies.length)
        return companies.map((company, index) => ({
            ...company,
            at: add(
                middle,
                alongSide(dock, (index - (companies.length - 1) / 2) * DOCK_STEP * scale)
            ),
            scale,
            dock
        }))
    })
}

function arrangeGround(
    state: State,
    ground: Ground,
    isBusy: boolean,
    docked: readonly Standing[]
): Arrangement {
    const { place, node, siteSize } = ground
    const piles = pilesOf(plain(state.goodsAt(place)))
    const companies = companyOf(state, walkersAt(state, place))
    const open = ground.pockets.filter((pocket) =>
        docked.every(({ at }) => distance(at, pocket) > NEAR_DOCK)
    )
    const needed = piles.length + companies.length
    const middle = { ...node, radius: siteSize / 2 }
    const crowded = needed > open.length
    const pockets = crowded && !isBusy ? [...open, middle] : open
    const cells = cellsFor(pockets.length > 0 ? pockets : [middle], needed)
    const first = needed < cells.length ? Math.max(1, piles.length) : piles.length
    return {
        piles: piles.map((goods, index) => ({
            key: `${place}:${index}`,
            place,
            goods,
            at: cells[index],
            scale: cells[index].scale
        })),
        standing: companies.map((company, index) => ({
            ...company,
            at: cells[first + index],
            scale: cells[first + index].scale
        }))
    }
}

function arrangeStream(
    state: State,
    place: PlaceId,
    moorings: readonly Point[]
): readonly Standing[] {
    const companies = companyOf(state, walkersAt(state, place))
    const pockets = moorings.map((mooring) => ({ ...mooring, radius: 46 }))
    const cells = cellsFor(pockets, companies.length)
    return companies.map((company, index) => ({
        ...company,
        at: cells[index],
        scale: cells[index].scale
    }))
}

function hasRoads(state: State, land: Land, place: PlaceId): boolean {
    return [...state.roads, ...state.rails, ...state.powerLines].some((id) =>
        land.stretch(id).includes(place)
    )
}

export function arrange(state: State, land: Land): Arrangement {
    const docked = dockedBoats(state, land)
    const piles: Pile[] = []
    const standing: Standing[] = [...docked]
    const occupied = new Set<TileId>([
        ...Object.keys(state.ground).map(tileOf),
        ...state.transporters.map(({ place }) => tileOf(place))
    ])
    for (const id of occupied) {
        const { grounds, streams } = anatomyOf(land, id)
        for (const ground of grounds) {
            const built = state.buildings.some(({ place }) => place === ground.place)
            const arranged = arrangeGround(
                state,
                ground,
                built || hasRoads(state, land, ground.place),
                docked
            )
            piles.push(...arranged.piles)
            standing.push(...arranged.standing)
        }
        for (const { place, moorings } of streams) {
            standing.push(...arrangeStream(state, place, moorings))
        }
    }
    return { piles, standing: standing.toSorted((a, b) => a.at.y - b.at.y) }
}
