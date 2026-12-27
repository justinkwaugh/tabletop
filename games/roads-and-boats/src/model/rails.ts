import * as Type from 'typebox'
import { TransporterKind, isBoat } from '../components/transporters.js'
import { Good, type Goods } from '../components/goods.js'
import { canReach, reachablePlaces } from './access.js'
import type { HydratedRoadsAndBoatsGameState } from './gameState.js'
import { flockProblem, travel, type Flock } from './journey.js'
import { tileOf, type Land, type PlaceId } from './land.js'
import { launchSites } from './movement.js'
import { HolderId, pay } from './payment.js'
import { holds, plain } from './stacks.js'
import { distinctPositions, samePosition, type Position, type Transporter } from './transporter.js'

type State = HydratedRoadsAndBoatsGameState

export function trackPlaces(state: State, land: Land): PlaceId[] {
    return [...new Set(state.rails.flatMap((rail) => land.stretch(rail)))]
}

function reachedByTrain(state: State, transporter: Transporter, land: Land) {
    const boards = trackPlaces(state, land).filter((place) =>
        canReach(state, transporter, place, land)
    )
    const reached = [...boards]
    for (let index = 0; index < reached.length; index++) {
        for (const rail of state.rails) {
            const stretch = land.stretch(rail)
            if (!stretch.includes(reached[index])) continue
            reached.push(...stretch.filter((place) => !reached.includes(place)))
        }
    }
    return { boards, reached }
}

export function mayTakeTrain(transporter: Transporter): boolean {
    return transporter.aboard === undefined && transporter.trip === undefined
}

// Where the train can put a transporter down. The track of a tile joins all its shores on that side
// of the river, so a boat can ride to another shore of its own tile (&Cetera, Trains; designer,
// forum thread 3646757).
export function trainStops(
    state: State,
    transporter: Transporter,
    land: Land = state.land()
): Position[] {
    if (state.rails.length === 0 || !mayTakeTrain(transporter)) return []
    const { boards, reached } = reachedByTrain(state, transporter, land)
    if (isBoat(transporter.kind)) {
        const sites = reached.flatMap((place) =>
            launchSites(state, place, transporter.playerId, land)
        )
        return distinctPositions(sites).filter((stop) => !samePosition(stop, transporter))
    }
    return reached
        .filter((place) => !boards.includes(place))
        .filter((place) => land.isDry(tileOf(place)) || transporter.kind === TransporterKind.Plane)
        .map((place) => ({ place }))
}

export type Fare = Type.Static<typeof Fare>
export const Fare = Type.Object({ from: HolderId, good: Type.Enum(Good) })

export type TrainRide = Flock & {
    readonly transporterId: string
    readonly to: Position
    readonly fare: Fare
}

// The fare lies there since before the movement phase (&Cetera, Trains).
export function faresFor(
    state: State,
    transporter: Transporter,
    land: Land = state.land()
): { from: HolderId; goods: Goods }[] {
    const grounds = reachablePlaces(state, transporter.place, land).map((from) => ({
        from,
        stacks: state.goodsAt(from)
    }))
    return [...grounds, { from: transporter.id, stacks: transporter.cargo }]
        .map(({ from, stacks }) => ({
            from,
            goods: plain(stacks.filter(({ movedBy }) => movedBy === undefined))
        }))
        .filter(({ goods }) => goods.length > 0)
}

export function trainProblem(
    state: State,
    playerId: string,
    { transporterId, to, fare, ...flock }: TrainRide,
    land: Land = state.land()
): string | undefined {
    const transporter = state.transporter(transporterId)
    if (transporter.playerId !== playerId) return 'That is not your transporter'
    if (!mayTakeTrain(transporter)) return 'It cannot take the train this turn'
    if (!trainStops(state, transporter, land).some((stop) => samePosition(stop, to))) {
        return 'The train does not stop there'
    }
    const paid = faresFor(state, transporter, land).some(
        ({ from, goods }) => from === fare.from && holds(goods, [{ good: fare.good, count: 1 }])
    )
    return paid ? flockProblem(state, transporter, to, flock, land) : 'The fare is not there'
}

export function rideTrain(state: State, { transporterId, to, fare, ...flock }: TrainRide) {
    pay(state, [{ from: fare.from, goods: [{ good: fare.good, count: 1 }] }])
    travel(state, state.transporter(transporterId), to, { steps: 1, ended: true }, flock)
}
