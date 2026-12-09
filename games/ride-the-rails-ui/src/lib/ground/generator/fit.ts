import type { Point } from '@tabletop/common'
import type { LatLon } from './geography.js'

/** A city on the board and at its real place. */
export type FitPoint = { board: Point; place: LatLon }

type Correction = { place: LatLon; offset: Point }

/**
 * Real places carried onto the board: an affine least-squares fit of the cities, plus an
 * inverse-distance correction that passes through every city.
 */
export type GeoFit = {
    /** The affine fit's root-mean-square miss at the cities, in board units. */
    readonly rms: number
    toBoard(place: LatLon): Point
    toPlace(point: Point): LatLon
}

type Affine = readonly [lon: number, lat: number, constant: number]

function leastSquares(rows: readonly Affine[], values: readonly number[]): Affine {
    const normal = [0, 1, 2].map((j) =>
        [0, 1, 2].map((k) => rows.reduce((sum, row) => sum + row[j] * row[k], 0))
    )
    const right = [0, 1, 2].map((j) =>
        rows.reduce((sum, row, index) => sum + row[j] * values[index], 0)
    )
    for (let pivot = 0; pivot < 3; pivot++) {
        const scale = normal[pivot][pivot]
        for (let k = pivot; k < 3; k++) normal[pivot][k] /= scale
        right[pivot] /= scale
        for (let j = 0; j < 3; j++) {
            if (j === pivot) continue
            const factor = normal[j][pivot]
            for (let k = pivot; k < 3; k++) normal[j][k] -= factor * normal[pivot][k]
            right[j] -= factor * right[pivot]
        }
    }
    return [right[0], right[1], right[2]]
}

function apply(affine: Affine, [lat, lon]: LatLon): number {
    return affine[0] * lon + affine[1] * lat + affine[2]
}

function mean(values: readonly number[]): number {
    return values.reduce((sum, value) => sum + value, 0) / values.length
}

const INVERSE_STEPS = 25
const INVERSE_DAMPING = 0.8

export function fitPlaces(points: readonly FitPoint[], smoothing: number): GeoFit {
    const rows = points.map(({ place: [lat, lon] }): Affine => [lon, lat, 1])
    const ax = leastSquares(
        rows,
        points.map(({ board }) => board.x)
    )
    const ay = leastSquares(
        rows,
        points.map(({ board }) => board.y)
    )
    const corrections: Correction[] = points.map(({ board, place }) => ({
        place,
        offset: { x: board.x - apply(ax, place), y: board.y - apply(ay, place) }
    }))
    const rms = Math.sqrt(mean(corrections.map(({ offset }) => offset.x ** 2 + offset.y ** 2)))
    const lonScale = Math.cos((mean(points.map(({ place }) => place[0])) * Math.PI) / 180)

    const toBoard = (place: LatLon): Point => {
        const [lat, lon] = place
        let x = 0
        let y = 0
        let total = 0
        for (const {
            place: [cityLat, cityLon],
            offset
        } of corrections) {
            const distance = (cityLat - lat) ** 2 + ((cityLon - lon) * lonScale) ** 2 + smoothing
            const weight = 1 / distance ** 2
            x += weight * offset.x
            y += weight * offset.y
            total += weight
        }
        return { x: apply(ax, place) + x / total, y: apply(ay, place) + y / total }
    }

    const determinant = ax[0] * ay[1] - ax[1] * ay[0]
    const start: LatLon = [
        mean(points.map(({ place }) => place[0])),
        mean(points.map(({ place }) => place[1]))
    ]
    // Newton steps on the affine part's inverse, damped so the correction never overshoots.
    const toPlace = (point: Point): LatLon => {
        let [lat, lon] = start
        for (let step = 0; step < INVERSE_STEPS; step++) {
            const reached = toBoard([lat, lon])
            const ex = point.x - reached.x
            const ey = point.y - reached.y
            lon += ((ay[1] * ex - ax[1] * ey) / determinant) * INVERSE_DAMPING
            lat += ((-ay[0] * ex + ax[0] * ey) / determinant) * INVERSE_DAMPING
        }
        return [lat, lon]
    }

    return { rms, toBoard, toPlace }
}
