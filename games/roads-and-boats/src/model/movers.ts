import { unloadOptions } from './carrying.js'
import { mayFly } from './flight.js'
import type { HydratedRoadsAndBoatsGameState } from './gameState.js'
import type { Land } from './land.js'
import { waysOf } from './movement.js'
import { trainStops } from './rails.js'
import type { Transporter } from './transporter.js'

export function canStillMove(
    state: HydratedRoadsAndBoatsGameState,
    transporter: Transporter,
    land: Land = state.land()
): boolean {
    return (
        mayFly(transporter) ||
        unloadOptions(state, transporter, land).length > 0 ||
        waysOf(state, transporter, land).length > 0 ||
        trainStops(state, transporter, land).length > 0
    )
}
