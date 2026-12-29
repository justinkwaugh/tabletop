import * as Type from 'typebox'
import { FactoryLayout, FloorKind, PlacedStation, SpecIndicator, type Factory } from './factory.js'
import { Placement } from './geometry.js'

// A factory never has more than 480 squares of floor. A station covers at least 4 of them, and an
// arrow needs at least 3 together with its share of the station.
const MOST_STATIONS = 120
const MOST_ARROWS = 160

/** Everything one player adds to their factory in a year. */
export type BuildOrder = Type.Static<typeof BuildOrder>
export const BuildOrder = Type.Object({
    stations: Type.Array(PlacedStation, { maxItems: MOST_STATIONS }),
    indicators: Type.Array(SpecIndicator, { maxItems: MOST_ARROWS }),
    expansion: Type.Optional(Placement)
})

export function emptyOrder(): BuildOrder {
    return { stations: [], indicators: [] }
}

/** A copy field by field, since what a player's own client reads from a State is no plain object. */
export function copyOrder({ stations, indicators, expansion }: BuildOrder): BuildOrder {
    return {
        stations: stations.map((station) => ({ ...station })),
        indicators: indicators.map((indicator) => ({ ...indicator })),
        ...(expansion ? { expansion: { ...expansion } } : {})
    }
}

export function stationIdPrefix(year: number): string {
    return `${year}-`
}

export function nextStationId(order: BuildOrder, year: number): string {
    const prefix = stationIdPrefix(year)
    const numbers = order.stations.map(({ id }) => Number(id.slice(prefix.length)))
    return `${prefix}${Math.max(0, ...numbers) + 1}`
}

/** The factory with the ordered stations, without the floor expansion, which comes after them. */
export function draftFactory(factory: Factory, order: BuildOrder): Factory {
    const { stations, indicators } = copyOrder(order)
    return {
        floors: factory.floors,
        stations: [...factory.stations, ...stations],
        indicators: [...factory.indicators, ...indicators]
    }
}

export function builtFactory(factory: Factory, order: BuildOrder): Factory {
    const draft = draftFactory(factory, order)
    if (!order.expansion) return draft
    return {
        ...draft,
        floors: [...factory.floors, { kind: FloorKind.Expansion, ...order.expansion }]
    }
}

export function draftLayout(factory: Factory, order: BuildOrder): FactoryLayout {
    return new FactoryLayout(draftFactory(factory, order))
}
