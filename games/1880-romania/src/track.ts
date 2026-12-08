import {
    RailwayMapState,
    RouteNetwork,
    companyStationCenters,
    directsWithPrivate,
    holdsPermit,
    isBoomtown,
    laidTileFace,
    privateOwner,
    rotateTileFace,
    tileExits,
    unchosenBoomtownStops,
    type ConstructionState,
    type TileEdge,
    type TileRotation,
    type TrackRules
} from '@tabletop/18xx'
import { assertExists } from '@tabletop/common'
import { P2Id, P3Id, TrId } from './companies.js'
import { isAmiraCompany } from './amira.js'
import { investorsActive } from './investors.js'
import { MajorHomesRomania, MapRomania, isPoliticalBorder } from './map.js'
import { requireStateRomania } from './state.js'
import { isInvestor } from './stock.js'
import { TileColorOrderRomania, TileSetRomania, preservesStopsRomania } from './tiles.js'
import { CommunistPhaseId, PhasesRomania } from './trains.js'

/** P3 takes two mountain symbols, Ł20, off each mountain hex for its owner's companies. */
const ValeaJiuluiDiscount = 20
/** The TR pays one mountain symbol, Ł10, less in each mountain hex (§II.3.1 P8). */
const TransylvanianDiscount = 10
/** What P2's owner receives for each connection built across the border (§II.3.1 P2). */
export const BorderCrossingPayment = 20

const isUpgrade = (color: string) => color !== 'yellow'

/**
 * What the company pays less in a hex of each kind of terrain: P3 takes two mountain symbols off
 * for every company its owner directs, investors included, and the TR one more (§II.3.1; a
 * foreign investor pays its terrain otherwise, Eric Brosius, BGG 2026-10-26); Amira's companies
 * pay none (§XI.3).
 */
export function terrainDiscountsRomania(
    state: ConstructionState,
    companyId: string
): Readonly<Record<string, number>> {
    if (isAmiraCompany(state, companyId)) return { mountain: Infinity, water: Infinity }
    const mountain =
        (directsWithPrivate(state, companyId, P3Id) ? ValeaJiuluiDiscount : 0) +
        (companyId === TrId ? TransylvanianDiscount : 0)
    return mountain ? { mountain } : {}
}

/** The map as the game's board prints it, with the tiles laid (§XI). */
const board = (state: ConstructionState) =>
    new RailwayMapState(MapRomania, TileSetRomania, state.tileInventory)

/**
 * The company's home hexes still without a tile, where it must lay its first tile; Bucharest's
 * printed track is not a tile. A red home, printed or a variant board's red tile, takes no tile
 * (§VII.3.1, §XI).
 */
function untrackedHomes(state: ConstructionState, companyId: string): string[] {
    const map = board(state)
    return companyStationCenters(state, companyId)
        .map((center) => center.locationId)
        .filter(
            (locationId) => map.location(locationId).buildable && !map.tile(locationId).placement
        )
}

/**
 * Two yellow tiles, or one tile laid or upgraded, for a share company from phase B; one tile in
 * phase A, the TR's too. A foreign investor lays or upgrades one tile until the end of B1. A
 * share company builds only in a phase it holds building rights for (§VII.1, §VII.3.1–VII.3.3).
 */
function allowance(state: ConstructionState, color: string): ReturnType<TrackRules['allowance']> {
    const step = state.trackStep
    const companyId = step?.companyId
    if (!companyId) return { reason: 'No company is building.' }
    const lays = step.lays
    // Amira's companies lay or upgrade one tile a turn, with no building rights, until the gray
    // phase (§XI.3).
    if (isAmiraCompany(state, companyId)) {
        if (PhasesRomania.isAtLeast(state.phaseId, 'D1'))
            return { reason: 'Amira’s companies lay no tiles in the gray phase.' }
        return lays.length ? { reason: 'Amira’s company lays one tile a turn.' } : { cost: 0 }
    }
    if (isInvestor(companyId)) {
        if (!investorsActive(state)) return { reason: 'Foreign investors no longer build.' }
        return lays.length ? { reason: 'A foreign investor lays one tile a turn.' } : { cost: 0 }
    }
    if (!holdsPermit(requireStateRomania(state), companyId))
        return { reason: 'The company has no building rights for this phase.' }
    if (!lays.length) return { cost: 0 }
    if (!PhasesRomania.isAtLeast(state.phaseId, 'B1') || lays.length > 1)
        return { reason: 'The company has laid all the tiles it may this turn.' }
    if (isUpgrade(laidTileFace(state, TrackRulesRomania, lays[0]).color) || isUpgrade(color))
        return { reason: 'A second tile is a yellow one, after a yellow one.' }
    return { cost: 0 }
}

/** Whether track on the far side of the hex's side runs back to it, as laid and turned. */
function metAcross(state: ConstructionState, locationId: string, edge: TileEdge): boolean {
    const map = board(state)
    const other = map.across(locationId, edge)
    return !!other && tileExits(new RouteNetwork(map).face(other.location.id)).has(other.edge)
}

/**
 * In phase A no track may run to the yellow border, except a company's whose director owns P2;
 * where such track has crossed, any company may build on to meet it on the other side. From
 * phase B the border is ignored (§VII.3.1, §II.3.1 P2).
 */
function crossesPoliticalBorder(
    state: ConstructionState,
    request: { companyId: string; locationId: string },
    edge: TileEdge
): boolean {
    if (PhasesRomania.isAtLeast(state.phaseId, 'B1')) return true
    if (directsWithPrivate(state, request.companyId, P2Id)) return true
    return metAcross(state, request.locationId, edge)
}

export const TrackRulesRomania: TrackRules = {
    map: MapRomania,
    tileSet: TileSetRomania,
    colorOrder: TileColorOrderRomania,
    availableColors: (state) => PhasesRomania.phase(state.phaseId).tileColors,
    allowance,
    preservesStops: preservesStopsRomania,
    removedStops: (_locationId, before, after) => unchosenBoomtownStops(before, after),
    // A hex printed with two towns and a city may take two towns or the OO tile (§VII.3.1).
    relabels: (locationId, definitionId) =>
        isBoomtown(MapRomania.location(locationId).preprintedTile) && definitionId === '1880:235',
    useful: ({ home, newTrack, connectedCity, connectedTown, connectedTerminal }) =>
        home || newTrack || connectedCity || connectedTown || connectedTerminal,
    homeLocations: (companyId) => {
        const home = MajorHomesRomania[companyId]
        return home ? [home] : []
    },
    crossesPoliticalBorder,
    // A hex of several kinds of terrain takes its largest discount, once.
    terrainCost(state, request, cost) {
        const kinds = board(state).location(request.locationId).terrain?.kinds ?? []
        const discounts = terrainDiscountsRomania(state, request.companyId)
        return Math.max(0, cost - Math.max(0, ...kinds.map((kind) => discounts[kind] ?? 0)))
    },
    restriction(state, request) {
        const homes = untrackedHomes(state, request.companyId)
        if (homes.length && !homes.includes(request.locationId))
            return 'A company lays its first tile in its home hex.'
        return undefined
    },
    // Until the Communist phase, P2's owner receives Ł20 for each connection any company
    // completes across the border (§II.3.1 P2; Lonny, BGG 2026-11-29).
    afterLay(state, details) {
        const owner = privateOwner(state, P2Id)
        if (owner?.kind !== 'player' || PhasesRomania.isAtLeast(state.phaseId, CommunistPhaseId))
            return { payments: [], closedPrivateIds: [] }
        const exitsOf = (definitionId: string, rotation: TileRotation) => {
            const tile = TileSetRomania.definitions.find((entry) => entry.id === definitionId)
            assertExists(tile, `Tile ${definitionId} is in the set`)
            return tileExits(rotateTileFace(tile.face, rotation))
        }
        const exits = exitsOf(details.definitionId, details.rotation)
        // A tile laid on a bare hex had no track before it.
        const before = details.previous
            ? exitsOf(details.previous.definitionId, details.previous.rotation)
            : new Set<TileEdge>()
        const crossings = [...exits].filter((edge) => {
            if (before.has(edge) || !isPoliticalBorder(details.locationId, edge)) return false
            return metAcross(state, details.locationId, edge)
        })
        return {
            payments: crossings.map(() => ({
                from: { kind: 'bank' as const },
                to: owner,
                amount: BorderCrossingPayment
            })),
            closedPrivateIds: []
        }
    }
}
