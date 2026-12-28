import { assertExists } from '@tabletop/common'
import {
    edgeSides,
    holdsShows,
    isAloft,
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
import { anatomyOf, bankShift, siteOf, type Ground } from './anatomy.js'
import {
    TILE_RADIUS,
    add,
    alongSide,
    atAngle,
    edgeMiddle,
    homeSpot,
    sideAngle,
    signSpot,
    sideMiddle,
    tileCenter,
    type Point
} from './geometry.js'
import { Plot, coveredShare, type Body } from './plot.js'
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
    readonly aloft?: true
}

type Company = Pick<Standing, 'key' | 'transporters' | 'rider'>

type Piece = { readonly at: Point; readonly body: Body }

type Stood = { readonly at: Point; readonly look: string }

type Setting = {
    readonly signature: string
    readonly built: string
    readonly scale: number
    readonly spots: ReadonlyMap<string, Stood>
}

export type Arrangement = {
    readonly piles: readonly Pile[]
    readonly standing: readonly Standing[]
    readonly settings: ReadonlyMap<PlaceId, Setting>
    // The latest first: what is undone looks as it did.
    readonly past: ReadonlyMap<PlaceId, readonly Setting[]>
}

export const THING = 100
const PILE: Body = { width: 82, height: 80 }
const HEAP: Body = { width: 100, height: 96 }
const HOME: Body = { width: 66, height: 66 }
const SIGN: Body = { width: 58, height: 74 }

const SCALES = [1, 0.92, 0.84, 0.76, 0.68, 0.6, 0.52]
const REMEMBERED = 12
const BUILDING_MARGIN = 34
const ASIDE = 124
const OFF_CENTER = 46
const TURNS = [0, 60, 120, 180, 240, 300]
const TAKEN = 1.6
const ON_ROAD = 0.16
const UNDER_WALL = 1
const TOLERANCE = 0.17
const TOO_CLOSE = 1.1

type Item = {
    readonly key: string
    readonly ids: readonly string[]
    readonly look: string
    readonly body: Body
}

function plainLook({ playerId, kind }: Transporter): string {
    return `${playerId}:${kind}`
}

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
        const look = plainLook(transporter)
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
        (one) =>
            one.place === place && one.dock === dock && one.aboard === undefined && !isAloft(one)
    )
    return companyOf(
        state,
        there.toSorted((a, b) => state.position(a.playerId) - state.position(b.playerId))
    )
}

function itemOf({ key, transporters, rider }: Company): Item {
    const [first] = transporters
    const { width, height } = standLayout(first, transporters.length)
    return {
        key,
        ids: transporters.map(({ id }) => id),
        look: first.cargo.length > 0 || rider ? `${first.id} laden` : plainLook(first),
        body: { width, height }
    }
}

function sized({ width, height }: Body, scale: number): Body {
    return { width: width * scale, height: height * scale }
}

// The same for a name each time, so that no two tiles look laid out alike.
function fixedShareOf(name: string): number {
    let hash = 2166136261
    for (const letter of name) hash = Math.imul(hash ^ letter.charCodeAt(0), 16777619)
    return ((hash >>> 0) % 1000) / 1000
}

// Of a company that splits up or comes together, those who look as they did keep the spot.
function keptSpots(
    items: readonly Item[],
    before: Setting | undefined,
    isLost: (at: Point, item: Item) => boolean
): Map<string, Point> {
    const claims = items.flatMap((item) =>
        item.ids.flatMap((id) => {
            const stood = before?.spots.get(id)
            return stood ? [{ item, at: stood.at, isSame: stood.look === item.look }] : []
        })
    )
    const kept = new Map<string, Point>()
    const taken = new Set<Point>()
    for (const { item, at } of claims.toSorted((a, b) => Number(b.isSame) - Number(a.isSame))) {
        if (kept.has(item.key) || taken.has(at) || isLost(at, item)) continue
        kept.set(item.key, at)
        taken.add(at)
    }
    return kept
}

type Fit = {
    readonly scale: number
    readonly spots: Map<string, Point>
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

type Obstacles = {
    readonly built: readonly Piece[]
    readonly boats: readonly Piece[]
    readonly roads: readonly (readonly Point[])[]
    readonly walls: readonly (readonly Point[])[]
    readonly water: readonly (readonly Point[])[]
}

function agrees(setting: Setting, before: Setting | undefined): boolean {
    return [...setting.spots].every(([id, { at }]) => {
        const stood = before?.spots.get(id)?.at
        return stood === undefined || (stood.x === at.x && stood.y === at.y)
    })
}

function spotsOf(items: readonly Item[], spots: ReadonlyMap<string, Point>): Setting['spots'] {
    return new Map(
        items.flatMap(({ key, ids, look }) => {
            const at = spots.get(key)
            assertExists(at, `${key} stands nowhere`)
            return ids.map((id): [string, Stood] => [id, { at, look }])
        })
    )
}

function textOf(pieces: readonly Piece[]): string {
    return JSON.stringify(
        pieces.map(({ at, body }) => [at.x.toFixed(), at.y.toFixed(), body.width, body.height])
    )
}

function settle(
    ground: Ground,
    items: readonly Item[],
    obstacles: Obstacles,
    before: Setting | undefined,
    past: readonly Setting[]
): Setting {
    const { roads, walls, water } = obstacles
    const pieces = [...obstacles.built, ...obstacles.boats]
    const built = textOf(obstacles.built)
    const signature = JSON.stringify([
        ground.outline.length,
        items.map(({ ids, body }) => [ids, Math.round(body.width), Math.round(body.height)]),
        textOf(pieces),
        roads.length,
        walls.length
    ])
    if (before?.signature === signature) return before
    const hasNewBuilding = before !== undefined && before.built !== built
    const known = past.find(
        (one) => one.signature === signature && (hasNewBuilding || agrees(one, before))
    )
    if (known) return known
    const plot = new Plot(ground.outline, water)
    for (const { at, body } of pieces) plot.block(at, body, TAKEN)
    for (const road of roads) plot.blockLine(road, 46, ON_ROAD)
    for (const wall of walls) plot.blockLine(wall, 40, UNDER_WALL)
    const isBuiltOver = (at: Point, { body }: Item) =>
        hasNewBuilding &&
        obstacles.built.some(
            (piece) => coveredShare(at, sized(body, before.scale), piece.at, piece.body) > TOLERANCE
        )
    const aside = pieces.length + roads.length > 0 ? ASIDE : OFF_CENTER
    const wish: Wish = ({ key, ids }, turn) => {
        const stood = ids.map((id) => before?.spots.get(id)?.at).find((at) => at !== undefined)
        if (stood) return stood
        const share = fixedShareOf(key + ground.place)
        const cornerBetweenRoads = Math.floor(share * 6) * 60 + 30
        const angle = cornerBetweenRoads + (((share * 60) % 10) - 5) * 2 + turn
        return add(ground.node, atAngle(angle, aside))
    }
    const { scale, spots } = fitAround(plot, items, keptSpots(items, before, isBuiltOver), wish)
    return { signature, built, scale, spots: spotsOf(items, spots) }
}

export function dockSpot(land: Land, place: PlaceId, dock: Side): Point {
    const middle = add(tileCenter(tileOf(place)), sideMiddle(dock, BESIDE_DOCK))
    return add(middle, alongSide(dock, bankShift(land, place, dock) * 52))
}

// Planes in the air take no room on the ground. They hang over it, larger, one behind the other.
const ALOFT = { rise: 46, beside: 84, scale: 1.18 }

function aloftIn(state: State): Standing[] {
    const known = new Map<TileId, number>()
    return state.transporters.filter(isAloft).map((plane) => {
        const tile = tileOf(plane.place)
        const before = known.get(tile) ?? 0
        known.set(tile, before + 1)
        const at = add(tileCenter(tile), { x: before * ALOFT.beside, y: -ALOFT.rise })
        return { key: plane.id, transporters: [plane], at, scale: ALOFT.scale, aloft: true }
    })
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

function berthed(
    companies: readonly Company[],
    berths: readonly Point[],
    before: Setting | undefined
): Setting {
    const items = companies.map(itemOf)
    const kept = keptSpots(items, before, () => false)
    const taken = new Set([...kept.values()].map(({ x, y }) => `${x} ${y}`))
    const free = berths.filter(({ x, y }) => !taken.has(`${x} ${y}`))
    const spots = new Map(
        items.map(({ key }, index) => [
            key,
            kept.get(key) ?? free.shift() ?? berths[index % berths.length]
        ])
    )
    return { signature: '', built: '', scale: 1, spots: spotsOf(items, spots) }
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

function builtOn(state: State, land: Land, ground: Ground): Piece[] {
    const id = tileOf(ground.place)
    const buildings = state.buildings
        .filter(({ place }) => place === ground.place)
        .map((building) => {
            const { at, size } = siteOf(land, building, state.buildings)
            const { width, height } = buildingBody(building, size)
            return {
                at,
                body: { width: width + BUILDING_MARGIN, height: height + BUILDING_MARGIN }
            }
        })
    const isHome = state.players.some(({ home }) => home !== undefined && tileOf(home) === id)
    return [
        ...buildings,
        ...(isHome ? [{ at: homeSpot(id), body: HOME }] : []),
        ...(isHome && holdsShows(state) ? [{ at: signSpot(id), body: SIGN }] : [])
    ]
}

function roadsTo(state: State, land: Land, place: PlaceId): Point[][] {
    return [...state.roads, ...state.rails.filter((rail) => rail.includes(':'))]
        .map((lane) => land.lane(lane))
        .filter(({ from, to }) => from === place || to === place)
        .map((lane) => lanePoints(land, lane))
}

function wallsAround(state: State, id: TileId): Point[][] {
    return state.walls.flatMap(({ edge }) =>
        edgeSides(edge)
            .filter(({ tile }) => tile === id)
            .map(({ side }) =>
                [-84, 84].map((along) => add(edgeMiddle(edge), alongSide(side, along)))
            )
    )
}

export function arrange(state: State, land: Land, before?: Arrangement): Arrangement {
    const piles: Pile[] = []
    const standing: Standing[] = []
    const settings = new Map<string, Setting>()

    const place = (key: string, companies: readonly Company[], setting: Setting, dock?: Side) => {
        settings.set(key, setting)
        for (const company of companies) {
            const stood = setting.spots.get(company.transporters[0].id)
            assertExists(stood, `${company.key} stands nowhere`)
            standing.push({
                ...company,
                at: stood.at,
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
        const walls = wallsAround(state, id)
        for (const ground of grounds) {
            const goods = plain(state.goodsAt(ground.place))
            const companies = standingAt(state, ground.place)
            if (goods.length + companies.length === 0) continue
            const items: Item[] = [
                ...companies.map(itemOf),
                ...goods.map(({ good, count }) => ({
                    key: good,
                    ids: [good],
                    look: good,
                    body: count > 1 ? HEAP : PILE
                }))
            ]
            const setting = settle(
                ground,
                items,
                {
                    built: builtOn(state, land, ground),
                    boats: near,
                    roads: roadsTo(state, land, ground.place),
                    walls,
                    water
                },
                before?.settings.get(ground.place),
                before?.past.get(ground.place) ?? []
            )
            place(ground.place, companies, setting)
            for (const { good, count } of goods) {
                const stood = setting.spots.get(good)
                assertExists(stood, `${good} lies nowhere`)
                piles.push({
                    key: `${ground.place}:${good}`,
                    place: ground.place,
                    good,
                    count,
                    at: stood.at,
                    scale: setting.scale
                })
            }
        }
    }
    const downward = (a: { at: Point }, b: { at: Point }) => a.at.y - b.at.y
    return {
        piles: piles.toSorted(downward),
        standing: [...standing.toSorted(downward), ...aloftIn(state)],
        settings,
        past: remembered(settings, before?.past)
    }
}
