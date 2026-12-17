import { describe, expect, it } from 'vitest'
import {
    ActionSource,
    CALL_GAME_ACTION_TYPE,
    GameCallKind,
    type CallGameAction,
    type GameAction
} from '@tabletop/common'
import { ActionType } from '@tabletop/volo'
import { historyEntries } from './historyEntries.js'

let counter = 0
function action(playerId: string, fields: { type: string } & Record<string, unknown>): GameAction {
    counter += 1
    return { id: `a${counter}`, gameId: 'g', source: ActionSource.User, playerId, ...fields }
}

const add = (playerId: string, passedPlayerId?: string) =>
    action(playerId, {
        type: ActionType.AddBird,
        coords: { q: 0, r: 1 },
        metadata: { birdId: 3, passedPlayerId }
    })

// D2 flies one point up-right, to E2.
const fly = (playerId: string) =>
    action(playerId, {
        type: ActionType.Fly,
        line: [{ q: -3, r: 5 }],
        direction: 1,
        distance: 1,
        metadata: { birdIds: [4] }
    })

const CLEARED = [{ id: 61, coords: { q: 0, r: -5 } }]

const keep = (playerId: string, passedPlayerId?: string) =>
    action(playerId, {
        type: ActionType.KeepRegion,
        coords: { q: 3, r: 2 },
        metadata: { removed: CLEARED, passedPlayerId }
    })

const pass = (playerId: string) => action(playerId, { type: ActionType.Pass, metadata: {} })

const call: CallGameAction = {
    id: 'call',
    gameId: 'g',
    source: ActionSource.System,
    type: CALL_GAME_ACTION_TYPE,
    call: {
        kind: GameCallKind.Conceded,
        initiatorPlayerId: 'b',
        declaredWinnerId: 'a',
        approvingPlayerIds: ['b'],
        decliningPlayerIds: []
    }
}

describe('historyEntries', () => {
    it('gives a flight its line, where it lands, and the birds that flew', () => {
        expect(historyEntries([fly('a')])).toMatchObject([
            {
                kind: 'fly',
                playerId: 'a',
                birdIds: [4],
                from: [{ q: -3, r: 5 }],
                to: [{ q: -2, r: 4 }]
            }
        ])
    })

    it('folds a region choice into the move that made the regions', () => {
        const entries = historyEntries([fly('a'), keep('a', 'b'), add('a')])
        expect(entries.map((entry) => [entry.kind, entry.firstIndex, entry.lastIndex])).toEqual([
            ['fly', 0, 1],
            ['add', 2, 2]
        ])
        expect(entries[0]).toMatchObject({ cleared: CLEARED, passedPlayerId: 'b' })
    })

    it('shows a region choice on its own when its move is not in the list', () => {
        expect(historyEntries([keep('a')])).toMatchObject([
            { kind: 'keep', playerId: 'a', cleared: CLEARED }
        ])
        expect(historyEntries([add('b'), keep('a')]).map((entry) => entry.kind)).toEqual([
            'add',
            'keep'
        ])
    })

    it('names the player a move passed over, as the move records it', () => {
        const entries = historyEntries([add('a', 'b'), add('a'), pass('b')])
        expect(entries.map((entry) => entry.kind !== 'call' && entry.passedPlayerId)).toEqual([
            'b',
            undefined,
            undefined
        ])
        expect(entries.at(-1)?.kind).toBe('pass')
    })

    it('refuses a move without its recorded outcome', () => {
        const bare = action('a', { type: ActionType.AddBird, coords: { q: 0, r: 1 } })
        expect(() => historyEntries([bare])).toThrow()
        const unflown = action('a', {
            type: ActionType.Fly,
            line: [{ q: -3, r: 5 }],
            direction: 1,
            distance: 1
        })
        expect(() => historyEntries([unflown])).toThrow()
    })

    it('gives a called game its own entry after the last move', () => {
        expect(historyEntries([add('a'), call])).toMatchObject([
            { kind: 'add', playerId: 'a', firstIndex: 0, lastIndex: 0 },
            { kind: 'call', firstIndex: 1, lastIndex: 1, action: call }
        ])
    })
})
