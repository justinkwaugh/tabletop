import { describe, expect, it } from 'vitest'
import { ActionSource, Color, type GameAction } from '@tabletop/common'
import { ActionType, EndReason, geometryOf, Layout } from '@tabletop/kings-valley'
import { historyEntries } from './historyEntries.js'
import { lastTurn } from './lastTurn.js'

const cell = (name: string) => geometryOf(Layout.Classic).cellNamed(name)
const seating = {
    piecesPerSide: 5,
    sideOf: (playerId: string) => (playerId === 'a' ? Color.White : Color.Black)
}

let counter = 0
function action(playerId: string, fields: { type: string } & Record<string, unknown>): GameAction {
    counter += 1
    return { id: `a${counter}`, gameId: 'g', source: ActionSource.User, playerId, ...fields }
}

const move = (playerId: string, pieceId: number, from: string, to: string, ending?: unknown) =>
    action(playerId, {
        type: ActionType.MovePiece,
        pieceId,
        to: cell(to),
        metadata: { from: cell(from), ...(ending ? { ending } : {}) }
    })
const push = (playerId: string, from: string, to: string) =>
    action(playerId, {
        type: ActionType.PushPillar,
        pillarId: 0,
        to: cell(to),
        metadata: { from: cell(from) }
    })

describe('historyEntries', () => {
    it('lists each move with its piece and side, and each push with its pusher', () => {
        const ending = { reason: EndReason.Valley, winnerId: 'b' }
        const entries = historyEntries(
            [move('a', 1, 'A1', 'A4'), push('a', 'B2', 'B3'), move('b', 5, 'C5', 'C3', ending)],
            seating
        )
        expect(entries).toMatchObject([
            { kind: 'move', side: Color.White, king: false, from: cell('A1'), to: cell('A4') },
            { kind: 'push', side: Color.White, from: cell('B2'), to: cell('B3') },
            { kind: 'move', side: Color.Black, king: true, ending }
        ])
    })
})

describe('lastTurn', () => {
    it("names the latest move's cells and who made it", () => {
        const actions = [move('a', 1, 'A1', 'A4'), push('b', 'B2', 'B3')]
        expect(lastTurn(actions)).toEqual({ playerId: 'b', from: cell('B2'), to: cell('B3') })
        expect(lastTurn(actions.slice(0, 1))).toEqual({
            playerId: 'a',
            from: cell('A1'),
            to: cell('A4')
        })
        expect(lastTurn([])).toEqual({})
    })
})
