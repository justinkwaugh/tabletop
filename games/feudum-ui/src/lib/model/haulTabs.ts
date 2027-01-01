import type { BoundingBox, Point, RectangleDimensions } from '@tabletop/common'
import { sum, Spaces, type HydratedFeudumGameState } from '@tabletop/feudum'
import type { TableView } from '$lib/utils/tableView.js'
import { isPickable } from './boardChrome.js'
import { chipOf, roleOf, type BoardChip, type BoardOffer, type BoardTarget } from './boardOffer.js'
import { meets, middleOf, squareAround } from './boxes.js'
import { ChipHeight, ChipPixels, sizeOf, type ChipSizes } from './chipSize.js'
import { darkAt, platesAndStacks } from './darkThings.js'
import { edgePast } from './edgeGlows.js'
import { tailedStand, type TabGround, type TailedRoom } from './packedChips.js'
import { zoomRowIn } from './tabNudge.js'
import { chipLayout } from './chipLayout.js'
import { standingRings } from './spaceChips.js'

export interface HaulTab {
    readonly target: BoardTarget
    readonly chip: BoardChip
    readonly ring: BoundingBox
    readonly rather?: Point
}

/** In board units. */
export interface HaulGround extends Omit<TabGround, 'items'> {
    readonly tabs: readonly HaulTab[]
}

export interface StandingTab {
    readonly tab: HaulTab
    readonly at: Point
}

export interface HaulCount {
    readonly target: BoardTarget
    readonly label: string
    readonly count: number
    readonly at: Point
    readonly radius: number
}

export interface HaulStand {
    readonly tabs: readonly StandingTab[]
    readonly counts: readonly HaulCount[]
    readonly onCard?: BoardChip
}

const NoStand: HaulStand = { tabs: [], counts: [] }

/** The ring itself: a raised piece's box reaches down to where it stood. */
const roundOf = (ring: BoundingBox): BoundingBox =>
    ring.height > ring.width ? { ...ring, height: ring.width } : ring

const itemOf = ({ ring, chip }: HaulTab) => {
    const { width, height } = chipLayout(chip)
    return { own: ring, width, height, over: chip.haul === 'farmer' }
}

const TradeMargins = [12, 5, 3] as const

export interface TabTable extends Pick<HaulGround, 'rings' | 'kept' | 'spared'> {
    readonly standing: ReadonlyMap<BoardTarget, BoundingBox>
}

export function tabTable(state: HydratedFeudumGameState, offer: BoardOffer): TabTable {
    const standing = new Map(
        Spaces.flatMap(({ id }) =>
            [...standingRings(state, offer, id)].map(([target, ring]) => [target, roundOf(ring)])
        )
    )
    const lit = [...standing].filter(([target]) => isPickable(roleOf(offer, target)))
    return {
        standing,
        rings: [...new Set(lit.map(([, ring]) => ring))],
        kept: platesAndStacks(state),
        spared: Spaces.flatMap(({ id }) => darkAt(state, offer, id))
    }
}

export function haulGround(
    state: HydratedFeudumGameState,
    offer: BoardOffer,
    tableOf: () => TabTable = () => tabTable(state, offer)
): HaulGround | undefined {
    if (![...offer.targets.values()].some(({ chip }) => chip?.haul)) {
        return undefined
    }
    const { standing, ...table } = tableOf()
    const tabs = [...standing].flatMap(([target, ring]): HaulTab[] => {
        const chip = chipOf(offer, target)
        return chip?.haul ? [{ target, chip, ring }] : []
    })
    if (tabs.length === 0) {
        return undefined
    }
    const [farm] = tabs
    const ground = {
        ...table,
        tabs,
        pixel: sizeOf(farm.chip).pixel,
        ...(sendsItsOwn(farm.chip) ? { margins: TradeMargins } : {})
    }
    const free = tailedStand({ ...ground, items: tabs.map(itemOf) }, EveryRoom)
    return free
        ? { ...ground, tabs: tabs.map((tab, index) => ({ ...tab, rather: free[index] })) }
        : ground
}

/** More than the table on each side, so the map's own edges alone hold them. */
const EveryRoom: TailedRoom = { view: { x: -1e4, y: -1e4, width: 2e4, height: 2e4 } }

/**
 * A frame is settled over many looks at few sizes, so what they stand among is read once, and the
 * places with room for all once a size.
 */
export function haulGrounds(
    state: HydratedFeudumGameState
): (offer: BoardOffer, size: ChipSizes['haul']) => HaulGround | undefined {
    const known = new Map<string, HaulGround | undefined>()
    let table: TabTable | undefined
    return (offer, { farm: { unit, pixel } }) => {
        const key = `${unit} ${pixel}`
        if (!known.has(key)) {
            known.set(
                key,
                haulGround(state, offer, () => (table ??= tabTable(state, offer)))
            )
        }
        return known.get(key)
    }
}

export function haulOffer(offer: BoardOffer, haul: HaulGround): BoardOffer {
    const places = new Map(
        haul.tabs.flatMap(({ target, rather }) => (rather ? [[target, rather] as const] : []))
    )
    if (places.size === haul.tabs.length) {
        return { ...offer, haul, packed: { places } }
    }
    const bare = [...offer.targets].map(([target, named]) => {
        const { chip, ...rest } = named
        return [target, chip?.haul ? rest : named] as const
    })
    return { ...offer, haul, targets: new Map(bare) }
}

/** In the chip's px. */
const CountRadius = (15 * ChipPixels.desk) / ChipHeight
const CountAcross = 0.36
const CountOver = 0.45

/** In px. */
const CountInside = 3

function countOf({ target, chip, ring }: HaulTab, pixel: number, view: TableView): HaulCount {
    const radius = CountRadius * pixel
    const off = ring.width * CountAcross + radius * CountOver
    const { x, y } = middleOf(ring)
    const room = radius + CountInside * pixel
    const within = (at: number, from: number, size: number) =>
        Math.max(from + room, Math.min(at, from + size - room))
    const at = {
        x: within(x + off, view.x, view.width),
        y: within(y - off, view.y, view.height)
    }
    const row = zoomRowIn(view)
    const under = meets(squareAround(at, 2 * room), row)
    return {
        target,
        label: chip.label,
        count: totalOf(chip),
        at: under ? { x: at.x, y: row.y - room } : at,
        radius
    }
}

function totalOf({ art = [] }: BoardChip): number {
    return sum(
        art.map((piece) =>
            piece.kind === 'total' || piece.kind === 'good' ? (piece.count ?? 0) : 0
        )
    )
}

/** R-4.6.3 A Harvest brings the same goods to every farm; a trade sends each farm's own. */
const alikeOnAll = ({ art = [] }: BoardChip): boolean => art.some(({ kind }) => kind === 'total')

/** R-4.6.3 */
export const sendsItsOwn = ({ art = [] }: BoardChip): boolean =>
    art.some((one) => one.kind === 'good' && one.count !== undefined)

/**
 * The same view always gives the same, but for `counted`: the numbers stay though the tabs have
 * room.
 */
export function haulStand(ground: HaulGround, view: TableView, counted = false): HaulStand {
    const { tabs, pixel } = ground
    const seen = tabs.filter(
        ({ ring }) => !edgePast({ ...ring, x: ring.x - view.x, y: ring.y - view.y }, view)
    )
    if (!seen.some(({ chip }) => chip.haul === 'farm')) {
        return { ...NoStand, tabs: standing(seen, ground, view) ?? [] }
    }
    const placed = counted ? undefined : standing(seen, ground, view)
    if (placed) {
        return { ...NoStand, tabs: placed }
    }
    const counts = seen
        .filter(({ chip }) => chip.haul === 'farm')
        .map((tab) => countOf(tab, pixel, view))
    const [{ count }] = counts
    const farmers = seen
        .filter(({ chip }) => chip.haul === 'farmer')
        .map(({ rather: _, ...tab }) => ({ ...tab, chip: totalled(tab.chip, count) }))
    const taken = counts.map(({ at, radius }) => squareAround(at, 2 * radius))
    const farmer = standing(farmers, { ...ground, kept: [...ground.kept, ...taken] }, view)
    if (farmer && farmer.length > 0) {
        return { tabs: farmer, counts }
    }
    const [farm] = seen.filter(({ chip }) => chip.haul === 'farm')
    return { tabs: [], counts, ...(alikeOnAll(farm.chip) ? { onCard: farm.chip } : {}) }
}

function totalled(chip: BoardChip, count: number): BoardChip {
    return { ...chip, art: [...(chip.art ?? []), { kind: 'total', count }] }
}

function standing(
    tabs: readonly HaulTab[],
    ground: Omit<HaulGround, 'tabs'>,
    view: TableView
): StandingTab[] | undefined {
    const rather = tabs.flatMap((tab) => tab.rather ?? [])
    const at = tailedStand(
        { ...ground, items: tabs.map(itemOf) },
        { view, corner: zoomRowIn(view) },
        rather.length === tabs.length ? rather : undefined
    )
    return at && tabs.map((tab, index) => ({ tab, at: at[index] }))
}

export interface TailShape {
    readonly length: number
    readonly half: number
}

/** In board units. */
export interface HaulTail {
    /** From the tab's centre, in degrees. */
    readonly from: Point
    readonly turn: number
    readonly start: number
    readonly rim: TailShape
    readonly fill: TailShape
}

/** In px. */
const TailHalf = 8
const TailInset = 3
/** In px; a piece's ring is heavier, so its tail ends on it. */
const TailShort = { farm: 1, farmer: -2 } as const
/** In a chip's units. */
export const HaulRim = 2.2

export function haulTail(
    { chip, ring }: Pick<HaulTab, 'chip' | 'ring'>,
    at: Point,
    { width, height }: RectangleDimensions
): HaulTail {
    const { pixel, unit } = sizeOf(chip)
    const middle = middleOf(ring)
    const to = { x: middle.x - at.x, y: middle.y - at.y }
    const spine = Math.max(0, (width - height) / 2)
    const from = { x: Math.max(-spine, Math.min(to.x, spine)), y: 0 }
    const run = { x: to.x - from.x, y: to.y - from.y }
    const short = TailShort[chip.haul ?? 'farm'] * pixel
    const start = height / 2 - TailInset * pixel
    const length = Math.hypot(run.x, run.y) - ring.width / 2 - short - start
    const half = TailHalf * pixel
    const slant = Math.hypot(length, half)
    const line = (HaulRim * unit) / 2
    const by = (offset: number): TailShape => ({
        length: length + (offset * slant) / half,
        half: half + (offset * slant) / length
    })
    return {
        from,
        turn: (Math.atan2(run.y, run.x) * 180) / Math.PI,
        start,
        rim: by(line),
        fill: by(-line)
    }
}
