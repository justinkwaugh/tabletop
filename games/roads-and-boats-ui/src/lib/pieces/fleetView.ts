import type { TransporterKind } from '@tabletop/roads-and-boats'
import { SILHOUETTES } from './silhouettes.js'

const EDGE = 1.2
const ROOM = 5

// A piece drawn on its own, so many pixels wide. A unit is one pixel in the measure of its path.
export function fleetView(kind: TransporterKind, width: number) {
    const shape = SILHOUETTES[kind]
    const unit = shape.width / width
    return {
        shape,
        unit,
        deep: Math.max(2, Math.min(5, width / 16)) * unit,
        frame: {
            width: width + ROOM,
            height: shape.height / unit + ROOM,
            viewBox: [
                -EDGE * unit,
                -EDGE * unit,
                shape.width + ROOM * unit,
                shape.height + ROOM * unit
            ].join(' ')
        }
    }
}
