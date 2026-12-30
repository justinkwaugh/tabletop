import type { BoundingBox, Point } from '@tabletop/common'
import type { BoardChip } from './boardOffer.js'
import { twoWayAt } from './chipPairs.js'
import { sizeOf } from './chipSize.js'
import { chipLayout } from './spaceChips.js'
import { holds, meets } from './boxes.js'

/** In px. */
export interface ChipRoom {
    readonly clear: readonly BoundingBox[]
    readonly within: readonly BoundingBox[]
    readonly step: number
}

export interface StandingBoard {
    readonly box: BoundingBox
    readonly unit: number
}

export function inTheView(one: BoundingBox, { box, unit }: StandingBoard): BoundingBox {
    return {
        x: box.x + one.x * unit,
        y: box.y + one.y * unit,
        width: one.width * unit,
        height: one.height * unit
    }
}

/** In px: half a chip's rim stands outside its shape. */
const Rim = 2

export function pairPresses(
    chips: readonly [BoardChip, BoardChip],
    centre: Point,
    board: StandingBoard
): BoundingBox[] {
    const at = twoWayAt(...chips)
    return chips.map((chip, index) => {
        const { width, height } = chipLayout(chip)
        const tall = Math.max(height, 2 * sizeOf(chip).press)
        const shape = { x: centre.x + at[index] - width / 2, y: centre.y - tall / 2, width }
        const { x, y, ...size } = inTheView({ ...shape, height: tall }, board)
        return {
            x: x - Rim,
            y: y - Rim,
            width: size.width + 2 * Rim,
            height: size.height + 2 * Rim
        }
    })
}

/** The error of a place read in floating point. */
const Hair = 0.01

function places(least: number, most: number, step: number): number[] {
    return most < least
        ? []
        : [
              ...Array.from(
                  { length: Math.ceil((most - least) / step) },
                  (_, index) => least + index * step
              ),
              most
          ]
}

export function clearShift(
    boxes: readonly BoundingBox[],
    { clear, within, step }: ChipRoom
): Point {
    const still = { x: 0, y: 0 }
    const standsAt = (area: BoundingBox, { x, y }: Point) =>
        boxes.every((box) => {
            const there = { ...box, x: box.x + x, y: box.y + y }
            return holds(area, there, Hair) && !clear.some((other) => meets(there, other, Hair))
        })
    if (boxes.length === 0 || within.some((area) => standsAt(area, still))) {
        return still
    }
    const left = Math.min(...boxes.map(({ x }) => x))
    const right = Math.max(...boxes.map(({ x, width }) => x + width))
    const top = Math.min(...boxes.map(({ y }) => y))
    const bottom = Math.max(...boxes.map(({ y, height }) => y + height))
    for (const area of within) {
        const across = [0, ...places(area.x - left, area.x + area.width - right, step)]
        const down = [0, ...places(area.y - top, area.y + area.height - bottom, step)]
        const nearest = across
            .flatMap((x) => down.map((y) => ({ x, y })))
            .toSorted((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))
            .find((shift) => standsAt(area, shift))
        if (nearest) {
            return nearest
        }
    }
    return still
}
