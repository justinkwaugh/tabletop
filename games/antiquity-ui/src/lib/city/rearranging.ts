import {
    buildingSquares,
    sameSquare,
    squareKey,
    type Building,
    type BuildingMove,
    type HydratedEstate,
    type Placement,
    type Square
} from '@tabletop/antiquity'

export type RearrangeDraft = {
    places: Record<string, Placement | undefined>
    graves: Square[]
    // By building, as places in its shape.
    taken: Record<string, number[]>
    gravesAside: number
}

export function startRearranging(estate: HydratedEstate): RearrangeDraft {
    return {
        places: Object.fromEntries(
            estate.buildings.map(({ id, cityId, x, y, turn }) => [id, { cityId, x, y, turn }])
        ),
        graves: estate.graves.map((grave) => ({ ...grave })),
        taken: {},
        gravesAside: 0
    }
}

export function movesOf(estate: HydratedEstate, draft: RearrangeDraft): BuildingMove[] {
    return estate.buildings.flatMap(({ id, cityId, x, y, turn }): BuildingMove[] => {
        const placement = draft.places[id]
        if (!placement) return []
        const same =
            placement.cityId === cityId &&
            placement.x === x &&
            placement.y === y &&
            placement.turn === turn
        return same ? [] : [{ buildingId: id, placement }]
    })
}

export function placedBuildings(estate: HydratedEstate, draft: RearrangeDraft): Building[] {
    return estate.buildings.flatMap((building) => {
        const placement = draft.places[building.id]
        return placement ? [{ ...building, ...placement }] : []
    })
}

export function buildingsAside(estate: HydratedEstate, draft: RearrangeDraft): Building[] {
    return estate.buildings.filter(({ id }) => !draft.places[id])
}

function squaresOf(estate: HydratedEstate, draft: RearrangeDraft, id: string): Square[] {
    const placed = placedBuildings(estate, draft).find((building) => building.id === id)
    return placed ? buildingSquares(placed) : []
}

export function liftBuilding(
    estate: HydratedEstate,
    draft: RearrangeDraft,
    id: string
): RearrangeDraft {
    if (!draft.places[id]) return draft
    const under = squaresOf(estate, draft, id)
    const isUnder = (grave: Square) => under.some((square) => sameSquare(square, grave))
    const buried = under.flatMap((square, index) =>
        draft.graves.some((grave) => sameSquare(grave, square)) ? [index] : []
    )
    return {
        ...draft,
        places: { ...draft.places, [id]: undefined },
        graves: draft.graves.filter((grave) => !isUnder(grave)),
        taken: { ...draft.taken, [id]: buried }
    }
}

export function squaresAround(estate: HydratedEstate, draft: RearrangeDraft, id: string): Square[] {
    const without = liftBuilding(estate, draft, id)
    const taken = new Set(
        [...placedBuildings(estate, without).flatMap(buildingSquares), ...without.graves].map(
            squareKey
        )
    )
    return estate.allSquares().filter((square) => !taken.has(squareKey(square)))
}

export function putBuilding(
    estate: HydratedEstate,
    draft: RearrangeDraft,
    id: string,
    placement: Placement
): RearrangeDraft {
    const without = liftBuilding(estate, draft, id)
    const covers = buildingSquares({ ...estate.building(id), ...placement })
    const covered = new Set(covers.map(squareKey))
    const pushed = placedBuildings(estate, without).filter((other) =>
        buildingSquares(other).some((square) => covered.has(squareKey(square)))
    )
    const cleared = pushed.reduce((next, other) => liftBuilding(estate, next, other.id), without)
    const loose = cleared.graves.filter((grave) => !covered.has(squareKey(grave)))
    return {
        places: { ...cleared.places, [id]: placement },
        graves: [...loose, ...(cleared.taken[id] ?? []).map((index) => covers[index])],
        taken: { ...cleared.taken, [id]: [] },
        gravesAside: cleared.gravesAside + cleared.graves.length - loose.length
    }
}

export function liftGrave(draft: RearrangeDraft, square: Square): RearrangeDraft {
    const graves = draft.graves.filter((grave) => !sameSquare(grave, square))
    if (graves.length === draft.graves.length) return draft
    return { ...draft, graves, gravesAside: draft.gravesAside + 1 }
}

export function putGrave(draft: RearrangeDraft, square: Square): RearrangeDraft {
    if (draft.gravesAside === 0) return draft
    return { ...draft, graves: [...draft.graves, square], gravesAside: draft.gravesAside - 1 }
}
