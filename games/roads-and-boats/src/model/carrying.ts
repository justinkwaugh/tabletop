import { TransporterKind, isBoat } from '../components/transporters.js'
import { isHandsFree, meet } from './access.js'
import type { HydratedRoadsAndBoatsGameState } from './gameState.js'
import type { Land } from './land.js'
import { unloadSites } from './movement.js'
import { Phase } from './phases.js'
import {
    endTrip,
    hasMoved,
    putAt,
    samePosition,
    type Position,
    type Transporter
} from './transporter.js'

type State = HydratedRoadsAndBoatsGameState

const NEVER_CARRY: readonly TransporterKind[] = [TransporterKind.Plane, TransporterKind.Caravan]

export function boardProblem(
    state: State,
    passenger: Transporter,
    carrier: Transporter,
    land: Land = state.land()
): string | undefined {
    if (passenger.id === carrier.id) return 'It cannot carry itself'
    if (passenger.playerId !== carrier.playerId) return 'That is not your transporter'
    if (NEVER_CARRY.includes(carrier.kind)) return 'It cannot carry a transporter'
    if (!isHandsFree(state, passenger) || !isHandsFree(state, carrier)) {
        return 'It is being carried or carries one already'
    }
    if (passenger.cargo.length > 0 || carrier.cargo.length > 0) {
        return 'Neither may carry anything else'
    }
    return meet(state, passenger, carrier, land) ? undefined : 'They do not meet'
}

// Unloading opens the movement phase, so whoever boarded earlier can begin it in other water or
// across the river. Any other boarding can wait, and would only keep two donkeys from breeding.
export function gainsByBoardingEarly(
    passenger: Transporter,
    carrier: Transporter,
    land: Land
): boolean {
    return isBoat(passenger.kind) ? !samePosition(passenger, carrier) : land.isRiver(carrier.place)
}

export function board(state: State, passenger: Transporter, carrier: Transporter) {
    const { phase } = state.getPlayerState(passenger.playerId)
    if (phase === Phase.Movement) {
        // Nothing moves twice in a phase, so whoever takes in one that has moved stays put
        // (rulebook, Transporters carrying transporters).
        if (hasMoved(passenger)) endTrip(carrier)
        passenger.trip = { steps: 0, ended: true }
    }
    putAt(passenger, { place: carrier.place })
    passenger.aboard = carrier.id
}

export function unloadOptions(
    state: State,
    passenger: Transporter,
    land: Land = state.land()
): Position[] {
    const { aboard } = passenger
    if (aboard === undefined || passenger.trip !== undefined) return []
    const carrier = state.transporter(aboard)
    return carrier.trip === undefined ? unloadSites(state, carrier, passenger, land) : []
}

export function unloadProblem(
    state: State,
    playerId: string,
    passenger: Transporter,
    at: Position,
    land: Land = state.land()
): string | undefined {
    if (passenger.playerId !== playerId) return 'That is not your transporter'
    if (passenger.aboard === undefined) return 'It is not being carried'
    return unloadOptions(state, passenger, land).some((site) => samePosition(site, at))
        ? undefined
        : 'It cannot be unloaded there'
}

export function unload(passenger: Transporter, at: Position) {
    delete passenger.aboard
    putAt(passenger, at)
}
