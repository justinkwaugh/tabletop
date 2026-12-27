import { TransporterKind, plain, type Good, type Transporter } from '@tabletop/roads-and-boats'
import { SILHOUETTES, heightOnBoard } from './silhouettes.js'

// Where a load lies on each piece, in shares of its width and height.
const DECKS: Record<TransporterKind, { left: number; right: number; floor: number }> = {
    [TransporterKind.Donkey]: { left: 0.36, right: 0.97, floor: 0.6 },
    [TransporterKind.Wagon]: { left: 0.06, right: 0.94, floor: 0.6 },
    [TransporterKind.Truck]: { left: 0, right: 0.68, floor: 0.62 },
    [TransporterKind.Raft]: { left: 0.06, right: 0.94, floor: 0.76 },
    [TransporterKind.Rowboat]: { left: 0.1, right: 0.86, floor: 0.74 },
    [TransporterKind.Steamer]: { left: 0.4, right: 0.98, floor: 0.74 },
    [TransporterKind.Plane]: { left: 0.2, right: 0.85, floor: 0.6 },
    [TransporterKind.Caravan]: { left: 0.1, right: 0.9, floor: 0.6 }
}

// How large the goods of a load are drawn, by how many lie in the lowest row.
const SIZES = [0, 64, 60, 52, 44]
const ONE_ROW = 3
const EACH_SHOWN = 5
const HERD = { across: 13, up: 9 }

export type Carried = {
    readonly good: Good
    readonly count: number
    readonly x: number
    readonly y: number
    readonly size: number
}

type Lot = { readonly good: Good; readonly count: number }

// In rows from the bottom up. Few enough to count are shown one by one.
function loadOf({ cargo }: Transporter): Lot[][] {
    const goods = plain(cargo)
    const total = goods.reduce((sum, { count }) => sum + count, 0)
    const lots: Lot[] =
        total > EACH_SHOWN
            ? goods.map(({ good, count }) => ({ good, count }))
            : goods.flatMap(({ good, count }) =>
                  Array.from({ length: count }, () => ({ good, count: 1 }))
              )
    if (lots.length === 0) return []
    if (lots.length <= ONE_ROW) return [lots]
    const below = Math.ceil((lots.length + 1) / 2)
    return [lots.slice(0, below), lots.slice(below)]
}

// A transporter as it stands on the board, about its middle, with its load on its back.
export function standLayout(transporter: Transporter, alike = 1) {
    const { onBoard } = SILHOUETTES[transporter.kind]
    const pieceHeight = heightOnBoard(transporter.kind)
    const deck = DECKS[transporter.kind]
    const rows = loadOf(transporter)
    const lowest = rows[0]?.length ?? 0
    const size = SIZES[Math.min(lowest, SIZES.length - 1)]
    const stacked = size * (0.86 + 0.5 * Math.max(0, rows.length - 1))
    const rise = lowest > 0 ? Math.max(0, stacked - deck.floor * pieceHeight) : 0
    const herd = Math.min(alike, 3) - 1
    const width = onBoard + herd * HERD.across
    const height = pieceHeight + rise + herd * HERD.up
    const pieceY = height / 2 - pieceHeight / 2
    const pieceX = (-herd * HERD.across) / 2
    const room = (deck.right - deck.left) * onBoard
    const step = lowest > 1 ? Math.min(size * 0.74, (room - size * 0.7) / (lowest - 1)) : 0
    const middle = pieceX + ((deck.left + deck.right) / 2 - 0.5) * onBoard
    const floor = pieceY - pieceHeight / 2 + deck.floor * pieceHeight
    const carried: Carried[] = rows.flatMap((row, level) =>
        row.map(({ good, count }, index) => ({
            good,
            count,
            x: middle + (index - (row.length - 1) / 2) * step,
            y: floor - size * (0.43 + 0.5 * level),
            size
        }))
    )
    return {
        width,
        height,
        pieceX,
        pieceY,
        carried,
        behind: Array.from({ length: herd }, (_, index) => ({
            x: pieceX + (herd - index) * HERD.across,
            y: pieceY - (herd - index) * HERD.up
        })),
        deck: { x: middle, y: floor - 20 }
    }
}
