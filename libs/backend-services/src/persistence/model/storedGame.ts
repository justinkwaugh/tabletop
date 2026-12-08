import { Type, type Static } from 'typebox'
import { Game } from '@tabletop/common'
import { StoredReplayFields } from './storedReplay.js'

export type StoredGame = Static<typeof StoredGame>
export const StoredGame = Type.Evaluate(
    Type.Intersect([
        Type.Omit(Game, [
            'createdAt',
            'updatedAt',
            'deletedAt',
            'autoStartAt',
            'startedAt',
            'finishedAt',
            'turnStartedAt'
        ]),
        Type.Object({
            userIds: Type.Array(Type.String()),
            createdAt: Type.Any(),
            updatedAt: Type.Any(),
            deletedAt: Type.Optional(Type.Any()),
            autoStartAt: Type.Optional(Type.Any()),
            startedAt: Type.Optional(Type.Any()),
            finishedAt: Type.Optional(Type.Any()),
            lastActionAt: Type.Optional(Type.Any()),
            turnStartedAt: Type.Optional(Type.Record(Type.String(), Type.Any())),
            actionChunkSize: Type.Number()
        }),
        StoredReplayFields
    ])
)
