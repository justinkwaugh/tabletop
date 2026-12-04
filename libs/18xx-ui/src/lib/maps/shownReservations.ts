import type { StationReservation } from '@tabletop/18xx'
import type { MapViewDefinition } from './stationPresentation.js'

/** A reservation as the map shows it; an unreserved home holds no space. */
export type ShownReservation = StationReservation & { unreserved?: true }

/** The given reservations, and the homes the title shows without reserving them. */
export function shownReservations(
    reservations: readonly StationReservation[],
    view: Pick<MapViewDefinition, 'unreservedHomes'>,
    state: object
): ShownReservation[] {
    const homes = view.unreservedHomes?.(state) ?? []
    return [...reservations, ...homes.map((home) => ({ ...home, unreserved: true as const }))]
}
