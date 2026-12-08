import * as Type from 'typebox'
import * as Value from 'typebox/value'
import { describe, expect, it } from 'vitest'
import { GameAction } from '../engine/gameAction.js'
import { actionRequestSchema } from './titleRequestSchemas.js'

const schema = actionRequestSchema(
    Type.Evaluate(Type.Intersect([GameAction, Type.Object({ type: Type.Literal('move') })]))
)
const request = {
    gameId: 'game',
    action: { id: 'a1', gameId: 'game', source: 'user', type: 'move', playerId: 'a' }
}

describe('actionRequestSchema', () => {
    it('accepts a request with or without a replay context', () => {
        expect(Value.Check(schema, request)).toBe(true)
        expect(
            Value.Check(schema, {
                ...request,
                replayContext: { kind: 'redo', undoneActionId: 'a0' }
            })
        ).toBe(true)
        expect(
            Value.Check(schema, {
                ...request,
                replayContext: { kind: 'replayStep', undoneActionId: 'a0' }
            })
        ).toBe(true)
    })

    it('rejects an unknown replay context and unknown request fields', () => {
        expect(Value.Check(schema, { ...request, replayContext: { kind: 'replayBridge' } })).toBe(
            false
        )
        expect(
            Value.Check(schema, {
                ...request,
                replayContext: { kind: 'redo', undoneActionId: 'a0', extra: true }
            })
        ).toBe(false)
        expect(Value.Check(schema, { ...request, other: 1 })).toBe(false)
    })
})
