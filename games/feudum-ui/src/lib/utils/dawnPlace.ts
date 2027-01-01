import type { PhoneHold } from '$lib/model/phoneLayout.svelte.js'
import { matHeight, MatSizes } from '$lib/model/matLayout.js'
import { ActionCards } from '@tabletop/feudum'
import {
    emptyHandPlace,
    emptyHandStrip,
    fanFits,
    fanRoom,
    handGeometry,
    PouchColumn,
    uprightHandPlace,
    UprightOverView
} from './handLayout.js'

export interface DawnRow {
    /** In px. */
    readonly width: number
    readonly hold?: PhoneHold
    readonly carousel: boolean
    readonly column?: number
    readonly writs: number
    readonly over: boolean
    /** R-6.1 After the last dawn no hand comes. */
    readonly last?: boolean
}

/** The hand's own line and margin under its cards, in px. */
const Under = { fan: 6, tablet: PouchColumn + 6, upright: 44 + 6, sideways: 16 + 3 } as const
const MatRoom = { margin: 8, aside: 12, over: 6 } as const

export function dawnPlace({
    width,
    hold,
    carousel,
    column,
    writs,
    over,
    last = false
}: DawnRow): number {
    if (last && !hold) {
        return over ? emptyHandStrip(width, 1) : emptyHandPlace(width, 1)
    }
    const upright = hold === 'upright'
    const fan = !carousel && fanFits(width)
    const size = fan ? MatSizes.desk : MatSizes.phone
    const mat = writs > 0 && !last
    const wide = hold === 'sideways' ? 1 : writs
    const matWidth = wide * (size.writ + size.gap) - size.gap + 2 * size.rim.inline
    const beside = width - matWidth - MatRoom.margin - MatRoom.aside
    const wraps = mat && fan && beside < fanRoom(ActionCards.length)
    const { rowHeight, overView } = handGeometry(
        {
            carousel: !fan,
            ...(hold ? { hold } : {}),
            width: mat && fan && !wraps ? beside : width,
            ...(column === undefined ? {} : { column }),
            drafting: true,
            matOver: upright && mat
        },
        ActionCards.length,
        0,
        () => false
    )
    const under = fan ? Under.fan : Under[hold ?? 'tablet']
    const least = upright ? uprightHandPlace(width) + UprightOverView : 0
    const standsUp = over || (upright && mat) ? 0 : overView
    const hand = Math.max(rowHeight + under, least) - standsUp
    if (!mat) {
        return hand
    }
    if (upright) {
        return hand + MatRoom.over + matHeight(size)
    }
    const matRow = matHeight(size) + MatRoom.margin
    return wraps ? hand + MatRoom.over + matRow : Math.max(hand, matRow)
}
