import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { AxialCoordinates, Hydratable } from '@tabletop/common'
import { AXES, NEIGHBOURS, opposite, POINT_COUNT, POINTS, pointIndex, STEP } from './geometry.js'
import { BIRD_COUNT, BirdColor, birdColor, birdIdsOf, BirdId, otherColor } from './birds.js'

// A bird on a point. Empty points are not stored: the sky's points are POINTS. `heading` is the
// direction it last flew (an index into DIRECTIONS), kept for showing the way it points; a bird
// that has not flown has none.
export type BoardBird = Type.Static<typeof BoardBird>
export const BoardBird = Type.Object({
    id: BirdId,
    coords: AxialCoordinates,
    heading: Type.Optional(Type.Integer({ minimum: 0, maximum: 5 }))
})

export type VoloBoard = Type.Static<typeof VoloBoard>
export const VoloBoard = Type.Object({
    birds: Type.Array(BoardBird, { maxItems: BIRD_COUNT })
})

// A straight line of one colour's birds (in order along its axis) flying `distance` points in
// one of the six directions (an index into DIRECTIONS).
export type Flight = {
    line: AxialCoordinates[]
    direction: number
    distance: number
}

const VoloBoardValidator = Compile(VoloBoard)

const EMPTY = -1

// Which bird stands on each point, by point index; rebuilt after every change to the board.
const occupancyCache = new WeakMap<HydratedVoloBoard, Int16Array>()

export class HydratedVoloBoard extends Hydratable<typeof VoloBoard> implements VoloBoard {
    declare birds: BoardBird[]

    constructor(data: VoloBoard) {
        super(data, VoloBoardValidator)
    }

    private occupancy(): Int16Array {
        const known = occupancyCache.get(this)
        if (known !== undefined) return known
        const occupancy = new Int16Array(POINT_COUNT).fill(EMPTY)
        for (const bird of this.birds) {
            const index = pointIndex(bird.coords)
            if (index === undefined) throw Error(`Bird ${bird.id} is off the sky`)
            occupancy[index] = bird.id
        }
        occupancyCache.set(this, occupancy)
        return occupancy
    }

    private changed() {
        occupancyCache.delete(this)
    }

    birdAt(coords: AxialCoordinates): number | undefined {
        const index = pointIndex(coords)
        if (index === undefined) return undefined
        const id = this.occupancy()[index]
        return id === EMPTY ? undefined : id
    }

    isVacant(coords: AxialCoordinates): boolean {
        const index = pointIndex(coords)
        return index !== undefined && this.occupancy()[index] === EMPTY
    }

    onBoard(id: number): boolean {
        return this.birds.some((bird) => bird.id === id)
    }

    countOf(color: BirdColor): number {
        return this.birds.filter((bird) => birdColor(bird.id) === color).length
    }

    // The next bird of a colour to enter the sky: the lowest number not on the board.
    nextBirdOf(color: BirdColor): number | undefined {
        return birdIdsOf(color).find((id) => !this.onBoard(id))
    }

    add(id: number, coords: AxialCoordinates) {
        if (!this.isVacant(coords)) throw Error(`No vacant point at ${coords.q},${coords.r}`)
        if (this.onBoard(id)) throw Error(`Bird ${id} is already in the sky`)
        this.birds.push({ id, coords: { q: coords.q, r: coords.r } })
        this.changed()
    }

    remove(ids: readonly number[]) {
        this.birds = this.birds.filter((bird) => !ids.includes(bird.id))
        this.changed()
    }

    // Moves every bird of a flight to its new point; returns the moved birds' numbers in line order.
    fly(flight: Flight): number[] {
        const ids = flight.line.map((coords) => {
            const id = this.birdAt(coords)
            if (id === undefined) throw Error(`No bird at ${coords.q},${coords.r}`)
            return id
        })
        const targets = flightTargets(flight)
        for (const bird of this.birds) {
            const at = ids.indexOf(bird.id)
            if (at >= 0) {
                bird.coords = { ...targets[at] }
                bird.heading = flight.direction
            }
        }
        this.changed()
        return ids
    }

    private colorAt(occupancy: Int16Array, index: number): BirdColor | undefined {
        const id = occupancy[index]
        return id === EMPTY ? undefined : birdColor(id)
    }

    // A colour's flocks: groups of its birds joined along the lines, as point indices.
    flocks(color: BirdColor): number[][] {
        return this.components(
            this.occupancy(),
            (occupancy, index) => this.colorAt(occupancy, index) === color
        )
    }

    // The regions of a colour: groups of points joined through vacant points and that colour's
    // birds. Only regions holding at least one of its birds are returned, as those birds' numbers.
    regionsOf(color: BirdColor): number[][] {
        return this.regionAreasOf(color).map((area) => area.birds)
    }

    // The same regions with every point each covers, vacant or not.
    regionAreasOf(color: BirdColor): { points: AxialCoordinates[]; birds: number[] }[] {
        const occupancy = this.occupancy()
        return this.components(
            occupancy,
            (occ, index) => occ[index] === EMPTY || this.colorAt(occ, index) === color
        )
            .map((points) => ({
                points: points.map((index) => ({ ...POINTS[index] })),
                birds: points
                    .filter((index) => this.colorAt(occupancy, index) === color)
                    .map((index) => occupancy[index])
            }))
            .filter((area) => area.birds.length > 0)
    }

    private components(
        occupancy: Int16Array,
        inside: (occupancy: Int16Array, index: number) => boolean
    ): number[][] {
        const seen = new Uint8Array(POINT_COUNT)
        const groups: number[][] = []
        for (let start = 0; start < POINT_COUNT; start++) {
            if (seen[start] || !inside(occupancy, start)) continue
            const group = [start]
            seen[start] = 1
            for (let at = 0; at < group.length; at++) {
                for (const next of NEIGHBOURS[group[at]]) {
                    if (!seen[next] && inside(occupancy, next)) {
                        seen[next] = 1
                        group.push(next)
                    }
                }
            }
            groups.push(group)
        }
        return groups
    }

    // Points reached from `color`'s birds through vacant points and its own birds.
    private openTo(occupancy: Int16Array, color: BirdColor): Uint8Array {
        const reached = new Uint8Array(POINT_COUNT)
        const queue: number[] = []
        for (let index = 0; index < POINT_COUNT; index++) {
            if (this.colorAt(occupancy, index) === color) {
                reached[index] = 1
                queue.push(index)
            }
        }
        for (let at = 0; at < queue.length; at++) {
            for (const next of NEIGHBOURS[queue[at]]) {
                const nextColor = this.colorAt(occupancy, next)
                if (!reached[next] && (nextColor === undefined || nextColor === color)) {
                    reached[next] = 1
                    queue.push(next)
                }
            }
        }
        return reached
    }

    // Where a colour may add a bird: a vacant point next to none of its birds and with an open
    // path to them (not in a region the opponent controls). With no birds in the sky, any vacant
    // point not next to one is open.
    placements(color: BirdColor): AxialCoordinates[] {
        const occupancy = this.occupancy()
        const open = this.openTo(occupancy, color)
        const hasBirds = this.countOf(color) > 0
        return POINTS.filter(
            (_, index) =>
                occupancy[index] === EMPTY &&
                (open[index] || !hasBirds) &&
                !NEIGHBOURS[index].some((next) => this.colorAt(occupancy, next) === color)
        )
    }

    // Vacant points the other colour has no open path to: a colour's own regions.
    ownRegionPoints(color: BirdColor): AxialCoordinates[] {
        const occupancy = this.occupancy()
        const theirs = this.openTo(occupancy, otherColor(color))
        return POINTS.filter((_, index) => occupancy[index] === EMPTY && !theirs[index])
    }

    // Every straight line of a colour's birds: single birds once, and every run of two or more
    // birds in a row along each of the three axes, in order along the axis.
    lines(color: BirdColor): { points: number[]; axis: number }[] {
        const occupancy = this.occupancy()
        const lines: { points: number[]; axis: number }[] = []
        for (let index = 0; index < POINT_COUNT; index++) {
            if (this.colorAt(occupancy, index) !== color) continue
            lines.push({ points: [index], axis: 0 })
            for (const axis of AXES) {
                const behind = STEP[index][opposite(axis)]
                if (behind >= 0 && this.colorAt(occupancy, behind) === color) continue
                const run = [index]
                for (let next = STEP[index][axis]; next >= 0; next = STEP[next][axis]) {
                    if (this.colorAt(occupancy, next) !== color) break
                    run.push(next)
                }
                for (let start = 0; start < run.length; start++) {
                    for (let end = start + 2; end <= run.length; end++) {
                        lines.push({ points: run.slice(start, end), axis })
                    }
                }
            }
        }
        return lines
    }

    // Every legal flight of a colour: a line flies over vacant points (its own vacated points
    // included) and may stop where its flock stays whole and has grown by joining another flock.
    *flightsOf(color: BirdColor): Generator<Flight> {
        const occupancy = this.occupancy()
        const flockOf = new Int16Array(POINT_COUNT).fill(EMPTY)
        const flocks = this.flocks(color)
        flocks.forEach((flock, flockIndex) => {
            for (const index of flock) flockOf[index] = flockIndex
        })
        for (const { points } of this.lines(color)) {
            const flock = flocks[flockOf[points[0]]]
            const lineIds = points.map((index) => occupancy[index])
            for (let direction = 0; direction < 6; direction++) {
                const at = [...points]
                for (let distance = 1; ; distance++) {
                    let blocked = false
                    for (let bird = 0; bird < at.length; bird++) {
                        const next = STEP[at[bird]][direction]
                        if (
                            next < 0 ||
                            (occupancy[next] !== EMPTY && !lineIds.includes(occupancy[next]))
                        ) {
                            blocked = true
                            break
                        }
                        at[bird] = next
                    }
                    if (blocked) break
                    if (this.joinsWhole(occupancy, color, points, at, flock)) {
                        yield {
                            line: points.map((index) => ({ ...POINTS[index] })),
                            direction,
                            distance
                        }
                    }
                }
            }
        }
    }

    hasFlight(color: BirdColor): boolean {
        return !this.flightsOf(color).next().done
    }

    // Whether the birds moved from `from` to `to` leave their flock whole and joined to another.
    private joinsWhole(
        occupancy: Int16Array,
        color: BirdColor,
        from: readonly number[],
        to: readonly number[],
        flock: readonly number[]
    ): boolean {
        const after = occupancy.slice()
        const ids = from.map((index) => occupancy[index])
        for (const index of from) after[index] = EMPTY
        to.forEach((index, bird) => {
            after[index] = ids[bird]
        })
        const reached = new Uint8Array(POINT_COUNT)
        const queue = [to[0]]
        reached[to[0]] = 1
        let size = 0
        for (let at = 0; at < queue.length; at++) {
            size += 1
            for (const next of NEIGHBOURS[queue[at]]) {
                if (!reached[next] && this.colorAt(after, next) === color) {
                    reached[next] = 1
                    queue.push(next)
                }
            }
        }
        if (size <= flock.length) return false
        const flockIds = flock.map((index) => occupancy[index])
        const moved = new Map(ids.map((id, bird) => [id, to[bird]]))
        return flockIds.every((id) => {
            const index = moved.get(id) ?? flock[flockIds.indexOf(id)]
            return reached[index] === 1
        })
    }

    // The legal flight matching a requested one, if there is one.
    findFlight(color: BirdColor, wanted: Flight): Flight | undefined {
        const wantedKeys = this.lineKeys(wanted.line)
        if (wantedKeys === undefined) return undefined
        for (const flight of this.flightsOf(color)) {
            if (
                flight.direction === wanted.direction &&
                flight.distance === wanted.distance &&
                this.sameKeys(this.lineKeys(flight.line), wantedKeys)
            ) {
                return flight
            }
        }
        return undefined
    }

    isOneFlock(color: BirdColor): boolean {
        return this.flocks(color).length === 1
    }

    // A line's point indices in order, or undefined if any point is off the sky.
    private lineKeys(line: readonly AxialCoordinates[]): number[] | undefined {
        const keys: number[] = []
        for (const coords of line) {
            const index = pointIndex(coords)
            if (index === undefined) return undefined
            keys.push(index)
        }
        return keys.toSorted((a, b) => a - b)
    }

    private sameKeys(a: number[] | undefined, b: number[]): boolean {
        return a !== undefined && a.length === b.length && a.every((key, index) => key === b[index])
    }
}

// Where each bird of a flight lands, in line order.
export function flightTargets(flight: Flight): AxialCoordinates[] {
    return flight.line.map((coords) => {
        let index = pointIndex(coords)
        for (let step = 0; step < flight.distance && index !== undefined && index >= 0; step++) {
            index = STEP[index][flight.direction]
        }
        if (index === undefined || index < 0) throw Error('A flight leaves the sky')
        return { ...POINTS[index] }
    })
}
