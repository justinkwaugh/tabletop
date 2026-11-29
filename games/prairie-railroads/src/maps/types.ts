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
}

// The railroad's free first segment touches one of the origins, is built from it, and, when
// destinations are listed, ends at one of them.
export type FreeFirstBuild = {
    originIds: readonly string[]
    destinationIds?: readonly string[]
}

// A hub pays a fixed income and never grows: it is not on the growth chart.
export enum CityKind {
    Start = 'Start',
    Town = 'Town',
    City = 'City',
    Hub = 'Hub'
}

// A square of the board's grid: a lettered row and a numbered column, as in A1. The offset says
// where in the square the place is drawn, as fractions of the square's width and height from its
// centre, so places sharing a square stand apart; without one it is drawn at the centre.
export type GridPosition = {
    row: string
    column: number
    offset?: { x: number; y: number }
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
