import {
    SIDES,
    cellsBeside,
    draftLayout,
    indicatorId,
    nextStationId,
    stationRect,
    type BuildOrder,
    type Cell,
    type Dimension,
    type Factory,
    type FactoryLayout,
    type PlacedStation,
    type Placement,
    type SpecIndicator,
    type StationType
} from '@tabletop/horseless-carriage'
import { fits } from './placing.js'

export function isSameCell(a: Cell, b: Cell): boolean {
    return a.x === b.x && a.y === b.y
}

export function withStation(
    plan: BuildOrder,
    year: number,
    type: StationType,
    placement: Placement
): { plan: BuildOrder; id: string } {
    const id = nextStationId(plan, year)
    return { plan: { ...plan, stations: [...plan.stations, { id, type, ...placement }] }, id }
}

export function withoutStation(plan: BuildOrder, stationId: string): BuildOrder {
    return {
        ...plan,
        stations: plan.stations.filter(({ id }) => id !== stationId),
        indicators: plan.indicators.filter((arrow) => arrow.stationId !== stationId)
    }
}

/** The free cells round a station, where an arrow can point at it. */
export function arrowCells(
    layout: FactoryLayout,
    station: Pick<PlacedStation, 'type'> & Placement
): Cell[] {
    const rect = stationRect(station)
    return SIDES.flatMap((side) => cellsBeside(rect, side)).filter((cell) => layout.isFree(cell))
}

/** The pieces of a plan that go along when one of its stations moves. */
export function ownPieces(plan: BuildOrder, stationId: string): Set<string> {
    return new Set([
        stationId,
        ...plan.indicators.filter((arrow) => arrow.stationId === stationId).map(indicatorId)
    ])
}

/** Moves a station. Its arrows keep their side as far as there is room, or take the next one. */
export function withStationAt(
    factory: Factory,
    plan: BuildOrder,
    station: PlacedStation,
    placement: Placement
): BuildOrder {
    const arrows = plan.indicators.filter(({ stationId }) => stationId === station.id)
    const moved: BuildOrder = {
        ...withoutStation(plan, station.id),
        stations: plan.stations.map((other) =>
            other.id === station.id ? { ...other, ...placement } : other
        )
    }
    return arrows.reduce<BuildOrder>((result, arrow) => {
        const free = arrowCells(draftLayout(factory, result), { ...station, ...placement })
        const wanted = {
            x: arrow.x + placement.x - station.x,
            y: arrow.y + placement.y - station.y
        }
        const [cell] = free.toSorted(
            (a, b) =>
                Math.hypot(a.x - wanted.x, a.y - wanted.y) -
                Math.hypot(b.x - wanted.x, b.y - wanted.y)
        )
        return cell ? withArrow(result, { ...arrow, x: cell.x, y: cell.y }) : result
    }, moved)
}

/** A plan with one of its stations moved, where the plan has that station and room for it there. */
export function withStationMoved(
    factory: Factory,
    plan: BuildOrder,
    stationId: string,
    placement: Placement
): BuildOrder | undefined {
    const station = plan.stations.find(({ id }) => id === stationId)
    if (!station) return undefined
    const layout = draftLayout(factory, plan)
    return fits(layout, station.type, placement, ownPieces(plan, stationId))
        ? withStationAt(factory, plan, station, placement)
        : undefined
}

export function withArrow(plan: BuildOrder, arrow: SpecIndicator): BuildOrder {
    return { ...plan, indicators: [...plan.indicators, arrow] }
}

export function withExpansion(plan: BuildOrder, expansion: Placement | undefined): BuildOrder {
    const { stations, indicators } = plan
    return { stations, indicators, ...(expansion ? { expansion } : {}) }
}

export function isEmptyPlan({ stations, indicators, expansion }: BuildOrder): boolean {
    return stations.length === 0 && indicators.length === 0 && expansion === undefined
}

export function countArrows(
    arrows: readonly { stationId: string; dimension: Dimension }[],
    stationId: string,
    dimension: Dimension
): number {
    return arrows.filter((arrow) => arrow.stationId === stationId && arrow.dimension === dimension)
        .length
}
