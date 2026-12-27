import { BuildingType } from '../components/buildings.js'
import { buildingSquares, squareKey, type HydratedEstate, type Square } from './estate.js'

// Empty squares first, then buildings, never a house (rulebook, famine).
export type GraveChoice = {
    forced: Square[]
    open: Square[]
    toChoose: number
}

export function buildingRoom(estate: HydratedEstate): Square[] {
    return estate.buildings
        .filter(({ type }) => type !== BuildingType.House)
        .flatMap(buildingSquares)
        .filter((square) => !estate.hasGrave(square))
}

export function graveChoice(estate: HydratedEstate, due: number): GraveChoice {
    const empty = estate.emptySquares()
    if (due < empty.length) return { forced: [], open: empty, toChoose: due }
    const rest = due - empty.length
    const room = buildingRoom(estate)
    if (rest >= room.length) return { forced: [...empty, ...room], open: [], toChoose: 0 }
    return { forced: empty, open: rest > 0 ? room : [], toChoose: rest }
}

export function gravesProblem(
    estate: HydratedEstate,
    due: number,
    squares: readonly Square[]
): string | undefined {
    if (due === 0) return 'You have no graves to place'
    if (squares.length !== due) return `Place ${due} graves`
    const chosen = new Set(squares.map(squareKey))
    if (chosen.size < squares.length) return 'A square has room for one grave'
    const { forced, open } = graveChoice(estate, due)
    if (!forced.every((square) => chosen.has(squareKey(square)))) {
        return 'Fill the empty squares before the buildings'
    }
    const allowed = new Set([...forced, ...open].map(squareKey))
    return squares.every((square) => allowed.has(squareKey(square)))
        ? undefined
        : 'A grave cannot be placed there'
}
