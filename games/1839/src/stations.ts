import {
    StationPosition,
    TrackNetwork,
    closePrivate,
    controllingOwner,
    finiteCashOwnedBy,
    getCompany,
    hasTurnMark,
    markTurn,
    privateOwner,
    sameStationPosition,
    settleCashPayments,
    stepAction,
    titleAction,
    type ActionDefinition,
    type PlacedStation,
    type StationRules,
    type StationState,
    type StepAction
} from '@tabletop/18xx'
import { ActionSource, assert, assertExists, type HydratedAction } from '@tabletop/common'
import * as Type from 'typebox'
import { hasUnreservedSpace, hexPositions, mapState1839, nrsHomePending } from './cities.js'
import { isPublicCompany } from './companies.js'
import { addGovernmentStation, moveStation, returnStationToCharter } from './government.js'
import { KabinetId, RoosendaalId } from './ids.js'
import { Map1839, NrsSecondHomes1839 } from './map.js'
import { RoosendaalCost, operatesWith, roosendaalLocation } from './privatePowers.js'
import { passesGovernment, swappedMark } from './routes.js'
import {
    AnsweringStationState,
    ReturningStationState,
    StationProposal,
    requireState1839,
    type HydratedState1839,
    type StateHandler1839
} from './state.js'
import { TileSet1839 } from './tiles.js'
import { phaseAtLeast } from './trains.js'

const Id = Type.String({ minLength: 1 })
export const StationCost1839 = 80
/** Marks a swap or a Kabinet-Rochussen move made as the turn's station placement (§8.3.2). */
const StationUsedMark = 'station-used'

/** Whether the Roosendaal - Vlissingen would place this station, connected or not (§14.2.2.1.2). */
function roosendaalStation(
    state: Parameters<NonNullable<StationRules['allowsDisconnected']>>[0],
    companyId: string,
    locationId: string
): boolean {
    const title = requireState1839(state)
    if (!NrsSecondHomes1839.includes(locationId)) return false
    if (!operatesWith(title, RoosendaalId, companyId)) return false
    const laid = roosendaalLocation(title)
    return !laid || laid === locationId
}

/** Whether the Roosendaal - Vlissingen placed this station, which closes it (§14.2.2.1.2). */
export function placedByRoosendaal(state: HydratedState1839, stationId: string): boolean {
    const station = placedStation(state, stationId)
    if (!station || !roosendaalStation(state, station.companyId, station.position.locationId))
        return false
    const { locationId, nodeId } = station.position
    if (roosendaalLocation(state) === locationId) return true
    const network = new TrackNetwork(
        mapState1839(state),
        stationsWithout(state, stationId),
        station.companyId,
        undefined,
        undefined,
        undefined,
        (location, node) =>
            passesGovernment(state, station.companyId, { locationId: location, nodeId: node })
    )
    return !network.reaches(locationId, { kind: 'node', nodeId })
}

function stationsWithout(state: HydratedState1839, stationId: string): StationState {
    return {
        stations: state.stations.filter(({ id }) => id !== stationId),
        stationReservations: state.stationReservations
    }
}

export const StationRules1839: StationRules = {
    map: Map1839,
    tileSet: TileSet1839,
    placementCost(state, _stationId, context) {
        if (!context) return StationCost1839
        const { companyId, connected, position } = context
        if (!roosendaalStation(state, companyId, position.locationId)) return StationCost1839
        // The private's tile and station cost ƒ80 together, its station alone ƒ80.
        if (roosendaalLocation(state) === position.locationId) return 0
        return connected ? StationCost1839 : RoosendaalCost
    },
    allowsDisconnected: (state, { companyId, position }) =>
        roosendaalStation(state, companyId, position.locationId),
    // One a round besides the homes; a swap or a move takes its place (§8.3.2).
    placementLimit: (state) => (hasTurnMark(requireState1839(state), StationUsedMark) ? 0 : 1),
    passesStations: passesGovernment,
    holdsStationStep(stateObject, companyId) {
        const state = requireState1839(stateObject)
        return canSwap(state, companyId) || kabinetHolds(state, companyId)
    },
    pendingHomes: () => [],
    // One of Arnhem and Venlo keeps a space for the NRS (§8.3.2.1), beside homes reserved there.
    cityClosed(stateObject, locationId, _nodeId, companyId) {
        const state = requireState1839(stateObject)
        return (
            NrsSecondHomes1839.includes(locationId) &&
            nrsHomePending(state) &&
            !hasUnreservedSpace(state, locationId, companyId)
        )
    }
}

function placedStation(state: HydratedState1839, stationId: string): PlacedStation | undefined {
    const station = state.stations.find((entry) => entry.id === stationId)
    return station?.status === 'placed' ? station : undefined
}

function placedStations(state: HydratedState1839, companyId: string): PlacedStation[] {
    return state.stations.flatMap((station) =>
        station.companyId === companyId && station.status === 'placed' ? [station] : []
    )
}

/** Whether the company may still swap or move a station in its station step. */
export function stationStepOpen(state: HydratedState1839, companyId: string): boolean {
    const step = state.stationStep
    return (
        state.machineState === 'PlacingStation' &&
        step?.companyId === companyId &&
        !step.completed &&
        step.placedStationIds.length === 0 &&
        !hasTurnMark(state, StationUsedMark)
    )
}

/** Stations of other companies that have operated, which a company may swap for (§8.3.2.3). */
export function swappableStations(state: HydratedState1839, companyId: string): PlacedStation[] {
    return state.stations.flatMap((station) => {
        if (
            station.status !== 'placed' ||
            station.companyId === companyId ||
            !isPublicCompany(station.companyId)
        )
            return []
        const other = getCompany(state, station.companyId)
        return other.floated && other.operated && !other.closed ? [station] : []
    })
}

/**
 * A swap may not leave all the company's stations in one hex (§8.3.2.3), so a company with one
 * station on the map never swaps (the designer: it must keep a station to run from).
 */
function leavesOneHex(state: HydratedState1839, own: PlacedStation, other: PlacedStation): boolean {
    const others = placedStations(state, own.companyId).filter(({ id }) => id !== own.id)
    return (
        others.length === 0 ||
        others.every(({ position }) => position.locationId === other.position.locationId)
    )
}

export function canSwapStations(
    state: HydratedState1839,
    companyId: string,
    stationId: string,
    otherStationId: string
): boolean {
    const own = placedStation(state, stationId)
    const other = swappableStations(state, companyId).find(({ id }) => id === otherStationId)
    return (
        stationStepOpen(state, companyId) &&
        own?.companyId === companyId &&
        !!other &&
        !leavesOneHex(state, own, other) &&
        !hasTurnMark(state, refusedMark(stationId, otherStationId)) &&
        finiteCashOwnedBy(state, { kind: 'company', companyId }) >= StationCost1839
    )
}

function canSwap(state: HydratedState1839, companyId: string): boolean {
    return (
        finiteCashOwnedBy(state, { kind: 'company', companyId }) >= StationCost1839 &&
        stationStepOpen(state, companyId) &&
        swappableStations(state, companyId).length > 0
    )
}

/** Hexes where the company now has two stations, one of which its director returns. */
function doubledHexes(state: HydratedState1839, companyId: string): string[] {
    const hexes = placedStations(state, companyId).map(({ position }) => position.locationId)
    return [...new Set(hexes.filter((id, index) => hexes.indexOf(id) !== index))]
}

function noteReturns(state: HydratedState1839, companyIds: readonly string[]): void {
    const returns = companyIds.flatMap((companyId) =>
        doubledHexes(state, companyId).map((locationId) => ({ companyId, locationId }))
    )
    if (returns.length) state.stationReturns = returns
}

function swapStations(
    state: HydratedState1839,
    proposal: Extract<StationProposal, { kind: 'swap' }>
): void {
    const own = placedStation(state, proposal.stationId)
    const other = placedStation(state, proposal.otherStationId)
    assert(own && other, 'Both stations of a swap are placed')
    settleCashPayments(state, [
        {
            from: { kind: 'company', companyId: proposal.companyId },
            to: { kind: 'bank' },
            amount: StationCost1839
        }
    ])
    state.stations = state.stations.map((station) =>
        station.id === own.id
            ? { ...own, position: { ...other.position } }
            : station.id === other.id
              ? { ...other, position: { ...own.position } }
              : station
    )
    markTurn(state, StationUsedMark)
    markTurn(state, swappedMark(own.id))
    noteReturns(state, [own.companyId, other.companyId])
}

/** The stations the Kabinet-Rochussen could move for the operating company (§14.2.3.2.1). */
export function kabinetStations(state: HydratedState1839, companyId: string): PlacedStation[] {
    if (
        getCompany(state, KabinetId).closed ||
        !phaseAtLeast(state, 'blue') ||
        !stationStepOpen(state, companyId) ||
        privateOwner(state, KabinetId)?.kind !== 'player'
    )
        return []
    return placedStations(state, companyId).filter(
        (station) => kabinetPositions(state, station.id).length > 0
    )
}

/**
 * Where the Kabinet-Rochussen may move a station: any legal placement for its company before the
 * move, its cost and spare stations aside, and spaces in hexes it already has a station in.
 */
export function kabinetPositions(state: HydratedState1839, stationId: string): StationPosition[] {
    const station = placedStation(state, stationId)
    if (!station) return []
    const { companyId } = station
    const network = new TrackNetwork(
        mapState1839(state),
        state,
        companyId,
        undefined,
        undefined,
        undefined,
        (locationId, nodeId) => passesGovernment(state, companyId, { locationId, nodeId })
    )
    return Map1839.definition.locations.flatMap(({ id: locationId }) => {
        if (!hasUnreservedSpace(state, locationId, companyId)) return []
        return hexPositions(state, locationId, companyId).filter(
            (position) =>
                !sameStationPosition(position, station.position) &&
                !hasTurnMark(state, refusedMark(stationId, locationId)) &&
                network.reaches(locationId, { kind: 'node', nodeId: position.nodeId })
        )
    })
}

function moveKabinetStation(
    state: HydratedState1839,
    proposal: Extract<StationProposal, { kind: 'kabinet' }>
): void {
    const station = placedStation(state, proposal.stationId)
    assertExists(station, 'A moved station is placed')
    const origin = { ...station.position }
    moveStation(state, station.id, proposal.position)
    addGovernmentStation(state, origin)
    closePrivate(state, KabinetId)
    markTurn(state, StationUsedMark)
    noteReturns(state, [station.companyId])
}

function applyProposal(state: HydratedState1839, proposal: StationProposal): void {
    if (proposal.kind === 'swap') swapStations(state, proposal)
    else moveKabinetStation(state, proposal)
}

/** Agreed at once where one player answers for both, otherwise put to the other. */
function propose(state: HydratedState1839, proposal: StationProposal): boolean {
    if (proposal.answeringPlayerId === proposal.playerId) {
        applyProposal(state, proposal)
        return true
    }
    state.stationProposal = proposal
    return false
}

const Agreed = Type.Optional(
    Type.Object(
        {
            agreed: Type.Boolean(),
            answeringPlayerId: Id,
            otherCompanyId: Type.Optional(Id),
            from: StationPosition,
            to: StationPosition
        },
        { additionalProperties: false }
    )
)

const SwapStationsAction = titleAction('SwapStations', {
    companyId: Id,
    stationId: Id,
    otherStationId: Id,
    metadata: Agreed
})
export const SwapStations = SwapStationsAction.schema
export type SwapStations = Type.Static<typeof SwapStations>
export const isSwapStations = SwapStationsAction.is

export class HydratedSwapStations extends SwapStationsAction.Base implements SwapStations {
    declare type: 'SwapStations'
    declare playerId: string
    declare companyId: string
    declare stationId: string
    declare otherStationId: string
    declare metadata?: SwapStations['metadata']
    isValid(state: HydratedState1839): boolean {
        return (
            this.source === ActionSource.User &&
            state.activePlayerIds.includes(this.playerId) &&
            controllingOwner(state, this.companyId)?.playerId === this.playerId &&
            canSwapStations(state, this.companyId, this.stationId, this.otherStationId)
        )
    }
    apply(state: HydratedState1839): void {
        assert(this.isValid(state), 'Only the operating company’s director swaps its stations')
        const own = placedStation(state, this.stationId)
        const other = placedStation(state, this.otherStationId)
        assert(own && other, 'Both stations of a swap are placed')
        const answering = controllingOwner(state, other.companyId)
        assertExists(answering, 'A floated company has a director')
        this.metadata = {
            agreed: propose(state, {
                kind: 'swap',
                companyId: this.companyId,
                stationId: this.stationId,
                otherStationId: this.otherStationId,
                playerId: this.playerId,
                answeringPlayerId: answering.playerId
            }),
            answeringPlayerId: answering.playerId,
            otherCompanyId: other.companyId,
            from: own.position,
            to: other.position
        }
    }
}

const MoveFields = {
    companyId: Id,
    stationId: Id,
    position: StationPosition,
    metadata: Agreed
}
const MoveStationAction = titleAction('MoveStation', MoveFields)
export const MoveStation = MoveStationAction.schema
export type MoveStation = Type.Static<typeof MoveStation>
export const isMoveStation = MoveStationAction.is

/**
 * Whether the Kabinet-Rochussen holds the station step open: its owner directs the company, or
 * asked to act in its step (§14.2.3.2.1).
 */
function kabinetHolds(state: HydratedState1839, companyId: string): boolean {
    const ownerId = kabinetOwnerId(state)
    if (!ownerId || !kabinetStations(state, companyId).length) return false
    const request = state.kabinetRequest
    return (
        controllingOwner(state, companyId)?.playerId === ownerId ||
        (request?.playerId === ownerId && request.companyId === companyId)
    )
}

/** The player who owns the Kabinet-Rochussen, while it is open and a player's. */
export function kabinetOwnerId(state: HydratedState1839): string | undefined {
    const owner = privateOwner(state, KabinetId)
    return owner?.kind === 'player' && !getCompany(state, KabinetId).closed
        ? owner.playerId
        : undefined
}

type KabinetMove = {
    playerId: string
    companyId: string
    stationId: string
    position: StationPosition
}

/** Whether the Kabinet-Rochussen's owner may make this move in the company's station step. */
function kabinetMoveAllowed(state: HydratedState1839, move: KabinetMove): boolean {
    return (
        kabinetOwnerId(state) === move.playerId &&
        kabinetStations(state, move.companyId).some(({ id }) => id === move.stationId) &&
        kabinetPositions(state, move.stationId).some((position) =>
            sameStationPosition(position, move.position)
        )
    )
}

/** Proposes the move to the company's director, or makes it where the owner is the director. */
function moveWithKabinet(state: HydratedState1839, move: KabinetMove): MoveStation['metadata'] {
    const station = placedStation(state, move.stationId)
    const answeringPlayerId = controllingOwner(state, move.companyId)?.playerId
    assert(station && answeringPlayerId, 'A move has its station and the company’s director')
    return {
        from: station.position,
        to: move.position,
        answeringPlayerId,
        agreed: propose(state, {
            kind: 'kabinet',
            companyId: move.companyId,
            stationId: move.stationId,
            position: move.position,
            playerId: move.playerId,
            answeringPlayerId
        })
    }
}

/**
 * The Kabinet-Rochussen's owner moves a company's station in its station step, the company's
 * director agreeing (§14.2.3.2.1): in their own company's step, or another's they asked for.
 */
export class HydratedMoveStation extends MoveStationAction.Base implements MoveStation {
    declare type: 'MoveStation'
    declare playerId: string
    declare companyId: string
    declare stationId: string
    declare position: StationPosition
    declare metadata?: MoveStation['metadata']
    isValid(state: HydratedState1839): boolean {
        return (
            this.source === ActionSource.User &&
            state.activePlayerIds.includes(this.playerId) &&
            kabinetMoveAllowed(state, this)
        )
    }
    apply(state: HydratedState1839): void {
        assert(this.isValid(state), 'The Kabinet-Rochussen’s owner moves the company’s station')
        // A request to act in this step ends with the move, agreed or not.
        if (state.kabinetRequest?.companyId === this.companyId) delete state.kabinetRequest
        this.metadata = moveWithKabinet(state, this)
    }
}

const AnswerStationAction = titleAction('AnswerStation', {
    accept: Type.Boolean(),
    metadata: Type.Optional(
        Type.Object(
            {
                proposal: StationProposal,
                from: StationPosition,
                to: StationPosition,
                otherCompanyId: Type.Optional(Id)
            },
            { additionalProperties: false }
        )
    )
})
export const AnswerStation = AnswerStationAction.schema
export type AnswerStation = Type.Static<typeof AnswerStation>
export const isAnswerStation = AnswerStationAction.is

export class HydratedAnswerStation extends AnswerStationAction.Base implements AnswerStation {
    declare type: 'AnswerStation'
    declare playerId: string
    declare accept: boolean
    declare metadata?: AnswerStation['metadata']
    isValid(state: HydratedState1839): boolean {
        return (
            this.source === ActionSource.User &&
            state.stationProposal?.answeringPlayerId === this.playerId
        )
    }
    apply(state: HydratedState1839): void {
        assert(this.isValid(state), 'Only the player asked answers for the stations')
        const proposal = state.stationProposal
        assertExists(proposal, 'A proposal awaits its answer')
        const station = placedStation(state, proposal.stationId)
        assertExists(station, 'A proposal’s station is placed')
        const other =
            proposal.kind === 'swap' ? placedStation(state, proposal.otherStationId) : undefined
        const to = proposal.kind === 'swap' ? other?.position : proposal.position
        assertExists(to, 'A proposal names where the station goes')
        this.metadata = {
            proposal,
            from: { ...station.position },
            to: { ...to },
            ...(other ? { otherCompanyId: other.companyId } : {})
        }
        delete state.stationProposal
        if (this.accept) applyProposal(state, proposal)
        else
            markTurn(
                state,
                refusedMark(
                    proposal.stationId,
                    proposal.kind === 'swap'
                        ? proposal.otherStationId
                        : proposal.position.locationId
                )
            )
        const director = controllingOwner(state, proposal.companyId)
        assertExists(director, 'An operating company has a director')
        state.activePlayerIds = [director.playerId]
    }
}

/** Marks a refused swap or move, not proposed again in the turn. */
function refusedMark(stationId: string, target: string): string {
    return `refused:${stationId}:${target}`
}

const ReturnStation1839Action = titleAction('ReturnDoubledStation', {
    companyId: Id,
    stationId: Id,
    metadata: Type.Optional(Type.Object({ locationId: Id }, { additionalProperties: false }))
})
export const ReturnDoubledStation = ReturnStation1839Action.schema
export type ReturnDoubledStation = Type.Static<typeof ReturnDoubledStation>
export const isReturnDoubledStation = ReturnStation1839Action.is

/** The two stations in one hex a director returns one of, and that director. */
export function stationReturn(
    state: HydratedState1839
): { companyId: string; locationId: string; playerId: string; stationIds: string[] } | undefined {
    const pending = state.stationReturns?.[0]
    if (!pending) return undefined
    const playerId = controllingOwner(state, pending.companyId)?.playerId
    if (!playerId) return undefined
    return {
        ...pending,
        playerId,
        stationIds: placedStations(state, pending.companyId)
            .filter(({ position }) => position.locationId === pending.locationId)
            .map(({ id }) => id)
    }
}

export class HydratedReturnDoubledStation
    extends ReturnStation1839Action.Base
    implements ReturnDoubledStation
{
    declare type: 'ReturnDoubledStation'
    declare playerId: string
    declare companyId: string
    declare stationId: string
    declare metadata?: ReturnDoubledStation['metadata']
    isValid(state: HydratedState1839): boolean {
        const pending = stationReturn(state)
        return (
            this.source === ActionSource.User &&
            pending?.companyId === this.companyId &&
            pending.playerId === this.playerId &&
            pending.stationIds.includes(this.stationId)
        )
    }
    apply(state: HydratedState1839): void {
        const pending = stationReturn(state)
        assert(this.isValid(state) && pending, 'Its director returns one of a company’s stations')
        returnStationToCharter(state, this.stationId)
        const remaining = (state.stationReturns ?? []).slice(1)
        if (remaining.length) state.stationReturns = remaining
        else delete state.stationReturns
        const operating = state.stationStep?.companyId
        const director = operating ? controllingOwner(state, operating) : undefined
        assertExists(director, 'An operating company has a director')
        state.activePlayerIds = [director.playerId]
        this.metadata = { locationId: pending.locationId }
    }
}

export const StationActions1839: ActionDefinition[] = [
    SwapStationsAction.define((action) => new HydratedSwapStations(action)),
    MoveStationAction.define((action) => new HydratedMoveStation(action)),
    AnswerStationAction.define((action) => new HydratedAnswerStation(action)),
    ReturnStation1839Action.define((action) => new HydratedReturnDoubledStation(action))
]

function isHydratedSwap(action: HydratedAction): action is HydratedSwapStations {
    return action instanceof HydratedSwapStations
}
function isHydratedMove(action: HydratedAction): action is HydratedMoveStation {
    return action instanceof HydratedMoveStation
}
/** The actions beside placing a station in its step: a swap, and the Kabinet-Rochussen's move. */
export const StationSteps1839: readonly StepAction<HydratedState1839>[] = [
    stepAction('SwapStations', isHydratedSwap, (state, playerId) => {
        const companyId = state.stationStep?.companyId
        return (
            !!companyId &&
            state.activePlayerIds.includes(playerId) &&
            controllingOwner(state, companyId)?.playerId === playerId &&
            canSwap(state, companyId)
        )
    }),
    // The Kabinet-Rochussen's owner, acting in the step: their own company's, or another's they
    // asked to be paused for (§14.2.3.2.1).
    stepAction('MoveStation', isHydratedMove, (state, playerId) => {
        const companyId = state.stationStep?.companyId
        return (
            !!companyId &&
            kabinetOwnerId(state) === playerId &&
            state.activePlayerIds.includes(playerId) &&
            kabinetStations(state, companyId).length > 0
        )
    })
]

/** Where the station step goes after a swap or a move: an answer, a return, or on. */
export function afterStationChange(state: HydratedState1839): string {
    if (state.stationProposal) return AnsweringStationState
    return state.stationReturns ? ReturningStationState : 'PlacingStation'
}

export const answeringStationHandler: StateHandler1839 = {
    isValidAction: (action, context) =>
        action instanceof HydratedAnswerStation && action.isValid(context.gameState),
    validActionsForPlayer: (playerId, context) =>
        context.gameState.stationProposal?.answeringPlayerId === playerId ? ['AnswerStation'] : [],
    enter(context) {
        const proposal = context.gameState.stationProposal
        assertExists(proposal, 'A proposal awaits its answer')
        context.gameState.activePlayerIds = [proposal.answeringPlayerId]
    },
    onAction: (_action, context) => afterStationChange(context.gameState)
}

export const returningStationHandler: StateHandler1839 = {
    isValidAction: (action, context) =>
        action instanceof HydratedReturnDoubledStation && action.isValid(context.gameState),
    validActionsForPlayer: (playerId, context) =>
        stationReturn(context.gameState)?.playerId === playerId ? ['ReturnDoubledStation'] : [],
    enter(context) {
        const pending = stationReturn(context.gameState)
        assertExists(pending, 'A director returns a station')
        context.gameState.activePlayerIds = [pending.playerId]
    },
    onAction: (_action, context) => afterStationChange(context.gameState)
}
