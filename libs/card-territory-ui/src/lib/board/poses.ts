import { Facing } from '@tabletop/card-territory'
import { headingOf, STANDING_YAW } from './geometry.js'
import type { PyramidPose } from './pyramid.js'

// How a pyramid rests for each way it can point: standing as a star, or lying as a ship.
export function poseOfFacing(facing: Facing): PyramidPose {
    return facing === Facing.Up
        ? { kind: 'star', yaw: STANDING_YAW, lift: 0 }
        : { kind: 'ship', heading: headingOf(facing) }
}
