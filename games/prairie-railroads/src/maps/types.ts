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
