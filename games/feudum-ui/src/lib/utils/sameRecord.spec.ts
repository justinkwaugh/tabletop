import { describe, expect, it } from 'vitest'
import type { GameAction } from '@tabletop/common'
import { ActionType } from '@tabletop/feudum'
import { ActionSamples } from '$lib/testing/actionSamples.js'
import { sameRecord } from './sameRecord.js'

describe('Two records of an Action', () => {
    const at = (time: number): GameAction => ({
        ...ActionSamples[ActionType.Move],
        createdAt: new Date(time)
    })

    it('a copy tells the same, of every kind', () => {
        for (const action of Object.values(ActionSamples)) {
            expect(sameRecord(action, structuredClone(action)), action.type).toBe(true)
        }
        expect(sameRecord(at(5), structuredClone(at(5)))).toBe(true)
    })

    it('another time, another field or another value deep inside tells something else', () => {
        const migrate = ActionSamples[ActionType.Migrate]
        expect(sameRecord(at(5), at(6))).toBe(false)
        expect(sameRecord(migrate, { ...migrate, ...{ secondCard: true } })).toBe(false)
        expect(
            sameRecord(
                { ...migrate, ...{ secondCard: undefined } },
                { ...migrate, ...{ asRepeat: 'repeat' } }
            )
        ).toBe(false)
        const drawn = (writIds: readonly string[]) => ({
            ...ActionSamples[ActionType.Explore],
            ...{ metadata: { drawnCount: 2, drawnWritIds: writIds } }
        })
        expect(sameRecord(drawn(['a', 'b']), drawn(['a', 'b']))).toBe(true)
        expect(sameRecord(drawn(['a', 'b']), drawn(['a', 'c']))).toBe(false)
        expect(sameRecord(drawn(['a', 'b']), drawn(['a']))).toBe(false)
    })

    it('no patch is read', () => {
        const read: string[] = []
        const patched = () => {
            const copy = structuredClone(ActionSamples[ActionType.Tax])
            for (const name of ['undoPatch', 'forwardPatch']) {
                Object.defineProperty(copy, name, {
                    enumerable: true,
                    get: () => read.push(name)
                })
            }
            return copy
        }
        expect(sameRecord(patched(), patched())).toBe(true)
        expect(read).toEqual([])
    })
})
