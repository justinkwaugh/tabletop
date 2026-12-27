import { describe, expect, it } from 'vitest'
import { ActionSource, Color, type GameAction } from '@tabletop/common'
import { ActionType, facingAlong, parseSquare as sq } from '@tabletop/amazons'
import { historyEntries } from './historyEntries.js'
import { lastTurn } from './lastTurn.js'

let counter = 0
function action(playerId: string, fields: { type: string } & Record<string, unknown>): GameAction {
    counter += 1
    return { id: `a${counter}`, gameId: 'g', source: ActionSource.User, playerId, ...fields }
}

const move = (playerId: string, amazonId: number, from: string, to: string) =>
    action(playerId, {
        type: ActionType.MoveAmazon,
        amazonId,
        to: sq(to),
        metadata: { from: sq(from) }
    })
const shoot = (playerId: string, amazonId: number, from: string, to: string) =>
    action(playerId, {
        type: ActionType.ShootArrow,
        to: sq(to),
        metadata: {
            amazonId,
            arrow: { id: 0, square: sq(to), facing: facingAlong(sq(from), sq(to)) }
        }
    })

describe('historyEntries', () => {
    it('folds each shot into the move before it, and keeps a swap apart', () => {
        const entries = historyEntries([
            move('a', 0, 'D1', 'D7'),
            shoot('a', 0, 'D7', 'G7'),
            action('b', { type: ActionType.SwapColors }),
            move('a', 4, 'A7', 'B7')
        ])
        expect(entries).toMatchObject([
            {
                kind: 'turn',
                playerId: 'a',
                color: Color.White,
                from: sq('D1'),
                to: sq('D7'),
                arrow: sq('G7'),
                firstIndex: 0,
                lastIndex: 1
            },
            { kind: 'swap', playerId: 'b', firstIndex: 2 },
            { kind: 'turn', color: Color.Black, from: sq('A7'), to: sq('B7'), firstIndex: 3 }
        ])
        expect(entries[2]).not.toHaveProperty('arrow')
    })

    it('gives a shot whose move is not shown its own entry', () => {
        expect(historyEntries([shoot('a', 5, 'J7', 'J8')])).toMatchObject([
            { kind: 'shot', color: Color.Black, arrow: sq('J8') }
        ])
    })
})

describe('lastTurn', () => {
    it("names the latest turn's squares, and a move still waiting for its shot", () => {
        const actions = [
            move('a', 0, 'D1', 'D7'),
            shoot('a', 0, 'D7', 'G7'),
            move('b', 4, 'A7', 'B7')
        ]
        expect(lastTurn(actions)).toEqual({ from: sq('A7'), to: sq('B7') })
        expect(lastTurn(actions.slice(0, 2))).toEqual({
            from: sq('D1'),
            to: sq('D7'),
            arrow: sq('G7')
        })
        expect(lastTurn([])).toEqual({})
    })
})
