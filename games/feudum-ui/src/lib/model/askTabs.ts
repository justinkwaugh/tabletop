import type { BoundingBox, Point, RectangleDimensions } from '@tabletop/common'
import type { SpaceId } from '@tabletop/feudum'
import type { TableView } from '$lib/utils/tableView.js'
import { boxAround, grownBy, holds, meets, middleOf, squareAround } from './boxes.js'
import type { StandsIn, ToBeat } from './clearView.js'
import { edgePast } from './edgeGlows.js'
import { gapOf, tailedStand, unionOfBoxes, type TabGround } from './packedChips.js'
import { PickedRise } from './pickLook.js'
import { zoomRowIn } from './tabNudge.js'
import { edgesFacing, tailedPlace, tailMeets, tailOf, type PopupTail } from './tailedPopup.js'

export interface AskGroup {
    readonly spaceId: SpaceId
    readonly rings: readonly BoundingBox[]
    readonly whole?: BoundingBox
    readonly rows: number
}

/** In px. Every press is at least a square of `cell`. */
export interface AskSizes {
    readonly cell: number
    readonly gap: number
    readonly pad: number
    readonly rim: number
    readonly line: number
}

const Parts = { gap: 2, pad: 3, rim: 2, line: 9 } as const
export const AskSize: Readonly<Record<'desk' | 'phone', AskSizes>> = {
    desk: { cell: 40, ...Parts },
    phone: { cell: 44, ...Parts }
}

/** In board units. */
export interface AskGround<Group extends AskGroup> extends Pick<TabGround, 'spared'> {
    readonly groups: readonly Group[]
    readonly kept: readonly BoundingBox[]
    readonly sizes: AskSizes
    /** R-4.10.1 Hungry pawns' tabs. */
    readonly hungry?: boolean
    /** R-4.3.3 In px from the view's corner. */
    readonly covered?: BoundingBox
    /** In px. */
    readonly across: (groups: readonly Group[], sizes: AskSizes) => number
}

/** In px. */
export const AskOffTiles = 8
/** In px. */
const FarthestTab = 32
/** In px, from a box two spaces share. */
const FarthestJoined = 96
const MostJoined = 2
const Rounding = 0.01

/** `box` in px of the view. */
export interface StandingAsk<Group extends AskGroup> {
    readonly groups: readonly Group[]
    readonly box: BoundingBox
    readonly tails: readonly PopupTail[]
}

export type AskStand<Group extends AskGroup> = readonly StandingAsk<Group>[]

export const cellsAcross = ({ cell, gap }: AskSizes, count: number): number =>
    count * cell + (count - 1) * gap

export const isTab = (groups: readonly AskGroup[]): boolean =>
    groups.length === 1 && groups[0].rows === 1

function sizeOf<Group extends AskGroup>(
    groups: readonly Group[],
    { sizes, across }: AskGround<Group>
): RectangleDimensions {
    const edge = 2 * (sizes.pad + sizes.rim)
    const rows = groups.map((group) => cellsAcross(sizes, group.rows))
    return {
        width: across(groups, sizes) + edge,
        height: rows.reduce((sum, row) => sum + row, 0) + (groups.length - 1) * sizes.line + edge
    }
}

function nearestPart(box: BoundingBox, to: Point): BoundingBox {
    const half = Math.min(box.width, box.height) / 2
    const within = (at: number, from: number, size: number) =>
        Math.max(from + half, Math.min(at, from + size - half))
    return squareAround(
        { x: within(to.x, box.x, box.width), y: within(to.y, box.y, box.height) },
        2 * half
    )
}

const raised = (ring: BoundingBox): BoundingBox => ({
    ...ring,
    y: ring.y - PickedRise,
    height: ring.height + PickedRise
})

const roundThe = ({ rings }: AskGroup): BoundingBox => {
    const box = unionOfBoxes(rings.length > 1 ? rings.map(raised) : rings)
    return squareAround(middleOf(box), Math.max(box.width, box.height))
}

function joinedNearest<Group extends AskGroup>(
    clusters: readonly (readonly Group[])[]
): readonly (readonly Group[])[] {
    const boxes = clusters.map((groups) => unionOfBoxes(groups.flatMap(({ rings }) => rings)))
    const pairs = clusters.flatMap((_, one) =>
        clusters.slice(one + 1).map((_other, at) => ({ one, other: one + 1 + at }))
    )
    const [{ one, other }] = pairs.toSorted(
        (a, b) => gapOf(boxes[a.one], boxes[a.other]) - gapOf(boxes[b.one], boxes[b.other])
    )
    return clusters.flatMap((cluster, at) => {
        if (at === other) {
            return []
        }
        return [at === one ? [...cluster, ...clusters[other]] : cluster]
    })
}

function screenOf({ x, y, width, height, scale }: TableView) {
    return {
        view: { x: 0, y: 0, width: width * scale, height: height * scale },
        onScreen: (box: BoundingBox): BoundingBox => ({
            x: (box.x - x) * scale,
            y: (box.y - y) * scale,
            width: box.width * scale,
            height: box.height * scale
        }),
        onTable: (box: BoundingBox): BoundingBox => ({
            x: x + box.x / scale,
            y: y + box.y / scale,
            width: box.width / scale,
            height: box.height / scale
        })
    }
}

function tilesIn<Group extends AskGroup>(
    { covered }: AskGround<Group>,
    view: TableView,
    air: number
): readonly BoundingBox[] {
    return covered ? [screenOf(view).onTable(grownBy(covered, air))] : []
}

const crosses = (covered: BoundingBox | undefined, box: BoundingBox, tail: PopupTail): boolean =>
    covered !== undefined && tailMeets(box, tail, covered)

const pointedAt = ({ whole, rings }: AskGroup, inBox: boolean): BoundingBox =>
    (inBox && whole) || unionOfBoxes(rings)

function tailTo<Group extends AskGroup>(
    group: Group,
    inBox: boolean,
    at: BoundingBox,
    ground: AskGround<Group>,
    view: TableView
): PopupTail {
    const { onScreen } = screenOf(view)
    const box = onScreen(at)
    const own = pointedAt(group, inBox)
    const around = {
        space: onScreen(nearestPart(own, middleOf(at))),
        lit: [
            ...ground.groups.filter((other) => other !== group).flatMap(({ rings }) => rings),
            ...ground.kept.filter((other) => !meets(other, own))
        ].map(onScreen)
    }
    const nearest = tailOf(box, around)
    if (!crosses(ground.covered, box, nearest)) {
        return nearest
    }
    return (
        edgesFacing(box, around.space)
            .map((edge) => tailOf(box, around, 0, { edge }))
            .find((tail) => !crosses(ground.covered, box, tail)) ?? nearest
    )
}

/** In px. */
const JoinedMargin = 8

function placed<Group extends AskGroup>(
    clusters: readonly (readonly Group[])[],
    ground: AskGround<Group>,
    view: TableView,
    last: boolean
): readonly BoundingBox[] | undefined {
    const pixel = 1 / view.scale
    const corner = zoomRowIn(view)
    const rings = ground.groups.flatMap((group) => group.rings)
    const inUnits = (cluster: readonly Group[]): RectangleDimensions => {
        const { width, height } = sizeOf(cluster, ground)
        return { width: width * pixel, height: height * pixel }
    }
    const tiles = tilesIn(ground, view, AskOffTiles)
    const joined = new Map<readonly Group[], BoundingBox>()
    for (const cluster of clusters.filter(({ length }) => length > 1)) {
        const [first, ...others] = cluster.toSorted((a, b) => b.rows - a.rows)
        const taken = [
            ...others.flatMap((group) => group.rings),
            ...rings.filter((ring) => !cluster.some((group) => group.rings.includes(ring))),
            ...ground.kept,
            ...joined.values(),
            ...tiles,
            corner
        ]
        const { width, height } = sizeOf(cluster, ground)
        const { view: room, onScreen, onTable } = screenOf(view)
        const around = {
            space: onScreen(unionOfBoxes(first.rings)),
            lit: taken.map(onScreen),
            pawns: cluster.flatMap((group) => group.rings.map(raised).map(onScreen)),
            room: grownBy(room, -JoinedMargin)
        }
        const tailsClear = (at: BoundingBox) =>
            cluster.every(
                (group) =>
                    !ground.covered ||
                    !meets(
                        grownBy(ground.covered, 1),
                        unionOfBoxes([at, onScreen(pointedAt(group, true))])
                    ) ||
                    !crosses(ground.covered, at, tailTo(group, true, onTable(at), ground, view))
            )
        const size = { width, height }
        const place =
            tailedPlace({ ...around, fits: tailsClear }, size) ?? tailedPlace(around, size)
        const box = place && onTable(place)
        if (!box || (!last && taken.some((other) => meets(box, other)))) {
            return undefined
        }
        joined.set(cluster, box)
    }
    const alone = clusters.filter(({ length }) => length === 1)
    const items = alone.map((cluster) => ({
        own: roundThe(cluster[0]),
        ...inUnits(cluster),
        over: true
    }))
    const centres = tailedStand(
        {
            items,
            rings: [
                ...items.map(({ own }) => own),
                ...ground.groups
                    .filter((group) => !alone.some(([one]) => one === group))
                    .map(roundThe)
            ],
            kept: [...ground.kept, ...rings, ...joined.values(), ...tiles],
            spared: ground.spared,
            pixel
        },
        { view, corner }
    )
    return (
        centres &&
        clusters.flatMap((cluster) => {
            const at = alone.indexOf(cluster)
            const box = at < 0 ? joined.get(cluster) : boxAround(centres[at], items[at])
            return box ? [box] : []
        })
    )
}

function overAll<Group extends AskGroup>(
    cluster: readonly Group[],
    ground: AskGround<Group>,
    view: TableView
): BoundingBox {
    const { width, height } = sizeOf(cluster, ground)
    const { x, y } = middleOf(view)
    return boxAround({ x, y }, { width: width / view.scale, height: height / view.scale })
}

export function askStand<Group extends AskGroup>(
    ground: AskGround<Group>,
    view: TableView,
    before?: AskStand<Group>
): AskStand<Group> {
    const seen = ground.groups.filter(({ rings }) => {
        const ring = unionOfBoxes(rings)
        return !edgePast({ ...ring, x: ring.x - view.x, y: ring.y - view.y }, view)
    })
    if (seen.length === 0) {
        return []
    }
    const kept = (before ?? [])
        .filter(({ groups }) => groups.length > 1)
        .map(({ groups }) =>
            seen.filter(({ spaceId }) => groups.some((group) => group.spaceId === spaceId))
        )
        .filter(({ length }) => length > 0)
    let clusters: readonly (readonly Group[])[] = [
        ...kept,
        ...seen
            .filter((group) => !kept.some((groups) => groups.includes(group)))
            .map((one) => [one])
    ]
    let boxes = placed(clusters, ground, view, clusters.length === 1)
    while (!boxes && clusters.length > 1) {
        clusters = joinedNearest(clusters)
        boxes = placed(clusters, ground, view, clusters.length === 1)
    }
    const found = boxes ?? [overAll(clusters[0], ground, view)]
    const { onScreen } = screenOf(view)
    return clusters.map((groups, index) => {
        const box = onScreen(found[index])
        return {
            groups,
            box,
            tails: groups
                .map((group) => tailTo(group, groups.length > 1, found[index], ground, view))
                .filter((tail) => !crosses(ground.covered, box, tail))
        }
    })
}

/**
 * Leaving a space out is better than covering one, and joining two better than either; a view that
 * shows no space whole is the worst.
 */
export function askStandsIn<Group extends AskGroup>(
    ground: AskGround<Group>,
    view: TableView,
    turnedTo: (group: Group) => boolean = () => true,
    toBeat?: ToBeat
): StandsIn {
    const asked = ground.groups.filter(turnedTo)
    const isWhole = (own: readonly BoundingBox[]) => own.every((ring) => holds(view, ring))
    const hidden = [...asked.map((group) => group.rings), ground.kept].filter(
        (own) => !isWhole(own)
    ).length
    const under = asked
        .flatMap((group) => group.rings)
        .filter((ring) => tilesIn(ground, view, 0).some((tiles) => meets(tiles, ring))).length
    const none = ground.covered && !asked.some(({ rings }) => isWhole(rings)) ? 1 : 0
    const least = none * 1000 + under * 100 + hidden * 10
    const { cost = Infinity, most = Infinity, hidden: mayHide = hidden } = toBeat ?? {}
    if ((least >= cost || least > most) && (under + none > 0 || hidden > mayHide)) {
        return { clear: false, hidden, finer: ground.hungry, cost: Infinity }
    }
    const stand = askStand(ground, view).filter(({ groups }) => groups.some(turnedTo))
    const { onTable } = screenOf(view)
    const rings = [...ground.groups.flatMap((group) => group.rings), ...ground.kept]
    const covered = stand
        .map(({ box }) => onTable(box))
        .reduce((sum, box) => sum + rings.filter((ring) => meets(box, ring)).length, 0)
    const joined = stand.filter(({ groups }) => groups.length > 1).length
    const byTiles = stand.filter(({ box }) =>
        tilesIn(ground, view, AskOffTiles - Rounding).some((tiles) => meets(tiles, onTable(box)))
    ).length
    const astray = stand.filter(
        ({ groups: [group, ...others], box }) =>
            ground.covered &&
            others.length === 0 &&
            gapOf(onTable(box), unionOfBoxes(group.rings)) * view.scale > FarthestTab
    ).length
    const crowded = stand.filter(({ groups }) => ground.hungry && groups.length > MostJoined).length
    const cut = stand.filter(({ groups, tails }) => tails.length < groups.length).length
    const far = stand.filter(
        ({ groups, tails }) =>
            ground.hungry &&
            groups.length > 1 &&
            tails.some(
                ({ base, tip }) => Math.hypot(tip.x - base.x, tip.y - base.y) > FarthestJoined
            )
    ).length
    return {
        clear: covered + under + byTiles + cut + joined + astray + none === 0,
        hidden,
        finer: ground.hungry,
        cost: least + (covered + byTiles + cut + crowded) * 100 + far * 20 + joined + astray
    }
}
