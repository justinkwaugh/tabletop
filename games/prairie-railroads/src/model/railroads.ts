import { Color } from '@tabletop/common'
import { RailroadId, type RailroadDefinition } from '../maps/types.js'

export const SHARES_PER_RAILROAD = 5

// Each railroad has 32 cubes; one marks its income, the rest build its track.
export const CUBES_PER_RAILROAD = 31

// Only the CRIP's black is given by the rules; the other colours are placeholders.
export const RAILROADS: readonly RailroadDefinition[] = [
    {
        id: RailroadId.CRIP,
        shortName: 'CRIP',
        name: 'Chicago, Rock Island & Pacific Railroad',
        color: Color.Black
    },
    {
        id: RailroadId.ATSF,
        shortName: 'ATSF',
        name: 'Atchison, Topeka & Santa Fe Railway',
        color: Color.Orange
    },
    { id: RailroadId.KP, shortName: 'KP', name: 'Kansas Pacific Railway', color: Color.Yellow },
    {
        id: RailroadId.MKT,
        shortName: 'MKT',
        name: 'Missouri-Kansas-Texas Railroad',
        color: Color.Green
    },
    {
        id: RailroadId.SLSF,
        shortName: 'SLSF',
        name: 'St. Louis–San Francisco Railway',
        color: Color.Red
    },
    { id: RailroadId.MP, shortName: 'MP', name: 'Missouri Pacific Railroad', color: Color.Blue }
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
