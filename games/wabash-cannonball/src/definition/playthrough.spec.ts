import { describe, expect, it } from 'vitest'
import { Prng, assert, assertExists, validateGameResult, type GameAction } from '@tabletop/common'
import { isPayGeneralDividends } from '../actions/payGeneralDividends.js'
import type { WabashGameState } from '../model/gameState.js'
import { botAction } from '../testing/bot.js'
import { dividendsPaid } from '../model/economy.js'
import { createGame, engine, masterSeed } from '../testing/table.js'
import { ActionType } from './actions.js'
import { WabashActionSchemas } from './actionSchemas.js'
import { WabashRuntime } from './runtime.js'
import { MachineState } from './states.js'

const SEEDS = [11, 12, 13]

function playToEnd(count: number, seed: number) {
    const game = createGame(count, seed)
    const initial = engine.startGame(game, {
        masterSeed: `${masterSeed.slice(0, -2)}${seed}`
    }).initialState
    const random = new Prng({ seed, invocations: 0 })
    const history: GameAction[] = []
    let state: WabashGameState = initial
    for (let step = 0; state.result === undefined; step++) {
        assert(step < 5000, 'Playthrough did not finish')
        const [playerId] = state.activePlayerIds
        assertExists(playerId, `No active player in ${state.machineState}`)
        const action = botAction(WabashRuntime.hydrator.hydrateState(state), playerId, random)
        const result = engine.executeCanonicalAction({ game, state, action })
        history.push(...result.processedActions)
        state = result.updatedState
    }
    return { game, initial, history, final: state }
}

describe.each([2, 3, 4, 5, 6])('Wabash Cannonball with %i players (End of the game)', (count) => {
    it.each(SEEDS)('plays seed %i to an end condition at General Dividends', (seed) => {
        const { history, final } = playToEnd(count, seed)
        expect(final.machineState).toBe(MachineState.EndOfGame)
        expect(() => validateGameResult(final)).not.toThrow()
        const ending = history.filter(isPayGeneralDividends).at(-1)?.metadata
        expect(ending?.endConditions.length).toBeGreaterThan(0)
        console.log(
            `${count}p seed ${seed}: ${ending?.endConditions.join(', ')} after ${dividendsPaid(final)} General Dividends, ${history.length} actions, ${history.filter((a) => a.type === ActionType.PayChicagoDividend).length} Chicago, cash ${final.players.map((player) => player.cash).join('/')}`
        )
    })

    it('plays the same game again from the same seed', () => {
        const first = playToEnd(count, 11)
        const second = playToEnd(count, 11)
        const moves = (history: GameAction[]) =>
            history.map((action) => ({ ...action, createdAt: undefined, updatedAt: undefined }))
        expect(moves(second.history)).toEqual(moves(first.history))
        expect({ ...second.final, id: first.final.id }).toEqual(first.final)
    })

    it('replays its history to the same state', () => {
        const { game, initial, history, final } = playToEnd(count, 11)
        let state = initial
        for (const action of history) {
            state = engine.applyProcessedAction({ game, state, action })
        }
        expect(state).toEqual(final)
    })
})

describe('the serialized actions (Turn)', () => {
    it('are each used by the bot games and registered in the schemas and the hydrator', () => {
        const types = new Set<string>()
        for (const count of [3, 6]) {
            for (const seed of SEEDS) {
                for (const action of playToEnd(count, seed).history) {
                    types.add(action.type)
                    expect(WabashRuntime.hydrator.hydrateAction(action).type).toBe(action.type)
                }
            }
        }
        const every = Object.values(ActionType).toSorted()
        expect([...types].toSorted()).toEqual(every)
        expect(Object.keys(WabashActionSchemas).toSorted()).toEqual(every)
    })
})
