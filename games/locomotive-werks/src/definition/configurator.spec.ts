import { describe, expect, it } from 'vitest'
import { ActionSource, GameEngine, assertExists, type GameConfig } from '@tabletop/common'
import { createGame } from '../testing/bot.js'
import { HydratedLwGameState } from '../model/gameState.js'
import { PhaseName } from '../stateHandlers/flow.js'
import { ActionType } from './actions.js'
import { LwConfigurator } from './configurator.js'
import { StartingCash } from './gameConfig.js'
import { LwRuntime } from './runtime.js'
import { MachineState } from './states.js'

const configurator = new LwConfigurator()

function normalize(config: GameConfig): GameConfig {
    return configurator.normalizeConfig(config)
}

describe('normalizeConfig', () => {
    it('gives a game stored without options the standard setup', () => {
        expect(normalize({})).toEqual({ startingCash: StartingCash.Standard, buyAndShip: false })
    })

    it("reads Buy and Ship from the option's former name and drops that name", () => {
        expect(normalize({ lucasOrder: true })).toEqual({
            startingCash: StartingCash.Standard,
            buyAndShip: true
        })
        expect(normalize({ lucasOrder: false, startingCash: StartingCash.Queen })).toEqual({
            startingCash: StartingCash.Queen,
            buyAndShip: false
        })
    })

    it('keeps the current name when a game holds both', () => {
        expect(normalize({ lucasOrder: true, buyAndShip: false })).toEqual({
            startingCash: StartingCash.Standard,
            buyAndShip: false
        })
    })

    it('is idempotent', () => {
        const configs: GameConfig[] = [
            {},
            { lucasOrder: true },
            { buyAndShip: true, startingCash: StartingCash.Winsome },
            { lucasOrder: false, buyAndShip: true }
        ]
        for (const config of configs) {
            const once = normalize(config)
            expect(normalize(once)).toEqual(once)
        }
    })

    it('does not change the configuration it is given', () => {
        const config: GameConfig = { lucasOrder: true }
        normalize(config)
        expect(config).toEqual({ lucasOrder: true })
    })

    it('rejects values no option allows rather than defaulting them', () => {
        expect(() => normalize({ startingCash: 'Lavish' })).toThrow(/Starting cash/)
        expect(() => normalize({ startingCash: 12 })).toThrow(/Starting cash/)
        expect(() => normalize({ buyAndShip: 'yes' })).toThrow(/Buy and Ship/)
        expect(() => normalize({ lucasOrder: 1 })).toThrow(/Buy and Ship/)
        expect(() => normalize({ lucasOrder: 1, buyAndShip: true })).toThrow(/Buy and Ship/)
    })
})

describe('a game stored with Buy and Ship under its former name', () => {
    it('plays Capacity & First Sale', () => {
        const engine = new GameEngine(LwRuntime)
        const game = createGame(3, { lucasOrder: true })
        let state = engine.startGame(game, {
            masterSeed: '0123456789abcdef0123456789abcdef'
        }).initialState
        for (let step = 0; state.machineState === MachineState.Developing; step++) {
            const [playerId] = state.activePlayerIds
            assertExists(playerId, 'Someone develops')
            state = engine.executeCanonicalAction({
                game,
                state,
                action: {
                    id: `t${step}`,
                    gameId: game.id,
                    source: ActionSource.User,
                    playerId,
                    type: ActionType.PassDevelopment
                }
            }).updatedState
        }
        expect(new HydratedLwGameState(state).phaseManager.currentPhase?.name).toBe(
            PhaseName.CapacityAndFirstShipment
        )
    })
})
