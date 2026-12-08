import * as Type from 'typebox'
import { GameAction } from '../engine/gameAction.js'

export const MAX_REPLAY_ENTRIES = 50
export const MAX_REPLAY_UNCOMPRESSED_BYTES = 64 * 1024

export type PlayerReplayEntry = Type.Static<typeof PlayerReplayEntry>
export const PlayerReplayEntry = Type.Object({
    recorded: GameAction,
    machineState: Type.Optional(Type.String())
})

export type ReplayAnchor = Type.Static<typeof ReplayAnchor>
export const ReplayAnchor = Type.Object({
    anchorActionIndex: Type.Integer({ minimum: 0 })
})

export type PlayerReplayBranch = Type.Static<typeof PlayerReplayBranch>
export const PlayerReplayBranch = Type.Evaluate(
    Type.Intersect([Type.Object({ remaining: Type.Array(PlayerReplayEntry) }), ReplayAnchor])
)

export type PlayerReplay = Type.Static<typeof PlayerReplay>
export const PlayerReplay = Type.Object({
    redo: Type.Optional(PlayerReplayBranch),
    replay: Type.Optional(PlayerReplayBranch)
})

export type PlayerReplayState = Type.Static<typeof PlayerReplayState>
export const PlayerReplayState = Type.Evaluate(
    Type.Intersect([
        PlayerReplay,
        Type.Object({ playerId: Type.String(), revision: Type.Integer({ minimum: 0 }) })
    ])
)

export type PlayerReplayUpdate = Type.Static<typeof PlayerReplayUpdate>
export const PlayerReplayUpdate = Type.Union([
    Type.Object({ kind: Type.Literal('replace'), state: PlayerReplayState }),
    Type.Object({
        kind: Type.Literal('cleared'),
        playerId: Type.String(),
        revision: Type.Integer({ minimum: 0 })
    })
])

export type ReplayEdit = Type.Static<typeof ReplayEdit>
export const ReplayEdit = Type.Union([
    Type.Object({
        kind: Type.Literal('dismiss'),
        actionId: Type.String(),
        trimBeforeIndex: Type.Optional(Type.Integer({ minimum: 0 }))
    }),
    Type.Object({ kind: Type.Literal('clear') })
])

/** `conflict` when the edit was not applied; the update is then the lists as they stand. */
export type ReplayEditResult = { replayUpdate: PlayerReplayUpdate; conflict: boolean }

export type ActionReplayContext = Type.Static<typeof ActionReplayContext>
export const ActionReplayContext = Type.Union([
    Type.Object(
        { kind: Type.Literal('redo'), undoneActionId: Type.String() },
        { additionalProperties: false }
    ),
    Type.Object(
        { kind: Type.Literal('replayStep'), undoneActionId: Type.String() },
        { additionalProperties: false }
    )
])
