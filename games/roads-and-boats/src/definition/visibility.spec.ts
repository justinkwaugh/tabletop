import { describe, expect, it } from 'vitest'
import { Prng, Visibility, assert } from '@tabletop/common'
import {
    RoadsAndBoatsGameStateValidator,
    type RoadsAndBoatsProjectedState
} from '../model/gameState.js'
import { Table, engine } from '../testing/table.js'
import { RoadsAndBoatsActionSchemas } from './actionSchemas.js'
import { ActionType } from './actions.js'
import { RoadsAndBoatsRuntime } from './runtime.js'
import { MachineState } from './states.js'

const PERSPECTIVES: Visibility.Perspective[] = [
    { kind: 'player', playerId: 'ann' },
    { kind: 'player', playerId: 'ben' },
    { kind: 'spectator' }
]

function projected(state: RoadsAndBoatsProjectedState, perspective: Visibility.Perspective) {
    assert(RoadsAndBoatsGameStateValidator.Check(state), 'Expected the complete state')
    return RoadsAndBoatsRuntime.visibility.state.project(state, perspective)
}

function played(): Table {
    const table = new Table(2, 5, { map: 'random-small' })
    table.playBotUntil(
        ({ state }) => state.turn >= 3 && state.machineState === MachineState.Working,
        new Prng({ seed: 5, invocations: 0 })
    )
    table.edit((state) => {
        for (let draw = 0; draw < 3; draw++) state.getProtectedPrng().random()
    })
    return table
}

it('registers every action type for projection', () => {
    expect(Object.keys(RoadsAndBoatsActionSchemas).toSorted()).toEqual(
        Object.values(ActionType).toSorted()
    )
})

describe.each(PERSPECTIVES)('what $kind $playerId sees', (perspective) => {
    it('is everything but what the mines will give next', () => {
        const { state } = played()
        expect(state.protectedPrng?.invocations).toBe(3)
        const view = projected(state, perspective)
        expect(view.protectedPrng).toEqual({ seed: 0, invocations: 0 })
        const { protectedPrng: _hidden, masterSeed: _seed, ...rest } = state
        const { protectedPrng: _blank, masterSeed, ...seen } = view
        expect(masterSeed).toBeUndefined()
        expect(seen).toEqual(rest)
    })

    it('hydrates, and offers the player the same choices', () => {
        const { state, game } = played()
        const view = projected(state, perspective)
        expect(() => RoadsAndBoatsRuntime.hydrator.hydrateState(view)).not.toThrow()
        if (perspective.kind !== 'player') return
        const { playerId } = perspective
        expect(engine.getValidActionTypesForPlayer(game, view, playerId, { perspective })).toEqual(
            engine.getValidActionTypesForPlayer(game, state, playerId)
        )
    })

    it('shows every action as it was played', () => {
        const table = played()
        const { actions } = Visibility.projectActionHistory({
            currentState: table.state,
            actions: table.processed,
            visibility: RoadsAndBoatsRuntime.visibility,
            perspective,
            replay: { game: table.game, runtime: RoadsAndBoatsRuntime }
        })
        const told = (action: object) =>
            Object.fromEntries(Object.entries(action).filter(([key]) => !key.endsWith('Patch')))
        expect(actions.map(told)).toEqual(table.processed.map(told))
    })
})
