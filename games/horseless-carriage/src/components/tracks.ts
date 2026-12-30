import { Dimension } from './dimensions.js'
import { STATIONS, StationKind, TECHNOLOGIES, type StationType } from './stations.js'

export const LAST_LEVEL = 6
export const LAST_ASSEMBLY = 5
export const LAST_GANTT = 20
export const GANTT_CLOCK = 10

export const RESEARCH_CLOCKS: readonly number[] = [4, 6]
const ASSEMBLY_CLOCKS: readonly number[] = [5]

export type TrackSpace = { level: number; station: StationType; clock: boolean }

function trackOf(dimension: Dimension): TrackSpace[] {
    return TECHNOLOGIES.flatMap((type) => {
        const station = STATIONS[type]
        if (station.kind !== StationKind.Technology) return []
        return station.slots
            .filter((slot) => slot.dimension === dimension)
            .map(({ level }) => ({ level, station: type, clock: hasResearchClock(level) }))
    }).toSorted((a, b) => a.level - b.level)
}

export function hasResearchClock(level: number): boolean {
    return RESEARCH_CLOCKS.includes(level)
}

export function hasAssemblyClock(capacity: number): boolean {
    return ASSEMBLY_CLOCKS.includes(capacity)
}

export const RESEARCH_TRACKS: Record<Dimension, readonly TrackSpace[]> = {
    [Dimension.Reliability]: trackOf(Dimension.Reliability),
    [Dimension.Speed]: trackOf(Dimension.Speed),
    [Dimension.Design]: trackOf(Dimension.Design),
    [Dimension.Range]: trackOf(Dimension.Range),
    [Dimension.Safety]: trackOf(Dimension.Safety)
}
