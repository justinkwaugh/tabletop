import type { Point } from '@tabletop/common'

// How far something reaches on the table: across, and away from the viewer.
export type Footprint = { readonly across: number; readonly deep: number }

// A rectangle on a card, as offsets from its centre: x to the right, y away from the viewer.
export type Zone = { left: number; right: number; near: number; far: number }

// What a card shows that pyramids keep off: `clear` (its coins) always, and `spare` (its name)
// where they can; and `dodge`, what a pyramid alone stands aside from (a minimal face's emblem),
// moving at most `reach` of its size from where it would otherwise stand. Each pyramid is seen
// rising its `rises` share of its size away from the viewer on the tilted table, over what
// stands behind it; one lying on its side points its narrow tip along `tips` (x across, y away).
// A zone counted `weight` times (once when none is given).
export type Weighed = Zone & { weight?: number }

export type KeepOff = {
    clear?: Zone
    spare?: Zone
    dodge?: readonly Weighed[]
    rises?: readonly number[]
    tips?: readonly (Point | undefined)[]
    reach?: number
}

// Where each of a space's pyramids stands, as offsets from its card's centre, in the order they
// came. A few arrangements are laid out from the room the pyramids take as they lie or stand:
// over the whole card, then in each of the widest parts of it clear of what they keep off. The
// most promising are nudged a pyramid at a time, in ever smaller steps, while that helps
// (refine), to crowd least: a pyramid over the coins counting most, then one reaching past the
// card's edge, then one over or close by another, and over the name least. A space holds at most
// three pyramids, and three large ones fit clear of a major's coins at the settled piece scale,
// however they lie; with the coins drawn larger they stand partly before one another and over the
// name rather than off the card.
//
// Working a space out takes a few milliseconds and a board holds many, so each is kept by what it
// was worked out from: a move, its animation or a view change works out again only the spaces it
// changes.
export function slotOffsets(
    card: Footprint,
    pieces: readonly Footprint[],
    keepOff: KeepOff = {}
): Point[] {
    if (pieces.length === 0) return []
    const key = JSON.stringify([
        card.across,
        card.deep,
        pieces.map((piece) => [piece.across, piece.deep]),
        keepOff
    ])
    const known = worked.get(key)
    if (known) return known
    if (worked.size >= MOST_WORKED) worked.clear()
    const offsets = workOut(card, pieces, keepOff)
    worked.set(key, offsets)
    return offsets
}
// The spaces worked out, by what they were worked out from: enough for many boards' worth.
const worked = new Map<string, Point[]>()
const MOST_WORKED = 2000

function workOut(
    card: Footprint,
    pieces: readonly Footprint[],
    { clear, spare, dodge, rises = [], tips = [], reach = 0 }: KeepOff
): Point[] {
    const whole = zoneOf(card, { x: 0, y: 0 })
    const seen = pieces.map((piece, index) => seenOf(piece, rises[index] ?? 0, tips[index]))
    const settled = settle(whole, seen, clear, spare)
    const [lone] = pieces
    const [from] = settled
    if (lone && from && pieces.length === 1 && dodge?.length && reach > 0) {
        const away = reach * Math.max(lone.across, lone.deep)
        const spot = dodging(whole, seen[0] ?? seenOf(lone, 0), from, away, clear, spare, dodge)
        if (spot) return [spot]
    }
    return settled
}

// Where a space's pyramids stand now that it has changed, given where they stood (`previous`, by
// pyramid, undefined for one new to the space; one new takes its place in the fresh layout). The
// layout weighs moving each pyramid from where it stood as well as crowding: refined both from
// there and from the space laid out afresh (slotOffsets), the less costly kept. So a change
// re-lays a card only where that is worth its pyramids crossing it, and a pyramid grown,
// shrunk, turned, come or gone leaves the others about where they stood.
export function slotOffsetsNear(
    card: Footprint,
    pieces: readonly Footprint[],
    keepOff: KeepOff,
    previous: readonly (Point | undefined)[],
    moving: Moving = SHUFFLED
): Point[] {
    const fresh = slotOffsets(card, pieces, keepOff)
    const settled = pieces.length < 2 && moving === SHUFFLED
    if (settled || previous.every((at) => at === undefined)) return fresh
    const key = JSON.stringify([
        card.across,
        card.deep,
        pieces.map((piece) => [piece.across, piece.deep]),
        keepOff,
        previous,
        moving
    ])
    const known = workedNear.get(key)
    if (known) return known
    if (workedNear.size >= MOST_WORKED) workedNear.clear()
    const { clear, spare, rises = [], tips = [] } = keepOff
    const whole = zoneOf(card, ORIGIN)
    const seen = pieces.map((piece, index) => seenOf(piece, rises[index] ?? 0, tips[index]))
    const cost = (offsets: readonly Point[]) => costOf(whole, seen, offsets, clear, spare)
    const start = pieces.map((_, index) => previous[index] ?? fresh[index] ?? ORIGIN)
    const moved = (offsets: readonly Point[]) =>
        pieces.reduce((sum, piece, index) => {
            const at = offsets[index] ?? ORIGIN
            const from = start[index] ?? ORIGIN
            const far = Math.max(0, Math.hypot(at.x - from.x, at.y - from.y) - moving.free)
            return sum + far * Math.max(piece.across, piece.deep)
        }, 0)
    const weighed = (offsets: readonly Point[]) => cost(offsets) + moving.stay * moved(offsets)
    const stayed = refine(whole, { offsets: start, cost: weighed(start) }, weighed)
    const relaid = refine(whole, { offsets: [...fresh], cost: weighed(fresh) }, weighed)
    const offsets = (stayed.cost <= relaid.cost ? stayed : relaid).offsets
    workedNear.set(key, offsets)
    return offsets
}
const workedNear = new Map<string, Point[]>()

// How much of the most hidden pyramid the ones standing before it cover, as a share of it as seen.
export function hiddenMost(
    pieces: readonly Footprint[],
    { rises = [], tips = [] }: KeepOff,
    offsets: readonly Point[]
): number {
    const seen = pieces.map((piece, index) => {
        const at = offsets[index] ?? ORIGIN
        const { across, deep, rise, taper } = seenOf(piece, rises[index] ?? 0, tips[index])
        const near = at.y - deep / 2
        const far = at.y + deep / 2 + rise * Math.max(across, deep)
        return { at, near, far, taper, reach: across / 2 + taper * near }
    })
    const over = (a: (typeof seen)[number], b: (typeof seen)[number]) =>
        spanOverlap(
            a.at.x,
            a.reach,
            a.taper,
            a.near,
            a.far,
            b.at.x,
            b.reach,
            b.taper,
            b.near,
            b.far
        )
    return Math.max(
        0,
        ...seen.map((piece) =>
            seen
                .filter((other) => other !== piece && other.at.y < piece.at.y)
                .reduce((sum, other) => sum + over(piece, other) / (over(piece, piece) || 1), 0)
        )
    )
}
// What moving a pyramid costs against crowding: its size times `stay` for how far it goes past
// `free`.
export type Moving = { free: number; stay: number }
// As pyramids come and go, one may be nudged to make room, but moving one across its card takes a
// layout that much better.
const SHUFFLED: Moving = { free: 20, stay: 0.02 }
// As one grows where it stands, none moves but as far as it must to stay on the card and clear of
// the others and the coins: standing a little closer or rising past the card is not reason enough.
export const GROWN: Moving = { free: 0, stay: 0.25 }

// A pyramid's footprint and how far it is seen to rise past it, as a share of its size; `taper`,
// how much its half-breadth as seen shrinks for each unit it rises: standing up it is drawn as a
// triangle from its foot's near edge to its peak, lying on its side (pointing its tip along `tip`)
// or seen from above as the rectangle it covers (taper 0).
type Seen = Footprint & { readonly rise: number; readonly tip?: Point; readonly taper: number }

function seenOf(piece: Footprint, rise: number, tip?: Point): Seen {
    const tall = piece.deep + rise * Math.max(piece.across, piece.deep)
    const taper = rise > 0 && tip === undefined ? piece.across / 2 / tall : 0
    return { ...piece, rise, tip, taper }
}

function settle(
    whole: Zone,
    pieces: readonly Seen[],
    clear: Zone | undefined,
    spare: Zone | undefined
): Point[] {
    const keptOff = [clear, spare].filter((zone) => zone !== undefined)
    const cost = (offsets: readonly Point[]) => costOf(whole, pieces, offsets, clear, spare)
    const starts = [whole, ...partsClear(whole, keptOff)]
        .flatMap((area) => [...arrangements(area, pieces)])
        .map((offsets) => ({ offsets, cost: cost(offsets) }))
        .toSorted((a, b) => a.cost - b.cost)
        .slice(0, STARTS)
    let best: { offsets: Point[]; cost: number } | undefined
    for (const start of starts) {
        const refined = refine(whole, start, cost)
        if (!best || refined.cost < best.cost) best = refined
    }
    if (!best) return pieces.map(() => ({ x: 0, y: 0 }))
    // Nudging alone never lets two pyramids pass each other: each pair is tried swapped, and
    // refined again, while that helps.
    let swapped = true
    while (swapped && best.cost > 0) {
        swapped = false
        for (let a = 0; a < pieces.length; a++) {
            for (let b = a + 1; b < pieces.length; b++) {
                const at = best.offsets
                const offsets = at.with(a, at[b] ?? { x: 0, y: 0 }).with(b, at[a] ?? { x: 0, y: 0 })
                const refined = refine(whole, { offsets, cost: cost(offsets) }, cost)
                if (refined.cost < best.cost - 1e-6) {
                    best = refined
                    swapped = true
                }
            }
        }
    }
    return best.offsets
}

// How many of the arrangements tried, the least costly, are refined.
const STARTS = 8
// What crowding costs: a pyramid's foot over the coins most, which it hides; rising, as seen, from
// in front of them across them less, as only its top hides them (one behind them they cover, the
// board drawing far things first, so its foot may come right up to them), and close by them a
// little, so it stands off them where there is room. Next its foot past the card's edge, where it
// would stand over the card beside, its coins and pyramids unseen here: a lying pyramid's
// narrowing tip by as much of it as is over, so a tip may just reach over, but past the first
// TIP_EASE of its length as a side reaching over, so it does not hang far off the card. Then its
// foot over another's, and rising, as seen, over another, as a pyramid behind another's body is
// partly hidden, and within GAP of one a little, so they stand apart where there is room: a
// crowded card stands one partly before another rather than off its edge. Least, over the name,
// its foot and as it rises, so a crowded card covers its name before its pyramids each other or
// its edge, but more than rising off the card, so a pyramid alone moves off it where there is
// room on the card, if only behind the coins; and its rise past the card's far edge, over the
// card behind, a little, as much as is seen of it there, its narrowing top.
const OVER_CLEAR = 14
const RISING_OVER_CLEAR = 1.2
const NEAR_CLEAR = 0.4
const OVER_SPARE = 0.35
const RISING_OVER_SPARE = 1
const OFF_CARD = 4
const TIP_OFF_CARD = 3
const TIP_EASE = 0.2
const SEEN_OVER = 1.5
const RISE_PAST = 0.05
const GAP = 10
const NEAR_ANOTHER = 0.2

// Worked out with plain numbers rather than zones, as it is called many thousands of times a
// board. Each pyramid is seen as it is drawn (Seen): its half-breadth at height y is
// `reach - taper·y`, from its foot's near edge to its seen far edge.
function costOf(
    card: Zone,
    pieces: readonly Seen[],
    offsets: readonly Point[],
    clear: Zone | undefined,
    spare: Zone | undefined
): number {
    const half = GAP / 2
    let cost = 0
    for (let index = 0; index < pieces.length; index++) {
        const piece = pieces[index]
        if (!piece) continue
        const at = offsets[index] ?? ORIGIN
        const left = at.x - piece.across / 2
        const right = at.x + piece.across / 2
        const near = at.y - piece.deep / 2
        const far = at.y + piece.deep / 2
        const seenFar = far + piece.rise * Math.max(piece.across, piece.deep)
        const reach = piece.across / 2 + piece.taper * near
        cost += offCard(left, right, near, far, card, piece.tip)
        cost += risenPast(right - left, far, seenFar, card.far) * RISE_PAST
        if (clear) {
            cost +=
                footAndSeen(
                    left,
                    right,
                    near,
                    far,
                    seenFar,
                    at.x,
                    reach,
                    piece.taper,
                    clear,
                    OVER_CLEAR,
                    RISING_OVER_CLEAR
                ) +
                overlapOf(left - half, right + half, near - half, far + half, clear) * NEAR_CLEAR
        }
        if (spare) {
            cost += footAndSeen(
                left,
                right,
                near,
                far,
                seenFar,
                at.x,
                reach,
                piece.taper,
                spare,
                OVER_SPARE,
                RISING_OVER_SPARE
            )
        }
        for (let past = index + 1; past < pieces.length; past++) {
            const other = pieces[past]
            if (!other) continue
            const there = offsets[past] ?? ORIGIN
            const otherLeft = there.x - other.across / 2
            const otherRight = there.x + other.across / 2
            const otherNear = there.y - other.deep / 2
            const otherFar = there.y + other.deep / 2
            const otherSeenFar = otherFar + other.rise * Math.max(other.across, other.deep)
            // Apart by GAP or more, neither their feet nor their bodies meet.
            const close = overlapOfBoth(
                left - half,
                right + half,
                near - half,
                seenFar + half,
                otherLeft - half,
                otherRight + half,
                otherNear - half,
                otherSeenFar + half
            )
            if (close === 0) continue
            const otherReach = other.across / 2 + other.taper * otherNear
            cost +=
                close * NEAR_ANOTHER +
                overlapOfBoth(left, right, near, far, otherLeft, otherRight, otherNear, otherFar) +
                spanOverlap(
                    at.x,
                    reach,
                    piece.taper,
                    near,
                    seenFar,
                    there.x,
                    otherReach,
                    other.taper,
                    otherNear,
                    otherSeenFar
                ) *
                    SEEN_OVER
        }
    }
    return cost
}
const ORIGIN: Point = { x: 0, y: 0 }

// What reaching past the card's edges costs, each side by how far past it.
function offCard(
    left: number,
    right: number,
    near: number,
    far: number,
    card: Zone,
    tip: Point | undefined
): number {
    const across = right - left
    const deep = far - near
    return (
        offSide(card.left - left, across, deep, tip !== undefined && -tip.x > 0.7) +
        offSide(right - card.right, across, deep, tip !== undefined && tip.x > 0.7) +
        offSide(card.near - near, deep, across, tip !== undefined && -tip.y > 0.7) +
        offSide(far - card.far, deep, across, tip !== undefined && tip.y > 0.7)
    )
}

// What reaching `past` one edge costs, for a pyramid `length` long towards it and `breadth`
// along it. Past the side a lying pyramid's tip points to, it narrows to nothing: only the
// triangle past the edge is over the card beside, so a tip just over costs little; past TIP_EASE
// of its length each further unit costs as a side reaching over does, so a pyramid far over costs
// as much as it covers of the card beside.
function offSide(past: number, length: number, breadth: number, tipward: boolean): number {
    if (past <= 0) return 0
    if (!tipward) return past * breadth * OFF_CARD
    const over = Math.min(past, length)
    const far = Math.max(0, past - TIP_EASE * length)
    return ((over * over) / (2 * length)) * breadth * TIP_OFF_CARD + far * breadth * OFF_CARD
}

// A pyramid's foot, `near` to `far`, over `zone`, weighed `foot`, and its body as it is seen
// rising to `seenFar`, weighed `rise`: neither reaches it where the foot's breadth does not.
function footAndSeen(
    left: number,
    right: number,
    near: number,
    far: number,
    seenFar: number,
    x: number,
    reach: number,
    taper: number,
    zone: Zone,
    foot: number,
    rise: number
): number {
    if (right <= zone.left || left >= zone.right || near >= zone.far) return 0
    const across = Math.min(right, zone.right) - Math.max(left, zone.left)
    const footDeep = Math.min(far, zone.far) - Math.max(near, zone.near)
    return (
        (footDeep > 0 ? across * footDeep * foot : 0) +
        seenOverZone(x, reach, taper, near, seenFar, zone) * rise
    )
}

// How much of `zone` a pyramid seen from `near` to `seenFar` covers, its half-breadth at height y
// `reach - taper·y` about `x`. Against a zone the breadth shared at half-breadth h is
// min(h, right - x) + min(h, x - left), or nothing, so it is summed in closed form (sharedUpTo)
// over the half-breadths the stretch runs through, sorting nothing.
function seenOverZone(
    x: number,
    reach: number,
    taper: number,
    near: number,
    seenFar: number,
    zone: Zone
): number {
    const from = Math.max(near, zone.near)
    const to = Math.min(seenFar, zone.far)
    if (to <= from) return 0
    const widest = reach - taper * from
    if (x + widest <= zone.left || x - widest >= zone.right) return 0
    if (taper === 0) {
        return (Math.min(x + widest, zone.right) - Math.max(x - widest, zone.left)) * (to - from)
    }
    const a = zone.right - x
    const b = x - zone.left
    const least = Math.min(a, b)
    const most = Math.max(a, b)
    return (sharedUpTo(widest, least, most) - sharedUpTo(reach - taper * to, least, most)) / taper
}

// The breadth a span of half-breadth t shares with a zone reaching `least` and `most` either
// side of its middle (least + most > 0), summed over t from nothing to `h`.
function sharedUpTo(h: number, least: number, most: number): number {
    if (h <= 0) return 0
    if (least >= 0) {
        if (h <= least) return h * h
        if (h <= most) return (h * h + 2 * least * h - least * least) / 2
        return (most * most + 2 * least * most - least * least) / 2 + (least + most) * (h - most)
    }
    if (h <= -least) return 0
    if (h <= most) return ((h + least) * (h + least)) / 2
    return ((most + least) * (most + least)) / 2 + (least + most) * (h - most)
}

// The area two shapes share, each a span about its middle `x` whose half-breadth at height y is
// `reach - taper·y`, from `near` to `far`: a rectangle (taper 0) or a pyramid standing as seen,
// narrowing to its peak. Their overlap's breadth changes evenly between the heights where an edge
// of one crosses an edge of the other, so each stretch between them is summed exactly as a
// trapezoid. Called many thousands of times a board, it allocates nothing: the heights go in
// HEIGHTS.
function spanOverlap(
    ax: number,
    aReach: number,
    aTaper: number,
    aNear: number,
    aFar: number,
    bx: number,
    bReach: number,
    bTaper: number,
    bNear: number,
    bFar: number
): number {
    const from = Math.max(aNear, bNear)
    const to = Math.min(aFar, bFar)
    if (to <= from) return 0
    // Each is widest at the bottom of the stretch, as a taper only narrows going up.
    const aHalf = aReach - aTaper * from
    const bHalf = bReach - bTaper * from
    if (ax + aHalf <= bx - bHalf || bx + bHalf <= ax - aHalf) return 0
    if (aTaper === 0 && bTaper === 0) {
        const across = Math.min(ax + aHalf, bx + bHalf) - Math.max(ax - aHalf, bx - bHalf)
        return across * (to - from)
    }
    // Where each edge of one meets each of the other: right with right, left with left, and
    // each right with the other's left.
    let count = 0
    HEIGHTS[count++] = from
    count = crossing(count, ax + aReach - bx - bReach, bTaper - aTaper, from, to)
    count = crossing(count, ax - aReach - bx + bReach, aTaper - bTaper, from, to)
    count = crossing(count, ax + aReach - bx + bReach, -aTaper - bTaper, from, to)
    count = crossing(count, ax - aReach - bx - bReach, aTaper + bTaper, from, to)
    HEIGHTS[count++] = to
    for (let i = 1; i < count; i++) {
        const height = HEIGHTS[i] ?? 0
        let j = i - 1
        while (j >= 0 && (HEIGHTS[j] ?? 0) > height) {
            HEIGHTS[j + 1] = HEIGHTS[j] ?? 0
            j--
        }
        HEIGHTS[j + 1] = height
    }
    let area = 0
    let below = from
    let belowBreadth = breadthAt(from, ax, aReach, aTaper, bx, bReach, bTaper)
    for (let i = 1; i < count; i++) {
        const above = HEIGHTS[i] ?? to
        const aboveBreadth = breadthAt(above, ax, aReach, aTaper, bx, bReach, bTaper)
        area += ((belowBreadth + aboveBreadth) / 2) * (above - below)
        below = above
        belowBreadth = aboveBreadth
    }
    return area
}
const HEIGHTS = new Float64Array(6)

// Adds the height between `from` and `to` where `offset + slope·y` is nothing, if there is one.
function crossing(count: number, offset: number, slope: number, from: number, to: number): number {
    if (slope === 0) return count
    const y = -offset / slope
    if (y > from && y < to) HEIGHTS[count++] = y
    return count
}

// How broad two spans' overlap is at height y.
function breadthAt(
    y: number,
    ax: number,
    aReach: number,
    aTaper: number,
    bx: number,
    bReach: number,
    bTaper: number
): number {
    const aHalf = aReach - aTaper * y
    const bHalf = bReach - bTaper * y
    return Math.max(0, Math.min(ax + aHalf, bx + bHalf) - Math.max(ax - aHalf, bx - bHalf))
}

function overlapOf(left: number, right: number, near: number, far: number, zone: Zone): number {
    return overlapOfBoth(left, right, near, far, zone.left, zone.right, zone.near, zone.far)
}

function overlapOfBoth(
    left: number,
    right: number,
    near: number,
    far: number,
    otherLeft: number,
    otherRight: number,
    otherNear: number,
    otherFar: number
): number {
    const across = Math.min(right, otherRight) - Math.max(left, otherLeft)
    const deep = Math.min(far, otherFar) - Math.max(near, otherNear)
    return across > 0 && deep > 0 ? across * deep : 0
}

// Each pyramid in turn moved a step any of eight ways where that costs less,
// the step halved when none does, from a quarter of the card's shorter side down to half a unit.
const NUDGES = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1]
] as const
function refine(
    card: Zone,
    start: { offsets: Point[]; cost: number },
    cost: (offsets: readonly Point[]) => number
): { offsets: Point[]; cost: number } {
    // One array, each pyramid moved in it and put back where the move does not help.
    const offsets = [...start.offsets]
    let least = start.cost
    let step = Math.min(card.right - card.left, card.far - card.near) / 4
    while (step >= 0.5 && least > 0) {
        let moved = false
        for (let index = 0; index < offsets.length; index++) {
            for (const [dx, dy] of NUDGES) {
                const at = offsets[index]
                if (!at) continue
                offsets[index] = { x: at.x + dx * step, y: at.y + dy * step }
                const nudgedCost = cost(offsets)
                if (nudgedCost < least - 1e-6) {
                    least = nudgedCost
                    moved = true
                } else {
                    offsets[index] = at
                }
            }
        }
        if (!moved) step /= 2
    }
    return { offsets, cost: least }
}

// Where a pyramid alone, within `away` of `from`, covers least of what it dodges, and of `spare`,
// as it is seen, clear of the card's edge and `clear`, and rises least across `clear` or off the
// card onto what lies behind, staying as near the middle as that allows. The name weighs more
// than what tells the emblem apart: standing aside from the emblem onto it shows no more of the
// card, and a name half hidden reads worse than an emblem. One standing up is seen as it is drawn rising, a triangle from its foot's near edge to its
// peak, so it may stand below what it dodges with only its narrow top beside it; one lying on its
// side, or seen from above, as the rectangle it covers.
const DODGE_SPARE = 8

// How much of a pyramid `across` wide is seen past the card's far edge `cardFar` as it rises from
// its foot's far edge `far` to `seenFar`: its top, narrowing from the foot's breadth to nothing.
function risenPast(across: number, far: number, seenFar: number, cardFar: number): number {
    const rise = seenFar - far
    const past = seenFar - Math.max(far, cardFar)
    return past > 0 && rise > 0 ? ((past * past) / (2 * rise)) * across : 0
}

function dodging(
    card: Zone,
    piece: Seen,
    from: Point,
    away: number,
    clear: Zone | undefined,
    spare: Zone | undefined,
    dodge: readonly Weighed[]
): Point | undefined {
    const step = 3
    const tolerance = 0.005 * piece.across * piece.deep
    const tall = piece.rise * Math.max(piece.across, piece.deep)
    let best: Point | undefined
    let least = Infinity
    for (let x = card.left + piece.across / 2; x <= card.right - piece.across / 2; x += step) {
        for (let y = card.near + piece.deep / 2; y <= card.far - piece.deep / 2; y += step) {
            const at = { x, y }
            const dx = x - from.x
            const dy = y - from.y
            if (dx * dx + dy * dy > away * away) continue
            if (crowdingOf(card, [piece], [at], clear) > tolerance) continue
            const near = y - piece.deep / 2
            const far = y + piece.deep / 2
            const peak = far + tall
            const reach = piece.across / 2 + piece.taper * near
            const over = (zone: Zone) => seenOverZone(x, reach, piece.taper, near, peak, zone)
            const score =
                dodge.reduce((sum, zone) => sum + over(zone) * (zone.weight ?? 1), 0) +
                (spare ? over(spare) * DODGE_SPARE : 0) +
                risenPast(piece.across, far, peak, card.far) * 1.5 +
                (clear ? over(clear) * 2 : 0) +
                (dx * dx + dy * dy) * 0.05
            if (score < least) {
                least = score
                best = at
            }
        }
    }
    return best
}

// The widest parts of `area` clear of all of `zones`, or of each alone, widest first.
function partsClear(area: Zone, zones: readonly Zone[]): Zone[] {
    const clearOfAll = zones.reduce<Zone[]>(
        (parts, zone) => parts.flatMap((part) => clearOf(part, zone)),
        [area]
    )
    const clearOfEach = zones.flatMap((zone) => clearOf(area, zone))
    const parts: Zone[] = []
    for (const part of [...clearOfAll, ...clearOfEach].toSorted((a, b) => areaOf(b) - areaOf(a))) {
        if (!sameZone(part, area) && !parts.some((known) => sameZone(known, part))) parts.push(part)
    }
    return parts
}

// The widest rectangles of `area` clear of `zone`: behind it, before it, and either side.
function clearOf(area: Zone, zone: Zone): Zone[] {
    if (overlap(area, zone) === 0) return [area]
    return [
        { ...area, near: Math.max(area.near, zone.far) },
        { ...area, far: Math.min(area.far, zone.near) },
        { ...area, left: Math.max(area.left, zone.right) },
        { ...area, right: Math.min(area.right, zone.left) }
    ].filter((part) => part.right > part.left && part.far > part.near)
}

function sameZone(a: Zone, b: Zone): boolean {
    return a.left === b.left && a.right === b.right && a.near === b.near && a.far === b.far
}

function areaOf(zone: Zone): number {
    return (zone.right - zone.left) * (zone.far - zone.near)
}

// Arrangements are laid out along one of the card's sides, `along`, with `beside` the other.
type Size = { along: number; beside: number }
type Spot = { along: number; beside: number }

// Laid out in `zone`, lined up along its long side first (across on a square tile), so that on the tilted
// table pyramids stand side by side rather than one before another where it can.
function* arrangements(zone: Zone, pieces: readonly Footprint[]): Generator<Point[]> {
    const room = { across: zone.right - zone.left, deep: zone.far - zone.near }
    const middle = { x: (zone.left + zone.right) / 2, y: (zone.near + zone.far) / 2 }
    if (pieces.length === 1) {
        yield [middle]
        return
    }
    const acrossFirst = room.across >= room.deep
    for (const across of [acrossFirst, !acrossFirst]) {
        const size = (footprint: Footprint): Size =>
            across
                ? { along: footprint.across, beside: footprint.deep }
                : { along: footprint.deep, beside: footprint.across }
        const back = (spot: Spot): Point =>
            across
                ? { x: middle.x + spot.along, y: middle.y + spot.beside }
                : { x: middle.x + spot.beside, y: middle.y + spot.along }
        const area = size(room)
        const sizes = pieces.map(size)
        // A line running away from the viewer sways from side to side, so the pyramids in front
        // hide less of those behind.
        yield row(area, sizes, across ? 0 : SWAY).map(back)
        if (sizes.length >= 3) {
            yield zigzag(area, sizes).map(back)
        }
        if (sizes.length === 3) {
            for (const lone of [0, 1, 2]) {
                for (const end of [1, -1]) {
                    yield loneAndPair(area, sizes, lone, end).map(back)
                }
            }
        }
    }
}

const SWAY = 0.6

// In a line, evenly spaced, each swayed `sway` of the way to alternate sides.
function row(area: Size, sizes: readonly Size[], sway: number): Spot[] {
    const alongs = spread(area.along, sizes)
    return sizes.map((size, index) => ({
        along: alongs[index] ?? 0,
        beside: (index % 2 === 0 ? -1 : 1) * sway * Math.max(0, (area.beside - size.beside) / 2)
    }))
}

// Alternate pyramids against either side, each side's evenly spaced along it: neighbours may
// then reach past one another.
function zigzag(area: Size, sizes: readonly Size[]): Spot[] {
    const sides = [0, 1].map((side) => sizes.filter((_, index) => index % 2 === side))
    const alongs = sides.map((side) => spread(area.along, side))
    return sizes.map((size, index) => {
        const side = index % 2
        return {
            along: alongs[side]?.[Math.floor(index / 2)] ?? 0,
            beside: (side === 0 ? -1 : 1) * Math.max(0, (area.beside - size.beside) / 2)
        }
    })
}

// One pyramid against an end of the card, the other two side by side in the rest.
function loneAndPair(area: Size, sizes: readonly Size[], lone: number, end: number): Spot[] {
    const alone = sizes[lone]
    if (!alone) return []
    const pair = [0, 1, 2].filter((index) => index !== lone)
    const besides = spread(
        area.beside,
        pair
            .map((index) => sizes[index] ?? alone)
            .map(({ along, beside }) => ({
                along: beside,
                beside: along
            }))
    )
    const rest = -end * (alone.along / 2)
    return sizes.map((_, index) =>
        index === lone
            ? { along: end * (area.along / 2 - alone.along / 2), beside: 0 }
            : { along: rest, beside: besides[pair.indexOf(index)] ?? 0 }
    )
}

// Centres along a length for things of the given sizes in order, with equal gaps between them
// and at either end; the gaps go below nothing when they do not fit.
function spread(length: number, sizes: readonly Size[]): number[] {
    const total = sizes.reduce((sum, { along }) => sum + along, 0)
    const gap = (length - total) / (sizes.length + 1)
    let at = -length / 2 + gap
    return sizes.map(({ along }) => {
        const centre = at + along / 2
        at += along + gap
        return centre
    })
}

function zoneOf(footprint: Footprint, at: Point): Zone {
    return {
        left: at.x - footprint.across / 2,
        right: at.x + footprint.across / 2,
        near: at.y - footprint.deep / 2,
        far: at.y + footprint.deep / 2
    }
}

function overlap(a: Zone, b: Zone): number {
    const across = Math.min(a.right, b.right) - Math.max(a.left, b.left)
    const deep = Math.min(a.far, b.far) - Math.max(a.near, b.near)
    return across > 0 && deep > 0 ? across * deep : 0
}

// How much the pyramids cover one another and `clear`, and reach off the card.
function crowdingOf(
    card: Zone,
    pieces: readonly Footprint[],
    offsets: Point[],
    clear: Zone | undefined
): number {
    const boxes = pieces.map((piece, index) => zoneOf(piece, offsets[index] ?? { x: 0, y: 0 }))
    let crowding = 0
    boxes.forEach((box, index) => {
        crowding += areaOf(box) - overlap(box, card)
        if (clear) crowding += overlap(box, clear)
        for (const other of boxes.slice(index + 1)) crowding += overlap(box, other)
    })
    return crowding
}
