import {
    buildingOffsets,
    squareKey,
    type Offset,
    type Placement,
    type QuarterTurn,
    type Square
} from '@tabletop/antiquity'
import { differentTurns, type PieceKind } from './pieceShape.js'

// A point of a city, counted in squares from its corner.
export type Aim = { cityId: string; x: number; y: number }

export type PlacedPiece = { placement: Placement; center: Offset; covers: ReadonlySet<string> }

export function pieceMiddle(piece: PieceKind, turn: QuarterTurn): Offset {
    const cells = buildingOffsets(piece, turn)
    return {
        x: cells.reduce((sum, cell) => sum + cell.x + 0.5, 0) / cells.length,
        y: cells.reduce((sum, cell) => sum + cell.y + 0.5, 0) / cells.length
    }
}

export function fittingPlaces(squares: readonly Square[], piece: PieceKind): PlacedPiece[] {
    const free = new Set(squares.map(squareKey))
    return differentTurns(piece.type).flatMap((turn) => {
        const cells = buildingOffsets(piece, turn)
        const [first] = cells
        const middle = pieceMiddle(piece, turn)
        return squares.flatMap((square): PlacedPiece[] => {
            const { cityId } = square
            const [x, y] = [square.x - first.x, square.y - first.y]
            const covers = cells.map((cell) => squareKey({ cityId, x: x + cell.x, y: y + cell.y }))
            if (!covers.every((covered) => free.has(covered))) return []
            return [
                {
                    placement: { cityId, x, y, turn },
                    center: { x: x + middle.x, y: y + middle.y },
                    covers: new Set(covers)
                }
            ]
        })
    })
}

function nearest(places: readonly PlacedPiece[], aim: Aim, reach: number): Placement | undefined {
    let best: PlacedPiece | undefined
    let shortest = reach
    for (const place of places) {
        if (place.placement.cityId !== aim.cityId) continue
        const distance = Math.hypot(place.center.x - aim.x, place.center.y - aim.y)
        if (distance >= shortest) continue
        best = place
        shortest = distance
    }
    return best?.placement
}

function coveringAim(places: readonly PlacedPiece[], aim: Aim): PlacedPiece[] {
    const square = squareKey({ cityId: aim.cityId, x: Math.floor(aim.x), y: Math.floor(aim.y) })
    return places.filter(({ covers }) => covers.has(square))
}

export function placeAt(
    places: readonly PlacedPiece[],
    turn: QuarterTurn,
    aim: Aim
): Placement | undefined {
    const covering = coveringAim(places, aim)
    const asHeld = covering.filter(({ placement }) => placement.turn === turn)
    return nearest(asHeld, aim, Infinity) ?? nearest(covering, aim, Infinity)
}

export function nearestPlace(
    places: readonly PlacedPiece[],
    turn: QuarterTurn,
    aim: Aim
): Placement | undefined {
    const asHeld = places.filter(({ placement }) => placement.turn === turn)
    return nearest(asHeld, aim, Infinity)
}

export function samePlacement(a: Placement, b: Placement): boolean {
    return a.cityId === b.cityId && a.x === b.x && a.y === b.y && a.turn === b.turn
}

const TURN_REACH = 1.6

// The next way to lay a piece about its pivot. The pivot stays while the piece is turned again and
// again, so that it comes back to where it began.
export function turnedPlace(
    places: readonly PlacedPiece[],
    placement: Placement,
    pivot: Aim
): Placement | undefined {
    for (let step = 1; step < 4; step++) {
        const turn = (placement.turn + step) % 4
        const turned = places.filter((place) => place.placement.turn === turn)
        const place = nearest(turned, pivot, TURN_REACH)
        if (place) return place
    }
    return undefined
}
