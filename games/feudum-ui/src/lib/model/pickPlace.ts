import type { BoundingBox, Point, RectangleDimensions } from '@tabletop/common'
import { SpaceRingFrame } from '$lib/utils/boardGeometry.js'
import { holds, middleOf } from './boxes.js'
import { unionOfBoxes } from './packedChips.js'

export interface LitPlace {
    readonly box: BoundingBox
    readonly own: boolean
}

/** In board units. */
export interface PickPlace {
    readonly anchors: readonly BoundingBox[]
    readonly picked?: readonly BoundingBox[]
    readonly lit: readonly LitPlace[]
}

/** In board units. */
export interface PlaceRoom extends RectangleDimensions {
    readonly clear: BoundingBox
    readonly close?: BoundingBox
    readonly corner: RectangleDimensions
    readonly table: BoundingBox
    readonly from?: Point
    readonly head?: number
}

function anchorOf(anchors: readonly BoundingBox[], { clear }: PlaceRoom): BoundingBox | undefined {
    return anchors.reduce<BoundingBox | undefined>((held, box) => {
        const both = held ? unionOfBoxes([held, box]) : box
        return !held || (both.width <= clear.width && both.height <= clear.height) ? both : held
    }, undefined)
}

function sideOf(lit: readonly LitPlace[], middle: number): LitPlace[] {
    const left = lit.filter(({ box }) => middleOf(box).x < middle)
    const right = lit.filter(({ box }) => middleOf(box).x >= middle)
    return left.length >= right.length ? left : right
}

interface Whole {
    readonly whole: readonly number[]
}

const mostWhole = (a: Whole, b: Whole): number =>
    b.whole.map((count, index) => count - a.whole[index]).find((more) => more !== 0) ?? 0

const meanAcross = (boxes: readonly BoundingBox[]): number =>
    boxes.reduce((sum, box) => sum + middleOf(box).x, 0) / boxes.length

function within(at: number, size: number, from: number, all: number): number {
    return size >= all ? from - (size - all) / 2 : Math.max(from, Math.min(at, from + all - size))
}

export function placedWindow({ anchors, lit }: PickPlace, room: PlaceRoom): BoundingBox {
    const { width, height, clear, close = clear, corner, table, from, head } = room
    const anchor = anchorOf(anchors, room)
    const side = anchor || from ? lit : sideOf(lit, table.x + table.width / 2)
    const wanted = anchor
        ? side.filter(({ own }) => own).map(({ box }) => box)
        : side.map(({ box }) => box)
    const all = lit.map(({ box }) => box)
    const about = middleOf(anchor ?? unionOfBoxes(wanted.length > 0 ? wanted : [table]))
    const placed = ({ x, y }: Point): Point => ({
        x: within(x, width, table.x, table.width),
        y: within(y, height, table.y, table.height)
    })
    const start = placed({
        x: about.x - clear.x - clear.width / 2,
        y: about.y - clear.y - clear.height / 2
    })
    const near = head === undefined ? start : placed({ x: start.x, y: head })
    const partAt = (part: BoundingBox, { x, y }: Point): BoundingBox => ({
        ...part,
        x: x + part.x,
        y: y + part.y
    })
    const wholeAt = (part: BoundingBox, at: Point) => {
        const shown = partAt(part, at)
        const cornerTop = at.y + height - corner.height
        const cornerRight = at.x + corner.width
        return (box: BoundingBox) =>
            holds(shown, box) && !(box.x < cornerRight && box.y + box.height > cornerTop)
    }
    const boxes = anchor ? [...all, anchor] : all
    const parts = [clear, close]
    const across = boxes.flatMap((box) => [
        ...parts.flatMap((part) => [box.x - part.x, box.x + box.width - part.x - part.width]),
        box.x - corner.width
    ])
    const down = boxes.flatMap((box) => [
        ...parts.flatMap((part) => [box.y - part.y, box.y + box.height - part.y - part.height]),
        box.y + box.height - height + corner.height
    ])
    const stands = from ? placed(from) : near
    const xs = [...new Set([start.x, stands.x, ...across.map((x) => placed({ x, y: 0 }).x)])]
    const ys = [...new Set([start.y, stands.y, ...down.map((y) => placed({ x: 0, y }).y)])]
    const scored = xs
        .flatMap((x) => ys.map((y) => ({ x, y })))
        .filter((at) => !anchor || holds(partAt(clear, at), anchor))
        .map((at) => {
            const [clearly, closely] = parts.map((part) => wholeAt(part, at))
            const shown = all.filter(closely)
            return {
                at,
                whole: [
                    anchor && clearly(anchor) ? 1 : 0,
                    wanted.filter(closely).length,
                    shown.length,
                    wanted.filter(clearly).length,
                    all.filter(clearly).length
                ],
                along: from && shown.length > 0 ? meanAcross(shown) : 0,
                shift: Math.hypot(at.x - stands.x, at.y - stands.y)
            }
        })
        .toSorted((a, b) => mostWhole(a, b) || a.shift - b.shift)
    const [most] = scored
    const asMany = scored.filter((one) => mostWhole(one, most) === 0)
    const leftmost = Math.min(...asMany.map(({ along }) => along))
    const best = asMany.find(({ along }) => along - leftmost <= SpaceRingFrame)
    const { x, y } = best?.at ?? start
    return { x, y, width, height }
}
