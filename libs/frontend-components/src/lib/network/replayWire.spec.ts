import { assert, describe, expect, it } from 'vitest'
import { playerReplayStateFromWire, playerReplayUpdateFromWire } from './replayWire.js'

describe('lists as the host sends them', () => {
    const recorded = {
        id: 'a1',
        gameId: 'game',
        type: 'tally',
        source: 'user',
        playerId: 'p1',
        createdAt: '2026-12-01T10:00:00.000Z'
    }
    const state = {
        playerId: 'p1',
        revision: 7,
        redo: { remaining: [{ recorded }], anchorActionIndex: 2 }
    }

    it('restore the dates of the recorded Actions inside a replacement', () => {
        const update = playerReplayUpdateFromWire({ kind: 'replace', state })

        assert(update.kind === 'replace')
        expect(update.state.redo?.remaining[0].recorded.createdAt).toEqual(
            new Date('2026-12-01T10:00:00.000Z')
        )
        expect(update.state.revision).toBe(7)
    })

    it('restore the dates of the recorded Actions a load carries', () => {
        expect(playerReplayStateFromWire(state).redo?.remaining[0].recorded.createdAt).toEqual(
            new Date('2026-12-01T10:00:00.000Z')
        )
    })

    it('accept a clearing and refuse anything else', () => {
        const cleared = { kind: 'cleared', playerId: 'p1', revision: 8 }

        expect(playerReplayUpdateFromWire(cleared)).toEqual(cleared)
        expect(() => playerReplayUpdateFromWire({ kind: 'append', state })).toThrow()
    })
})
