import type { PhoneHold } from '$lib/model/phoneLayout.svelte.js'
import { TableArea } from '$lib/utils/boardGeometry.js'
import type { RectangleDimensions } from '@tabletop/common'
import { heldScaleOf } from './heldMap.js'

/**
 * In board units. Held sideways the table's whole fit draws the band smaller, so there it is
 * deeper: just enough for the whole table to stand clear above the zoom row.
 */
const ZoomRowBands = { upright: 128, sideways: 210 } as const satisfies Record<PhoneHold, number>

export function zoomRowBandOf(hold: PhoneHold): number {
    return ZoomRowBands[hold]
}

/**
 * docs/game-ui-layout.md: below this whole fit a phone's targets are too small to tap, so the
 * scaling wrapper rests at a cover fit that fills the view and pans to the rest.
 */
const CoverBelowScale = 0.2

export function restScaleOf({ width, height }: RectangleDimensions, hold?: PhoneHold): number {
    if (!hold) {
        return Math.min(Math.max(0, height / TableArea.height), 1)
    }
    if (hold === 'sideways') {
        return heldScaleOf({ width, height })
    }
    const across = Math.max(0, width / TableArea.width)
    const down = Math.max(0, height / (TableArea.height + zoomRowBandOf(hold)))
    const whole = Math.min(across, down, 1)
    // An unmeasured view has nothing to cover.
    return whole >= CoverBelowScale || whole === 0 ? whole : Math.min(Math.max(across, down), 1)
}

/**
 * On a desk a hair under the height's fit, so a view narrower than the table rests at the height
 * and pans across, and one wider rests whole at the height.
 */
export function coverBelowScaleOf(view: RectangleDimensions, hold?: PhoneHold): number {
    return hold ? CoverBelowScale : restScaleOf(view) * (1 - 1e-6)
}
