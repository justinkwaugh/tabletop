import type { Point } from '@tabletop/common'
import type { SpaceId } from '@tabletop/feudum'

/**
 * R-1.2.1 Apart from the rest of the geometry, which loads the art, so that what only names a space
 * loads none.
 */
export const SpaceCentres: Record<SpaceId, Point> = {
    'space.sea.1': { x: 578, y: 266 },
    'space.sea.2': { x: 504, y: 421 },
    'space.sea.3': { x: 972, y: 397 },
    'space.island.1': { x: 733, y: 386 },
    'space.island.2': { x: 866, y: 517 },
    'space.island.3': { x: 547, y: 606 },
    'space.island.4': { x: 702, y: 708 },
    'space.forest.1': { x: 825, y: 240 },
    'space.forest.2': { x: 1118, y: 272 },
    'space.forest.3': { x: 1327, y: 377 },
    'space.desert.1': { x: 1079, y: 559 },
    'space.desert.2': { x: 950, y: 735 },
    'space.desert.3': { x: 1182, y: 692 },
    'space.desert.4': { x: 1388, y: 575 },
    'space.desert.5': { x: 1561, y: 692 },
    'space.badlands.1': { x: 1429, y: 223 },
    'space.badlands.2': { x: 1650, y: 278 },
    'space.badlands.3': { x: 1532, y: 420 },
    'space.badlands.4': { x: 1729, y: 482 },
    'space.badlands.5': { x: 1801, y: 654 },
    'space.mountain.1': { x: 1922, y: 230 },
    'space.mountain.2': { x: 1987, y: 444 }
}
