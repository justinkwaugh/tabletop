import { describe, expect, it } from 'vitest'
import { Prng, assertExists, type Visibility } from '@tabletop/common'
import { FoodChainGameStateValidator } from '../model/gameState.js'
import { Table } from '../testing/table.js'
import { FoodChainRuntime } from './runtime.js'
import { MachineState } from './states.js'

// A table at work whose first chain has looked at the reserve cards.
function tableWith(reserves: readonly number[]) {
    const table = new Table(reserves.length, 11)
    table.playBotUntil(MachineState.Working, new Prng({ seed: 5, invocations: 0 }))
    table.edit((state) => {
        state.players.forEach((player, index) => (player.reserve = reserves[index]))
        state.players[0].reservesSeen = [...reserves].sort((a, b) => a - b)
    })
    return table
}

function explored(table: Table, perspective: Visibility.Perspective) {
    const populate = FoodChainRuntime.exploration.createFromProjectedState
    assertExists(populate, 'The game populates a hypothetical game')
    return populate({
        game: table.game,
        state: FoodChainRuntime.visibility.state.project(table.state, perspective, { config: {} }),
        actions: [],
        perspective,
        random: new Prng({ seed: 1, invocations: 0 }).random
    })
}

function reserves(state: ReturnType<typeof explored>) {
    return state.players.map((player) => player.reserve)
}

describe('a hypothetical game started from what a chain sees', () => {
    it('deals the rivals the reserve cards the chain has seen, less its own', () => {
        const table = tableWith([300, 300, 200])

        const state = explored(table, { kind: 'player', playerId: table.seat(0) })

        expect(reserves(state)).toEqual([300, 200, 300])
        expect(FoodChainGameStateValidator.Check(state)).toBe(true)
    })

    it('deals them alike whoever really holds which', () => {
        const one = tableWith([100, 300, 200])
        const other = tableWith([100, 200, 300])

        expect(reserves(explored(one, { kind: 'player', playerId: one.seat(0) }))).toEqual([
            100, 200, 300
        ])
        expect(reserves(explored(other, { kind: 'player', playerId: other.seat(0) }))).toEqual([
            100, 200, 300
        ])
    })

    it('takes an unseen card to be the middle one for a chain that has not looked', () => {
        const table = tableWith([300, 100, 300])

        const state = explored(table, { kind: 'player', playerId: table.seat(1) })

        expect(reserves(state)).toEqual([200, 100, 200])
    })
})
