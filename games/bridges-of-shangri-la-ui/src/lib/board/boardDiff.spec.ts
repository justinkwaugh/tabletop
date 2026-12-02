import { describe, expect, it } from 'vitest'
import {
    BridgesRuntime,
    Discipline,
    startingBoard,
    type HydratedBridgesGameState
} from '@tabletop/bridges-of-shangri-la'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { boardDiff } from './boardDiff.js'
import { tokenKey, scholarsKey, type BoardToken } from './pieces.js'

const SCENARIO = join(
    dirname(fileURLToPath(import.meta.url)),
    '../../scenarios/rulebook-migrations.json'
)

function emptyState(): HydratedBridgesGameState {
    const { state } = JSON.parse(readFileSync(SCENARIO, 'utf8'))
    return BridgesRuntime.hydrator.hydrateState({ ...state, board: startingBoard(4) })
}

const key = (village: number, rank: BoardToken['rank']) =>
    tokenKey(scholarsKey(village, Discipline.Moon, 'player-1'), rank)

describe('boardDiff', () => {
    it('reads a student that became a master elsewhere as a move, and the reverse', () => {
        const before = emptyState()
        before.board.villages[0].addMaster(Discipline.Moon, 'player-1')
        before.board.villages[0].addStudent(Discipline.Moon, 'player-1')
        const after = emptyState()
        after.board.villages[0].addMaster(Discipline.Moon, 'player-1')
        after.board.villages[1].addMaster(Discipline.Moon, 'player-1')

        const forward = boardDiff(before, after)
        expect(forward.moves.map(({ from, to }) => [from.key, to.key])).toEqual([
            [key(0, 'student'), key(1, 'master')]
        ])
        expect(forward.tokens).toEqual({ added: [], removed: [] })

        const back = boardDiff(after, before)
        expect(back.moves.map(({ from, to }) => [from.key, to.key])).toEqual([
            [key(1, 'master'), key(0, 'student')]
        ])
    })

    it('reads a student returned to its supply as removed, leaving its master alone', () => {
        const before = emptyState()
        before.board.villages[0].addMaster(Discipline.Moon, 'player-1')
        before.board.villages[0].addStudent(Discipline.Moon, 'player-1')
        const after = emptyState()
        after.board.villages[0].addMaster(Discipline.Moon, 'player-1')

        const { moves, tokens } = boardDiff(before, after)
        expect(moves).toEqual([])
        expect(tokens.added).toEqual([])
        expect(tokens.removed.map((token) => token.key)).toEqual([key(0, 'student')])
    })

    it('takes another player’s token for another piece', () => {
        const before = emptyState()
        before.board.villages[0].addMaster(Discipline.Moon, 'player-1')
        const after = emptyState()
        after.board.villages[1].addMaster(Discipline.Moon, 'player-2')
        const { moves, tokens } = boardDiff(before, after)
        expect(moves).toEqual([])
        expect([tokens.added.length, tokens.removed.length]).toEqual([1, 1])
    })

    it('finds the bridges and the peace that changed', () => {
        const before = emptyState()
        const after = emptyState()
        after.board.villages[0].neighbors = after.board.villages[0].neighbors.filter((n) => n !== 1)
        after.board.villages[0].stone = true
        const { bridges, peace } = boardDiff(before, after)
        expect(bridges.removed.map((bridge) => bridge.key)).toEqual(['0-1'])
        expect(bridges.added).toEqual([])
        expect(peace).toEqual({ added: [0], removed: [] })
    })
})
