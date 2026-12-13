import type { BoundingBox, Point, RectangleDimensions } from '@tabletop/common'
import {
    CRAFTSMEN,
    GodId,
    cellsOf,
    heldTechnology,
    type CellId,
    type HydratedZimbabweGameState
} from '@tabletop/great-zimbabwe'
import { craftsmanArt } from './art.js'
import { SQUARE, boxOf, squareCentre, squareOrigin } from './geometry.js'
import type { PieceColors } from './palette.js'

export type CraftsmanPiece = {
    id: string
    name: string
    box: BoundingBox
    href: string
    colors: PieceColors
    price: number | undefined
}

export type MonumentStack = {
    cell: CellId
    playerId: string
    level: number
    centre: Point
    colors: PieceColors
    guest: { levels: number[]; colors: PieceColors } | undefined
}

type ColorsOf = (playerId: string) => PieceColors

export function craftsmanPieces(
    state: HydratedZimbabweGameState,
    colorsOf: ColorsOf
): CraftsmanPiece[] {
    return state.craftsmen.map((craftsman) => ({
        id: craftsman.id,
        name: CRAFTSMEN[craftsman.type].name,
        box: boxOf(cellsOf(craftsman)),
        href: craftsmanArt(craftsman.type, craftsman.turned),
        colors: colorsOf(craftsman.playerId),
        price: heldTechnology(state, craftsman.playerId, craftsman.type)?.price
    }))
}

export function monumentStacks(
    state: HydratedZimbabweGameState,
    colorsOf: ColorsOf
): MonumentStack[] {
    const yemojaId = state.adoredGod(GodId.Yemoja)?.playerId
    return state.monuments.map((monument) => ({
        cell: monument.cell,
        playerId: monument.playerId,
        level: monument.level,
        centre: squareCentre(monument.cell),
        colors: colorsOf(monument.playerId),
        guest:
            monument.guestLevels && yemojaId
                ? { levels: monument.guestLevels, colors: colorsOf(yemojaId) }
                : undefined
    }))
}

export const MONUMENT_RADIUS = 35

// How far each disc of a stack stands above the one under it, and how thick its side shows.
export function discRise(radius: number): number {
    return radius * 0.2
}

export function discThickness(radius: number): number {
    return radius * 0.17
}

// The square of a monument, grown to hold the whole stack where it stands taller than the square.
export function stackBox(cell: CellId, level: number): BoundingBox {
    const origin = squareOrigin(cell)
    const centre = squareCentre(cell)
    const lean = discRise(MONUMENT_RADIUS) * (level - 1) * 0.5
    const top = Math.min(origin.y, centre.y - lean - MONUMENT_RADIUS - 3)
    const bottom = Math.max(
        origin.y + SQUARE,
        centre.y + lean + discThickness(MONUMENT_RADIUS) + MONUMENT_RADIUS + 3
    )
    return { x: origin.x, y: top, width: SQUARE, height: bottom - top }
}

// A shade over the whole board with the given boxes left clear, for an even-odd fill.
export function shadeAround(size: RectangleDimensions, clear: readonly BoundingBox[]): string {
    const holes = clear.map((box) => `M${box.x} ${box.y}h${box.width}v${box.height}h${-box.width}Z`)
    return `M0 0H${size.width}V${size.height}H0Z${holes.join('')}`
}
