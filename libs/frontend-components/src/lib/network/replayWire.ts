import * as Value from 'typebox/value'
import type { Static, TSchema } from 'typebox'
import { PlayerPlan, PlayerReplayState, PlayerReplayUpdate } from '@tabletop/common'

// Recorded Actions cross the wire with their dates as strings.
function fromWire<S extends TSchema>(schema: S, value: unknown): Static<S> {
    const converted = Value.Convert(schema, value)
    Value.Assert(schema, converted)
    return converted
}

export function playerReplayUpdateFromWire(update: unknown): PlayerReplayUpdate {
    return fromWire(PlayerReplayUpdate, update)
}

export function playerPlanFromWire(plan: unknown): PlayerPlan {
    return fromWire(PlayerPlan, plan)
}

export function playerReplayStateFromWire(state: unknown): PlayerReplayState {
    return fromWire(PlayerReplayState, state)
}
