import {
    edgeSides,
    plain,
    tileOf,
    type Good,
    type HydratedRoadsAndBoatsGameState,
    type Land,
    type PlaceId,
    type Side,
    type TileId,
    type Transporter
} from '@tabletop/roads-and-boats'
import { buildingBody } from '$lib/pieces/buildingBody.js'
import { standLayout } from '$lib/pieces/standLayout.js'
import { anatomyOf, type Ground } from './anatomy.js'
import {
    TILE_RADIUS,
    add,
    alongSide,
    atAngle,
    edgeMiddle,
    sideMiddle,
    sideAngle,
    tileCenter,
    type Point
} from './geometry.js'
import { Plot, type Body } from './plot.js'
import { lanePoints } from './ways.js'

type State = HydratedRoadsAndBoatsGameState

export type Pile = {
    readonly key: string
    readonly place: PlaceId
    readonly good: Good
    readonly count: number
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

type Company = Pick<Standing, 'key' | 'transporters' | 'rider'>

// What stands on one place, and where. Nothing on it moves as long as this stays the same.
type Setting = {
    readonly signature: string
    readonly scale: number
    readonly spots: ReadonlyMap<string, Point>
}

export type Arrangement = {
    readonly piles: readonly Pile[]
    readonly standing: readonly Standing[]
    readonly settings: ReadonlyMap<PlaceId, Setting>
    // How each place looked before, the latest first: what is undone looks as it did.
    readonly past: ReadonlyMap<PlaceId, readonly Setting[]>
}

export const THING = 100
const PILE: Body = { width: 82, height: 80 }
const HEAP: Body = { width: 100, height: 96 }

const SCALES = [1, 0.92, 0.84, 0.76, 0.68, 0.6, 0.52]
const CROWDED = 0.7
const WORTH_MOVING = 0.3
const REMEMBERED = 12
const BUILDING_MARGIN = 34
// How far from the middle things like to stand, with and without something there.
const ASIDE = 124
const OFF_CENTER = 46
const TURNS = [0, 60, 120, 180, 240, 300]
const TAKEN = 1.6
const ON_ROAD = 0.16
const UNDER_WALL = 1
const TOLERANCE = 0.17
const TOO_CLOSE = 1.1

type Item = { readonly key: string; readonly ids: readonly string[]; readonly body: Body }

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

function standingAt(state: State, place: PlaceId, dock?: Side): Company[] {
    const there = state.transporters.filter(
        (one) => one.place === place && one.dock === dock && one.aboard === undefined
    )
    return companyOf(
        state,
        there.toSorted((a, b) => state.position(a.playerId) - state.position(b.playerId))
    )
}

function itemOf({ key, transporters }: Company): Item {
    const { width, height } = standLayout(transporters[0], transporters.length)
    return { key, ids: transporters.map(({ id }) => id), body: { width, height } }
}

function sized({ width, height }: Body, scale: number): Body {
    return { width: width * scale, height: height * scale }
}

// Something of its own for every name, the same each time: no two tiles look laid out alike.
function chance(name: string): number {
    let hash = 2166136261
    for (const letter of name) hash = Math.imul(hash ^ letter.charCodeAt(0), 16777619)
    return ((hash >>> 0) % 1000) / 1000
}

// Who stood there keeps the spot; of a company that splits up, the first to ask.
function keptSpots(items: readonly Item[], before: Setting | undefined): Map<string, Point> {
    const kept = new Map<string, Point>()
    const taken = new Set<Point>()
    for (const { key, ids } of items) {
        const spot = ids.map((id) => before?.spots.get(id)).find((at) => at && !taken.has(at))
        if (!spot) continue
        kept.set(key, spot)
        taken.add(spot)
    }
    return kept
}

type Fit = {
    readonly scale: number
    readonly spots: Map<string, Point>
    // Of whatever stands worst, and of everything together.
    readonly strain: number
    readonly crowding: number
}
type Wish = (item: Item, turn: number) => Point

function fitAt(
    land: Plot,
    items: readonly Item[],
    kept: ReadonlyMap<string, Point>,
    wishFor: (item: Item) => Point,
    scale: number
): Fit {
    const plot = new Plot(land)
    const spots = new Map<string, Point>()
    let strain = 0
    let crowding = 0
    const inOrder = items.toSorted((a, b) => Number(kept.has(b.key)) - Number(kept.has(a.key)))
    for (const item of inOrder) {
        const body = sized(item.body, scale)
        const at = kept.get(item.key) ?? plot.best(body, wishFor(item))
        strain = Math.max(strain, plot.strain(at, body))
        crowding += plot.crowding(at, body)
        plot.block(at, body, TAKEN)
        spots.set(item.key, at)
    }
    return { scale, spots, strain, crowding }
}

// Rather a little over one another than all of it much smaller.
function badness({ strain, scale }: Fit): number {
    return Math.max(0, strain - TOLERANCE) * TOO_CLOSE + 1 - scale
}

function fitAround(
    land: Plot,
    items: readonly Item[],
    kept: ReadonlyMap<string, Point>,
    wish: Wish
): Fit {
    const turns = items.every(({ key }) => kept.has(key)) ? [0] : TURNS
    let best: Fit | undefined
    for (const scale of SCALES) {
        if (best && badness(best) <= 1 - scale) break
        const tries = turns.map((turn) =>
            fitAt(land, items, kept, (item) => wish(item, turn), scale)
        )
        const roomy = tries.filter(({ strain }) => strain <= TOLERANCE)
        const tried =
            roomy.length > 0 ? least(roomy, ({ crowding }) => crowding) : least(tries, badness)
        if (!best || badness(tried) < badness(best)) best = tried
    }
    return best ?? fitAt(land, items, kept, (item) => wish(item, 0), 1)
}

function least(fits: readonly Fit[], by: (fit: Fit) => number): Fit {
    return fits.reduce((best, fit) => (by(fit) < by(best) ? fit : best))
}

function fit(
    land: Plot,
    items: readonly Item[],
    kept: ReadonlyMap<string, Point>,
    wish: Wish,
    scaleBefore: number
): Fit {
    const stayed = fitAround(land, items, kept, wish)
    if (kept.size === 0 || stayed.scale > CROWDED || stayed.scale >= scaleBefore) return stayed
    // Only when a place gets much too full by it does what stood there move over.
    const anew = fitAround(land, items, new Map(), wish)
    return anew.scale - stayed.scale > WORTH_MOVING ? anew : stayed
}

// What is on a place already, for the rest to go round.
type Obstacles = {
    readonly pieces: readonly { readonly at: Point; readonly body: Body }[]
    readonly roads: readonly (readonly Point[])[]
    readonly walls: readonly (readonly Point[])[]
    readonly water: readonly (readonly Point[])[]
}

function agrees(setting: Setting, before: Setting | undefined): boolean {
    return [...setting.spots].every(([id, at]) => {
        const stood = before?.spots.get(id)
        return stood === undefined || (stood.x === at.x && stood.y === at.y)
    })
}

function settle(
    ground: Ground,
    items: readonly Item[],
    { pieces, roads, walls, water }: Obstacles,
    before: Setting | undefined,
    past: readonly Setting[]
): Setting {
    const rounded = ({ x, y }: Point) => `${x.toFixed()},${y.toFixed()}`
    const signature = JSON.stringify([
        ground.outline.length,
        items.map(({ ids, body }) => [ids, Math.round(body.width), Math.round(body.height)]),
        pieces.map(({ at, body }) => [rounded(at), body]),
        roads.length,
        walls.length
    ])
    if (before?.signature === signature) return before
    const known = past.find((one) => one.signature === signature && agrees(one, before))
    if (known) return known
    const plot = new Plot(ground.outline, water)
    for (const { at, body } of pieces) plot.block(at, body, TAKEN)
    for (const road of roads) plot.blockLine(road, 46, ON_ROAD)
    for (const wall of walls) plot.blockLine(wall, 40, UNDER_WALL)
    const aside = pieces.length + roads.length > 0 ? ASIDE : OFF_CENTER
    const wish: Wish = ({ key }, turn) => {
        const fancy = chance(key + ground.place)
        // Loosely toward a corner of the tile, where no road comes in.
        const corner = Math.floor(fancy * 6) * 60 + 30
        return add(ground.node, atAngle(corner + (((fancy * 60) % 10) - 5) * 2 + turn, aside))
    }
    const { scale, spots } = fit(plot, items, keptSpots(items, before), wish, before?.scale ?? 1)
    return {
        signature,
        scale,
        spots: new Map(
            items.flatMap(({ key, ids }) => {
                const at = spots.get(key)
                return at ? ids.map((id): [string, Point] => [id, at]) : []
            })
        )
    }
}

export function dockSpot(land: Land, place: PlaceId, dock: Side): Point {
    const id = tileOf(place)
    const banks = land.banksAlong(id, dock)
    const offset = banks.length < 2 ? 0 : banks.indexOf(place) === 0 ? -52 : 52
    return add(add(tileCenter(id), sideMiddle(dock, BESIDE_DOCK)), alongSide(dock, offset))
}

const BESIDE_DOCK = 62
// Along the side, and away from it: whoever comes later lies beside, then behind.
const BERTHS = [
    [0, 0],
    [92, 12],
    [-92, 12],
    [0, 92],
    [92, 104],
    [-92, 104]
] as const
const BESIDE_MOORING = [
    { x: 0, y: 0 },
    { x: 44, y: 34 },
    { x: -44, y: -34 },
    { x: 44, y: -34 },
    { x: -44, y: 34 }
]

// Boats lie at fixed berths, and each keeps its own.
function berthed(
    companies: readonly Company[],
    berths: readonly Point[],
    before: Setting | undefined
): Setting {
    const items = companies.map(itemOf)
    const kept = keptSpots(items, before)
    const taken = new Set([...kept.values()].map(({ x, y }) => `${x} ${y}`))
    const free = berths.filter(({ x, y }) => !taken.has(`${x} ${y}`))
    const spots = new Map(
        items.flatMap(({ key, ids }, index) => {
            const at = kept.get(key) ?? free.shift() ?? berths[index % berths.length]
            return ids.map((id): [string, Point] => [id, at])
        })
    )
    return { signature: '', scale: 1, spots }
}

function remembered(
    settings: Arrangement['settings'],
    past: Arrangement['past'] | undefined
): Arrangement['past'] {
    const all = new Map(past)
    for (const [place, setting] of settings) {
        const others = (all.get(place) ?? []).filter((one) => one !== setting)
        all.set(place, [setting, ...others].slice(0, REMEMBERED))
    }
    return all
}

export function arrange(state: State, land: Land, before?: Arrangement): Arrangement {
    const piles: Pile[] = []
    const standing: Standing[] = []
    const settings = new Map<string, Setting>()

    const place = (key: string, companies: readonly Company[], setting: Setting, dock?: Side) => {
        settings.set(key, setting)
        for (const company of companies) {
            const at = setting.spots.get(company.transporters[0].id)
            if (!at) continue
            standing.push({
                ...company,
                at,
                scale: setting.scale,
                ...(dock === undefined ? {} : { dock })
            })
        }
    }

    const docks = new Map<string, { place: PlaceId; dock: Side }>()
    for (const { place, dock, aboard } of state.transporters) {
        if (dock !== undefined && aboard === undefined)
            docks.set(`${place}@${dock}`, { place, dock })
    }
    for (const [key, { place: bank, dock }] of docks) {
        const spot = dockSpot(land, bank, dock)
        const berths = BERTHS.map(([along, out]) =>
            add(add(spot, alongSide(dock, along)), atAngle(sideAngle(dock), out))
        )
        const companies = standingAt(state, bank, dock)
        place(key, companies, berthed(companies, berths, before?.settings.get(key)), dock)
    }

    const occupied = new Set<TileId>([
        ...Object.keys(state.ground).map(tileOf),
        ...state.transporters.map(({ place }) => tileOf(place))
    ])
    for (const id of occupied) {
        for (const { place: river, moorings } of anatomyOf(land, id).streams) {
            const companies = standingAt(state, river)
            if (companies.length === 0) continue
            const berths = BESIDE_MOORING.flatMap((aside) =>
                moorings.map((mooring) => add(mooring, aside))
            )
            place(river, companies, berthed(companies, berths, before?.settings.get(river)))
        }
    }
    const boats = standing.map((company) => ({ at: company.at, body: itemOf(company).body }))
    for (const id of occupied) {
        const { grounds, streams } = anatomyOf(land, id)
        const water = streams.map(({ outline }) => outline)
        const center = tileCenter(id)
        const near = boats.filter(
            ({ at }) => Math.hypot(at.x - center.x, at.y - center.y) < TILE_RADIUS + 60
        )
        const homes = state.players.some(({ home }) => home !== undefined && tileOf(home) === id)
            ? [
                  {
                      at: { x: center.x, y: center.y - TILE_RADIUS + 46 },
                      body: { width: 66, height: 66 }
                  }
              ]
            : []
        const walls = state.walls.flatMap(({ edge }) =>
            edgeSides(edge)
                .filter(({ tile }) => tile === id)
                .map(({ side }) => [
                    add(edgeMiddle(edge), alongSide(side, -84)),
                    add(edgeMiddle(edge), alongSide(side, 84))
                ])
        )
        for (const ground of grounds) {
            const goods = plain(state.goodsAt(ground.place))
            const companies = standingAt(state, ground.place)
            if (goods.length + companies.length === 0) continue
            const built = state.buildings
                .filter((building) => building.place === ground.place)
                .map((building, index) => {
                    const { width, height } = buildingBody(building, ground.siteSize)
                    return {
                        at: ground.sites[index] ?? ground.node,
                        body: {
                            width: width + BUILDING_MARGIN,
                            height: height + BUILDING_MARGIN
                        }
                    }
                })
            const roads = [...state.roads, ...state.rails.filter((rail) => rail.includes(':'))]
                .map((lane) => land.lane(lane))
                .filter(({ from, to }) => from === ground.place || to === ground.place)
                .map((lane) => lanePoints(land, lane))
            const items: Item[] = [
                ...companies.map(itemOf),
                ...goods.map(({ good, count }) => ({
                    key: good,
                    ids: [good],
                    body: count > 1 ? HEAP : PILE
                }))
            ]
            const setting = settle(
                ground,
                items,
                { pieces: [...built, ...homes, ...near], roads, walls, water },
                before?.settings.get(ground.place),
                before?.past.get(ground.place) ?? []
            )
            place(ground.place, companies, setting)
            for (const { good, count } of goods) {
                const at = setting.spots.get(good)
                if (!at) continue
                piles.push({
                    key: `${ground.place}:${good}`,
                    place: ground.place,
                    good,
                    count,
                    at,
                    scale: setting.scale
                })
            }
        }
    }
    const downward = (a: { at: Point }, b: { at: Point }) => a.at.y - b.at.y
    return {
        piles: piles.toSorted(downward),
        standing: standing.toSorted(downward),
        settings,
        past: remembered(settings, before?.past)
    }
}
