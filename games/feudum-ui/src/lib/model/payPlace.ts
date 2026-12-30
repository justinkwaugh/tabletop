import type { BoundingBox, Point, RectangleDimensions } from '@tabletop/common'
import type { ClearCorner } from './clearView.js'
import { goodsIn, goodsSize, type GoodsAsked } from './goodsAsked.js'
import type { PhoneHold } from './phoneLayout.svelte.js'
import { PhoneBox } from './plateRow.js'

/** In px. */
export const PayBox = {
    press: PhoneBox.press,
    picture: PhoneBox.picture,
    gap: PhoneBox.gap,
    end: 8,
    /** In the hand's place two rows just fit over a short screen's foot. */
    endInHand: 4,
    head: { upright: -4, sideways: 6 },
    side: 6,
    /** R-4.3.3 */
    overGoods: PhoneBox.gap + 6
} as const

const PayColumns = 3
/** Two across leaves a low view the width for a box of two pawns' rows beside it. */
const SlimColumns = 2
/** In px, with its glow. */
const PlayedHalf = { upright: 44, sideways: 28 } as const
/** In px, with a gap. */
const ZoomRowRoom = { width: 119, height: 47 } as const
/** In px. */
const ClearOfBox = 6
/**
 * In px: a sideways popup of characters. One wider than this would move the box once it is
 * measured.
 */
const PopupWidth = 152

/** R-4.3-H3 In px. */
export interface OwedTabRoom {
    readonly across: number
    readonly over: number
}

/** In px from the view's head and left. */
export interface PayStand {
    readonly at: 'right' | 'left' | 'map' | 'hand'
    readonly columns: number
    /** R-4.3.3 */
    readonly goodsAcross?: number
    readonly end: number
    readonly box: BoundingBox
    readonly tab?: OwedTabRoom
}

export interface PayGround {
    readonly view: RectangleDimensions
    readonly hold: PhoneHold
    readonly plate: number
    readonly presses: (columns: number) => number
    readonly strip?: number
    readonly tab?: OwedTabRoom
    /** R-4.8.2 */
    readonly fight?: boolean
    readonly under?: number
    /** R-4.3.3 */
    readonly feeding?: { readonly asked: GoodsAsked }
}

export function payBoxSize(
    presses: number,
    columns: number,
    end: number = PayBox.end,
    goods?: RectangleDimensions
): RectangleDimensions {
    const under = goods ? goods.height + PayBox.overGoods : 0
    return {
        width: payAcross(presses, columns, goods?.width) + 2 * end,
        height: payAlong(Math.ceil(presses / columns)) + under + 2 * end
    }
}

const payAlong = (count: number) => count * PayBox.press + (count - 1) * PayBox.gap

export const payAcross = (presses: number, columns: number, goods = 0): number =>
    Math.max(payAlong(Math.min(presses, columns)), goods)

export function payStands(ground: PayGround): readonly PayStand[] {
    const { tab } = ground
    const stands = standsOn(ground)
    return tab ? stands.map((stand) => ({ ...stand, tab })) : stands
}

function standsOn({
    view,
    hold,
    plate,
    presses,
    strip = 0,
    fight = false,
    under = 0,
    feeding
}: PayGround): readonly PayStand[] {
    const { press, gap, end, endInHand, head, side } = PayBox
    const asked = feeding && goodsIn(feeding.asked) > 1 ? feeding.asked : undefined
    const over = (columns: number, goodsAcross?: number) => {
        const goods = asked && goodsSize(asked, press, goodsAcross)
        const across = Math.max(
            columns,
            goods ? Math.floor((goods.width + gap) / (press + gap)) : 0
        )
        const size = payBoxSize(presses(across), across, end, goods)
        return { columns: across, end, size, ...(goodsAcross ? { goodsAcross } : {}) }
    }
    const twoKinds = asked !== undefined && asked.feeds > 0 && asked.others > 0
    const acrossIn = (most: number): number[] => {
        const from = Math.max(most, twoKinds ? asked.others : 0)
        return Array.from({ length: Math.max(1, from - SlimColumns + 1) }, (_, less) => from - less)
    }
    const fitIn = (width: number) => Math.floor((width - 2 * end + gap) / (press + gap))
    const handLeft = strip > 0 && hold === 'sideways' ? ZoomRowRoom.width : side
    const besideCard = Math.min(PayColumns, fitIn(view.width / 2 - PlayedHalf[hold] - handLeft))
    const inHandSize = payBoxSize(presses(besideCard), besideCard, endInHand)
    const overZoom = strip > 0 && hold === 'upright' ? inHandSize.height + ZoomRowRoom.height : 0
    const inHand: PayStand = {
        at: 'hand',
        columns: besideCard,
        end: endInHand,
        box: { x: handLeft, y: view.height - Math.max(strip, overZoom), ...inHandSize }
    }
    if (fight) {
        return [inHand]
    }
    if (hold === 'sideways') {
        const onMapIn = (columns: number, goodsAcross?: number): PayStand => {
            const { size, ...rest } = over(columns, twoKinds ? goodsAcross : undefined)
            return { at: 'map', ...rest, box: { x: side, y: head.sideways, ...size } }
        }
        if (feeding) {
            const [widest, ...slimmer] = acrossIn(PayColumns).map((columns) =>
                onMapIn(columns, columns)
            )
            const footOf = (columns: number) => view.height + (columns === SlimColumns ? under : 0)
            return [
                widest,
                ...slimmer.filter(
                    ({ columns, box }) =>
                        box.width < widest.box.width && box.y + box.height <= footOf(columns)
                )
            ]
        }
        return [onMapIn(PayColumns), inHand]
    }
    const most = Math.max(PayColumns, fitIn(plate))
    const forms = twoKinds
        ? [over(most), ...acrossIn(asked.others).map((columns) => over(columns, columns))]
        : [...new Set([most, PayColumns])].map((columns) => over(columns))
    return forms.flatMap(({ size, ...rest }): PayStand[] => {
        const inView = (x: number) => Math.max(0, Math.min(x, view.width - size.width))
        const left = (view.width - plate) / 2
        const y = head.upright
        return [
            { at: 'right', ...rest, box: { x: inView(left + plate - size.width), y, ...size } },
            { at: 'left', ...rest, box: { x: inView(left), y, ...size } }
        ]
    })
}

/** In px. */
export interface PayClear {
    readonly ring: { readonly from: number; readonly to: number }
    readonly left: number
    readonly head: number
}

export interface PaySpace {
    /** In px, with half the ring's size. */
    readonly x: number
    readonly y: number
    readonly half: number
    readonly reach: { readonly from: number; readonly to: number }
    readonly popup?: number
}

export interface PayPlace {
    readonly stand: PayStand
    readonly clear?: PayClear
}

const sameParts = (a: readonly unknown[], b: readonly unknown[]) =>
    a.every((part, index) => part === b[index])

export function sameStand(a: PayStand | undefined, b: PayStand | undefined): boolean {
    const parts = ({ box, columns }: Partial<PayStand> = {}) => [
        box?.x,
        box?.y,
        box?.width,
        box?.height,
        columns
    ]
    return sameParts(parts(a), parts(b))
}

export function samePayPlace(a: PayPlace | undefined, b: PayPlace | undefined): boolean {
    const parts = ({ clear }: Partial<PayPlace> = {}) => [
        clear?.ring.from,
        clear?.ring.to,
        clear?.left,
        clear?.head
    ]
    return sameStand(a?.stand, b?.stand) && sameParts(parts(a), parts(b))
}

function clearRings(
    { box, at, tab = { across: 0, over: 0 } }: PayStand,
    { y, half: ring, popup = PopupWidth }: PaySpace,
    { width }: RectangleDimensions,
    pad: number
): readonly PayClear['ring'][] {
    const half = Math.max(ring, tab.across)
    const [left, right] = [box.x - ClearOfBox - half, box.x + box.width + ClearOfBox + half]
    const [from, to] = [pad + half, width - pad - half]
    if (at === 'hand') {
        return [{ from, to }]
    }
    if (at === 'map') {
        // The popup hangs at the view's head too, so the box and it stand either side of the ring.
        return right + half + popup + 2 * pad > width ? [] : [{ from: right, to }]
    }
    return y - ring - tab.over - ClearOfBox >= box.y + box.height
        ? [{ from, to }]
        : [
              { from, to: left },
              { from: right, to }
          ]
}

export function payPlaceOf(
    stands: readonly PayStand[],
    space: PaySpace | undefined,
    view: RectangleDimensions,
    pad: number
): PayPlace | undefined {
    const [first] = stands
    if (!first || !space) {
        return first && { stand: first }
    }
    const { x, reach } = space
    const best = stands
        .flatMap((stand) =>
            clearRings(stand, space, view, pad).map((ring) => {
                const [from, to] = [Math.max(ring.from, reach.from), Math.min(ring.to, reach.to)]
                return { stand, ring, slide: Math.max(from - x, x - to, 0), fits: from <= to }
            })
        )
        .filter(({ fits }) => fits)
        .reduce<{ stand: PayStand; ring: PayClear['ring']; slide: number } | undefined>(
            (best, one) => (best && best.slide <= one.slide ? best : one),
            undefined
        )
    const stand = best?.stand ?? first
    const { box, at } = stand
    return {
        stand,
        clear: {
            ring: best?.ring ?? { from: pad + space.half, to: view.width - pad - space.half },
            left: at === 'map' ? box.x + box.width : 0,
            head: at === 'right' || at === 'left' ? Math.max(0, box.y + box.height) : 0
        }
    }
}

export interface PayClearing extends ClearCorner {
    readonly stand: PayStand
}

/** A pawn left out is worse than two spaces' tabs in one box. */
export function payClearing(
    stands: readonly PayStand[],
    from: Point,
    read: (stand: PayStand, most?: number) => ClearCorner,
    stood?: PayStand
): PayClearing | undefined {
    const far = ({ at }: PayClearing) => Math.hypot(at.x - from.x, at.y - from.y)
    const better = (one: PayClearing, other: PayClearing): boolean => {
        if (one.cost !== other.cost) {
            return one.cost < other.cost
        }
        return one.clear && one.stand.columns === other.stand.columns && far(one) < far(other)
    }
    let best: PayClearing | undefined
    const others = stands.filter((stand) => stand !== stood)
    for (const stand of stood ? [stood, ...others] : others) {
        if (best?.clear && best.hidden === 0 && stand.columns < best.stand.columns) {
            break
        }
        const one = { ...read(stand, best?.cost), stand }
        if (one.clear && ((one.hidden === 0 && far(one) === 0) || stand === stood)) {
            return one
        }
        if (!best || better(one, best)) {
            best = one
        }
    }
    return best
}
