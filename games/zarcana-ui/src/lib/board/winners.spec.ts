import { describe, expect, it } from 'vitest'
import { GameResult } from '@tabletop/common'
import { spacesWon } from '@tabletop/card-territory-ui'
import { HydratedZarcanaGameState, MachineState } from '@tabletop/zarcana'
import scenario from '../../scenarios/call-the-end.json'
import { winnersOf } from './winners.js'

function position(pyramids: { id: number; x: number; y: number; facing: string }[]) {
    const state = JSON.parse(JSON.stringify(scenario.state))
    state.board.pyramids = pyramids
    // Checks that it is a whole state.
    return new HydratedZarcanaGameState(state)
}

describe("The winners' territories", () => {
    it('are none before the game is scored', () => {
        const state = position([{ id: 0, x: 0, y: -1, facing: 'up' }])
        expect(winnersOf(state)).toEqual([])
    })

    it('are none in a conceded game, won without being scored', () => {
        const state = position([{ id: 0, x: 0, y: -1, facing: 'up' }])
        state.result = GameResult.Win
        state.winningPlayerIds = state.players.slice(0, 1).map(({ playerId }) => playerId)
        expect(winnersOf(state)).toEqual([])
    })

    it('are those the winner alone holds, with their worth', () => {
        // Red alone on Judgement and the Hermit, and beside blue on the Death card.
        const state = position([
            { id: 0, x: 0, y: -1, facing: 'up' },
            { id: 5, x: 0, y: 0, facing: 'up' },
            { id: 1, x: -1, y: 1, facing: 'up' },
            { id: 15, x: -1, y: 1, facing: 'up' }
        ])
        state.finish()
        state.machineState = MachineState.EndOfGame
        const winners = winnersOf(state)
        expect(winners).toHaveLength(1)
        expect(winners[0]?.held.map(({ value }) => value).toSorted((a, b) => a - b)).toEqual([
            9, 20
        ])
        expect([...spacesWon(winners).keys()].toSorted()).toEqual(['0,-1', '0,0'])
    })
})
