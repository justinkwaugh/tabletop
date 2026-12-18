import { describe, expect, it } from 'vitest'
import { TILE_SIZE } from '../components/map.js'
import { opening, restaurant } from '../testing/position.js'
import { Board } from './board.js'
import { flightOptions, flightProblem } from './supplies.js'

const RANGE = 4

describe('a zeppelin flight', () => {
    const state = opening(2)
    const [pilot] = state.players.map((player) => player.playerId)
    state.restaurants = []
    const corner = { x: 0, y: TILE_SIZE }
    restaurant(state, pilot, corner, corner)
    const board = new Board(state)
    const fly = (...tiles: [number, number][]) =>
        flightProblem(
            state,
            board,
            pilot,
            RANGE,
            tiles.map(([x, y]) => ({ x, y }))
        )

    it('covers its whole range', () => {
        expect(fly([0, 1], [0, 0], [1, 0], [2, 0], [2, 1])).toBeUndefined()
        expect(fly([0, 1], [0, 0], [1, 0])).toBe('A pilot must fly the whole range')
    })

    it('may not box itself in short of the range', () => {
        expect(fly([0, 1], [1, 1], [1, 0], [0, 0])).toBe('A pilot must fly the whole range')
    })

    it('is only offered at full length', () => {
        const options = flightOptions(state, board, pilot, RANGE)
        expect(options.length).toBeGreaterThan(0)
        expect(options.every((option) => option.tiles.length === RANGE + 1)).toBe(true)
    })
})
