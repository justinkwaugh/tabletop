export type CitySpot = { x: number; y: number }
export type CityLayout = { square: number; spots: CitySpot[]; width: number; height: number }

export type Room = {
    width: number
    height: number
    gap: number
    heading: number
    largestSquare: number
}

function rowings(sizes: readonly number[]): number[][][] {
    if (sizes.length === 0) return [[]]
    return sizes.flatMap((_size, index) =>
        rowings(sizes.slice(index + 1)).map((rest) => [sizes.slice(0, index + 1), ...rest])
    )
}

export function layOutCities(sizes: readonly number[], room: Room): CityLayout {
    const { gap, heading } = room
    const squareIn = (rows: readonly number[][]) => {
        const across = Math.min(
            ...rows.map(
                (row) =>
                    (room.width - gap * (row.length - 1)) / row.reduce((sum, size) => sum + size, 0)
            )
        )
        const down =
            (room.height - gap * (rows.length - 1) - heading * rows.length) /
            rows.reduce((sum, row) => sum + Math.max(...row), 0)
        return Math.max(1, Math.min(across, down, room.largestSquare))
    }
    const rows = rowings(sizes)
        .filter((candidate) => candidate.length > 0)
        .reduce((best, next) => (squareIn(next) > squareIn(best) + 0.5 ? next : best), [[...sizes]])
    const square = squareIn(rows)
    const spots: CitySpot[] = []
    let top = 0
    let width = 0
    for (const row of rows) {
        let left = 0
        const tallest = Math.max(...row)
        for (const size of row) {
            spots.push({ x: left, y: top + heading })
            left += size * square + gap
        }
        width = Math.max(width, left - gap)
        top += heading + tallest * square + gap
    }
    return { square, spots, width, height: top - gap }
}
