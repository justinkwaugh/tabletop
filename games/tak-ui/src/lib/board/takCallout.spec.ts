import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
    ActionType,
    Direction,
    HydratedTakGameState,
    PlacedAs,
    type MoveStack,
    type PlacePiece,
    spaceFromName,
    type TakBoard
} from '@tabletop/tak'
import { ActionSource } from '@tabletop/common'
import { takSpaceOf } from './takCallout.js'

const FILE = join(dirname(fileURLToPath(import.meta.url)), '../../scenarios/tak-warning.json')
const s = spaceFromName
const bob = {
    id: 'a1',
    gameId: 'scenario-tak-warning',
    source: ActionSource.User,
    playerId: 'player-2'
}

// The Tak warning scenario's 6x6 game with the board given: Bob (black) has just moved.
function stateWith(stacks: TakBoard['stacks']): HydratedTakGameState {
    const { state } = JSON.parse(readFileSync(FILE, 'utf8'))
    return new HydratedTakGameState({ ...state, board: { size: 6, stacks } })
}

// Bob's stones along row 3 but for the space a move fills; then a road threatens on F3.
const row = ['A3', 'B3', 'C3', 'D3'].map((name, index) => ({
    coords: s(name),
    pieces: [31 + index]
}))

describe('the space "Tak!" stands over', () => {
    it('is the space a stone was placed on', () => {
        const state = stateWith([...row, { coords: s('E3'), pieces: [35] }])
        const action: PlacePiece = {
            ...bob,
            type: ActionType.PlacePiece,
            coords: s('E3'),
            as: PlacedAs.Flat
        }
        expect(takSpaceOf(state, action)).toEqual(s('E3'))
    })

    it('is the last space a move dropped on that is on the road', () => {
        // Bob carried two up from E1, one onto E2 and one onto E3.
        const state = stateWith([
            ...row,
            { coords: s('E2'), pieces: [35] },
            { coords: s('E3'), pieces: [36] },
            { coords: s('F2'), pieces: [0] }
        ])
        const action: MoveStack = {
            ...bob,
            type: ActionType.MoveStack,
            from: s('E1'),
            direction: Direction.Up,
            drops: [1, 1]
        }
        expect(takSpaceOf(state, action)).toEqual(s('E3'))
    })

    it('passes over a dropped space off every road the mover threatens', () => {
        // Bob carried two up from E2, one onto E3 (on the road) and the last onto E4, which Alice's
        // stones on F4 and F2 keep off every road Bob could make.
        const state = stateWith([
            ...row,
            { coords: s('E3'), pieces: [35] },
            { coords: s('E4'), pieces: [36] },
            { coords: s('F4'), pieces: [0] },
            { coords: s('F2'), pieces: [1] }
        ])
        const action: MoveStack = {
            ...bob,
            type: ActionType.MoveStack,
            from: s('E2'),
            direction: Direction.Up,
            drops: [1, 1]
        }
        expect(takSpaceOf(state, action)).toEqual(s('E3'))
    })
})
