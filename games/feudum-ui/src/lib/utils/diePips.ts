import type { Point } from '@tabletop/common'
import { RegionIds, type RegionId } from '@tabletop/feudum'

/** R-4.11.1 The die stops on the stack it names, counted from the left. */
export const dieNumber = (region: RegionId) => RegionIds.indexOf(region) + 1

/** `step` is from its middle to its outer rows. */
export function pipsOf(number: number, step: number): Point[] {
    return [
        ...(number % 2 === 1 ? [{ x: 0, y: 0 }] : []),
        ...(number > 1
            ? [
                  { x: -step, y: -step },
                  { x: step, y: step }
              ]
            : []),
        ...(number > 3
            ? [
                  { x: step, y: -step },
                  { x: -step, y: step }
              ]
            : []),
        ...(number > 5
            ? [
                  { x: -step, y: 0 },
                  { x: step, y: 0 }
              ]
            : [])
    ]
}
