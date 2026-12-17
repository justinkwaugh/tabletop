import type { RevenueCenter } from '../routes/route.js'
import { actsFor } from '../finance/receivership.js'
import * as Type from 'typebox'
import { Owner, cashOwnedBy } from '../finance/finance.js'
import type { CompanyState } from '../company/companyState.js'
import { RailwayMapState, type MapStateData, type MapTile } from '../map/mapState.js'
import type { MapLocation, RailwayMap } from '../map/map.js'
import {
    PlacedStation,
    type Station,
    type StationReservation,
    type StationState,
    replaceableStation,
    sameStationPosition
} from '../map/station.js'
import { reservationFulfilled, type StationStep } from '../stations/stationPlacement.js'
import { awaitsFinishStations } from '../stations/stationsWithTrackHandler.js'
import { CashPayment } from '../finance/cashPayments.js'
import {
    TilePlacement,
    withTiles,
    type BoardTile,
    type TileInventory,
    type TilePiece,
    type TileSet
} from '../tiles/inventory.js'
import {
    TileRotation,
    type TileDefinition,
    type TileFace,
    type TileEdge,
    type TileNode,
    type TilePath
} from '../tiles/tile.js'
import { TileEdges, faceRunsToEdge, rotateTileEdge, rotateTileFace } from '../tiles/topology.js'
import { carriedTrackStops, withTrackStops, type TrackStop } from '../tiles/trackStops.js'
import { ConstructionReachability } from './constructionReachability.js'
import { addedTrack, fixedNodeRevenue, type TileNodeMapping } from './trackUpgrade.js'
import {
    keepsExits,
    keptFace,
    replacementMappings,
    colorStep,
    replacesColorAndStops,
    requiredLabels,
    sameLabels,
    tileExitCount
} from './tileReplacement.js'
import { assert, assertExists } from '@tabletop/common'
import type { OperatingSet } from '../operating/operatingSet.js'
import type { GameEnding } from '../ending/gameEnding.js'
import type { AccessRightState } from '../rights/accessRights.js'
import { LoanRecord } from '../loans/loans.js'
import type { AutomaticBorrowing } from '../loans/automaticBorrowing.js'

export const TrackStep = Type.Object(
    {
        companyId: Type.String(),
        lays: Type.Array(
            Type.Object(
                {
                    locationId: Type.String(),
                    /** The tile laid; stored games from before it was recorded lack it. */
                    definitionId: Type.Optional(Type.String()),
                    /**
                     * Whether the lay counted as an upgrade, where its colour does not say: it
                     * skipped colours, as 18USA's plain track does as an upgrade and its green
                     * cities on empty hexes do as a lay (§12.2.4).
                     */
                    upgrade: Type.Optional(Type.Boolean()),
                    // Stored games from before these stopped being recorded may hold them; never read.
                    color: Type.Optional(Type.Unsafe<never>(Type.String())),
                    cost: Type.Optional(Type.Unsafe<never>(Type.Integer({ minimum: 0 })))
                },
                { additionalProperties: false }
            )
        ),
        completed: Type.Boolean(),
        /** Tiles a private laid this turn beyond the company's ordinary lays. */
        extraLays: Type.Optional(
            Type.Array(
                Type.Object(
                    {
                        locationId: Type.String(),
                        definitionId: Type.String(),
                        privateCompanyId: Type.String()
                    },
                    { additionalProperties: false }
                )
            )
        )
    },
    { additionalProperties: false }
)
export type TrackStep = Type.Static<typeof TrackStep>

/**
 * The face of a tile laid this turn. A lay stored before its tile was recorded reads the board,
 * which holds the same tile in The Old Prince, the only title with such games.
 */
export function laidTileFace(
    state: Pick<MapStateData, 'tileInventory'>,
    rules: Pick<TrackRules, 'map' | 'tileSet'>,
    lay: TrackStep['lays'][number]
): TileFace {
    if (!lay.definitionId)
        return new RailwayMapState(rules.map, rules.tileSet, state.tileInventory).tile(
            lay.locationId
        ).face
    const definition = rules.tileSet.definitions.find((tile) => tile.id === lay.definitionId)
    assertExists(definition, 'A lay records a tile of its set')
    return definition.face
}
/** What construction reads: the company and map, the turn's lays, and the set and ending in play. */
export type ConstructionState = CompanyState &
    MapStateData & {
        trackStep?: TrackStep
        operatingSet?: OperatingSet
        gameEnding?: GameEnding
    } & AccessRightState
export const TrackRequest = Type.Object(
    {
        companyId: Type.String(),
        locationId: Type.String(),
        definitionId: Type.String(),
        rotation: TileRotation,
        nodeMapping: Type.Record(Type.String(), Type.String())
    },
    { additionalProperties: false }
)
export type TrackRequest = Type.Static<typeof TrackRequest>
export const TrackLayEffects = Type.Object(
    {
        payments: Type.Array(CashPayment),
        closedPrivateIds: Type.Array(Type.String())
    },
    { additionalProperties: false }
)
export type TrackLayEffects = Type.Static<typeof TrackLayEffects>
export const TrackLayDetails = Type.Object(
    {
        ...TrackRequest.properties,
        placement: TilePlacement,
        previous: Type.Optional(TilePlacement),
        cost: Type.Integer({ minimum: 0 }),
        consentPlayerId: Type.Optional(Type.String()),
        terrainCost: Type.Integer({ minimum: 0 }),
        allowanceCost: Type.Integer({ minimum: 0 }),
        /** The lay skipped colours, and whether that counts as an upgrade (18USA §12.2.4). */
        upgrade: Type.Optional(Type.Boolean()),
        /** Who the allowance's cost is paid to, where not the bank. */
        allowanceRecipient: Type.Optional(Owner),
        movedStations: Type.Array(PlacedStation),
        /** Stations a reconfiguring upgrade set aside for their owners to place again. */
        displacedStationIds: Type.Optional(Type.Array(Type.String())),
        /** The upgrade rebuilt the hex's cities, keeping only its exits. */
        reconfigured: Type.Optional(Type.Literal(true)),
        effects: Type.Optional(TrackLayEffects),
        /** The loans taken to pay for the lay. */
        loans: Type.Optional(Type.Array(LoanRecord))
    },
    { additionalProperties: false }
)
export type TrackLayDetails = Type.Static<typeof TrackLayDetails>
/** An edge new track crosses, and what its border costs. */
type BorderCrossing = { edge: TileEdge; cost: number }
/** A tile laid on a hex a particular way, whoever lays it. */
export type TrackPlacement = Omit<TrackRequest, 'companyId'>
/** A way a tile may one day replace a hex's tile, with the supply's piece for it if any remains. */
export type FutureLay = TrackPlacement & { placement?: TilePlacement }
export type TrackEvaluation =
    { details: TrackLayDetails; reason?: never } | { reason: string; details?: never }
/** What a lay skipping colours costs beyond the lay, and whether it counts as an upgrade. */
export type ColorSkip = { cost: number; upgrade: boolean }

export interface TrackRules {
    map: RailwayMap
    tileSet: TileSet
    colorOrder: readonly string[]
    /** Loans the company takes for construction its cash cannot pay for (1861 §10.2). */
    borrowing?: AutomaticBorrowing
    availableColors(state: ConstructionState): readonly string[]
    /**
     * Whether the company may lay a tile of the colour, replacing a tile when ``upgrade``, and
     * what the lay costs beside its terrain: paid to the bank, or to ``recipient``, as
     * 18RoyalGorge's steel is bought from CF&I (Rule 5).
     */
    allowance(
        state: ConstructionState,
        color: string,
        upgrade?: boolean
    ): { cost: number; recipient?: Owner } | { reason: string }
    /**
     * A replacement in the same colour the title allows on this hex, such as a medium city's
     * yellow town becoming a yellow city; the title then judges its stops, and towns may become
     * cities. When it becomes allowed is the title's ``restriction``.
     */
    upgradesWithinColor?(locationId: string, before: TileFace, after: TileFace): boolean
    /**
     * Whether the title lets this tile replace the hex's tile by rebuilding its cities rather
     * than preserving their track, as 1894's green cities split into two brown cities. The family
     * then requires each exit of the old tile to remain, sets the hex's stations aside for their
     * owners to place again, and turns its reservations into claims on any of its cities.
     */
    reconfigures?(locationId: string, before: TileFace, after: TileFace): boolean
    /** A set-aside station may join a full city, beside the one already there (1894 §7.3.8). */
    sharesFullCities?: true
    /** Whether the company's network may continue through a revenue center, as its routes may. */
    stopAllowed?(state: ConstructionState, companyId: string, center: RevenueCenter): boolean
    /**
     * Whether the company's network may continue through this city though other companies'
     * stations fill it, as 18USA's Company Town never blocks (P27).
     */
    passesStations?(state: ConstructionState, companyId: string, center: RevenueCenter): boolean
    preservesStops(before: TileFace, after: TileFace): boolean
    /**
     * Stops of the replaced tile that this replacement removes, by their node ids: the rest of
     * the tile is then what must be kept, track through a removed stop running on between its
     * other ends. Swansea's printed small station goes under 1822's first yellow tile (§5.8.4),
     * and its private P2 removes a small station (§3.1.14).
     */
    removedStops?(locationId: string, before: TileFace, after: TileFace): readonly string[]
    /**
     * A town standing alone on a line of track carries onto the replacing tile's same line as a
     * track stop where that line is plain track there, as 1862's small stations do.
     */
    carriesTrackStops?: true
    /** Whether a tile on this hex must be one of the tiles of its colour with the most exits. */
    mostExits?(before: TileFace): boolean
    restriction(state: ConstructionState, request: TrackRequest): string | undefined
    /**
     * Why a tile may never lie on this hex this way, whatever the game's state: a rule of the
     * hex, the tile, its rotation and the tile it replaces, such as 1822's London tiles laid only
     * unrotated. Looking ahead at a hex honours it as every lay does; a rule that depends on the
     * game, such as the phase or who lays, belongs in ``restriction``.
     */
    placementRestriction?(placement: TrackPlacement, before: MapTile): string | undefined
    /**
     * Whether a lay is allowed: on a home hex, touching the company's network (``connected``),
     * adding connected track, raising a connected city's revenue, or putting a city, town or
     * terminal (an off-board node, such as the triangle inside Boston's tile) on the company's
     * network.
     */
    useful(change: {
        home: boolean
        connected: boolean
        newTrack: boolean
        increasedCityRevenue: boolean
        connectedCity: boolean
        connectedTown: boolean
        connectedTerminal: boolean
    }): boolean
    homeLocations(companyId: string): readonly string[]
    consentPlayerId?(state: ConstructionState, request: TrackRequest): string | undefined
    /**
     * Others whose agreement serves as well as that of ``consentPlayerId``, where the layer may
     * ask any one of several players, as beside 1822's London (§5.10.7).
     */
    otherConsentPlayerIds?(state: ConstructionState, request: TrackRequest): readonly string[]
    /**
     * Whether this lay may run new track to a side of its hex on a political border; without
     * this hook, never. 1880 Romania's pre-1919 border opens from phase B, and in phase A to the
     * companies of private P2's owner (§VII.3.1).
     */
    crossesPoliticalBorder?(
        state: ConstructionState,
        request: TrackRequest,
        edge: TileEdge
    ): boolean
    borderCost?(
        state: ConstructionState,
        request: TrackRequest,
        edge: TileEdge,
        cost: number
    ): number
    terrainCost?(state: ConstructionState, request: TrackRequest, cost: number): number
    /**
     * A tile that replaces a face more than one colour below it, where the title allows one: what
     * that costs beyond the lay, and whether it counts as an upgrade, as 18USA's plain track
     * skipping colours at $10 each, and its green city on an empty city hex, from phase 5
     * (§12.2.4). Undefined forbids it.
     */
    colorSkip?(
        state: ConstructionState,
        locationId: string,
        before: TileFace,
        after: TileFace
    ): ColorSkip | undefined
    /**
     * Tiles a lay places beside its own as one piece, such as 18RoyalGorge's brown gorge across
     * its three hexes: drawn with it while previewed and laid with it, for its one lay and cost.
     * Stations stay on a companion hex's nodes as they were, so its tile keeps their node ids.
     */
    companionTiles?(
        state: ConstructionState,
        details: Pick<TrackLayDetails, 'locationId' | 'definitionId' | 'rotation'>
    ): readonly BoardTile[]
    /** Effects of a lay just made; `ordinary` is false for a lay outside the step's own lays. */
    afterLay?(
        state: ConstructionState,
        details: TrackLayDetails,
        payer: Owner,
        ordinary: boolean
    ): TrackLayEffects
    relabels?(locationId: string, definitionId: string): boolean
    /** The city of a tile that prints this reserved spot; laying the tile moves the spot there. */
    printedReservationNode?(
        reservation: StationReservation,
        definitionId: string
    ): string | undefined
}
const Rotations: readonly TileRotation[] = [0, 1, 2, 3, 4, 5]

export class TrackConstruction {
    private reachability: ConstructionReachability | undefined
    private readonly pieces = new Map<string, ReturnType<TileSet['availablePieces']>>()
    readonly mapState: RailwayMapState
    constructor(
        readonly state: ConstructionState,
        readonly rules: TrackRules,
        readonly payer?: Owner
    ) {
        this.mapState = new RailwayMapState(rules.map, rules.tileSet, state.tileInventory)
    }
    canAct(playerId: string, companyId: string): boolean {
        const turn = this.state.trackStep
        return (
            !!turn &&
            this.state.companies.some((company) => company.id === companyId && !company.closed) &&
            !turn.completed &&
            turn.companyId === companyId &&
            actsFor(this.state, playerId, companyId)
        )
    }
    canReach(locationId: string): boolean {
        const companyId = this.state.trackStep?.companyId
        return (
            !!companyId &&
            (this.network(companyId).canReach(locationId) ||
                this.rules.useful({
                    home: this.rules.homeLocations(companyId).includes(locationId),
                    connected: false,
                    newTrack: false,
                    increasedCityRevenue: false,
                    connectedCity: false,
                    connectedTown: false,
                    connectedTerminal: false
                }))
        )
    }
    choices(locationId: string): TrackLayDetails[] {
        const reservations = this.state.stationReservations.filter(
            (reservation) => reservation.locationId === locationId
        )
        const choices: TrackLayDetails[] = []
        for (const details of this.lays(locationId))
            if (!choices.some((choice) => samePlacement(choice, details, reservations)))
                choices.push(details)
        return choices
    }
    hasChoice(locationId: string, test: (details: TrackLayDetails) => boolean = () => true) {
        for (const details of this.lays(locationId)) if (test(details)) return true
        return false
    }
    private *lays(locationId: string): Generator<TrackLayDetails> {
        const companyId = this.state.trackStep?.companyId
        if (!companyId || !this.canReach(locationId)) return
        for (const definition of this.rules.tileSet.definitions) {
            if (
                !this.basicTileAllowed(locationId, definition) ||
                'reason' in
                    this.rules.allowance(
                        this.state,
                        definition.face.color,
                        this.countsAsUpgrade(locationId, definition)
                    )
            )
                continue
            for (const rotation of Rotations) {
                const tile = this.mapState.tile(locationId)
                const before = rotateTileFace(tile.face, tile.rotation)
                const after = replacingFace(
                    this.rules,
                    before,
                    rotateTileFace(definition.face, rotation)
                ).face
                for (const nodeMapping of this.layMappings(locationId, before, after)) {
                    const { details } = this.evaluate({
                        companyId,
                        locationId,
                        definitionId: definition.id,
                        rotation,
                        nodeMapping
                    })
                    if (details) yield details
                }
            }
        }
    }
    /**
     * The players whose agreement lets the lay go ahead, the one asked unless another is named
     * first; one of them lays without asking.
     */
    consenters(request: TrackRequest): string[] {
        const first = this.rules.consentPlayerId?.(this.state, request)
        if (!first) return []
        return [first, ...(this.rules.otherConsentPlayerIds?.(this.state, request) ?? [])]
    }
    evaluate(request: TrackRequest): TrackEvaluation {
        const result = this.evaluatePlacement(request)
        if (!result.details || !this.hasMoreExitsElsewhere(request)) return result
        return { reason: 'The upgrade must use a tile of its colour with the most exits' }
    }
    private hasMoreExitsElsewhere(request: TrackRequest): boolean {
        const previous = this.mapState.tile(request.locationId)
        if (!this.rules.mostExits?.(previous.face)) return false
        const definition = this.tileDefinition(request.definitionId)
        assertExists(definition, 'An evaluated lay names a known tile')
        const before = rotateTileFace(previous.face, previous.rotation)
        return this.rules.tileSet.definitions.some(
            (other) =>
                other.face.color === definition.face.color &&
                tileExitCount(other.face) > tileExitCount(definition.face) &&
                Rotations.some((rotation) =>
                    this.layMappings(
                        request.locationId,
                        before,
                        replacingFace(this.rules, before, rotateTileFace(other.face, rotation)).face
                    ).some(
                        (nodeMapping) =>
                            !!this.evaluatePlacement({
                                ...request,
                                definitionId: other.id,
                                rotation,
                                nodeMapping
                            }).details
                    )
                )
        )
    }
    private tileDefinition(definitionId: string): TileDefinition | undefined {
        return this.rules.tileSet.definitions.find((tile) => tile.id === definitionId)
    }
    private evaluatePlacement(request: TrackRequest): TrackEvaluation {
        const { locationId, companyId, definitionId, rotation, nodeMapping } = request
        if (
            !this.state.trackStep ||
            this.state.trackStep.completed ||
            this.state.trackStep.companyId !== companyId
        )
            return { reason: 'It is not this company’s track step' }
        const known = this.rules.map.definition.locations.some(
            (location) => location.id === locationId
        )
        const definition = this.tileDefinition(definitionId)
        if (!known || !definition) return { reason: 'Unknown map location or tile' }
        if (!this.mapState.inPlay(locationId)) return { reason: 'The hex is not on this board' }
        const location = this.mapState.location(locationId)
        if (!this.basicTileAllowed(locationId, definition))
            return { reason: 'The tile’s color, labels, or stops cannot replace this hex' }
        const allowance = this.rules.allowance(
            this.state,
            definition.face.color,
            this.countsAsUpgrade(locationId, definition)
        )
        if ('reason' in allowance) return allowance
        const previous = this.mapState.tile(locationId)
        const restriction =
            this.rules.placementRestriction?.(request, previous) ??
            this.rules.restriction(this.state, request)
        if (restriction) return { reason: restriction }
        const { before, after, trackStops } = this.replacedFaces(locationId, definition, rotation)
        if (
            !this.layMappings(locationId, before, after).some(
                (mapping) =>
                    Object.keys(mapping).length === Object.keys(nodeMapping).length &&
                    Object.entries(mapping).every(([id, target]) => nodeMapping[id] === target)
            )
        )
            return { reason: 'Existing track and stops must be preserved' }
        const crossing = this.newTrackBorders(location, before, after)
        if ('reason' in crossing) return crossing
        if (
            crossing.political.some(
                (edge) => !this.rules.crossesPoliticalBorder?.(this.state, request, edge)
            )
        )
            return { reason: 'Track cannot cross the political border now' }
        const borderCost = crossing.borders.reduce(
            (sum, { edge, cost }) =>
                sum + (this.rules.borderCost?.(this.state, request, edge, cost) ?? cost),
            0
        )
        const printedTerrainCost =
            (!previous.placement ? (location.terrain?.cost ?? 0) : 0) +
            (before.upgradeCost ?? 0) +
            borderCost
        const terrainCost =
            this.rules.terrainCost?.(this.state, request, printedTerrainCost) ?? printedTerrainCost
        const consentPlayerId = this.rules.consentPlayerId?.(this.state, request)
        const skip = this.colorSkip(locationId, definition)
        const cost = terrainCost + allowance.cost + (skip?.cost ?? 0)
        const cash = cashOwnedBy(this.state, this.payer ?? { kind: 'company', companyId })
        const borrowable = this.payer
            ? 0
            : (this.rules.borrowing?.capacity(this.state, companyId) ?? 0)
        if (cash === undefined || (cash !== 'unlimited' && cash + borrowable < cost))
            return { reason: 'The company cannot afford construction' }
        const piece = this.supplyPiece(locationId, definitionId)
        if (!piece) return { reason: 'No tile remains in the supply' }
        const migrated = this.migrateStations(
            request,
            after,
            this.setsStationsAside(locationId, before, after, nodeMapping)
        )
        if (!migrated) return { reason: 'The upgrade cannot preserve all station spaces' }
        const network = this.network(companyId).connections(locationId, after, migrated)
        const newTrack = addedTrack(before, after, nodeMapping).some((path) =>
            network.paths.has(path.id)
        )
        const increasedCityRevenue = before.nodes.some(
            (node) =>
                node.kind === 'city' &&
                after.nodes.some(
                    (target) =>
                        target.id === nodeMapping[node.id] &&
                        fixedNodeRevenue(target) > fixedNodeRevenue(node) &&
                        network.nodes.has(target.id)
                )
        )
        const onNetwork = (kind: TileNode['kind']) =>
            after.nodes.some((node) => node.kind === kind && network.nodes.has(node.id))
        if (
            !this.rules.useful({
                home: this.rules.homeLocations(companyId).includes(locationId),
                connected:
                    after.paths.some((path) => network.paths.has(path.id)) ||
                    migrated.displaced.some(
                        (id) =>
                            this.state.stations.find((station) => station.id === id)?.companyId ===
                            companyId
                    ),
                newTrack,
                increasedCityRevenue,
                connectedCity: onNetwork('city'),
                connectedTown: onNetwork('town'),
                connectedTerminal: onNetwork('offboard')
            })
        )
            return {
                reason: 'Construction must add connected track or increase a connected city’s revenue'
            }
        return {
            details: {
                companyId,
                locationId,
                definitionId,
                rotation,
                nodeMapping,
                placement: {
                    pieceId: piece.id,
                    definitionId,
                    rotation,
                    ...(trackStops.length ? { trackStops } : {})
                },
                ...(previous.placement ? { previous: previous.placement } : {}),
                cost,
                terrainCost,
                ...(skip ? { upgrade: skip.upgrade } : {}),
                ...(consentPlayerId ? { consentPlayerId } : {}),
                allowanceCost: allowance.cost,
                ...(allowance.recipient ? { allowanceRecipient: allowance.recipient } : {}),
                movedStations: migrated.moved,
                ...(migrated.displaced.length ? { displacedStationIds: migrated.displaced } : {}),
                ...(migrated.reconfigured ? { reconfigured: true } : {})
            }
        }
    }
    /**
     * The stations a lay offered by ``futureLays`` would leave. Future lays do not judge
     * whether the hex's stations fit, so stations a real lay could not keep are set aside.
     */
    futureStations(lay: FutureLay): StationState {
        const definition = this.tileDefinition(lay.definitionId)
        assertExists(definition, 'A future lay names a known tile')
        const { before, after } = this.replacedFaces(lay.locationId, definition, lay.rotation)
        const migrated = this.migrateStations(
            lay,
            after,
            this.setsStationsAside(lay.locationId, before, after, lay.nodeMapping)
        )
        if (!migrated)
            return stationsAfterReconfiguration(
                this.state,
                lay.locationId,
                this.placedStationsOn(lay.locationId)
            )
        const { stations, stationReservations, hexReservations } = migrated
        return { stations, stationReservations, ...(hexReservations ? { hexReservations } : {}) }
    }
    stationsAfter(details: TrackLayDetails): StationState {
        return stationsAfterLay(this.state, details, this.rules)
    }
    inventoryAfter(
        details: Pick<TrackLayDetails, 'locationId' | 'definitionId' | 'rotation' | 'placement'>
    ): TileInventory {
        const { tileSet } = this.rules
        return withTiles(
            tileSet,
            tileSet.replace(this.state.tileInventory, {
                locationId: details.locationId,
                placement: details.placement,
                returnPrevious: true
            }),
            this.rules.companionTiles?.(this.state, details) ?? []
        )
    }
    private network(companyId: string): ConstructionReachability {
        return (this.reachability ??= trackReachability(
            this.state,
            this.rules,
            companyId,
            this.mapState
        ))
    }
    private availablePieces(definitionId: string): ReturnType<TileSet['availablePieces']> {
        let pieces = this.pieces.get(definitionId)
        if (!pieces) {
            pieces = this.rules.tileSet.availablePieces(this.state.tileInventory, definitionId)
            this.pieces.set(definitionId, pieces)
        }
        return pieces
    }
    /** A piece the hex may take this tile from: one in the supply, or the hex's own flipped over. */
    private supplyPiece(locationId: string, definitionId: string): TilePiece | undefined {
        const previous = this.mapState.tile(locationId).placement
        return (
            this.availablePieces(definitionId)[0] ??
            this.rules.tileSet.pieces.find(
                (piece) =>
                    piece.id === previous?.pieceId && piece.faceDefinitionIds.includes(definitionId)
            )
        )
    }
    /**
     * Every way a tile of the set may replace the hex's tile by the map and the tiles alone, as a
     * player looking ahead sees it: whatever the phase, the company, its cash and reach, the
     * hex's stations or the title's restrictions. A tile the supply has run out of has no
     * placement.
     */
    futureLays(locationId: string): FutureLay[] {
        const lays = [...this.unrankedFutureLays(locationId)]
        return this.ranksByMostExits(locationId) ? this.withMostExits(lays) : lays
    }
    /** Whether some tile may one day replace the hex's tile, as ``futureLays`` would offer. */
    hasFutureLay(locationId: string): boolean {
        return !this.unrankedFutureLays(locationId).next().done
    }
    /** Whether ``futureLays`` offers the tile on the hex, whether or not the supply has one. */
    hasFutureLayOf(locationId: string, definitionId: string): boolean {
        if (this.ranksByMostExits(locationId))
            return this.futureLays(locationId).some((lay) => lay.definitionId === definitionId)
        const definition = this.tileDefinition(definitionId)
        assertExists(definition, `The tile set has tile ${definitionId}`)
        return !this.unrankedFutureLays(locationId, [definition]).next().done
    }
    /** Whether the hex's tile must give way to the most exits of a colour the supply has. */
    private ranksByMostExits(locationId: string): boolean {
        return !!this.rules.mostExits?.(this.mapState.tile(locationId).face)
    }
    private *unrankedFutureLays(
        locationId: string,
        definitions: readonly TileDefinition[] = this.rules.tileSet.definitions
    ): Generator<FutureLay> {
        const location = this.mapState.location(locationId)
        const tile = this.mapState.tile(locationId)
        const before = rotateTileFace(tile.face, tile.rotation)
        for (const definition of definitions) {
            if (!this.basicTileAllowed(locationId, definition, this.rules.colorOrder)) continue
            const piece = this.supplyPiece(locationId, definition.id)
            for (const rotation of Rotations) {
                const { face: after, trackStops } = replacingFace(
                    this.rules,
                    before,
                    rotateTileFace(definition.face, rotation)
                )
                if ('reason' in this.newTrackBorders(location, before, after)) continue
                const placement = this.layMappings(locationId, before, after)
                    .map((nodeMapping) => ({
                        locationId,
                        definitionId: definition.id,
                        rotation,
                        nodeMapping
                    }))
                    .find((placement) => !this.rules.placementRestriction?.(placement, tile))
                if (!placement) continue
                yield {
                    ...placement,
                    ...(piece && this.companionsInSupply(placement)
                        ? {
                              placement: {
                                  pieceId: piece.id,
                                  definitionId: definition.id,
                                  rotation,
                                  ...(trackStops.length ? { trackStops } : {})
                              }
                          }
                        : {})
                }
            }
        }
    }
    private companionsInSupply(placement: TrackPlacement): boolean {
        return (this.rules.companionTiles?.(this.state, placement) ?? []).every(
            (tile) => this.availablePieces(tile.definitionId).length > 0
        )
    }
    /** Whether the hex has track, or a neighbour's track runs to the edge they share. */
    meetsTrack(locationId: string): boolean {
        if (this.placedFace(locationId).paths.length) return true
        return TileEdges.some((edge) => {
            const neighbor = this.mapState.neighbor(locationId, edge)
            return (
                !!neighbor && faceRunsToEdge(this.placedFace(neighbor.id), rotateTileEdge(edge, 3))
            )
        })
    }
    private placedFace(locationId: string): TileFace {
        const tile = this.mapState.tile(locationId)
        return rotateTileFace(tile.face, tile.rotation)
    }
    /**
     * The lays a hex that must take the most exits of a colour allows: of each colour, those with
     * no fewer exits than any the supply still has, as ``hasMoreExitsElsewhere`` judges a lay.
     */
    private withMostExits(lays: readonly FutureLay[]): FutureLay[] {
        const exits = (lay: FutureLay) => {
            const definition = this.tileDefinition(lay.definitionId)
            assertExists(definition, 'A future lay names a known tile')
            return { color: definition.face.color, count: tileExitCount(definition.face) }
        }
        const most = new Map<string, number>()
        for (const lay of lays.filter((lay) => lay.placement)) {
            const { color, count } = exits(lay)
            most.set(color, Math.max(count, most.get(color) ?? 0))
        }
        return lays.filter((lay) => {
            const { color, count } = exits(lay)
            return count >= (most.get(color) ?? 0)
        })
    }
    /**
     * The borders the face's new track crosses, by edge, or why its track cannot leave the hex:
     * off the map, across an impassable border, or onto a fixed hex without track to meet it.
     * New track to a political border is listed apart, since whether it may cross depends on
     * the game (``TrackRules.crossesPoliticalBorder``), not on the hex.
     */
    private newTrackBorders(
        location: MapLocation,
        before: TileFace,
        after: TileFace
    ): { reason: string } | { borders: BorderCrossing[]; political: TileEdge[] } {
        const borders: BorderCrossing[] = []
        const political: TileEdge[] = []
        const edges = new Set(
            after.paths.flatMap((path) =>
                path.endpoints.flatMap((end) => (end.kind === 'edge' ? [end.edge] : []))
            )
        )
        for (const edge of edges) {
            const neighbor = this.mapState.neighbor(location.id, edge)
            if (!neighbor) return { reason: 'Track cannot run off the map' }
            const opposite = rotateTileEdge(edge, 3)
            const crossed = [
                ...(location.borders?.filter((border) => border.edge === edge) ?? []),
                ...(neighbor.borders?.filter((border) => border.edge === opposite) ?? [])
            ]
            if (crossed.some((border) => border.kind === 'impassable'))
                return { reason: 'Track cannot cross an impassable border' }
            if (
                crossed.some((border) => border.kind === 'barrier') &&
                !faceRunsToEdge(before, edge) &&
                faceRunsToEdge(this.placedFace(neighbor.id), opposite)
            )
                return { reason: 'Track cannot connect across a barrier' }
            if (!neighbor.buildable && !faceRunsToEdge(this.placedFace(neighbor.id), opposite))
                return { reason: 'Track must meet the track in a fixed neighboring hex' }
            if (!faceRunsToEdge(before, edge)) {
                borders.push({
                    edge,
                    cost: Math.max(0, ...crossed.map((border) => border.cost ?? 0))
                })
                if (crossed.some((border) => border.kind === 'political')) political.push(edge)
            }
        }
        return { borders, political }
    }
    hasFutureUpgrade(locationId: string): boolean {
        const tile = this.mapState.tile(locationId)
        const before = rotateTileFace(tile.face, tile.rotation)
        return this.rules.tileSet.definitions.some(
            (definition) =>
                this.basicTileAllowed(locationId, definition, this.rules.colorOrder) &&
                this.availablePieces(definition.id).length > 0 &&
                Rotations.some(
                    (rotation) =>
                        this.layMappings(
                            locationId,
                            before,
                            replacingFace(
                                this.rules,
                                before,
                                rotateTileFace(definition.face, rotation)
                            ).face
                        ).length > 0
                )
        )
    }
    /** The node mappings that keep the hex's track, or a reconfiguration's empty mapping. */
    private layMappings(locationId: string, before: TileFace, after: TileFace): TileNodeMapping[] {
        const mappings = replacementMappings(keptFace(this.rules, locationId, before, after), after)
        if (mappings.length || !this.reconfiguring(locationId, before, after)) return mappings
        return [{}]
    }
    private reconfiguring(locationId: string, before: TileFace, after: TileFace): boolean {
        return !!this.rules.reconfigures?.(locationId, before, after) && keepsExits(before, after)
    }
    private setsStationsAside(
        locationId: string,
        before: TileFace,
        after: TileFace,
        nodeMapping: TileNodeMapping
    ): boolean {
        return this.reconfiguring(locationId, before, after) && !Object.keys(nodeMapping).length
    }
    private replacedFaces(
        locationId: string,
        definition: TileDefinition,
        rotation: TileRotation
    ): { before: TileFace; after: TileFace; trackStops: TrackStop[] } {
        const previous = this.mapState.tile(locationId)
        const before = rotateTileFace(previous.face, previous.rotation)
        const { face: after, trackStops } = replacingFace(
            this.rules,
            before,
            rotateTileFace(definition.face, rotation)
        )
        return { before, after, trackStops }
    }
    private placedStationsOn(locationId: string): PlacedStation[] {
        return this.state.stations.flatMap((station) =>
            station.status === 'placed' && station.position.locationId === locationId
                ? [station]
                : []
        )
    }
    private replacesTile(locationId: string): boolean {
        return this.rules.colorOrder.indexOf(this.mapState.tile(locationId).face.color) > 0
    }
    private colorSkip(locationId: string, definition: TileDefinition): ColorSkip | undefined {
        const before = this.mapState.tile(locationId).face
        if (colorStep(this.rules, before, definition.face) < 2) return undefined
        return this.rules.colorSkip?.(this.state, locationId, before, definition.face)
    }
    private countsAsUpgrade(locationId: string, definition: TileDefinition): boolean {
        return this.replacesTile(locationId) || !!this.colorSkip(locationId, definition)?.upgrade
    }
    private basicTileAllowed(
        locationId: string,
        definition: TileDefinition,
        colors: readonly string[] = this.rules.availableColors(this.state)
    ): boolean {
        const location = this.mapState.location(locationId)
        const before = this.mapState.tile(locationId).face
        const after = definition.face
        if (
            !location.buildable ||
            !this.mapState.inPlay(locationId) ||
            !colors.includes(after.color) ||
            !replacesColorAndStops(
                this.rules,
                locationId,
                before,
                after,
                !!this.colorSkip(locationId, definition)
            )
        )
            return false
        return (
            !!this.rules.relabels?.(locationId, definition.id) ||
            sameLabels(
                requiredLabels(location, after.color, this.rules.colorOrder, before.labels),
                after.labels
            )
        )
    }
    private migrateStations(
        request: Pick<TrackRequest, 'locationId' | 'definitionId' | 'nodeMapping'>,
        after: TileFace,
        reconfigured = false
    ):
        | (StationState & { moved: PlacedStation[]; displaced: string[]; reconfigured: boolean })
        | undefined {
        const { locationId, nodeMapping: mapping } = request
        if (reconfigured) {
            const displaced = this.placedStationsOn(locationId)
            return {
                ...stationsAfterReconfiguration(this.state, locationId, displaced),
                moved: [],
                displaced: displaced.map((station) => station.id),
                reconfigured
            }
        }
        const before = this.mapState.tile(locationId).face
        const occupied = new Map<string, Set<number>>()
        const seated = new Map<string, PlacedStation>()
        const here = this.placedStationsOn(locationId)
        const cityAfter = (station: PlacedStation) => {
            const nodeId = mapping[station.position.nodeId]
            const node = after.nodes.find((entry) => entry.id === nodeId)
            return node?.kind === 'city' ? node : undefined
        }
        const spacesBefore = (station: PlacedStation) => {
            const node = before.nodes.find((entry) => entry.id === station.position.nodeId)
            return node?.kind === 'city' ? node.stationSlots : 0
        }
        const take = (station: PlacedStation, nodeId: string, slot: number) => {
            occupied.set(nodeId, (occupied.get(nodeId) ?? new Set<number>()).add(slot))
            seated.set(station.id, {
                ...station,
                position: { locationId, nodeId, slot }
            })
        }
        const free = (nodeId: string, from: number, to: number) =>
            Array.from({ length: Math.max(0, to - from) }, (_, index) => from + index).filter(
                (slot) => !occupied.get(nodeId)?.has(slot)
            )
        // Stations in a city's own spaces keep them, or take another where theirs is gone;
        // replaceable ones go last, and leave the map where no space is left.
        const replaceable = (station: PlacedStation) => replaceableStation(this.rules.map, station)
        const inSpaces = here.filter((entry) => entry.position.slot < spacesBefore(entry))
        const dropped = new Set<string>()
        for (const station of [
            ...inSpaces.filter((entry) => !replaceable(entry)),
            ...inSpaces.filter(replaceable)
        ]) {
            const node = cityAfter(station)
            const kept = node ? free(node.id, 0, node.stationSlots) : []
            const slot = kept.includes(station.position.slot) ? station.position.slot : kept[0]
            if (node && slot !== undefined) take(station, node.id, slot)
            else if (replaceable(station)) dropped.add(station.id)
            else return undefined
        }
        // A station beside a full city moves into a space the upgrade adds, unless that space
        // is still awaited by another company's home; otherwise it stays beside the city.
        for (const station of here.filter((entry) => entry.position.slot >= spacesBefore(entry))) {
            const node = cityAfter(station)
            if (!node) return undefined
            const awaited = new Set(
                this.state.stationReservations
                    .filter(
                        (reservation) =>
                            reservation.locationId === locationId &&
                            reservation.nodeId === station.position.nodeId &&
                            reservation.companyId !== station.companyId &&
                            !reservationFulfilled(this.state, reservation, {})
                    )
                    .map((reservation) => reservation.companyId)
            ).size
            const spaces = free(node.id, 0, node.stationSlots)
            const [space] = spaces
            const moves =
                node.stationSlots > spacesBefore(station) &&
                space !== undefined &&
                spaces.length > awaited
            if (moves) {
                take(station, node.id, space)
                continue
            }
            const [beside] = free(node.id, node.stationSlots, node.stationSlots + here.length)
            assertExists(beside, 'There is always room beside a city')
            take(station, node.id, beside)
        }
        const stations = this.state.stations
            .filter((station) => !dropped.has(station.id))
            .map((station) => seated.get(station.id) ?? station)
        const moved = here.flatMap((station) => {
            const now = seated.get(station.id)
            return now &&
                (now.position.nodeId !== station.position.nodeId ||
                    now.position.slot !== station.position.slot)
                ? [now]
                : []
        })
        return {
            stations,
            moved,
            displaced: [],
            reconfigured: false,
            stationReservations: reservationsAfterLay(this.state, this.rules, request),
            hexReservations: this.state.hexReservations
        }
    }
}

/** A turned replacing face with the stops it carries from the turned face it replaces. */
function replacingFace(
    rules: Pick<TrackRules, 'carriesTrackStops' | 'tileSet'>,
    before: TileFace,
    after: TileFace
): { face: TileFace; trackStops: TrackStop[] } {
    if (!rules.carriesTrackStops) return { face: after, trackStops: [] }
    const trackStops = carriedTrackStops(before, after)
    return {
        face: withTrackStops(after, trackStops, rules.tileSet.trackStopRevenue),
        trackStops
    }
}

/**
 * The track a requested lay adds to its hex, each path with its gauge, as a title's terrain cost
 * may depend on: paths of the laid tile not running where the replaced tile's track of a gauge
 * they keep did. A path changing to dual track is added track.
 */
export function layAddedTrack(
    state: Pick<MapStateData, 'tileInventory'>,
    rules: Pick<TrackRules, 'map' | 'tileSet' | 'carriesTrackStops'>,
    request: Pick<TrackRequest, 'locationId' | 'definitionId' | 'rotation' | 'nodeMapping'>
): readonly TilePath[] {
    const previous = new RailwayMapState(rules.map, rules.tileSet, state.tileInventory).tile(
        request.locationId
    )
    const definition = rules.tileSet.definitions.find((tile) => tile.id === request.definitionId)
    assertExists(definition, 'A lay names a tile of its set')
    const before = rotateTileFace(previous.face, previous.rotation)
    const after = replacingFace(
        rules,
        before,
        rotateTileFace(definition.face, request.rotation)
    ).face
    return addedTrack(before, after, request.nodeMapping)
}

/**
 * A reconfigured hex sets its stations aside and turns its reservations into claims on any of
 * its cities.
 */
function stationsAfterReconfiguration(
    state: StationState,
    locationId: string,
    displaced: readonly { id: string }[]
): StationState {
    const reservations = state.stationReservations.filter(
        (reservation) => reservation.locationId === locationId
    )
    const claims = [...new Set(reservations.map((reservation) => reservation.companyId))].map(
        (companyId) => ({ companyId, locationId })
    )
    return {
        stations: state.stations.map((station): Station =>
            displaced.some((entry) => entry.id === station.id)
                ? {
                      id: station.id,
                      companyId: station.companyId,
                      status: 'displaced',
                      locationId
                  }
                : station
        ),
        stationReservations: state.stationReservations.filter(
            (reservation) => reservation.locationId !== locationId
        ),
        ...(state.hexReservations || claims.length
            ? { hexReservations: [...(state.hexReservations ?? []), ...claims] }
            : {})
    }
}

export function stationsAfterLay(
    state: StationState,
    details: TrackLayDetails,
    rules: Pick<TrackRules, 'printedReservationNode' | 'map' | 'tileSet'>
): StationState {
    if (details.reconfigured)
        return stationsAfterReconfiguration(
            state,
            details.locationId,
            (details.displacedStationIds ?? []).map((id) => ({ id }))
        )
    return {
        stations: withoutUnseated(
            state.stations.map(
                (station) =>
                    details.movedStations.find((moved) => moved.id === station.id) ?? station
            ),
            details,
            rules
        ),
        stationReservations: reservationsAfterLay(state, rules, details),
        ...(state.hexReservations ? { hexReservations: state.hexReservations } : {})
    }
}

/** The stations without the hex's replaceable ones its new tile has no space for. */
function withoutUnseated(
    stations: readonly Station[],
    { locationId, definitionId }: Pick<TrackLayDetails, 'locationId' | 'definitionId'>,
    { map, tileSet }: Pick<TrackRules, 'map' | 'tileSet'>
): Station[] {
    const face = tileSet.definitions.find((tile) => tile.id === definitionId)?.face
    assertExists(face, 'A lay names a tile of its set')
    return stations.filter((station, _index, all) => {
        if (
            station.status !== 'placed' ||
            station.position.locationId !== locationId ||
            !replaceableStation(map, station)
        )
            return true
        const { nodeId, slot } = station.position
        const node = face.nodes.find((entry) => entry.id === nodeId)
        return (
            node?.kind === 'city' &&
            slot < node.stationSlots &&
            !all.some(
                (other) =>
                    other.id !== station.id &&
                    other.status === 'placed' &&
                    sameStationPosition(other.position, station.position)
            )
        )
    })
}

function reservationsAfterLay(
    state: StationState,
    rules: Pick<TrackRules, 'printedReservationNode'>,
    lay: Pick<TrackRequest, 'locationId' | 'definitionId' | 'nodeMapping'>
): StationReservation[] {
    return state.stationReservations.map((reservation) =>
        reservation.locationId === lay.locationId
            ? {
                  ...reservation,
                  nodeId:
                      rules.printedReservationNode?.(reservation, lay.definitionId) ??
                      lay.nodeMapping[reservation.nodeId]
              }
            : reservation
    )
}

function samePlacement(
    first: TrackLayDetails,
    second: TrackLayDetails,
    reservations: readonly StationReservation[]
): boolean {
    const reserved = ({ nodeMapping }: TrackLayDetails) =>
        reservations.map(({ companyId, nodeId }) => [companyId, nodeMapping[nodeId]])
    return (
        first.definitionId === second.definitionId &&
        first.rotation === second.rotation &&
        sameMembers(first.movedStations, second.movedStations) &&
        sameMembers(reserved(first), reserved(second))
    )
}

function sameMembers(first: readonly unknown[], second: readonly unknown[]): boolean {
    const keys = (items: readonly unknown[]) => items.map((item) => JSON.stringify(item)).sort()
    return JSON.stringify(keys(first)) === JSON.stringify(keys(second))
}

export function validateTrackStep(
    state: {
        machineState: string
        trackStep?: TrackStep
        stationStep?: Pick<StationStep, 'companyId' | 'completed'>
        operatingSet?: { companyOrder: readonly string[] }
    },
    { stationsWithTrack = false }: { stationsWithTrack?: boolean } = {}
): void {
    if (state.machineState !== 'LayingTrack' && state.machineState !== 'PlacingStation') return
    const { trackStep } = state
    assert(
        trackStep && state.operatingSet?.companyOrder.includes(trackStep.companyId),
        'Track step requires an operating company'
    )
    const finished =
        state.machineState === 'PlacingStation' ||
        (stationsWithTrack && awaitsFinishStations(state))
    assert(trackStep.completed === finished, 'Track completion does not match the machine state')
}

/** The company's network as its track rules trace it: the stops it may not continue through, and the full cities it may. */
export function trackReachability(
    state: ConstructionState,
    rules: Pick<TrackRules, 'map' | 'tileSet' | 'stopAllowed' | 'passesStations'>,
    companyId: string,
    mapState = new RailwayMapState(rules.map, rules.tileSet, state.tileInventory)
): ConstructionReachability {
    return new ConstructionReachability(
        mapState,
        state,
        companyId,
        (locationId, nodeId) =>
            rules.stopAllowed?.(state, companyId, { locationId, nodeId }) === false,
        (locationId, nodeId) =>
            rules.passesStations?.(state, companyId, { locationId, nodeId }) ?? false
    )
}
