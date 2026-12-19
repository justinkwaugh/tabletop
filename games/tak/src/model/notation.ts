import type { OffsetCoordinates } from '@tabletop/common'
import type { StackMove } from './board.js'

const COLUMNS = 'ABCDEFG'

// Portable Tak Notation's squares, in capitals: columns A… from the left, rows 1… from the first
// player's side.
export function spaceName(coords: OffsetCoordinates): string {
    return `${COLUMNS[coords.col]}${coords.row + 1}`
}

export function spaceFromName(name: string): OffsetCoordinates {
    return { col: COLUMNS.indexOf(name[0].toUpperCase()), row: Number(name.slice(1)) - 1 }
}

// PTN for a stack move, e.g. 3C3>12: the count carried (left out when 1), the square, the
// direction, and the drops (left out when everything lands on the next square).
export function moveNotation(from: OffsetCoordinates, move: StackMove): string {
    const carried = move.drops.reduce((sum, count) => sum + count, 0)
    const count = carried === 1 ? '' : String(carried)
    const drops = move.drops.length === 1 ? '' : move.drops.join('')
    return `${count}${spaceName(from)}${move.direction}${drops}`
}
