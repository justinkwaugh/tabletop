import { RailroadId, type FreeFirstBuild } from '../types.js'

export const KANSAS_FREE_FIRST_BUILDS: Readonly<Record<RailroadId, FreeFirstBuild>> = {
    [RailroadId.CRIP]: { originIds: ['troy'], destinationIds: ['whiting', 'marysville'] },
    [RailroadId.ATSF]: { originIds: ['atchison'], destinationIds: ['topeka'] },
    [RailroadId.KP]: { originIds: ['leavenworth', 'kansas-city'] },
    [RailroadId.MKT]: { originIds: ['fort-scott', 'paola', 'kansas-city'] },
    [RailroadId.SLSF]: { originIds: ['columbus', 'fort-scott', 'paola', 'girard'] },
    [RailroadId.MP]: {
        originIds: [
            'troy',
            'leavenworth',
            'kansas-city',
            'columbus',
            'fort-scott',
            'paola',
            'girard'
        ]
    }
}
