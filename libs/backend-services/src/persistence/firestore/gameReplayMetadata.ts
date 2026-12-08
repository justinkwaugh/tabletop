import * as Value from 'typebox/value'
import {
    NO_REPLAY_METADATA,
    StoredReplayFields,
    type GameReplayMetadata
} from '../model/storedReplay.js'

// Replay bookkeeping is stored on the game document but is never part of a Game: it is taken off
// every document as it is read, so no Game the store returns can carry it to a client.
const replayMetadataByGame = new WeakMap<object, GameReplayMetadata>()

export function detachReplayMetadata(game: object): void {
    const fields: Record<string, unknown> = {}
    for (const key of ['replayEpoch', 'replayHolders']) {
        const value: unknown = Reflect.get(game, key)
        if (value !== undefined) fields[key] = value
        Reflect.deleteProperty(game, key)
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

/** The game with its replay metadata as plain fields again, for the cached copy only. */
export function withReplayFields<T extends object>(game: T): T {
    const metadata = replayMetadataByGame.get(game)
    if (!metadata) return game
    return { ...game, replayEpoch: metadata.epoch, replayHolders: metadata.holders }
}
