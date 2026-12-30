import * as Value from 'typebox/value'
import { NO_WAITING_PLANS, WaitingPlans } from '../model/storedPlan.js'
import {
    NO_REPLAY_METADATA,
    StoredReplayFields,
    type GameReplayMetadata
} from '../model/storedReplay.js'

// The host's own bookkeeping is stored on the game document but is never part of a Game: it is
// taken off every document as it is read, so no Game the store returns can carry it to a client.
const replayMetadataByGame = new WeakMap<object, GameReplayMetadata>()
const waitingPlansByGame = new WeakMap<object, WaitingPlans>()

function detachField(game: object, key: string): unknown {
    const value: unknown = Reflect.get(game, key)
    Reflect.deleteProperty(game, key)
    return value
}

export function detachHostFields(game: object): void {
    detachReplayMetadata(game)
    const waiting = detachField(game, 'waitingPlans')
    if (waiting === undefined) return
    if (Value.Check(WaitingPlans, waiting)) waitingPlansByGame.set(game, waiting)
    else console.warn('Ignoring malformed waiting plans on a game document')
}

function detachReplayMetadata(game: object): void {
    const fields: Record<string, unknown> = {}
    for (const key of ['replayEpoch', 'replayHolders']) {
        const value = detachField(game, key)
        if (value !== undefined) fields[key] = value
    }
    if (Object.keys(fields).length === 0) return
    if (!Value.Check(StoredReplayFields, fields)) {
        console.warn('Ignoring malformed replay metadata on a game document')
        return
    }
    replayMetadataByGame.set(game, {
        epoch: fields.replayEpoch ?? 0,
        holders: fields.replayHolders ?? {}
    })
}

export function replayMetadataOf(game: object): GameReplayMetadata {
    return replayMetadataByGame.get(game) ?? NO_REPLAY_METADATA
}

export function waitingPlansOf(game: object): WaitingPlans {
    return waitingPlansByGame.get(game) ?? NO_WAITING_PLANS
}

/** The game with the host's bookkeeping as plain fields again, for the cached copy only. */
export function withHostFields<T extends object>(game: T): T {
    const metadata = replayMetadataByGame.get(game)
    const waitingPlans = waitingPlansByGame.get(game)
    if (!metadata && !waitingPlans) return game
    return {
        ...game,
        ...(metadata ? { replayEpoch: metadata.epoch, replayHolders: metadata.holders } : {}),
        ...(waitingPlans ? { waitingPlans } : {})
    }
}
