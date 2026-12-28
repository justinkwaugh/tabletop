import * as Type from 'typebox'
import { MEDIUM_LIMITS, TRANSPORTERS, TransporterKind } from '../components/transporters.js'
import { PlaceId } from './land.js'
import { Stack, type Mover } from './stacks.js'

// A boat docked on a coast is on a bank of the land tile, at the side it came in from.
export type Position = Type.Static<typeof Position>
export const Position = Type.Object({
    place: PlaceId,
    dock: Type.Optional(Type.Integer())
})

export type Trip = Type.Static<typeof Trip>
export const Trip = Type.Object({
    steps: Type.Integer(),
    ended: Type.Boolean()
})

export type Transporter = Type.Static<typeof Transporter>
export const Transporter = Type.Object({
    id: Type.String(),
    playerId: Type.String(),
    kind: Type.Enum(TransporterKind),
    place: PlaceId,
    dock: Type.Optional(Type.Integer()),
    cargo: Type.Array(Stack),
    aboard: Type.Optional(Type.String()),
    trip: Type.Optional(Trip),
    // Its carrier was given up. It loads nothing until its next movement phase.
    leftBehind: Type.Optional(Type.Literal(true)),
    // The geese that follow a plane in the air. One without a flock is on the ground.
    flock: Type.Optional(Type.Array(Stack))
})

export function samePosition(a: Position, b: Position): boolean {
    return a.place === b.place && a.dock === b.dock
}

export function positionOf({ place, dock }: Position): Position {
    return dock === undefined ? { place } : { place, dock }
}

export function distinctPositions(positions: readonly Position[]): Position[] {
    return positions.filter(
        (position, index) => positions.findIndex((other) => samePosition(other, position)) === index
    )
}

export function putAt(transporter: Transporter, { place, dock }: Position) {
    transporter.place = place
    if (dock === undefined) delete transporter.dock
    else transporter.dock = dock
}

export function capacityOf({ kind }: Pick<Transporter, 'kind'>): number {
    return TRANSPORTERS[kind].capacity
}

export function loadOf({ cargo }: Pick<Transporter, 'cargo'>): number {
    return cargo.reduce((sum, { count }) => sum + count, 0)
}

export function roomOn(transporter: Transporter): number {
    return capacityOf(transporter) - loadOf(transporter)
}

export function hasMoved({ trip }: Transporter): boolean {
    return trip !== undefined && trip.steps > 0
}

export function isAloft({ flock }: Pick<Transporter, 'flock'>): boolean {
    return flock !== undefined
}

export function limitOf(kind: TransporterKind): number {
    return MEDIUM_LIMITS[TRANSPORTERS[kind].medium]
}

export function isCaravan({ kind }: Pick<Transporter, 'kind'>): boolean {
    return kind === TransporterKind.Caravan
}

export function moverOf({ id, playerId }: Pick<Transporter, 'id' | 'playerId'>): Mover {
    return { playerId, transporterId: id }
}

export function movedByFellow(
    { id, playerId }: Pick<Transporter, 'id' | 'playerId'>,
    { movedBy = [] }: Pick<Stack, 'movedBy'>
): boolean {
    return movedBy.some((mover) => mover.playerId === playerId && mover.transporterId !== id)
}

export function endTrip(transporter: Transporter) {
    transporter.trip = { steps: transporter.trip?.steps ?? 0, ended: true }
}
