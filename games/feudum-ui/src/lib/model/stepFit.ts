import type { RectangleDimensions } from '@tabletop/common'
import type { PhoneHold } from './phoneLayout.svelte.js'

/** In px, with its pieces `size` wide and each row on one line. */
export interface StripReading {
    readonly size: number
    readonly rows: readonly RectangleDimensions[]
    readonly lead: RectangleDimensions
    readonly rest: number
}

export interface StepFit {
    readonly size: number
    readonly down: number
}

const MostRows = 3

export function rowWays(rows: number, hold: PhoneHold | undefined): number[] {
    if (hold === 'upright' || rows === 0) {
        return [rows]
    }
    const pictured = rows > MostRows ? Math.ceil(rows / 2) : rows
    if (hold !== 'sideways') {
        return pictured === rows ? [rows] : [pictured, rows]
    }
    return [3, 2, 1]
        .filter((down) => down <= rows)
        .toSorted((a, b) => Math.abs(a - pictured) - Math.abs(b - pictured))
}

function rowsAt(
    rows: readonly RectangleDimensions[],
    down: number,
    gaps: RectangleDimensions
): RectangleDimensions {
    const columns: number[] = []
    const lines: number[] = []
    for (const [index, { width, height }] of rows.entries()) {
        const [column, line] = [Math.floor(index / down), index % down]
        columns[column] = Math.max(columns[column] ?? 0, width)
        lines[line] = Math.max(lines[line] ?? 0, height)
    }
    const across = (sizes: readonly number[], gap: number) =>
        sizes.reduce((sum, size) => sum + size, 0) + gap * Math.max(0, sizes.length - 1)
    return { width: across(columns, gaps.width), height: across(lines, gaps.height) }
}

/** Each side grows in step with the pieces, or slower at first. */
function between(
    small: RectangleDimensions,
    large: RectangleDimensions,
    share: number
): RectangleDimensions {
    return {
        width: small.width + (large.width - small.width) * share,
        height: small.height + (large.height - small.height) * share
    }
}

/** Reckoned from the strip read at its largest and its least, so no size between is drawn. */
export function fitStep({
    large,
    small,
    room,
    ways,
    gaps
}: {
    large: StripReading
    small: StripReading
    room: RectangleDimensions
    ways: readonly number[]
    gaps: RectangleDimensions
}): StepFit | undefined {
    for (let size = large.size; size >= small.size; size -= 1) {
        const share = size === large.size ? 1 : (size - small.size) / (large.size - small.size)
        const lead = between(small.lead, large.lead, share)
        const rows = large.rows.map((row, index) => between(small.rows[index] ?? row, row, share))
        for (const down of ways) {
            const drawn = rowsAt(rows, down, gaps)
            if (
                lead.width + drawn.width <= room.width &&
                large.rest + Math.max(lead.height, drawn.height) <= room.height
            ) {
                return { size, down }
            }
        }
    }
    return undefined
}
