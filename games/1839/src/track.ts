import {
    laidTileFace,
    rotateTileFace,
    type ConstructionState,
    type TileDefinition,
    type TileFace,
    type TileNode,
    type TrackRequest,
    type TrackRules
} from '@tabletop/18xx'
import { assertExists } from '@tabletop/common'
import { PrivateCatalog1839 } from './companies.js'
import { isGovernmentStation } from './government.js'
import { Map1839, StubEdges1839 } from './map.js'
import { passesGovernment } from './routes.js'
import { TileSet1839 } from './tiles.js'
import { Phases1839 } from './trains.js'

/** A tile of the set; construction has refused an unknown one before its restrictions ask. */
function tileDefinition1839(definitionId: string): TileDefinition {
    const definition = TileSet1839.definitions.find((tile) => tile.id === definitionId)
    assertExists(definition, `Tile ${definitionId} is in 1839's set`)
    return definition
}

/** What a second lay costs (§8.3.1). */
export const SecondLayCost1839 = 20
const UnlaidColor = 'white'

/** A company's stations and the homes reserved on a hex keep a space on its new tile (§15.3.2). */
function keepsStationSpaces(state: ConstructionState, request: TrackRequest): boolean {
    const { face } = tileDefinition1839(request.definitionId)
    const spaces = face.nodes.reduce(
        (sum, node) => sum + (node.kind === 'city' ? node.stationSlots : 0),
        0
    )
    const placed = state.stations.flatMap((station) =>
        station.status === 'placed' &&
        station.position.locationId === request.locationId &&
        !isGovernmentStation(station)
            ? [station.companyId]
            : []
    )
    // A company holds one space for its home whether it is reserved by hex or printed on a city.
    const reserved = new Set(
        [...(state.hexReservations ?? []), ...state.stationReservations].flatMap(
            ({ locationId, companyId }) =>
                locationId === request.locationId && !placed.includes(companyId) ? [companyId] : []
        )
    )
    return placed.length + reserved.size <= spaces
}

/** A tile keeps its hex's stops; Amsterdam's gray tiles join its two cities (§15.3.2). */
function preservesStops(before: TileFace, after: TileFace): boolean {
    const count = (face: TileFace, kind: TileNode['kind']) =>
        face.nodes.filter((node) => node.kind === kind).length
    const cities = count(after, 'city')
    return (
        count(before, 'town') === count(after, 'town') &&
        (cities === count(before, 'city') || (cities === 1 && after.color === 'gray'))
    )
}

export const TrackRules1839: TrackRules = {
    map: Map1839,
    tileSet: TileSet1839,
    colorOrder: [UnlaidColor, 'yellow', 'green', 'brown', 'gray'],
    availableColors: (state) => Phases1839.phase(state.phaseId).tileColors,
    // A lay or upgrade, and another of either for ƒ20, with one upgrade at most (§8.3.1).
    allowance(state, _color, upgrade) {
        const lays = state.trackStep?.lays ?? []
        if (!lays.length) return { cost: 0 }
        if (lays.length > 1) return { reason: 'A company lays or upgrades two tiles at most.' }
        const upgraded = laidTileFace(state, TrackRules1839, lays[0]).color !== 'yellow'
        return upgrade && upgraded
            ? { reason: 'A company upgrades one tile at most.' }
            : { cost: SecondLayCost1839 }
    },
    preservesStops,
    // A tile need only meet the company's network (§15.3.1).
    useful: ({ connected }) => connected,
    homeLocations: () => [],
    passesStations: passesGovernment,
    restriction(state, request) {
        const { locationId } = request
        const laid = [...(state.trackStep?.lays ?? []), ...(state.trackStep?.extraLays ?? [])]
        if (laid.some((lay) => lay.locationId === locationId))
            return 'A company cannot upgrade a tile it laid this round.'
        if (PrivateCatalog1839.blockedBy(state, locationId))
            return 'Het Laantje van Van der Gaag blocks this hex until a company buys it.'
        return keepsStationSpaces(state, request)
            ? undefined
            : 'The tile has too few spaces for the hex’s stations and homes.'
    },
    // A tile over a printed stub has track to its edge (§12).
    placementRestriction({ locationId, definitionId, rotation }, before) {
        const stubs = StubEdges1839[locationId]
        if (!stubs || before.face.color !== UnlaidColor) return undefined
        const face = rotateTileFace(tileDefinition1839(definitionId).face, rotation)
        const reached = face.paths.flatMap((path) =>
            path.endpoints.flatMap((end) => (end.kind === 'edge' ? [end.edge] : []))
        )
        return stubs.every((edge) => reached.includes(edge))
            ? undefined
            : 'The tile must connect the track printed at the hex’s edge.'
    }
}
