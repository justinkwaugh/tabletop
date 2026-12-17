import {
    RailwayMap,
    StandardTileCatalog,
    TileSet,
    createSeparateCitiesTileFace,
    createTrackTileFace,
    type TrackRules
} from '@tabletop/18xx'
import { TestTrackHomeLocationId, minimalTrackMap, minimalTrackRules } from '@tabletop/18xx/testing'

export type Board = {
    map: RailwayMap
    rules: TrackRules
    homeNodeId: string
}

// The home hex holds two cities with no track, the station in the first, as 1830's Buffalo.
export function trackLessTwoCityHome(): { tileSet: TileSet; board: Board } {
    const tileSet = new TileSet(
        { id: 'test-two-city', entries: [{ id: 'oo', faceDefinitionIds: ['18xx:59'], count: 1 }] },
        [StandardTileCatalog]
    )
    const map = new RailwayMap({
        ...minimalTrackMap.definition,
        locations: minimalTrackMap.definition.locations.map((location) =>
            location.id === TestTrackHomeLocationId
                ? {
                      ...location,
                      preprintedTile: createSeparateCitiesTileFace(
                          'yellow',
                          [
                              { edges: [], revenue: 0, stationSlots: 1 },
                              { edges: [], revenue: 0, stationSlots: 1 }
                          ],
                          ['OO']
                      )
                  }
                : { ...location, preprintedTile: createTrackTileFace('white', []) }
        )
    })
    const rules = {
        ...minimalTrackRules(tileSet),
        map,
        availableColors: () => ['green'],
        useful: () => true
    }
    return { tileSet, board: { map, rules, homeNodeId: 'city-0' } }
}
