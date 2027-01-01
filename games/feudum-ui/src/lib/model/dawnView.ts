import type { BoundingBox, Point, RectangleDimensions } from '@tabletop/common'
import { TableArea } from '$lib/utils/boardGeometry.js'
import { onTheTable, shortestSlide, type FrameRoom, type MapWindow } from './heldMap.js'
import { unionOfBoxes } from './packedChips.js'
import type { MapShown, OverTheFoot, SeenTab, TableShown } from './stageView.js'
import { meets } from './boxes.js'

/** The scaling wrapper's own slide, and a frame more. */
export const ViewSlideSeconds = 0.2

export interface DawnView {
    begin(): void
    along(): ViewAlong | undefined
    alongTheTable(from?: Point): TableAlong | undefined
    /** Px for each board unit. */
    shownScale(): number | undefined
    /** At the size the table has, or takes there. */
    slideTo(corner: Point, scale?: number): void
    showStage(
        tabsAt: (table: TableShown) => readonly SeenTab[],
        viewer: string | undefined,
        stays: boolean
    ): TableShown | undefined
    standAtStage(
        tabsAt: (table: TableShown) => readonly SeenTab[],
        viewer: string | undefined
    ): TableShown | undefined
    goWith(walk: WalkedPiece): void
    leaveWalk(): void
}

export interface WalkedPiece {
    readonly piece: string
    /** In board units. */
    readonly at: Point
    /** From 0 to 1. */
    readonly along: number
    /** R-4.2.2 */
    readonly rides?: boolean
    /** No frame need have drawn it there. */
    readonly passed?: readonly Point[]
}

export interface TableAlong {
    readonly scale: number
    readonly view?: ViewAlong
    readonly covered?: BoundingBox
}

export interface ViewStop {
    readonly corner?: Point
    readonly shows: readonly number[]
}

export interface DeskView {
    readonly whole: FrameRoom
    /** In board units. */
    readonly row: RectangleDimensions
}

/** So many ways to stop as seldom are weighed for the shortest slides. */
const MostWays = 40
/** The stops whose every order is weighed; while more are left, the nearest comes next. */
const MostOrders = 5

const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

export class ViewAlong {
    constructor(
        private corner: Point,
        private readonly rooms: readonly (readonly FrameRoom[])[],
        private readonly view: MapWindow,
        private readonly desk?: DeskView
    ) {}

    get stands(): Point {
        return this.corner
    }

    shownFrom(corner: Point, { zoomRow, strip }: OverTheFoot): MapShown {
        const { width, scale } = this.view
        const height = this.view.height - strip
        const { x, y } = onTheTable(corner, this.view)
        return {
            view: { x, y, width, height },
            zoomRow: { x, y: y + height - zoomRow.height, ...zoomRow },
            scale
        }
    }

    shows(box: BoundingBox): boolean {
        return this.slide(box) === this.corner
    }

    holds(box: BoundingBox): boolean {
        return this.slide(box) !== undefined
    }

    bring(boxes: readonly BoundingBox[]): Point | undefined {
        for (const box of boxes) {
            const to = this.slide(box)
            if (to) {
                return this.moveTo(to)
            }
        }
        const last = boxes.at(-1)
        return (
            last &&
            this.moveTo(
                onTheTable(
                    {
                        x: last.x + (last.width - this.view.width) / 2,
                        y: last.y + (last.height - this.view.height) / 2
                    },
                    this.view
                )
            )
        )
    }

    stops(boxes: readonly BoundingBox[]): readonly ViewStop[] {
        const waits = new Set(boxes.keys())
        const stops: ViewStop[] = []
        for (const group of this.fewestGroups(boxes)) {
            if (group.every((index) => !waits.has(index))) {
                continue
            }
            const corner = this.bring([unionOfBoxes(group.map((index) => boxes[index]))])
            const shows = [...waits].filter(
                (index) => group.includes(index) || this.slide(boxes[index]) === this.corner
            )
            for (const index of shows) {
                waits.delete(index)
            }
            stops.push({ ...(corner ? { corner } : {}), shows })
        }
        return stops
    }

    private fewestGroups(boxes: readonly BoundingBox[]): readonly (readonly number[])[] {
        const groups = this.groupsHeld(boxes)
        const ways: (readonly number[])[][] = []
        const look = (chosen: readonly (readonly number[])[], most: number) => {
            const next = [...boxes.keys()].find((index) =>
                chosen.every((group) => !group.includes(index))
            )
            if (next === undefined) {
                ways.push([...chosen])
            } else if (chosen.length < most) {
                for (const group of groups.filter((one) => one.includes(next))) {
                    if (ways.length < MostWays) {
                        look([...chosen, group], most)
                    }
                }
            }
        }
        for (let most = 1; ways.length === 0 && most <= boxes.length; most += 1) {
            look([], most)
        }
        const routes = ways.map((way) => this.shortestRoute(this.corner, way, boxes))
        return routes.toSorted((a, b) => a.far - b.far).at(0)?.way ?? []
    }

    private groupsHeld(boxes: readonly BoundingBox[]): readonly (readonly number[])[] {
        const all = [...boxes.keys()]
        if (this.holds(unionOfBoxes(boxes))) {
            return [all]
        }
        const found = new Map<string, readonly number[]>()
        const starts = all.flatMap((left) => all.map((top) => [boxes[left], boxes[top]] as const))
        for (const [left, top] of starts) {
            for (const across of [1, -1] as const) {
                for (const down of [1, -1] as const) {
                    const past = (box: BoundingBox) =>
                        across * (box.x - left.x) >= 0 && down * (box.y - top.y) >= 0
                    const nearest = all
                        .filter((index) => past(boxes[index]))
                        .sort(
                            (a, b) =>
                                across * (boxes[a].x - boxes[b].x) ||
                                down * (boxes[a].y - boxes[b].y)
                        )
                    const group = this.heldOf(nearest, boxes).sort((a, b) => a - b)
                    if (group.length > 0) {
                        found.set(group.join(' '), group)
                    }
                }
            }
        }
        const alone = all.filter((index) => !this.holds(boxes[index])).map((index) => [index])
        const groups = [...found.values(), ...alone]
        return groups.filter(
            (group) =>
                !groups.some(
                    (other) =>
                        other.length > group.length && group.every((index) => other.includes(index))
                )
        )
    }

    private heldOf(order: readonly number[], boxes: readonly BoundingBox[]): number[] {
        let held: BoundingBox | undefined
        return order.filter((index) => {
            const both = unionOfBoxes(held ? [held, boxes[index]] : [boxes[index]])
            if (!this.holds(both)) {
                return false
            }
            held = both
            return true
        })
    }

    private shortestRoute(
        from: Point,
        way: readonly (readonly number[])[],
        boxes: readonly BoundingBox[]
    ): { readonly way: readonly (readonly number[])[]; readonly far: number } {
        if (way.length === 0) {
            return { way, far: 0 }
        }
        const nexts = way.map((group, index) => {
            const to = this.slide(unionOfBoxes(group.map((one) => boxes[one])), from) ?? this.corner
            return { group, to, away: far(from, to), others: way.toSpliced(index, 1) }
        })
        const tried =
            way.length > MostOrders ? nexts.toSorted((a, b) => a.away - b.away).slice(0, 1) : nexts
        const routes = tried.map(({ group, to, away, others }) => {
            const rest = this.shortestRoute(to, others, boxes)
            return { way: [group, ...rest.way], far: away + rest.far }
        })
        return routes.reduce((best, one) => (one.far < best.far ? one : best))
    }

    keep(box: BoundingBox): Point {
        this.corner = this.slide(box) ?? this.corner
        return this.corner
    }

    private moveTo(to: Point): Point | undefined {
        const { x, y } = this.corner
        this.corner = to
        return x === to.x && y === to.y ? undefined : to
    }

    private slide(box: BoundingBox, from = this.corner): Point | undefined {
        const slides = this.rooms.flatMap(
            (rooms) => shortestSlide(from, box, rooms, this.view) ?? []
        )
        const clear = slides.filter((to) => !this.underTheRow(box, to))
        // Whole in the view with a lesser margin, it needs no slide.
        return clear.find((to) => to === from) ?? clear.at(0) ?? this.edgeWith(box, from)
    }

    private underTheRow(box: BoundingBox, { x, y }: Point): boolean {
        if (!this.desk) {
            return false
        }
        const { row } = this.desk
        return meets(box, { x, y: y + this.view.height - row.height, ...row })
    }

    private edgeWith(box: BoundingBox, from: Point): Point | undefined {
        if (!this.desk) {
            return undefined
        }
        const left = onTheTable({ x: TableArea.x, y: from.y }, this.view)
        const edge = left.x === from.x && left.y === from.y ? from : left
        const to = shortestSlide(edge, box, [this.desk.whole], this.view)
        return to?.x === edge.x ? to : undefined
    }
}
