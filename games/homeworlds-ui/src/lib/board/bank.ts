import type { Point } from '@tabletop/common'
import type { PyramidSize } from '@tabletop/homeworlds'
import { hull } from './hull.js'
import { BANK_YAW, nestLift, type TowerPlacement } from './layout.js'
import { roundedOutline, starFootprint } from './marks.js'
import { PYRAMID_BASE, PYRAMID_HEIGHT } from './pyramid.js'
import { onTable, type BoardView } from './view.js'

// How far a tower's mark stands off its footprint, in table units.
export const TOWER_MARGIN = 7

// A tower of `count` pyramids of one size, nested, from the table to its tip.
export function towerHeight(size: PyramidSize, count: number): number {
    return PYRAMID_HEIGHT[size] + Math.max(0, count - 1) * nestLift(size, size)
}

// Round a tower's footprint, on the table.
export function towerMark(tower: TowerPlacement): Point[] {
    return roundedOutline(starFootprint(tower, tower.size, BANK_YAW), TOWER_MARGIN)
}

// The tower as seen on screen, its mark round its foot, the top pyramid's raised base and its tip:
// what a tap on it may land on.
export function towerOutline(view: BoardView, tower: TowerPlacement, count: number): Point[] {
    const base = onTable(view, tower.x, tower.y)
    const foot = towerMark(tower).map((point) => onTable(view, point.x, point.y))
    const lift = (towerHeight(tower.size, count) - PYRAMID_HEIGHT[tower.size]) * view.rise
    return hull([
        ...foot,
        ...foot.map((point) => ({ x: point.x, y: point.y - lift })),
        { x: base.x, y: base.y - towerHeight(tower.size, count) * view.rise - TOWER_MARGIN }
    ])
}

// Where a tower's count sits on screen: on its near right, just over the tip of the tower in front
// of it, on the part of the tower that one leaves in view, so it reads as its own. Seen from
// above, nothing stands in front, and it sits on the base's near right corner.
export function badgeSpot(
    view: BoardView,
    towers: readonly { tower: TowerPlacement; count: number }[],
    tower: TowerPlacement,
    count: number
): Point {
    if (view.flat) {
        const reach = PYRAMID_BASE[tower.size] * 0.42
        return onTable(view, tower.x + reach, tower.y - reach)
    }
    const base = onTable(view, tower.x, tower.y)
    const tip = base.y - towerHeight(tower.size, count) * view.rise
    const fronts = towers
        .filter(
            (other) =>
                other.count > 0 &&
                other.tower.color === tower.color &&
                onTable(view, other.tower.x, other.tower.y).y > base.y
        )
        .map(
            (other) =>
                onTable(view, other.tower.x, other.tower.y).y -
                towerHeight(other.tower.size, other.count) * view.rise
        )
    // Never over its own tip, where a short tower stands behind a tall one.
    const y = Math.max(Math.min(base.y, ...fronts) - BADGE_ABOVE_FRONT, tip + BADGE_BELOW_TIP)
    // The tower's half-width this far below its tip.
    const half = (PYRAMID_BASE[tower.size] * (Math.cos(BANK_YAW) + Math.sin(BANK_YAW))) / 2
    const width = Math.min(half, ((y - tip) * half) / (PYRAMID_HEIGHT[tower.size] * view.rise))
    return { x: base.x + width / 2, y }
}

const BADGE_ABOVE_FRONT = 10
const BADGE_BELOW_TIP = 17
