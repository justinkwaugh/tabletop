import { describe, expect, it } from 'vitest'
import { Prng, assert, assertExists, type GameConfig } from '@tabletop/common'
import { Module } from '../components/modules.js'
import { FoodChainGameStateValidator } from '../model/gameState.js'
import { botAction } from '../testing/bot.js'
import { createGame, engine, masterSeed } from '../testing/table.js'
import { MODULES, rulesOf } from './gameConfig.js'
import { FoodChainRuntime } from './runtime.js'
import { MachineState } from './states.js'

const STEPS = 900

function modules(...chosen: Module[]): GameConfig {
    return Object.fromEntries(chosen.map((module) => [module, true]))
}

const EVERYTHING = modules(...MODULES.filter((module) => module !== Module.HardChoices))

// The modules in play, the players, and a bot seed. Most seeds end within a few dozen turns; the
// bots of the last table never earn enough to break the bank, and play a fixed stretch.
const TABLES: [string, number, GameConfig, number, boolean][] = [
    ['every module but hard choices', 4, EVERYTHING, 4, true],
    ['every module but hard choices', 6, EVERYTHING, 6, true],
    ['six players and nothing else', 6, {}, 3, true],
    [
        'the old milestones with hard choices, reserve prices and movie stars',
        3,
        modules(Module.HardChoices, Module.ReservePrices, Module.MovieStars),
        2,
        true
    ],
    [
        'the new food and drink',
        3,
        modules(
            Module.Coffee,
            Module.Kimchi,
            Module.Sushi,
            Module.Noodles,
            Module.FryChefs,
            Module.Ketchup
        ),
        5,
        true
    ],
    [
        'lobbyists and the new marketeers',
        5,
        modules(
            Module.Lobbyists,
            Module.NewDistricts,
            Module.RuralMarketeers,
            Module.GourmetCritics,
            Module.MassMarketeers,
            Module.NightShift
        ),
        3,
        true
    ],
    ['the new milestones alone', 2, modules(Module.NewMilestones), 7, false]
]

describe.each(TABLES)('a bot game with %s, %i players', (_name, count, config, seed, ends) => {
    it('plays on with canonical states', { timeout: 30_000 }, () => {
        const game = createGame(count, 11, config)
        const rules = rulesOf(game.config)
        let state = engine.startGame(game, { masterSeed }).initialState
        const random = new Prng({ seed, invocations: 0 })
        const seen = new Set<MachineState>()
        let step = 0
        for (; step < STEPS && state.result === undefined; step++) {
            seen.add(state.machineState)
            const [playerId] = state.activePlayerIds
            assertExists(playerId, `No active player in ${state.machineState}`)
            const action = botAction(
                FoodChainRuntime.hydrator.hydrateState(structuredClone(state)),
                playerId,
                random,
                rules
            )
            state = engine.executeCanonicalAction({ game, state, action }).updatedState
            assert(FoodChainGameStateValidator.Check(state), 'States stay canonical')
        }
        expect(state.result !== undefined).toBe(ends)
        expect(state.winningPlayerIds.length > 0).toBe(ends)
    })
})
