import { placeBlockingStations } from './stations.js'
import { assertExists } from '@tabletop/common'
import {
    RailwayMapState,
    privateOwner,
    type ConstructionState,
    rotateTileEdge,
    completedCrossingCost,
    minimumLayCost,
    unpaidTerrainCost,
    yellowPlusOneAllowance,
    sameStopCounts,
    type TrackRules
} from '@tabletop/18xx'
import { EighteenFortySixMap, LandGrantLocations, PrivateTrackBlocks } from './map.js'
import { EighteenFortySixTileSet } from './tiles.js'
import { Phases1846 } from './trains.js'
import { draftCompany } from './catalog.js'
import { privateInGame, privateReservesTrack } from './privateRules.js'

/** What the Tunnel Blasting Company takes off its owning corporation's mountain costs. */
export const TunnelBlastingDiscount = 20
export function ownsTunnelBlasting(
    state: Pick<ConstructionState, 'companies' | 'certificates'>,
    companyId: string
): boolean {
    if (!privateInGame(state, 'TBC')) return false
    const owner = privateOwner(state, 'TBC')
    return owner?.kind === 'company' && owner.companyId === companyId
}

const TrackData1846 = { map: EighteenFortySixMap, tileSet: EighteenFortySixTileSet }
export const TrackRules1846: TrackRules = {
    map: EighteenFortySixMap,
    tileSet: EighteenFortySixTileSet,
    colorOrder: ['white', 'yellow', 'green', 'brown', 'gray'],
    availableColors: (state) => Phases1846.phase(state.phaseId).tileColors,
    allowance: (state, color) => yellowPlusOneAllowance(TrackData1846)(state, color),
    preservesStops: sameStopCounts,
    useful: ({ newTrack, connectedCity }) => newTrack || connectedCity,
    homeLocations: (id) => EighteenFortySixMap.reservedLocationIds(id),
    restriction(state, request) {
        for (const [privateId, locations] of Object.entries(PrivateTrackBlocks))
            if (locations.includes(request.locationId) && privateReservesTrack(state, privateId))
                return `This hex is reserved for the ${draftCompany(privateId).name} until a corporation buys it.`
        return undefined
    },
    borderCost(state, request, edge, cost) {
        const neighbor = EighteenFortySixMap.neighbor(request.locationId, edge)
        assertExists(neighbor, 'Construction validates neighboring hexes before pricing borders')
        const opposite = rotateTileEdge(edge, 3)
        const borders = [
            ...(EighteenFortySixMap.location(request.locationId).borders ?? []).filter(
                (border) => border.edge === edge
            ),
            ...(neighbor.borders ?? []).filter((border) => border.edge === opposite)
        ]
        const chargedCost =
            ownsTunnelBlasting(state, request.companyId) &&
            borders.some((border) => border.kind === 'mountain')
                ? Math.max(0, cost - TunnelBlastingDiscount)
                : cost
        return completedCrossingCost(TrackData1846, state, request, edge, chargedCost)
    },
    afterLay(state, details) {
        if (
            new RailwayMapState(
                EighteenFortySixMap,
                EighteenFortySixTileSet,
                state.tileInventory
            ).tile(details.locationId).face.color === 'green'
        )
            placeBlockingStations(state, details.locationId)
        return { payments: [], closedPrivateIds: [] }
    },
    terrainCost(state, request, cost) {
        const previous = new RailwayMapState(
            EighteenFortySixMap,
            EighteenFortySixTileSet,
            state.tileInventory
        ).tile(request.locationId)
        if (
            previous.face.color === 'white' &&
            request.companyId === 'IC' &&
            LandGrantLocations.includes(request.locationId)
        )
            return cost
        const terrain = unpaidTerrainCost(TrackData1846, state, request.locationId)
        const mountainDiscount =
            !previous.placement &&
            ownsTunnelBlasting(state, request.companyId) &&
            EighteenFortySixMap.location(request.locationId).terrain?.kinds.includes('mountain')
                ? Math.min(TunnelBlastingDiscount, terrain)
                : 0
        return minimumLayCost(TrackData1846, 20)(state, request, cost) - mountainDiscount
    }
}
