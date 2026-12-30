import { Dimension, specsOf, type Specs } from '../components/dimensions.js'
import { StationType } from '../components/stations.js'
import {
    mainFloor,
    type Factory,
    type PlacedStation,
    type SpecIndicator
} from '../model/factory.js'
import type { Placement, Rotation } from '../model/geometry.js'
import type { BuildOrder } from '../model/order.js'

export function at(x: number, y: number, rotation: Rotation = 0, mirrored = false): Placement {
    return { x, y, rotation, mirrored }
}

export function station(
    id: string,
    type: StationType,
    x: number,
    y: number,
    rotation: Rotation = 0,
    mirrored = false
): PlacedStation {
    return { id, type, ...at(x, y, rotation, mirrored) }
}

export function arrow(
    stationId: string,
    dimension: Dimension,
    x: number,
    y: number
): SpecIndicator {
    return { x, y, dimension, stationId }
}

export function orderOf(
    stations: PlacedStation[],
    indicators: SpecIndicator[] = [],
    expansion?: Placement
): BuildOrder {
    return { stations, indicators, ...(expansion ? { expansion } : {}) }
}

export function factoryOf({ stations, indicators }: BuildOrder): Factory {
    return { floors: [mainFloor()], stations: [...stations], indicators: [...indicators] }
}

export function specs(some: Partial<Specs>): Specs {
    return specsOf((dimension) => some[dimension] ?? 0)
}

/** An expansion against the top of the main floor, which is free in every first year. */
export const ABOVE = at(0, -6)

// The bay covers x 0–4 and y 7–11 of the main floor. The mainline stands to its right with the
// dealership on top of it, so its C side faces the bay and its B side is open.
export const FIRST_LINE = [
    station('1-1', StationType.FamilyLine, 5, 8),
    station('1-2', StationType.SmallDealer, 5, 5)
]

export const BRAKES = {
    stations: [station('1-3', StationType.Brakes, 9, 8)],
    indicators: [arrow('1-3', Dimension.Safety, 9, 10)]
}
