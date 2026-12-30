import type { RectangleDimensions } from '@tabletop/common'

/**
 * The scaling wrapper's own rule for its plus and minus: about so much of the table's own size a
 * press.
 */
const StepShare = 0.15
/** In steps. */
const Near = 0.001

export type ZoomWay = 'in' | 'out'

export interface ZoomedAt {
    /** Of its own size. */
    readonly scale: number
    readonly least: number
}

export const leastScaleOf = (view: RectangleDimensions, table: RectangleDimensions): number =>
    Math.min(view.width / table.width, view.height / table.height, 1)

export function nextZoom({ scale, least }: ZoomedAt, way: ZoomWay): number | undefined {
    const steps = Math.floor((1 - least) / StepShare)
    if (!(steps > 0)) {
        return undefined
    }
    const step = (1 - least) / steps
    const place = (scale - least) / step
    const nearest = Math.round(place)
    const stands = Math.abs(place - nearest) < Near
    const next =
        way === 'in'
            ? stands
                ? nearest + 1
                : Math.ceil(place)
            : stands
              ? nearest - 1
              : Math.floor(place)
    return next >= 0 && next <= steps ? least + step * next : undefined
}
