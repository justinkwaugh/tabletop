import type { Color } from '@tabletop/common'

export enum RailroadId {
    CRIP = 'CRIP',
    ATSF = 'ATSF',
    KP = 'KP',
    MKT = 'MKT',
    SLSF = 'SLSF',
    MP = 'MP'
}

export type RailroadDefinition = {
    id: RailroadId
    shortName: string
    name: string
    color: Color
}

// The railroad's free first segment touches one of the origins, is built from it, and, when
// destinations are listed, ends at one of them.
export type FreeFirstBuild = {
    originIds: readonly string[]
    destinationIds?: readonly string[]
}

export enum CityKind {
    Start = 'Start',
    Town = 'Town',
    City = 'City'
}

// A square of the board's grid: a lettered row and a numbered column, as in A1.
export type GridPosition = {
    row: string
    column: number
}

export type CityDefinition = {
    id: string
    name: string
    kind: CityKind
    position: GridPosition
    baseIncome: number
    grownIncome: number
}

export type LinkDefinition = {
    id: string
    ends: readonly [string, string]
    // A one-way link is built only from this end, by a railroad whose track already reaches it.
    oneWayFrom?: string
}

// The row of the growth chart for a roll of two dice, tens then units (11 to 66).
export type GrowthChartRow = {
    roll: number
    primaryId: string
    secondaryId: string
}

// A Western Build box on the board's west edge, open to the railroad that built its link.
export type WesternBuildBoxDefinition = {
    id: string
    linkId: string
}

export type MapDefinition = {
    name: string
    cities: readonly CityDefinition[]
    links: readonly LinkDefinition[]
    growthChart: readonly GrowthChartRow[]
    westernBuildBoxes: readonly WesternBuildBoxDefinition[]
    freeFirstBuilds: Readonly<Record<RailroadId, FreeFirstBuild>>
}
