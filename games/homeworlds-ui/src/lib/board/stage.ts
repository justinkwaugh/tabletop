import { pieceSize, type Ship, type StarSystem } from '@tabletop/homeworlds'
import type { Point } from '@tabletop/common'
import type { SystemPlacement, TableLayout } from './layout.js'
import { bankPieces, systemPieces, type DrawnPiece } from './pieces.js'
import { onTable, type BoardView } from './view.js'

// The systems a layout was laid out from.
export function systemsOf(layout: TableLayout): StarSystem[] {
    return layout.systems.map((system) => ({
        id: system.id,
        stars: system.stars.map((star) => star.piece),
        ships: system.ships.map((ship) => ({ piece: ship.piece, ownerId: ship.ownerId })),
        ...(system.homeworldOf !== undefined ? { homeworldOf: system.homeworldOf } : {})
    }))
}

// Every system of either map, each holding what it holds in either: the table with room made for
// a move, a piece that changes place standing both where it was and where it goes. A ship captured
// stays in its system, so it stands only with its captor: room for both would swell the system
// for nothing.
export function bothMaps(
    before: readonly StarSystem[],
    after: readonly StarSystem[]
): StarSystem[] {
    const byId = new Map<number, StarSystem>()
    for (const system of [...before, ...after]) {
        const known = byId.get(system.id)
        if (known === undefined) {
            byId.set(system.id, { ...system, stars: [...system.stars], ships: [...system.ships] })
            continue
        }
        for (const star of system.stars) {
            if (!known.stars.includes(star)) known.stars.push(star)
        }
        for (const ship of system.ships) {
            const index = known.ships.findIndex((other) => other.piece === ship.piece)
            if (index < 0) known.ships.push(ship)
            else known.ships[index] = ship
        }
        if (known.homeworldOf === undefined && system.homeworldOf !== undefined) {
            known.homeworldOf = system.homeworldOf
        }
    }
    return [...byId.values()]
}

// Whether making room grows the map: a system opens, or one holds more than it did.
export function mapGrows(before: readonly StarSystem[], room: readonly StarSystem[]): boolean {
    return room.some((system) => {
        const was = before.find((other) => other.id === system.id)
        return (
            was === undefined ||
            system.stars.length + system.ships.length > was.stars.length + was.ships.length
        )
    })
}

// The table with room made, but each ship traded at the Bank standing in for the one it is traded
// for, which goes before it comes: a ship that leaves a system for the Bank, and one of its owner's
// of the same size that comes from the Bank to that system.
export function tradesSwapped(
    before: readonly StarSystem[],
    after: readonly StarSystem[],
    room: readonly StarSystem[]
): StarSystem[] {
    const onMap = (systems: readonly StarSystem[], piece: number) =>
        systems.some((system) => system.ships.some((ship) => ship.piece === piece))
    return room.map((system) => {
        const was = before.find((candidate) => candidate.id === system.id)
        const will = after.find((candidate) => candidate.id === system.id)
        if (was === undefined || will === undefined) return system
        const coming = will.ships.filter((ship) => !onMap(before, ship.piece))
        // Each ship traded, by the piece that comes in its place.
        const tradedFor = new Map<number, Ship>()
        for (const ship of was.ships) {
            if (onMap(after, ship.piece)) continue
            const match = coming.find(
                (other) =>
                    other.ownerId === ship.ownerId &&
                    pieceSize(other.piece) === pieceSize(ship.piece)
            )
            if (match === undefined) continue
            tradedFor.set(ship.piece, match)
            coming.splice(coming.indexOf(match), 1)
        }
        if (tradedFor.size === 0) return system
        const replacing = new Set([...tradedFor.values()].map((ship) => ship.piece))
        // The new ship takes the old one's place in the system's order, as the trade gives it.
        return {
            ...system,
            ships: system.ships.flatMap((ship) =>
                replacing.has(ship.piece) ? [] : [tradedFor.get(ship.piece) ?? ship]
            )
        }
    })
}

// Where a piece stands on a map: a star or a ship of one owner in a system, or the Bank.
export function placeOf(systems: readonly StarSystem[], piece: number): string {
    for (const system of systems) {
        if (system.stars.includes(piece)) return `star ${system.id}`
        const ship = system.ships.find((candidate) => candidate.piece === piece)
        if (ship) return `ship ${system.id} ${ship.ownerId}`
    }
    return 'bank'
}

function placeOfDrawn(drawn: DrawnPiece): string {
    if (drawn.role === 'star') return `star ${drawn.systemId}`
    if (drawn.role === 'ship') return `ship ${drawn.systemId} ${drawn.ownerId}`
    return 'bank'
}

// Each piece of a table holding both maps, by its place and id, so a piece standing in two
// places has both.
export function drawnByPlace(
    layout: TableLayout,
    bank: readonly number[]
): Map<string, DrawnPiece> {
    const pieces = [...layout.systems.flatMap(systemPieces), ...bankPieces(layout.towers, bank)]
    return new Map(pieces.map((drawn) => [`${placeOfDrawn(drawn)} ${drawn.piece}`, drawn]))
}

// A system's ring on screen, as an SVG points list.
export function ringPoints(view: BoardView, outline: readonly Point[]): string {
    return outline
        .map((point) => onTable(view, point.x, point.y))
        .map((point) => `${point.x},${point.y}`)
        .join(' ')
}

// A ring's length on screen rounded to whole dash periods, for its `pathLength`, so a dashed
// ring closes on a whole dash.
export function ringDashLength(view: BoardView, outline: readonly Point[], period: number): number {
    const points = outline.map((point) => onTable(view, point.x, point.y))
    const length = points.reduce((sum, point, index) => {
        const next = points[(index + 1) % points.length]
        return sum + Math.hypot(next.x - point.x, next.y - point.y)
    }, 0)
    return Math.max(1, Math.round(length / period)) * period
}

// A system's name stands on the table just in front of its ring.
export function labelSpot(view: BoardView, outline: readonly Point[]): Point {
    const points = outline.map((point) => onTable(view, point.x, point.y))
    const nearest = points.reduce((best, point) => (point.y > best.y ? point : best))
    return { x: nearest.x, y: nearest.y + 15 }
}

export function systemById(layout: TableLayout, id: number): SystemPlacement | undefined {
    return layout.systems.find((system) => system.id === id)
}
