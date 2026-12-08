import { Type, type Static } from 'typebox'
import { PlayerReplayEntry, ReplayAnchor } from '@tabletop/common'

export type StoredReplayHolder = Static<typeof StoredReplayHolder>
export const StoredReplayHolder = Type.Object({
    userId: Type.String(),
    revision: Type.Integer({ minimum: 0 }),
    expiresAfterActionCount: Type.Integer(),
    expiresAt: Type.Number(),
    redo: Type.Optional(
        Type.Evaluate(
            Type.Intersect([ReplayAnchor, Type.Object({ groupId: Type.Optional(Type.String()) })])
        )
    ),
    replay: Type.Optional(ReplayAnchor)
})

export type StoredReplayFields = Static<typeof StoredReplayFields>
export const StoredReplayFields = Type.Object({
    replayEpoch: Type.Optional(Type.Integer({ minimum: 0 })),
    replayHolders: Type.Optional(Type.Record(Type.String(), StoredReplayHolder))
})

export type GameReplayMetadata = {
    epoch: number
    holders: Readonly<Record<string, StoredReplayHolder>>
}

export const NO_REPLAY_METADATA: GameReplayMetadata = { epoch: 0, holders: {} }

export type StoredPlayerReplay = Static<typeof StoredPlayerReplay>
export const StoredPlayerReplay = Type.Object({
    revision: Type.Integer({ minimum: 0 }),
    redo: Type.Optional(Type.Array(PlayerReplayEntry)),
    replay: Type.Optional(Type.Array(PlayerReplayEntry))
})
