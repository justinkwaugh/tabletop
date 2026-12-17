import { assertExists } from '@tabletop/common'
import { OstbahnMap } from './map.js'
import { MapId } from './mapId.js'
import { FRANCE_RAILS } from './maps/franceRails.js'
import { PREUSSISCHE_OSTBAHN } from './maps/preussischeOstbahn.js'
import { SPAIN_RAILS } from './maps/spainRails.js'
import {
    Ability,
    STANDARD_TRACK_PER_EXPANSION,
    type RailroadDefinition,
    type RailroadId
} from './railroads.js'

const MAPS: Record<MapId, OstbahnMap> = {
    [MapId.PreussischeOstbahn]: new OstbahnMap(PREUSSISCHE_OSTBAHN),
    [MapId.FranceRails]: new OstbahnMap(FRANCE_RAILS),
    [MapId.SpainRails]: new OstbahnMap(SPAIN_RAILS)
}

export function boardMap(mapId: MapId): OstbahnMap {
    return MAPS[mapId]
}

const RAILROADS_BY_ID: ReadonlyMap<RailroadId, RailroadDefinition> = new Map(
    Object.values(MAPS).flatMap((map) => map.railroads.map((railroad) => [railroad.id, railroad]))
)

export function railroadDefinition(id: RailroadId): RailroadDefinition {
    const definition = RAILROADS_BY_ID.get(id)
    assertExists(definition, `Unknown railroad ${id}`)
    return definition
}

export function maxTrackPerExpansion(id: RailroadId): number {
    switch (railroadDefinition(id).ability) {
        case Ability.FourTrack:
            return 4
        case Ability.TwoTrack:
            return 2
        default:
            return STANDARD_TRACK_PER_EXPANSION
    }
}
