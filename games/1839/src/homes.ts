import {
    StationPosition,
    applyStationPlacement,
    controllingOwner,
    getCompany,
    nextOperatingCompany,
    releaseHomeReservations,
    sameStationPosition,
    systemAction,
    titleAction,
    type ActionDefinition
} from '@tabletop/18xx'
import { ActionSource, assert, assertExists } from '@tabletop/common'
import * as Type from 'typebox'
import { hasUnreservedSpace, hexPositions } from './cities.js'
import { isLocal } from './companies.js'
import { isGovernmentStation } from './government.js'
import { Homes1839, Map1839, NrsSecondHomes1839 } from './map.js'
import { PlacingHomesState, type HydratedState1839, type StateHandler1839 } from './state.js'

const Id = Type.String({ minLength: 1 })
const NrsId = 'NRS'
/** Every company has two homes, placed as it first operates (§8.3). */
const HomesPerCompany = 2

type HomeChoice = { companyId: string; stationId: string; positions: StationPosition[] }

function placedHomes(state: HydratedState1839, companyId: string): StationPosition[] {
    return state.stations.flatMap((station) =>
        station.companyId === companyId && station.status === 'placed' ? [station.position] : []
    )
}

/** The hexes the company's next home may go on: its reserved ones, or the NRS's choice. */
function homeLocationIds(state: HydratedState1839, companyId: string): string[] {
    const reserved = (state.hexReservations ?? [])
        .filter((reservation) => reservation.companyId === companyId)
        .map((reservation) => reservation.locationId)
    if (reserved.length) return reserved.slice(0, 1)
    return companyId === NrsId
        ? NrsSecondHomes1839.filter((id) => hasUnreservedSpace(state, id, companyId))
        : []
}

/** One space of each kind in each city: an empty one, and each government station's (§8.3). */
function distinctPositions(
    state: HydratedState1839,
    locationId: string,
    companyId: string
): StationPosition[] {
    const positions = hexPositions(state, locationId, companyId)
    const government = (position: StationPosition) =>
        state.stations.some(
            (station) =>
                isGovernmentStation(station) &&
                station.status === 'placed' &&
                sameStationPosition(station.position, position)
        )
    return positions.filter(
        (position, index) =>
            !positions
                .slice(0, index)
                .some(
                    (other) =>
                        other.nodeId === position.nodeId &&
                        government(other) === government(position)
                )
    )
}

/** The home the company starting its first turn places now, and where it may go. */
export function pendingHome(state: HydratedState1839): HomeChoice | undefined {
    const companyId = nextOperatingCompany(state)
    if (!companyId || getCompany(state, companyId).operated) return undefined
    if (placedHomes(state, companyId).length >= HomesPerCompany) return undefined
    const station = state.stations.find(
        (entry) => entry.companyId === companyId && entry.status === 'available'
    )
    // A home printed on a city goes there; the others anywhere on their hexes.
    const printed = state.stationReservations.find(
        (reservation) => reservation.companyId === companyId
    )
    const positions = printed
        ? distinctPositions(state, printed.locationId, companyId).filter(
              (position) => position.nodeId === printed.nodeId
          )
        : homeLocationIds(state, companyId).flatMap((locationId) =>
              distinctPositions(state, locationId, companyId)
          )
    return station && positions.length ? { companyId, stationId: station.id, positions } : undefined
}

const PlaceHomeFields = {
    companyId: Id,
    position: StationPosition,
    metadata: Type.Optional(
        Type.Object(
            { stationId: Id, replacedGovernment: Type.Optional(Type.Literal(true)) },
            { additionalProperties: false }
        )
    )
}
const PlaceHomeAction = titleAction('PlaceHome', PlaceHomeFields)
export const PlaceHome = PlaceHomeAction.schema
export type PlaceHome = Type.Static<typeof PlaceHome>
export const isPlaceHome = PlaceHomeAction.is

const SettleHomeAction = systemAction('SettleHome', PlaceHomeFields)
export const SettleHome = SettleHomeAction.schema
export type SettleHome = Type.Static<typeof SettleHome>
export const isSettleHome = SettleHomeAction.is

function offered(
    state: HydratedState1839,
    action: { companyId: string; position: StationPosition }
): HomeChoice | undefined {
    const choice = pendingHome(state)
    return choice?.companyId === action.companyId &&
        choice.positions.some((position) => sameStationPosition(position, action.position))
        ? choice
        : undefined
}

function placeHome(
    state: HydratedState1839,
    choice: HomeChoice,
    position: StationPosition
): NonNullable<PlaceHome['metadata']> {
    const replaced = state.stations.some(
        (station) =>
            isGovernmentStation(station) &&
            station.status === 'placed' &&
            sameStationPosition(station.position, position)
    )
    applyStationPlacement(
        state,
        { companyId: choice.companyId, stationId: choice.stationId, position, cost: 0 },
        Map1839
    )
    releaseHomeReservations(state, choice.companyId, [position.locationId])
    return {
        stationId: choice.stationId,
        ...(replaced ? { replacedGovernment: true as const } : {})
    }
}

export class HydratedPlaceHome extends PlaceHomeAction.Base implements PlaceHome {
    declare type: 'PlaceHome'
    declare playerId: string
    declare companyId: string
    declare position: StationPosition
    declare metadata?: PlaceHome['metadata']
    isValid(state: HydratedState1839): boolean {
        return (
            this.source === ActionSource.User &&
            state.machineState === PlacingHomesState &&
            !!offered(state, this) &&
            controllingOwner(state, this.companyId)?.playerId === this.playerId
        )
    }
    apply(state: HydratedState1839): void {
        const choice = offered(state, this)
        assert(this.isValid(state) && choice, 'Only its director places a company’s home')
        this.metadata = placeHome(state, choice, this.position)
    }
}

export class HydratedSettleHome extends SettleHomeAction.Base implements SettleHome {
    declare type: 'SettleHome'
    declare companyId: string
    declare position: StationPosition
    declare metadata?: SettleHome['metadata']
    isValid(state: HydratedState1839): boolean {
        return (
            this.source === ActionSource.System &&
            state.machineState === PlacingHomesState &&
            offered(state, this)?.positions.length === 1
        )
    }
    apply(state: HydratedState1839): void {
        const choice = offered(state, this)
        assert(this.isValid(state) && choice, 'A home with one place is placed there')
        this.metadata = placeHome(state, choice, this.position)
    }
}

export const HomeActions1839: ActionDefinition[] = [
    PlaceHomeAction.define((action) => new HydratedPlaceHome(action)),
    SettleHomeAction.define((action) => new HydratedSettleHome(action))
]

/** The director places the company's two homes, one with a single place going down by itself. */
export function placingHomesHandler(next: (state: HydratedState1839) => string): StateHandler1839 {
    return {
        isValidAction: (action, context) =>
            (action instanceof HydratedPlaceHome || action instanceof HydratedSettleHome) &&
            action.isValid(context.gameState),
        validActionsForPlayer(playerId, context) {
            const state = context.gameState
            const choice = pendingHome(state)
            return choice &&
                choice.positions.length > 1 &&
                controllingOwner(state, choice.companyId)?.playerId === playerId
                ? ['PlaceHome']
                : []
        },
        enter(context) {
            const state = context.gameState
            const choice = pendingHome(state)
            assertExists(choice, 'A home is pending')
            const director = controllingOwner(state, choice.companyId)
            assertExists(director, 'An operating company has a director')
            state.activePlayerIds = [director.playerId]
            if (choice.positions.length === 1)
                context.addSystemAction(SettleHome, {
                    companyId: choice.companyId,
                    position: choice.positions[0],
                    playerId: director.playerId
                })
        },
        onAction: (_action, context) =>
            pendingHome(context.gameState) ? PlacingHomesState : next(context.gameState)
    }
}

/** A company's home hexes before its homes are placed, for showing them. */
export function reservedHomeIds(state: HydratedState1839, companyId: string): readonly string[] {
    return isLocal(companyId)
        ? (state.hexReservations ?? [])
              .filter((reservation) => reservation.companyId === companyId)
              .map((reservation) => reservation.locationId)
        : Homes1839[companyId]
}
