import { RailroadId, type RailroadDefinition } from '../maps/types.js'

export const SHARES_PER_RAILROAD = 5

// Each railroad has 32 cubes; one marks its income, the rest build its track.
export const CUBES_PER_RAILROAD = 31

export const RAILROADS: readonly RailroadDefinition[] = [
    { id: RailroadId.CRIP, shortName: 'CRIP', name: 'Chicago, Rock Island & Pacific Railroad' },
    { id: RailroadId.ATSF, shortName: 'ATSF', name: 'Atchison, Topeka & Santa Fe Railway' },
    { id: RailroadId.KP, shortName: 'KP', name: 'Kansas Pacific Railway' },
    { id: RailroadId.MKT, shortName: 'MKT', name: 'Missouri-Kansas-Texas Railroad' },
    { id: RailroadId.SLSF, shortName: 'SLSF', name: 'St. Louis–San Francisco Railway' },
    { id: RailroadId.MP, shortName: 'MP', name: 'Missouri Pacific Railroad' }
]

// One share of each is auctioned at the start, in this order.
export const INITIAL_OFFERING: readonly RailroadId[] = [
    RailroadId.CRIP,
    RailroadId.ATSF,
    RailroadId.KP,
    RailroadId.MKT,
    RailroadId.SLSF,
    RailroadId.MP
]

export const START_PLAYER_RAILROAD = RailroadId.MP
